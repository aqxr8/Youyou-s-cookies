/* Youyou - AI chat widget for Youyou's Cookies. Talks to /api/youyou. No dependencies. */
(function () {
  'use strict';
  if (window.__youyouChat) return; window.__youyouChat = true;

  var KEY = 'youyou_chat_v1', history = [], busy = false;
  var T = {
    en: { title: 'Youyou', sub: 'Ask me about our cookies', ph: 'Type your question…', send: 'Send',
      hi: "Hi! I'm Youyou 🍪 Ask me anything about our cookies, delivery or how to order.",
      err: "Sorry, I can't answer right now. Please message us on WhatsApp: +212 789 233 029.",
      chips: ['What flavors do you have?', 'How does delivery work?', 'How do I order?'] },
    fr: { title: 'Youyou', sub: 'Posez-moi vos questions', ph: 'Votre question…', send: 'Envoyer',
      hi: "Salut ! Je suis Youyou 🍪 Posez-moi vos questions sur nos cookies, la livraison ou la commande.",
      err: "Désolé, je ne peux pas répondre maintenant. Écrivez-nous sur WhatsApp : +212 789 233 029.",
      chips: ['Quelles saveurs ?', 'Comment marche la livraison ?', 'Comment commander ?'] },
    ar: { title: 'يويو', sub: 'اسألني عن الكوكيز', ph: 'اكتب سؤالك…', send: 'إرسال',
      hi: 'مرحبا! أنا يويو 🍪 اسألني عن الكوكيز أو التوصيل أو طريقة الطلب.',
      err: 'عذراً، لا أستطيع الرد الآن. راسلونا على واتساب: 212789233029+',
      chips: ['ما هي النكهات؟', 'كيف يعمل التوصيل؟', 'كيف أطلب؟'] }
  };
  var lang = (document.documentElement.lang || 'en').slice(0, 2).toLowerCase();
  var t = T[lang] || T.en;
  var rtl = lang === 'ar' || document.documentElement.dir === 'rtl';

  function el(tag, attrs, text) {
    var e = document.createElement(tag);
    for (var k in (attrs || {})) e.setAttribute(k, attrs[k]);
    if (text) e.textContent = text;
    return e;
  }
  try { history = JSON.parse(sessionStorage.getItem(KEY) || '[]').slice(-10); } catch (e) { history = []; }
  function save() { try { sessionStorage.setItem(KEY, JSON.stringify(history.slice(-10))); } catch (e) {} }

  var btn = el('button', { id: 'yy-chat-btn', type: 'button', 'aria-label': t.title }, '🍪');
  var box = el('div', { id: 'yy-chat', role: 'dialog', 'aria-label': t.title });
  if (rtl) box.setAttribute('dir', 'rtl');
  var head = el('header'), name = el('b', {}, t.title), sub = el('small', {}, t.sub);
  name.appendChild(sub);
  var close = el('button', { type: 'button', 'aria-label': 'Close' }, '×');
  head.appendChild(name); head.appendChild(close);
  var msgs = el('div', { id: 'yy-msgs', 'aria-live': 'polite' });
  var chips = el('div', { id: 'yy-chips' });
  var form = el('form', { id: 'yy-form' });
  var input = el('input', { id: 'yy-input', type: 'text', maxlength: '500', placeholder: t.ph, autocomplete: 'off' });
  var send = el('button', { id: 'yy-send', type: 'submit' }, t.send);
  form.appendChild(input); form.appendChild(send);
  box.appendChild(head); box.appendChild(msgs); box.appendChild(chips); box.appendChild(form);

  function add(role, text, cls) {
    var m = el('div', { class: 'yy-m ' + (role === 'user' ? 'yy-me' : 'yy-bot') + (cls ? ' ' + cls : '') });
    m.textContent = text; // textContent only: replies are never treated as HTML
    msgs.appendChild(m); msgs.scrollTop = msgs.scrollHeight; return m;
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
    var wait = add('assistant', '…', 'yy-typing');
    fetch('/api/youyou', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: history.slice(-10) })
    }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (x) {
        if (!x.ok || !x.j.reply) throw new Error((x.j && x.j.error) || 'fail');
        wait.className = 'yy-m yy-bot'; wait.textContent = x.j.reply;
        history.push({ role: 'assistant', content: x.j.reply }); save();
      })
      .catch(function () {
        wait.className = 'yy-m yy-bot'; wait.textContent = t.err;
        history.pop(); // drop the unanswered question so the next turn stays valid
      })
      .then(function () { busy = false; send.disabled = false; msgs.scrollTop = msgs.scrollHeight; input.focus(); });
  }

  form.addEventListener('submit', function (e) { e.preventDefault(); ask(input.value); });
  function toggle(open) {
    box.classList.toggle('open', open);
    if (open) { input.focus(); msgs.scrollTop = msgs.scrollHeight; }
  }
  btn.addEventListener('click', function () { toggle(!box.classList.contains('open')); });
  close.addEventListener('click', function () { toggle(false); });

  function mount() { document.body.appendChild(btn); document.body.appendChild(box); render(); }
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
})();
