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

  // one chat row: bot messages get the little cookie avatar
  function add(role, text, cls) {
    var row = el('div', { class: 'yy-row ' + (role === 'user' ? 'me' : 'bot') });
    if (role !== 'user') { var mini = el('span', { class: 'yy-mini' }); mini.innerHTML = COOKIE; row.appendChild(mini); }
    var m = el('div', { class: 'yy-b' + (cls ? ' ' + cls : '') });
    if (text) m.textContent = text; // textContent only: replies are never treated as HTML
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
        wait.className = 'yy-b'; wait.textContent = x.j.reply;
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
