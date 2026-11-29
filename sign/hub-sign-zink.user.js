// ==UserScript==
// @name         Hub Sign from Zink
// @namespace    https://jordonaylward-ship-it.github.io/broker-hub/
// @version      1.0.0
// @description  One button on a Zink application. The documents you just generated go straight into the Sign tab in your Hub.
// @match        https://app.zink.com.au/*
// @match        https://jordonaylward-ship-it.github.io/broker-hub/*
// @grant        GM_xmlhttpRequest
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_deleteValue
// @grant        GM_addValueChangeListener
// @grant        GM_openInTab
// @grant        unsafeWindow
// @connect      zink2-prod-data.s3.amazonaws.com
// @updateURL    https://jordonaylward-ship-it.github.io/broker-hub/sign/hub-sign-zink.user.js
// @downloadURL  https://jordonaylward-ship-it.github.io/broker-hub/sign/hub-sign-zink.user.js
// @run-at       document-idle
// @noframes
// ==/UserScript==

/* Hub Sign from Zink, 1.0.0, 30 Nov 2026.

   On Zink: a Hub Sign button on any application page. It lists the documents Zink generated for that application,
   ticks the newest batch, and on Send downloads them and hands them to the Hub, with the client's name, mobile,
   email and whether the loan is consumer or commercial.
   On the Hub: takes them, opens the Sign tab and drops them in the way a drag from the desktop lands. The Sign tab
   places the boxes. Then the name, mobile and email go in, and the tick on the Privacy Consent is set to match.

   Zink is only ever read: the list of documents on the application and the application itself, the same two calls
   Zink's own Documents page makes. Nothing here generates a document, sends a DocuSign or changes anything in Zink.
   Nothing is sent to anyone: he checks the envelope in the Hub and presses Send himself.
   The documents travel through Tampermonkey's own storage on this computer and are wiped once the Hub has them,
   or after 10 minutes if no Hub takes them. */
