// Vercel serverless function: emails the customer a receipt (HTML email + PDF attachment) through Gmail.
//
// Set these in Vercel > Settings > Environment Variables, then redeploy:
//   GMAIL_APP_PASSWORD  (required) 16-letter App Password of the Gmail account
//                       (Google Account > Security > 2-Step Verification ON > App passwords)
//   GMAIL_USER          optional, default youyouscookies@gmail.com (use the account the App Password belongs to)
//   RECEIPT_FROM_NAME   optional, default "Youyou's Cookies"
//
// Abuse protection: the request must carry the tracking code of a REAL order created in the last 30 minutes (checked against
// the public order_tracking/<code> document), max 5 requests per IP per 10 min and max 3 emails per order (both best effort,
// in memory), the PDF must be a real PDF under 900 KB, and links in the email always use the configured SITE_URL (never the Host header).

import { fetchTracking, clientIp, EMAIL_RE, SITE_URL } from './_guard.js';

const hits = new Map();       // ip -> [timestamps]
const perOrder = new Map();   // order ref -> count

const esc = (v) => String(v == null ? '' : v)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const money = (n) => (Math.round((Number(n) || 0) * 100) / 100).toFixed(2);
const clampNum = (n, max = 100000) => Math.min(Math.max(Number(n) || 0, 0), max);

const TEXT = {
  en: {
    dir: 'ltr', subject: (ref) => `Your Youyou's Cookies receipt ${ref}`,
    title: 'Thank you for your order!', hello: (n) => `Hi ${n},`,
    intro: 'Aya has received your order and will bake it fresh. Here is your receipt.',
    order: 'Order', date: 'Date', item: 'Item', qty: 'Qty', price: 'Price',
    subtotal: 'Subtotal', promo: 'Promo code', delivery: 'Delivery', free: 'Free', total: 'Total to pay',
    address: 'Delivery address', phone: 'Phone',
    pay: 'Payment: cash on delivery. Delivery Tuesday to Sunday, 15:00 to 20:00 (Morocco time).',
    track: 'Track your order',
    help: 'Questions? Reply to this email or message us on Instagram @youyou_s_cookies.',
    bye: 'Made with love, Youyou\'s Cookies'
  },
  fr: {
    dir: 'ltr', subject: (ref) => `Votre reçu Youyou's Cookies ${ref}`,
    title: 'Merci pour votre commande !', hello: (n) => `Bonjour ${n},`,
    intro: 'Aya a bien reçu votre commande et la préparera toute fraîche. Voici votre reçu.',
    order: 'Commande', date: 'Date', item: 'Article', qty: 'Qté', price: 'Prix',
    subtotal: 'Sous-total', promo: 'Code promo', delivery: 'Livraison', free: 'Gratuite', total: 'Total à payer',
    address: 'Adresse de livraison', phone: 'Téléphone',
    pay: 'Paiement : à la livraison. Livraison du mardi au dimanche, de 15h00 à 20h00 (heure du Maroc).',
    track: 'Suivre votre commande',
    help: 'Une question ? Répondez à cet e-mail ou écrivez-nous sur Instagram @youyou_s_cookies.',
    bye: 'Fait avec amour, Youyou\'s Cookies'
  },
  ar: {
    dir: 'rtl', subject: (ref) => `إيصال طلبك من Youyou's Cookies ${ref}`,
    title: 'شكراً على طلبك!', hello: (n) => `مرحباً ${n}،`,
    intro: 'وصل طلبك إلى آية وستخبزه طازجاً. هذا هو إيصالك.',
    order: 'الطلب', date: 'التاريخ', item: 'المنتج', qty: 'الكمية', price: 'السعر',
    subtotal: 'المجموع الفرعي', promo: 'رمز الخصم', delivery: 'التوصيل', free: 'مجاني', total: 'المبلغ المستحق',
    address: 'عنوان التوصيل', phone: 'الهاتف',
    pay: 'الدفع: نقداً عند الاستلام. التوصيل من الثلاثاء إلى الأحد، من 15:00 إلى 20:00 (بتوقيت المغرب).',
    track: 'تتبّع طلبك',
    help: 'عندك سؤال؟ ردّ على هذا البريد أو راسلنا على إنستغرام @youyou_s_cookies.',
    bye: 'صُنع بحب، Youyou\'s Cookies'
  }
};

function buildText(t, d) {
  const L = [t.title, '', t.hello(d.name), t.intro, '', `${t.order}: ${d.orderRef}`, `${t.date}: ${d.date}`, ''];
  d.items.forEach((i) => L.push(`${i.quantity} x ${i.name} - ${money(i.price * i.quantity)} DH`));
  L.push('', `${t.subtotal}: ${money(d.subtotal)} DH`);
  if (d.promoCode && d.discount > 0) L.push(`${t.promo} ${d.promoCode}: -${money(d.discount)} DH`);
  L.push(`${t.delivery}: ${d.deliveryFee > 0 ? money(d.deliveryFee) + ' DH' : t.free}`, `${t.total}: ${money(d.total)} DH`, '');
  if (d.address) L.push(`${t.address}: ${d.address}`);
  if (d.phone) L.push(`${t.phone}: ${d.phone}`);
  if (d.trackUrl) L.push('', `${t.track}: ${d.trackUrl}`);
  L.push('', t.pay, '', t.help, t.bye);
  return L.join('\n');
}

