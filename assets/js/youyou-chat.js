/* Youyou - AI chat widget for Youyou's Cookies. Talks to /api/youyou. No dependencies. */
(function () {
  'use strict';
  if (window.__youyouChat) return; window.__youyouChat = true;

  var KEY = 'youyou_chat_v1', SEEN = 'youyou_chat_seen', history = [], busy = false;
  var T = {
    en: { title: 'Youyou', sub: 'Your AI cookie assistant', note: 'Youyou is an AI and can make mistakes. Ready to order?', noteLink: 'Open the menu 🍪', ph: 'Type your question…', send: 'Send',
      hi: "Hi! I'm Youyou 🍪 Ask me anything about our cookies, delivery or how to order.",
      tease: 'Hi! Need help picking a cookie? 🍪',
      err: "Sorry, I can't answer right now. Please message us on WhatsApp: +212 789 233 029.",
      chips: ['What flavors do you have?', 'How does delivery work?', 'How do I order?'] },
    fr: { title: 'Youyou', sub: 'Votre assistant cookie IA', note: 'Youyou est une IA et peut se tromper. Prêt à commander ?', noteLink: 'Voir le menu 🍪', ph: 'Votre question…', send: 'Envoyer',
      hi: "Salut ! Je suis Youyou 🍪 Posez-moi vos questions sur nos cookies, la livraison ou la commande.",
      tease: 'Salut ! Besoin d’aide pour choisir un cookie ? 🍪',
      err: "Désolé, je ne peux pas répondre maintenant. Écrivez-nous sur WhatsApp : +212 789 233 029.",
      chips: ['Quelles saveurs ?', 'Comment marche la livraison ?', 'Comment commander ?'] },
    ar: { title: 'يويو', sub: 'مساعدك الذكي للكوكيز', note: 'يويو ذكاء اصطناعي وقد يخطئ. جاهز للطلب؟', noteLink: 'افتح القائمة 🍪', ph: 'اكتب سؤالك…', send: 'إرسال',
      hi: 'مرحبا! أنا يويو 🍪 اسألني عن الكوكيز أو التوصيل أو طريقة الطلب.',
      tease: 'مرحبا! تحتاج مساعدة لاختيار كوكي؟ 🍪',
      err: 'عذراً، لا أستطيع الرد الآن. راسلونا على واتساب: 212789233029+',
      chips: ['ما هي النكهات؟', 'كيف يعمل التوصيل؟', 'كيف أطلب؟'] }
  };
  var lang = (document.documentElement.lang || 'en').slice(0, 2).toLowerCase();
  var t = T[lang] || T.en;
  var rtl = lang === 'ar' || document.documentElement.dir === 'rtl';

  // A cookie with a face. Static, trusted markup (never built from user text).
  var COOKIE = '<svg viewBox="0 0 64 64" aria-hidden="true">' +
    '<circle cx="32" cy="33" r="27" fill="#b97a40"/>' +
    '<circle cx="32" cy="31" r="27" fill="#e0a468"/>' +
    '<path d="M12 22 Q18 10 32 8" stroke="#f3c895" stroke-width="3" fill="none" stroke-linecap="round" opacity=".7"/>' +
    '<g fill="#5b2b22"><ellipse cx="17" cy="23" rx="3.6" ry="2.8"/><ellipse cx="47" cy="19" rx="3.4" ry="2.6"/>' +
    '<ellipse cx="51" cy="37" rx="3.2" ry="2.6"/><ellipse cx="13" cy="40" rx="3.2" ry="2.6"/>' +
    '<ellipse cx="25" cy="52" rx="3.4" ry="2.6"/><ellipse cx="43" cy="51" rx="3.4" ry="2.6"/></g>' +
    '<circle cx="19.5" cy="37" r="3.6" fill="#f08a80" opacity=".6"/><circle cx="44.5" cy="37" r="3.6" fill="#f08a80" opacity=".6"/>' +
    '<g class="yy-look"><ellipse class="yy-eye" cx="25" cy="30" rx="2.8" ry="3.6" fill="#3a1c16"/>' +
    '<ellipse class="yy-eye" cx="39" cy="30" rx="2.8" ry="3.6" fill="#3a1c16"/>' +
    '<circle cx="26" cy="28.6" r="1" fill="#fff"/><circle cx="40" cy="28.6" r="1" fill="#fff"/></g>' +
    '<path class="yy-smile" d="M25 38.5 Q32 46 39 38.5" stroke="#3a1c16" stroke-width="2.6" fill="none" stroke-linecap="round"/></svg>';

  function el(tag, attrs, text) {
    var e = document.createElement(tag);
    for (var k in (attrs || {})) e.setAttribute(k, attrs[k]);
    if (text) e.textContent = text;
    return e;
  }
  try { history = JSON.parse(sessionStorage.getItem(KEY) || '[]').slice(-10); } catch (e) { history = []; }
  function save() { try { sessionStorage.setItem(KEY, JSON.stringify(history.slice(-10))); } catch (e) {} }
  function seen() { try { return sessionStorage.getItem(SEEN) === '1'; } catch (e) { return false; } }
  function markSeen() { try { sessionStorage.setItem(SEEN, '1'); } catch (e) {} }

  // floating button
  var btn = el('button', { id: 'yy-chat-btn', type: 'button', 'aria-label': t.title, 'aria-expanded': 'false' });
  var cookie = el('span', { class: 'yy-cookie' }); cookie.innerHTML = COOKIE;
  var xicon = el('span', { class: 'yy-x', 'aria-hidden': 'true' }, '×');
  var dot = el('i', { class: 'yy-dot' + (seen() ? ' gone' : '') });
  btn.appendChild(cookie); btn.appendChild(xicon); btn.appendChild(dot);

  var tease = el('div', { id: 'yy-tease', role: 'status' }, t.tease);
  if (rtl) tease.setAttribute('dir', 'rtl');

  // chat window
  var box = el('div', { id: 'yy-chat', role: 'dialog', 'aria-label': t.title });
  if (rtl) box.setAttribute('dir', 'rtl');
  var head = el('div', { class: 'yy-head' });
  var av = el('span', { class: 'yy-av' }); av.innerHTML = COOKIE;
  var ttl = el('div', { class: 'yy-title' }), nm = el('b');
  if (t.title === 'Youyou') { nm.appendChild(document.createTextNode('You')); nm.appendChild(el('i', {}, 'you')); }
  else nm.appendChild(document.createTextNode(t.title));
  nm.appendChild(el('em', { class: 'yy-tag' }, 'AI'));
  ttl.appendChild(nm); ttl.appendChild(el('small', {}, t.sub));
  var close = el('button', { type: 'button', class: 'yy-close', 'aria-label': 'Close' }, '×');
  head.appendChild(av); head.appendChild(ttl); head.appendChild(close);
  var msgs = el('div', { id: 'yy-msgs', 'aria-live': 'polite' });
  var chips = el('div', { id: 'yy-chips' });
  var form = el('form', { id: 'yy-form' });
  var input = el('input', { id: 'yy-input', type: 'text', maxlength: '500', placeholder: t.ph, autocomplete: 'off', 'aria-label': t.ph });
  var send = el('button', { id: 'yy-send', type: 'submit', 'aria-label': t.send });
  send.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  form.appendChild(input); form.appendChild(send);
  var note = el('div', { class: 'yy-note' }); note.appendChild(document.createTextNode(t.note + ' ')); note.appendChild(el('a', { href: '/menu' }, t.noteLink));
  box.appendChild(head); box.appendChild(msgs); box.appendChild(chips); box.appendChild(form); box.appendChild(note);

  // ---------------------------------------------------------------------------------------------
  // Reply renderer: the assistant writes light markdown (**bold**, *italic*, - lists, 1. lists, [links](/menu)).
  // This turns it into real formatting. SAFE BY DESIGN: it only ever creates <p> <ul> <ol> <li> <strong> <em>
  // <span> <a> <br> and text nodes (never innerHTML), and links are limited to a short allow-list.
  // Raw "*" / "**" markers are never left on screen, even when the AI writes them badly.
  // ---------------------------------------------------------------------------------------------
  var ROUTES = '(?:menu|track|profile|reviews|contact|login|signup|privacy)';
  function safeHref(u) {
    u = String(u || '').trim();
    if (new RegExp('^/' + ROUTES + '(?:[?#][\\w=&%.-]*)?$', 'i').test(u)) return { href: u, ext: false };
    if (/^mailto:youyouscookies@gmail\.com$/i.test(u)) return { href: u, ext: true };
    if (/^https:\/\/(?:wa\.me\/212789233029|(?:www\.)?instagram\.com\/youyou_s_cookies\/?|(?:www\.)?tiktok\.com\/@youyous\.cookies\/?|(?:www\.)?youyouscookies\.vercel\.app(?:\/[\w\-.\/?=&%#]*)?)$/i.test(u)) return { href: u, ext: true };
    return null;
  }
  function mkLink(h, label) {
    var a = el('a', { href: h.href, class: 'yy-link' }, label);
    if (h.ext) { a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener noreferrer'); }
    return a;
  }

  // inline markdown -> tree. Anything unmatched is dropped, never shown as stars.
  function inl(str) {
    var out = [], buf = '', i = 0, n = str.length, c, m;
    function flush() { if (buf) { out.push({ t: 'x', v: buf }); buf = ''; } }
    while (i < n) {
      c = str.charAt(i);
      if (c === '\\' && /[*_`\\\[\]()]/.test(str.charAt(i + 1))) { buf += str.charAt(i + 1); i += 2; continue; }
      if (c === '`') { var k = str.indexOf('`', i + 1); if (k > i) { buf += str.slice(i + 1, k); i = k + 1; } else { i++; } continue; }
      if (c === '[') {
        m = /^\[([^\]\n]+)\]\(([^)\s]+)\)/.exec(str.slice(i));
        if (m) { flush(); out.push({ t: 'a', h: m[2], c: inl(m[1]) }); i += m[0].length; continue; }
      }
      if (c === '*' || c === '_') {
        var run = 1; while (str.charAt(i + run) === c) run++;
        if (c === '_' && run < 2) { buf += c; i++; continue; }              // a single _ is text (@youyou_s_cookies)
        var take = Math.min(run, 3), start = i + run, after = str.charAt(start), before = i ? str.charAt(i - 1) : ' ';
        var okOpen = take >= 2 ? true : (!/\s/.test(after) && after !== '' && !/[A-Za-z0-9\u00C0-\uFFFF]/.test(before));
        var cl = -1, clLen = 0, j, r2;
        if (okOpen) {
          // pass 1: a proper closing run ("**" for bold, "*" for italic)
          for (j = start; j < n; ) {
            if (str.charAt(j) !== c) { j++; continue; }
            r2 = 1; while (str.charAt(j + r2) === c) r2++;
            if (take >= 2 ? r2 >= 2 : (r2 === 1 && !/\s/.test(str.charAt(j - 1)))) { cl = j; clLen = r2; break; }
            j += r2;
          }
          // pass 2 (only for bold): the AI forgot one star, e.g. "**our cookies*"
          if (cl < 0 && take >= 2) {
            for (j = start; j < n; ) {
              if (str.charAt(j) !== c) { j++; continue; }
              r2 = 1; while (str.charAt(j + r2) === c) r2++;
              if (r2 === 1 && j > start && !/\s/.test(str.charAt(j - 1)) && !/[A-Za-z0-9\u00C0-\uFFFF]/.test(str.charAt(j + 1))) { cl = j; clLen = 1; }
              j += r2;
            }
          }
        }
        if (cl > start) {
          flush();
          var inner = str.slice(start, cl).replace(/^\s+|\s+$/g, '');
          out.push({ t: take >= 3 ? 'sb' : take === 2 ? 'b' : 'i', c: inl(inner) });
          i = cl + clLen; continue;
        }
        // no usable pair: keep a real multiplication sign like "5*3" or "2 * 3", drop every other marker
        if (run === 1 && /[\d\s]/.test(before) && /[\d\s]/.test(after)) buf += c;
        i += run; continue;
      }
      buf += c; i++;
    }
    flush();
    return out;
  }

  // plain text -> text + friendly bits: prices as little chips, phone / email / @handles / pages as links
  var AUTO = new RegExp(
    '(\\d+(?:[.,]\\d+)?\\s?(?:DH|MAD|dhs?)(?![A-Za-z]))' +                      // 1  price
    '|(\\+?212[\\s.-]?789[\\s.-]?233[\\s.-]?029)' +                              // 2  WhatsApp number
    '|(youyouscookies@gmail\\.com)' +                                            // 3  email
    '|(@youyou_s_cookies)|(@youyous\\.cookies)' +                                // 4  instagram, 5 tiktok
    '|((?:https?:\\/\\/)?(?:www\\.)?youyouscookies\\.vercel\\.app[\\w\\-.\\/?=&%#]*)' + // 6  website
    '|((?:^|[\\s(])\\/' + ROUTES + '(?![\\w-]))', 'gi');                         // 7  /menu, /track ...
  function auto(parent, text) {
    var last = 0, m;
    AUTO.lastIndex = 0;
    while ((m = AUTO.exec(text))) {
      if (m.index > last) parent.appendChild(document.createTextNode(text.slice(last, m.index)));
      var v = m[0], node;
      if (m[1]) node = el('span', { class: 'yy-price' }, v);
      else if (m[2]) node = mkLink({ href: 'https://wa.me/212789233029', ext: true }, v);
      else if (m[3]) node = mkLink({ href: 'mailto:youyouscookies@gmail.com', ext: true }, v);
      else if (m[4]) node = mkLink({ href: 'https://www.instagram.com/youyou_s_cookies', ext: true }, v);
      else if (m[5]) node = mkLink({ href: 'https://www.tiktok.com/@youyous.cookies', ext: true }, v);
      else if (m[6]) node = mkLink({ href: 'https://www.youyouscookies.vercel.app', ext: true }, v.replace(/[.,;:!?)]+$/, ''));
      else { var lead = /^[\s(]/.test(v) ? v.charAt(0) : ''; if (lead) parent.appendChild(document.createTextNode(lead)); node = mkLink({ href: v.slice(lead.length), ext: false }, v.slice(lead.length)); }
      parent.appendChild(node);
      last = m.index + v.length;
      if (m[6]) { var cut = v.length - v.replace(/[.,;:!?)]+$/, '').length; if (cut) { last -= cut; AUTO.lastIndex = last; } }
    }
    if (last < text.length) parent.appendChild(document.createTextNode(text.slice(last)));
  }

  function put(parent, nodes, inLink) {
    nodes.forEach(function (nd) {
      if (nd.t === 'x') { if (inLink) parent.appendChild(document.createTextNode(nd.v)); else auto(parent, nd.v); return; }
      if (nd.t === 'a') {
        var h = safeHref(nd.h), host = h ? mkLink(h, '') : el('span');   // unsafe or unknown link: show the words only
        put(host, nd.c, !!h); parent.appendChild(host); return;
      }
      var e = el('strong');
      if (nd.t === 'i') e = el('em');
      if (nd.t === 'sb') { var em = el('em'); e.appendChild(em); put(em, nd.c, inLink); }
      else put(e, nd.c, inLink);
      parent.appendChild(e);
    });
  }

  // block level: paragraphs, "- " bullets, "1." numbers, "#" headings
  function renderReply(node, text) {
    var lines = String(text || '').replace(/\r/g, '').split('\n'), list = null, para = null;
    lines.forEach(function (raw) {
      var line = raw.replace(/\s+$/, ''), m;
      if (!line.trim()) { para = null; list = null; return; }
      if (/^\s*([-*_])(?:\s*\1){2,}\s*$/.test(line)) { para = null; list = null; return; }               // --- rules
      if ((m = /^\s*#{1,6}\s+(.*)$/.exec(line))) { var h = el('p', { class: 'yy-h' }); put(h, inl(m[1])); node.appendChild(h); para = null; list = null; return; }
      if ((m = /^\s*[-*\u2022\u2013\u2014\u25AA]\s+(.*)$/.exec(line))) {
        if (!list || list.tagName !== 'UL') { list = el('ul'); node.appendChild(list); }
        para = null; var li = el('li'); put(li, inl(m[1])); list.appendChild(li); return;
      }
      if ((m = /^\s*(\d{1,2})[.)]\s+(.*)$/.exec(line))) {
        if (!list || list.tagName !== 'OL') { list = el('ol'); if (+m[1] > 1) list.setAttribute('start', m[1]); node.appendChild(list); }
        para = null; var oi = el('li'); put(oi, inl(m[2])); list.appendChild(oi); return;
      }
      list = null;
      if (!para) { para = el('p'); node.appendChild(para); } else para.appendChild(el('br'));
      put(para, inl(line.trim()));
    });
  }

  // one chat row: bot messages get the little cookie avatar
  function add(role, text, cls) {
    var row = el('div', { class: 'yy-row ' + (role === 'user' ? 'me' : 'bot') });
    if (role !== 'user') { var mini = el('span', { class: 'yy-mini' }); mini.innerHTML = COOKIE; row.appendChild(mini); }
    var m = el('div', { class: 'yy-b' + (cls ? ' ' + cls : '') });
    if (text) { if (role === 'user') m.textContent = text; else renderReply(m, text); } // never treated as HTML
    row.appendChild(m); msgs.appendChild(row); msgs.scrollTop = msgs.scrollHeight; return m;
  }
  function addTyping() {
    var m = add('assistant', '', 'yy-typing'); m.setAttribute('aria-label', '…');
    for (var i = 0; i < 3; i++) m.appendChild(el('i'));
    return m;
  }
  function render() {
    msgs.textContent = '';
    add('assistant', t.hi);
    history.forEach(function (h) { add(h.role, h.content); });
    chips.style.display = history.length ? 'none' : 'flex';
  }
  t.chips.forEach(function (c) {
    var b = el('button', { type: 'button' }, c);
    b.addEventListener('click', function () { ask(c); });
    chips.appendChild(b);
  });

  function ask(text) {
    text = (text || '').trim().slice(0, 500);
    if (!text || busy) return;
    busy = true; send.disabled = true; chips.style.display = 'none';
    history.push({ role: 'user', content: text }); add('user', text); input.value = '';
    var wait = addTyping();
    fetch('/api/youyou', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: history.slice(-10) })
    }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (x) {
        if (x.j && x.j.debug && window.console) console.warn('Youyou debug:', x.j.debug); // only present while YOUYOU_DEBUG=1
        if (!x.ok || !x.j.reply) throw new Error((x.j && x.j.error) || 'fail');
        wait.className = 'yy-b'; wait.textContent = ''; renderReply(wait, x.j.reply);
        history.push({ role: 'assistant', content: x.j.reply }); save();
      })
      .catch(function () {
        wait.className = 'yy-b'; wait.textContent = t.err;
        history.pop(); // drop the unanswered question so the next turn stays valid
      })
      .then(function () { busy = false; send.disabled = false; msgs.scrollTop = msgs.scrollHeight; input.focus(); });
  }

  form.addEventListener('submit', function (e) { e.preventDefault(); ask(input.value); });
  var teaseTimer = null;
  function hideTease() { tease.classList.remove('show'); clearTimeout(teaseTimer); }
  function toggle(open) {
    box.classList.toggle('open', open);
    btn.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) { hideTease(); dot.classList.add('gone'); markSeen(); input.focus(); msgs.scrollTop = msgs.scrollHeight; }
  }
  btn.addEventListener('click', function () { toggle(!box.classList.contains('open')); });
  close.addEventListener('click', function () { toggle(false); });
  tease.addEventListener('click', function () { toggle(true); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && box.classList.contains('open')) toggle(false); });

  // the cookie's eyes follow the mouse (desktop only, skipped for reduced motion)
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduce) {
    var looks = btn.querySelectorAll('.yy-look'), raf = 0, mx = 0, my = 0;
    document.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      mx = e.clientX; my = e.clientY;
      if (raf) return;
      raf = requestAnimationFrame(function () {
        raf = 0;
        var r = btn.getBoundingClientRect(), dx = mx - (r.left + r.width / 2), dy = my - (r.top + r.height / 2);
        var d = Math.sqrt(dx * dx + dy * dy) || 1, k = Math.min(2, d / 80);
        for (var i = 0; i < looks.length; i++) looks[i].setAttribute('transform', 'translate(' + (dx / d * k).toFixed(2) + ' ' + (dy / d * k).toFixed(2) + ')');
      });
    }, { passive: true });
  }

  function mount() {
    document.body.appendChild(tease); document.body.appendChild(btn); document.body.appendChild(box); render();
    // say hello once per visit, after a short moment, if the chat was never opened
    if (!seen()) {
      setTimeout(function () {
        if (box.classList.contains('open') || seen()) return;
        tease.classList.add('show');
        teaseTimer = setTimeout(hideTease, 9000);
      }, 5000);
    }
  }
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
})();