(function () {
  'use strict';
  var HUB = 'https://jordonaylward-ship-it.github.io/broker-hub/';
  var INBOX = 'hubsign_inbox', ACK = 'hubsign_ack', CLAIM = 'hubsign_claim';
  var FRESH = 10 * 60000, BATCH = 15 * 60000;

  // ---------- shared
  function css(text) { var s = document.createElement('style'); s.textContent = text; (document.head || document.documentElement).appendChild(s); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function b64(buf) {
    var u = new Uint8Array(buf), s = '';
    for (var i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function unb64(t) { var s = atob(t), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  function wait(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  function until(fn, ms, why) {
    var end = Date.now() + ms;
    return new Promise(function (ok, no) {
      (function look() {
        var v; try { v = fn(); } catch (e) { v = null; }
        if (v) return ok(v);
        if (Date.now() > end) return no(new Error(why));
        setTimeout(look, 150);
      })();
    });
  }
  var BASE_CSS =
    '.hsz-toast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:2147483647;background:#16161d;color:#f2f2f7;' +
    'border:1px solid #2a2a35;border-radius:14px;padding:12px 18px;font:600 14px -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;' +
    'box-shadow:0 10px 30px rgba(0,0,0,.35);max-width:86vw}';
  function toast(t, ms) {
    var o = document.querySelector('.hsz-toast'); if (o) o.remove();
    var d = el('div', 'hsz-toast', t); document.body.appendChild(d);
    setTimeout(function () { d.remove(); }, ms || 4500);
  }

  // ---------- on Zink
  function zink() {
    css(BASE_CSS +
      '.hsz-btn{position:fixed;right:22px;bottom:22px;z-index:2147483646;background:#0b0b0f;color:#fff;border:0;border-radius:999px;' +
      'padding:12px 18px;font:700 14px -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;cursor:pointer;' +
      'box-shadow:0 8px 24px rgba(0,0,0,.28);display:flex;align-items:center;gap:8px}' +
      '.hsz-btn:hover{background:#1e1e27}.hsz-btn i{width:9px;height:16px;border:2.4px solid #3b82f6;border-right:0;border-radius:4px 0 0 4px;display:inline-block}' +
      '.hsz-wrap{position:fixed;inset:0;z-index:2147483646;background:rgba(0,0,0,.35);display:flex;align-items:flex-end;justify-content:flex-end}' +
      '.hsz-card{margin:0 22px 80px 0;width:380px;max-width:92vw;background:#0b0b0f;color:#f2f2f7;border:1px solid #2a2a35;border-radius:20px;' +
      'padding:18px;font:15px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;box-shadow:0 18px 50px rgba(0,0,0,.45)}' +
      '.hsz-card h3{margin:0 0 4px;font-size:18px;font-weight:700}.hsz-mut{color:#9a9aa6;font-size:13px}' +
      '.hsz-row{display:flex;align-items:center;gap:12px;padding:10px 0;border-top:1px solid #2a2a35;cursor:pointer}' +
      '.hsz-row input{width:18px;height:18px;accent-color:#3b82f6;flex:none}.hsz-row b{font-weight:600;display:block}' +
      '.hsz-chip{display:inline-block;border:1px solid #2a2a35;border-radius:999px;padding:3px 10px;font-size:12px;color:#c7c7d1;margin:8px 6px 6px 0}' +
      '.hsz-go{display:block;width:100%;margin-top:14px;background:#3b82f6;color:#fff;border:0;border-radius:12px;padding:13px;font:700 15px inherit;cursor:pointer}' +
      '.hsz-go[disabled]{opacity:.5;cursor:default}.hsz-x{background:transparent;color:#9a9aa6;margin-top:6px}' +
      '.hsz-warn{color:#ffb340;font-size:13px;margin-top:6px}');
    var btn = null, wrap = null, busy = false;
    function appId() { var m = /^\/application\/(\d+)(\/|$)/.exec(location.pathname); return m ? m[1] : ''; }
    setInterval(function () {
      var id = appId();
      if (id && !btn) {
        btn = el('button', 'hsz-btn'); btn.type = 'button'; btn.appendChild(el('i')); btn.appendChild(document.createTextNode('Hub Sign'));
        btn.addEventListener('click', function () { if (!busy) open(appId()); });
        document.body.appendChild(btn);
      }
      if (!id && btn) { btn.remove(); btn = null; close(); }
    }, 700);

    function xsrf() { var m = /(?:^|;\s*)XSRF-TOKEN=([^;]*)/.exec(document.cookie); try { return m ? decodeURIComponent(m[1]) : ''; } catch (e) { return m ? m[1] : ''; } }
    function api(method, path, body) {
      var h = { 'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-XSRF-TOKEN': xsrf() };
      if (body) h['Content-Type'] = 'application/json';
      return fetch(path, { method: method, credentials: 'include', headers: h, body: body ? JSON.stringify(body) : undefined })
        .then(function (r) { if (!r.ok) throw new Error('Zink answered ' + r.status); return r.json(); });
    }
    function generated(list) {
      return (Array.isArray(list) ? list : []).filter(function (d) {
        return d && d.doc_template_id && !d.from_docusign_env_id && !d.deleted_at && !d.user_uploaded && d.url && /\.pdf$/i.test(d.file_name || '');
      }).sort(function (a, b) { return (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0); });
    }
    // the newest batch: everything generated within 15 minutes of the newest one, one of each kind of form
    function newest(gen) {
      if (!gen.length) return {};
      var t0 = Date.parse(gen[0].created_at) || 0, kinds = {}, on = {};
      gen.forEach(function (d) {
        if (t0 - (Date.parse(d.created_at) || 0) <= BATCH && !kinds[d.document_type]) { kinds[d.document_type] = 1; on[d.id] = 1; }
      });
      return on;
    }
    function signerOf(app) {
      var aps = (app && app.applicants) || [];
      var ap = aps.filter(function (a) { return /primary/i.test(a.type || ''); })[0] || aps[0] || {};
      var c = ap.contact || {}, n = c.name || {};
      var mob = (c.phones || []).filter(function (p) { return /mobile/i.test(p.type || ''); })[0];
      var em = (c.emails || []).filter(function (e) { return e && e.email; })[0];
      return { name: [n.firstname, n.lastname].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim(),
        mobile: mob ? String(mob.phone_number || '').trim() : '', email: em ? String(em.email).trim() : '', joint: aps.length > 1 };
    }
    function when(iso) {
      var d = new Date(iso); if (isNaN(d)) return '';
      var today = new Date().toDateString() === d.toDateString();
      var t = d.toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' }).replace(/\s/g, ' ').toLowerCase();
      return (today ? 'Today ' : d.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' }) + ' ') + t;
    }
    function close() { if (wrap) { wrap.remove(); wrap = null; } }
    function card() {
      close(); wrap = el('div', 'hsz-wrap'); var c = el('div', 'hsz-card'); wrap.appendChild(c);
      wrap.addEventListener('click', function (e) { if (e.target === wrap && !busy) close(); });
      document.body.appendChild(wrap); return c;
    }
    function open(id) {
      busy = true; var c = card(); c.appendChild(el('h3', '', 'Hub Sign')); c.appendChild(el('div', 'hsz-mut', 'Reading this application'));
      Promise.all([api('POST', '/api/v1/application/' + id + '/documents_uploaded', { application_id: id, showDeleted: true }), api('GET', '/api/v1/application/' + id)])
        .then(function (r) { busy = false; pick(id, generated(r[0]), r[1] || {}); })
        .catch(function (e) { busy = false; var c2 = card(); c2.appendChild(el('h3', '', 'Hub Sign')); c2.appendChild(el('div', 'hsz-warn', e.message || 'Zink did not answer'));
          var x = el('button', 'hsz-go hsz-x', 'Close'); x.addEventListener('click', close); c2.appendChild(x); });
    }
    function pick(id, gen, app) {
      var c = card(), s = signerOf(app), kind = app.loan && app.loan.is_commercial ? 'commercial' : 'consumer';
      c.appendChild(el('h3', '', 'Hub Sign'));
      c.appendChild(el('div', 'hsz-mut', s.name || 'No client name in Zink'));
      c.appendChild(el('span', 'hsz-chip', kind === 'commercial' ? 'Commercial' : 'Consumer'));
      if (s.mobile) c.appendChild(el('span', 'hsz-chip', 'Mobile on file'));
      if (s.email) c.appendChild(el('span', 'hsz-chip', 'Email on file'));
      if (s.joint) c.appendChild(el('div', 'hsz-warn', 'Joint loan. Only the first applicant signs here for now'));
      if (!gen.length) {
        c.appendChild(el('div', 'hsz-warn', 'No generated documents yet. Generate them in Zink first'));
        var x0 = el('button', 'hsz-go hsz-x', 'Close'); x0.addEventListener('click', close); c.appendChild(x0); return;
      }
      var on = newest(gen), boxes = [];
      gen.forEach(function (d) {
        var row = el('label', 'hsz-row'), cb = el('input'); cb.type = 'checkbox'; cb.checked = !!on[d.id]; cb.setAttribute('data-id', d.id);
        var t = el('div'); t.appendChild(el('b', '', d.document_type || 'Document')); t.appendChild(el('span', 'hsz-mut', when(d.created_at)));
        row.appendChild(cb); row.appendChild(t); c.appendChild(row); boxes.push({ cb: cb, d: d });
      });
      var go = el('button', 'hsz-go', 'Send to Hub'); c.appendChild(go);
      var x = el('button', 'hsz-go hsz-x', 'Cancel'); x.addEventListener('click', close); c.appendChild(x);
      function count() { var n = boxes.filter(function (b) { return b.cb.checked; }).length; go.disabled = !n; go.textContent = n ? 'Send ' + n + ' to Hub' : 'Pick a document'; }
      boxes.forEach(function (b) { b.cb.addEventListener('change', count); }); count();
      go.addEventListener('click', function () {
        var chosen = boxes.filter(function (b) { return b.cb.checked; }).map(function (b) { return b.d; });
        busy = true; go.disabled = true; go.textContent = 'Getting the documents';
        send(id, chosen, s, kind).then(function (where) { busy = false; close(); toast(where); })
          .catch(function (e) { busy = false; go.disabled = false; go.textContent = 'Try again'; toast(e.message || 'That did not work'); });
      });
    }
    function grab(url) {
      return new Promise(function (ok, no) {
        GM_xmlhttpRequest({ method: 'GET', url: url, responseType: 'arraybuffer', timeout: 60000,
          onload: function (r) { if (r.status >= 200 && r.status < 300 && r.response) ok(r.response); else no(new Error('A document would not download')); },
          onerror: function () { no(new Error('A document would not download')); },
          ontimeout: function () { no(new Error('A document took too long to download')); } });
      });
    }
    function fileName(id, d, name) {
      var w = function (s) { return String(s || '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, ''); };
      return id + '_' + (w(d.document_type) || 'Document') + '_-_' + d.id + '_-_' + (w(name) || 'Client') + '.pdf';
    }
    function send(id, docs, s, kind) {
      return docs.reduce(function (p, d) {
        return p.then(function (out) {
          return grab(d.url).then(function (buf) {
            var head = String.fromCharCode.apply(null, new Uint8Array(buf, 0, Math.min(5, buf.byteLength)));
            if (head !== '%PDF-') throw new Error('Zink gave back something that is not a PDF');
            out.push({ name: fileName(id, d, s.name), b64: b64(buf) }); return out;
          });
        });
      }, Promise.resolve([])).then(function (files) {
        var tag = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
        GM_setValue(INBOX, { id: tag, at: Date.now(), app: id, kind: kind, signer: { name: s.name, mobile: s.mobile, email: s.email }, docs: files });
        return new Promise(function (ok) {
          var done = false;
          GM_addValueChangeListener(ACK, function (k, o, v) { if (v === tag && !done) { done = true; ok('In your Hub, in Sign'); } });
          setTimeout(function () {
            if (done) return; done = true;
            GM_openInTab(HUB + '#sign', { active: true, insert: true, setParent: true });
            ok('Opening your Hub');
          }, 2500);
        });
      });
    }
  }

  // ---------- on the Hub
  function hub() {
    css(BASE_CSS);
    var me = Math.random().toString(36).slice(2), busy = false;
    GM_addValueChangeListener(INBOX, function (k, o, v) { if (v && v.id) take(v); });
    take(GM_getValue(INBOX, null));

    function take(p) {
      if (!p || !p.id || busy) return;
      if (Date.now() - (p.at || 0) > FRESH) { GM_deleteValue(INBOX); return; }
      // more than one Hub tab open: the first to claim it takes it
      GM_setValue(CLAIM, p.id + ':' + me);
      setTimeout(function () {
        if (GM_getValue(CLAIM, '') !== p.id + ':' + me || busy) return;
        busy = true; GM_setValue(ACK, p.id); GM_deleteValue(INBOX);
        run(p).catch(function (e) { toast(e.message || 'That did not work'); }).then(function () { busy = false; });
      }, 250);
    }
    function pageWin(fr) {   // the Sign tab's own window, for its state
      try { var uw = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window; var f = uw.document.getElementById('frame-sign'); return (f && f.contentWindow) || fr.contentWindow; }
      catch (e) { return fr.contentWindow; }
    }
    function set(fd, fw, sel, v) {
      var e = fd.querySelector(sel); if (!e || !v) return;
      e.value = v; e.dispatchEvent(new fw.Event('input', { bubbles: true })); e.dispatchEvent(new fw.Event('change', { bubbles: true }));
    }
    function run(p) {
      var fr, fd, fw, pw, n = p.docs.length;
      return until(function () { return document.querySelector('.nav-tab[data-tool="sign"]'); }, 30000, 'The Hub did not load')
        .then(function (nav) {
          nav.click();
          // the frame's document is looked up afresh every time: it starts blank, then the Sign tab replaces it
          return until(function () {
            var f = document.getElementById('frame-sign'), d = f && f.contentDocument;
            if (!d || !d.body) return null;
            var card = d.getElementById('pv');
            if (card && !card.hidden && d.querySelector('meta[name=hub-private]')) return 'stub';
            return d.querySelector('#list .card, #list .env, #noConn:not(.hide)') ? 'ready' : null;
          }, 60000, 'The Sign tab is not ready');
        })
        .then(function (state) {
          if (state === 'stub') throw new Error('Load your private file on this device first');
          fr = document.getElementById('frame-sign'); fd = fr.contentDocument; fw = fr.contentWindow; pw = pageWin(fr);
          // an envelope left half made goes, so one client's papers never ride with another's
          var N = pw.N;
          if (N && N.docs && N.docs.length) {
            N.docs = []; if (typeof pw.drawDocs === 'function') pw.drawDocs();
            ['#nName', '#nMobile', '#nEmail'].forEach(function (q) { var e = fd.querySelector(q); if (e) e.value = ''; });
          }
          var dt = new fw.DataTransfer();
          p.docs.forEach(function (d) { dt.items.add(new fw.File([unb64(d.b64)], d.name, { type: 'application/pdf' })); });
          ['dragenter', 'dragover', 'drop'].forEach(function (t) { fd.dispatchEvent(new fw.DragEvent(t, { bubbles: true, cancelable: true, dataTransfer: dt })); });
          return until(function () {
            var N = pw.N; return N && N.docs && N.docs.length >= n && !N.busy && fd.querySelectorAll('.pg').length >= n;
          }, 90000, 'The documents did not open');
        })
        .then(function () {
          set(fd, fw, '#nName', p.signer && p.signer.name);
          set(fd, fw, '#nMobile', p.signer && p.signer.mobile);
          set(fd, fw, '#nEmail', p.signer && p.signer.email);
          var want = p.kind === 'commercial' ? 'Commercial' : 'Consumer';
          if (!fd.querySelector('.kind')) return;
          var tries = 0;
          return until(function () {
            var chip = fd.querySelector('.kind'), N = pw.N;
            if (!chip) return true;
            if (chip.textContent.trim() === want) return true;
            if (N && !N.busy && tries < 4) { tries++; chip.click(); }
            return false;
          }, 30000, 'Set the Consumer or Commercial tick by hand');
        })
        .then(function () { try { window.focus(); } catch (e) {} });
    }
  }

  // last, once everything above is set up
  if (location.hostname === 'app.zink.com.au') zink();
  else if (location.href.indexOf(HUB) === 0) hub();
})();