function buildHtml(t, d) {
  const align = t.dir === 'rtl' ? 'right' : 'left';
  const opp = t.dir === 'rtl' ? 'left' : 'right';
  const rows = d.items.map((i) => `
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid #f0d9d3;text-align:${align};">${esc(i.name)}</td>
        <td style="padding:10px 8px;border-bottom:1px solid #f0d9d3;text-align:center;">${i.quantity}</td>
        <td dir="ltr" style="padding:10px 0;border-bottom:1px solid #f0d9d3;text-align:${opp};white-space:nowrap;">${money(i.price * i.quantity)} DH</td>
      </tr>`).join('');
  const line = (label, value, bold) => `
      <tr>
        <td colspan="2" style="padding:5px 0;text-align:${align};${bold ? 'font-weight:700;font-size:17px;color:#c0716a;' : 'color:#7a5a52;'}">${label}</td>
        <td dir="ltr" style="padding:5px 0;text-align:${opp};white-space:nowrap;${bold ? 'font-weight:700;font-size:17px;color:#c0716a;' : ''}">${value}</td>
      </tr>`;
  const promoLine = d.promoCode && d.discount > 0 ? line(`${t.promo}: ${esc(d.promoCode)}`, `-${money(d.discount)} DH`) : '';
  return `<!doctype html>
<html lang="${d.lang}" dir="${t.dir}"><body style="margin:0;background:#fbeeea;font-family:Arial,Helvetica,sans-serif;color:#4a2b24;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fbeeea;padding:24px 10px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden;">
        <tr><td style="background:#c0716a;color:#ffffff;text-align:center;padding:24px 16px;">
          <div style="font-size:26px;font-weight:700;">Youyou's Cookies</div>
          <div style="font-size:13px;letter-spacing:1px;margin-top:4px;">MADE WITH LOVE</div>
        </td></tr>
        <tr><td style="padding:26px 24px 8px;text-align:${align};">
          <div style="font-size:22px;font-weight:700;margin-bottom:10px;">${t.title}</div>
          <div style="margin-bottom:6px;">${t.hello(esc(d.name))}</div>
          <div style="color:#7a5a52;line-height:1.5;">${t.intro}</div>
        </td></tr>
        <tr><td style="padding:12px 24px;text-align:${align};font-size:14px;">
          <strong>${t.order}:</strong> <span dir="ltr">${esc(d.orderRef)}</span><br>
          <strong>${t.date}:</strong> ${esc(d.date)}
        </td></tr>
        <tr><td style="padding:0 24px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;">
            <tr>
              <th style="padding:8px 0;border-bottom:2px solid #c0716a;text-align:${align};">${t.item}</th>
              <th style="padding:8px;border-bottom:2px solid #c0716a;text-align:center;">${t.qty}</th>
              <th style="padding:8px 0;border-bottom:2px solid #c0716a;text-align:${opp};">${t.price}</th>
            </tr>${rows}
            ${line(t.subtotal, money(d.subtotal) + ' DH')}
            ${promoLine}
            ${line(t.delivery, d.deliveryFee > 0 ? money(d.deliveryFee) + ' DH' : t.free)}
            ${line(t.total, money(d.total) + ' DH', true)}
          </table>
        </td></tr>
        <tr><td style="padding:18px 24px 4px;text-align:${align};font-size:14px;line-height:1.6;">
          ${d.address ? `<strong>${t.address}:</strong> ${esc(d.address)}<br>` : ''}
          ${d.phone ? `<strong>${t.phone}:</strong> ${esc(d.phone)}` : ''}
        </td></tr>
        <tr><td style="padding:14px 24px 26px;text-align:${align};font-size:13px;color:#7a5a52;line-height:1.5;">
          ${d.trackUrl ? `<a href="${esc(d.trackUrl)}" style="display:inline-block;background:#c0716a;color:#ffffff;text-decoration:none;font-weight:700;padding:11px 22px;border-radius:999px;margin-bottom:14px;">${t.track}</a><br>` : ''}
          ${t.pay}<br><br>${t.help}<br><br><strong style="color:#c0716a;">${t.bye}</strong>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

export default async function handler(req, res) {
  // Quick health check: open https://YOUR-SITE/api/send-receipt in the browser
  if (req.method === 'GET') {
    return res.status(200).json({
      ok: true,
      gmailConfigured: Boolean(process.env.GMAIL_APP_PASSWORD)
    });
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const gmailPass = process.env.GMAIL_APP_PASSWORD;
  if (!gmailPass) {
    return res.status(500).json({ error: 'GMAIL_APP_PASSWORD is not set in Vercel.', code: 'no_key' });
  }
  res.setHeader('Cache-Control', 'no-store');

  // --- rate limit (best effort) ---
  const ip = clientIp(req);
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((ts) => now - ts < 10 * 60 * 1000);
  if (recent.length >= 5) return res.status(429).json({ error: 'Too many requests. Please try again later.' });
  recent.push(now); hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  body = body || {};

  const email = String(body.email || '').trim().slice(0, 200);
  if (!EMAIL_RE.test(email)) {
    return res.status(400).json({ error: 'Invalid email address.' });
  }
  const orderRef = String(body.orderRef || '').replace(/[^#A-Za-z0-9]/g, '').slice(0, 12);
  if (!orderRef) return res.status(400).json({ error: 'Missing order number.' });

  // The order must really exist and be recent: nobody can use this endpoint to mail arbitrary text to arbitrary people.
  const trackCode = /^[A-Z0-9]{8}$/.test(String(body.trackCode || '')) ? String(body.trackCode) : '';
  let tracking = null;
  try { tracking = trackCode ? await fetchTracking(trackCode, 30 * 60 * 1000) : null; } catch (e) { tracking = null; }
  if (!tracking) return res.status(403).json({ error: 'Unknown or expired order.', code: 'unknown_order' });

  const sent = perOrder.get(trackCode) || 0;
  if (sent >= 3) return res.status(429).json({ error: 'Receipt already sent for this order.' });

  const rawItems = Array.isArray(body.items) ? body.items.slice(0, 40) : [];
  const items = rawItems.map((i) => ({
    name: String((i && i.name) || '').slice(0, 80),
    quantity: Math.min(Math.max(parseInt(i && i.quantity, 10) || 0, 0), 99),
    price: clampNum(i && i.price, 5000)
  })).filter((i) => i.name && i.quantity > 0);
  if (!items.length) return res.status(400).json({ error: 'No items.' });

  const subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0);
  const discount = Math.min(clampNum(body.discount, subtotal), subtotal);
  const deliveryFee = Math.min(clampNum(body.deliveryFee, 100), 100);
  const total = Math.max(0, subtotal - discount) + deliveryFee;

  const lang = ['en', 'fr', 'ar'].includes(body.lang) ? body.lang : 'en';
  const t = TEXT[lang];
  const date = new Date().toLocaleString(lang === 'ar' ? 'ar-MA-u-nu-latn' : lang === 'fr' ? 'fr-MA' : 'en-GB', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Casablanca'
  });
  const name = String(body.name || '').slice(0, 60) || (lang === 'ar' ? 'عزيزي الزبون' : lang === 'fr' ? 'cher client' : 'there');

  const trackUrl = `${SITE_URL}/track?code=${trackCode}`;

  const html = buildHtml(t, {
    lang, name, orderRef: '#' + orderRef.replace(/^#/, ''), date, items, subtotal, discount, deliveryFee, total, trackUrl,
    promoCode: String(body.promoCode || '').slice(0, 40),
    address: String(body.address || '').slice(0, 300),
    phone: String(body.phone || '').slice(0, 30)
  });

  // optional PDF receipt generated by the customer's browser (must look like a real, small PDF)
  let pdfBase64 = typeof body.pdfBase64 === 'string' ? body.pdfBase64.replace(/\s/g, '') : '';
  if (pdfBase64 && (pdfBase64.length > 900000 || !/^JVBER/.test(pdfBase64) || !/^[A-Za-z0-9+/=]+$/.test(pdfBase64))) pdfBase64 = '';
  const pdfName = `Youyou-receipt-${orderRef.replace(/^#/, '')}.pdf`;

  const text = buildText(t, {
    name, orderRef: '#' + orderRef.replace(/^#/, ''), date, items, subtotal, discount, deliveryFee, total, trackUrl,
    promoCode: String(body.promoCode || '').slice(0, 40),
    address: String(body.address || '').slice(0, 300),
    phone: String(body.phone || '').slice(0, 30)
  });
  const subject = t.subject('#' + orderRef.replace(/^#/, ''));
  try {
    const user = process.env.GMAIL_USER || 'youyouscookies@gmail.com';
    const nodemailer = (await import('nodemailer')).default;
    const transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com', port: 465, secure: true,
      auth: { user, pass: String(gmailPass).replace(/\s+/g, '') }
    });
    await transporter.sendMail({
      from: `"${process.env.RECEIPT_FROM_NAME || "Youyou's Cookies"}" <${user}>`,
      to: email,
      replyTo: user,
      subject,
      html,
      text,
      attachments: pdfBase64 ? [{ filename: pdfName, content: pdfBase64, encoding: 'base64', contentType: 'application/pdf' }] : []
    });
    perOrder.set(trackCode, sent + 1);
    if (perOrder.size > 5000) perOrder.clear();
    return res.status(200).json({ success: true, pdf: Boolean(pdfBase64) });
  } catch (error) {
    console.error('Receipt email error:', error && error.message);
    return res.status(500).json({ error: 'Could not send the email.', code: 'send_failed' });
  }
}
