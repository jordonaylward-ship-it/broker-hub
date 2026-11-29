/* Hub Sign seal, v1, 29 Nov 2026.
   Puts the signatures, the stamps and the envelope ID onto the original PDFs, and makes the signing certificate.
   The same file runs in the client signing page, in the Hub Sign tab and in node. Keep the copies identical.
   Browser: load pdf-lib first, it sets window.PDFLib. Node: require('./seal.js'). */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make((function () {
    try { return require('pdf-lib'); } catch (e) { return require(require('path').join(__dirname, '..', 'vendor', 'pdf-lib.min.js')); }
  })());
  else root.HubSeal = make(root.PDFLib);
})(typeof self !== 'undefined' ? self : this, function (PDFLib) {
  'use strict';
  var PDFDocument = PDFLib.PDFDocument, StandardFonts = PDFLib.StandardFonts, rgb = PDFLib.rgb, degrees = PDFLib.degrees;
  var TZ = 'Australia/Brisbane', TZNAME = 'AEST';
  var INK = rgb(0.09, 0.27, 0.66), GREY = rgb(0.4, 0.43, 0.48), DARK = rgb(0.09, 0.1, 0.12);
  var RULE = rgb(0.86, 0.88, 0.91), SOFT = rgb(0.96, 0.97, 0.98), GOOD = rgb(0.07, 0.5, 0.29);
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var VERSION = 'Hub Sign 1';

  // ---------- times, all from the signing server's clock, shown in Brisbane time and UTC
  function tp(iso, tz) {
    var f = new Intl.DateTimeFormat('en-AU', { timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric',
      hour: 'numeric', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
    var p = {};
    f.formatToParts(new Date(iso)).forEach(function (x) { p[x.type] = x.value; });
    return { d: +p.day, m: +p.month, y: +p.year, h: +p.hour % 24, mi: p.minute, s: p.second };
  }
  function ampm(h) { return { h: (h % 12) || 12, a: h < 12 ? 'am' : 'pm' }; }
  function when(iso) {
    if (!iso) return '';
    var t = tp(iso, TZ), a = ampm(t.h);
    return t.d + ' ' + MON[t.m - 1] + ' ' + t.y + ', ' + a.h + ':' + t.mi + ':' + t.s + ' ' + a.a + ' ' + TZNAME;
  }
  function whenShort(iso) {
    var t = tp(iso, TZ), a = ampm(t.h);
    return t.d + ' ' + MON[t.m - 1] + ' ' + t.y + ' ' + a.h + ':' + t.mi + ' ' + a.a + ' ' + TZNAME;
  }
  function utc(iso) {
    var t = tp(iso, 'UTC');
    return (t.h < 10 ? '0' : '') + t.h + ':' + t.mi + ':' + t.s + ' UTC';
  }
  function dmy(iso) {
    var t = tp(iso, TZ);
    return (t.d < 10 ? '0' : '') + t.d + '/' + (t.m < 10 ? '0' : '') + t.m + '/' + t.y;
  }
  function device(ua) {
    if (!ua) return 'Not recorded';
    var os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' :
      /Windows/.test(ua) ? 'Windows' : /Macintosh|Mac OS X/.test(ua) ? 'Mac' : /Linux|CrOS/.test(ua) ? 'Linux' : 'another system';
    var br = /EdgA?\/|EdgiOS/.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' :
      /CriOS|Chrome\//.test(ua) ? 'Chrome' : /FxiOS|Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'A browser';
    return br + ' on ' + os;
  }
  var EVENT = {
    created: 'Envelope created', sent: 'Sent to signer', opened: 'Opened the link', code_ok: 'Access code entered',
    code_bad: 'Wrong access code entered', code_locked: 'Locked after wrong codes', code_new: 'New access code issued',
    consent: 'Agreed to sign electronically', viewed: 'Viewed the documents', signed: 'Signed', completed: 'Completed',
    voided: 'Voided by sender', stored: 'Signed copy stored'
  };

  // ---------- text the standard fonts can draw. Accents are dropped, anything else becomes a question mark
  function cleaner(font) {
    var ok = {};
    font.getCharacterSet().forEach(function (c) { ok[c] = 1; });
    return function (s) {
      s = String(s == null ? '' : s).replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
        .replace(/[–—−]/g, ' ').replace(/\s+/g, ' ').trim();
      var out = '';
      for (var i = 0; i < s.length; i++) {
        var ch = s[i];
        if (ok[ch.charCodeAt(0)]) { out += ch; continue; }
        var base = ch.normalize('NFD').replace(/[̀-ͯ]/g, '');
        out += base && ok[base.charCodeAt(0)] ? base : '?';
      }
      return out;
    };
  }
  function fit(font, text, size, maxW, min) {
    while (size > (min || 4) && font.widthOfTextAtSize(text, size) > maxW) size -= 0.25;
    return size;
  }
  function clip(font, text, size, maxW) {
    if (font.widthOfTextAtSize(text, size) <= maxW) return text;
    while (text.length > 1 && font.widthOfTextAtSize(text + '...', size) > maxW) text = text.slice(0, -1);
    return text + '...';
  }

  // ---------- page geometry. Fields are kept as fractions of the page as it shows on screen, rotation included
  function geom(page) {
    var r = ((page.getRotation().angle % 360) + 360) % 360, b = page.getCropBox();
    var side = r === 90 || r === 270;
    var W = side ? b.height : b.width, H = side ? b.width : b.height;
    function map(u, v) {
      if (r === 90) return { x: b.x + v, y: b.y + u };
      if (r === 180) return { x: b.x + b.width - u, y: b.y + v };
      if (r === 270) return { x: b.x + b.width - v, y: b.y + b.height - u };
      return { x: b.x + u, y: b.y + b.height - v };
    }
    return {
      W: W, H: H,
      image: function (img, u, v, w, h) { var p = map(u, v + h); page.drawImage(img, { x: p.x, y: p.y, width: w, height: h, rotate: degrees(r) }); },
      text: function (t, u, vb, size, font, color) { var p = map(u, vb); page.drawText(t, { x: p.x, y: p.y, size: size, font: font, color: color, rotate: degrees(r) }); },
      rect: function (u, v, w, h, o) {
        var p = map(u, v + h);
        page.drawRectangle({ x: p.x, y: p.y, width: w, height: h, rotate: degrees(r), color: o.fill, borderColor: o.border,
          borderWidth: o.border ? (o.bw || 0.6) : 0, opacity: o.opacity == null ? 1 : o.opacity, borderOpacity: 1 });
      }
    };
  }

  function contain(img, w, h) {
    var s = Math.min(w / img.width, h / img.height);
    return { w: img.width * s, h: img.height * s };
  }

  // ---------- one signed document: stamps, field values and the envelope ID on every page
  async function signDoc(bytes, docIndex, o) {
    var pdf = await PDFDocument.load(bytes, { updateMetadata: false });
    var hv = await pdf.embedFont(StandardFonts.Helvetica), hb = await pdf.embedFont(StandardFonts.HelveticaBold);
    var clean = cleaner(hv);
    var sig = o.sig ? await pdf.embedPng(o.sig) : null, ini = o.init ? await pdf.embedPng(o.init) : null;
    var signer = clean(o.env.signer.name), signedAt = o.signedAt, sid = o.env.signatureId || '';
    var pages = pdf.getPages();
    pages.forEach(function (page, pi) {
      var g = geom(page);
      var head = 'Envelope ID ' + o.env.id;
      g.text(head, 14, 11, 6.5, hv, GREY);
      o.fields.filter(function (f) { return f.doc === docIndex && f.page === pi; }).forEach(function (f) {
        var u = f.fx * g.W, v = f.fy * g.H, w = f.fw * g.W, h = f.fh * g.H, val = o.values[f.id];
        if (f.type === 'sign' && sig) {
          // the stamp, all inside the field: a bar down the left, who signed at the top, the signature, then when and the signature ID
          var room = Math.max(w, 70) - 6, lab = 'Signed by ' + signer, low = whenShort(signedAt) + '  ID ' + sid.slice(0, 8);
          var ls = fit(hb, lab, Math.min(6, h * 0.2), room, 3.6), lw = fit(hv, low, Math.min(5.6, h * 0.18), room, 3.6);
          g.rect(u, v, 1.1, h, { fill: INK });
          g.text(clip(hb, lab, ls, room), u + 4, v + ls + 0.6, ls, hb, INK);
          var d = contain(sig, w - 6, Math.max(h - ls - lw - 3.4, 4));
          g.image(sig, u + 4, v + ls + 1.7 + (h - ls - lw - 3.4 - d.h) / 2, d.w, d.h);
          g.text(clip(hv, low, lw, room), u + 4, v + h - 0.9, lw, hv, GREY);
        } else if (f.type === 'initial' && (ini || sig)) {
          var im = ini || sig, c = contain(im, w - 2, h - 5.5);
          g.rect(u, v, 0.9, h, { fill: INK });
          g.image(im, u + 3, v + (h - 5.5 - c.h) / 2, c.w, c.h);
          var tag = 'ID ' + sid.slice(0, 6);
          g.text(tag, u + 3, v + h - 0.8, fit(hv, tag, 4.6, w - 3, 3), hv, GREY);
        } else if (f.type === 'date' || f.type === 'name' || f.type === 'text') {
          var txt = clean(f.type === 'date' ? dmy(signedAt) : f.type === 'name' ? o.env.signer.name : (val || ''));
          if (!txt) return;
          var sz = fit(hv, txt, Math.min(10, h * 0.72), w - 2, 5);
          g.text(txt, u + 1, v + h / 2 + sz * 0.35, sz, hv, DARK);
        } else if (f.type === 'check' && val) {
          var s = Math.min(w, h) * 0.8, cx = u + w / 2, cy = v + h / 2;
          g.text('X', cx - hb.widthOfTextAtSize('X', s) / 2, cy + s * 0.36, s, hb, DARK);
        }
      });
    });
    pdf.setTitle((o.env.docs[docIndex] || {}).name || 'Signed document');
    pdf.setProducer(VERSION);
    pdf.setCreator(VERSION);
    pdf.setCreationDate(new Date(signedAt));
    pdf.setModificationDate(new Date(signedAt));
    pdf.setKeywords(['Envelope ID ' + o.env.id]);
    return pdf.save();
  }

  // ---------- the signing certificate, A4, as many pages as it takes
  async function certificate(o) {
    var pdf = await PDFDocument.create();
    var hv = await pdf.embedFont(StandardFonts.Helvetica), hb = await pdf.embedFont(StandardFonts.HelveticaBold);
    var mono = await pdf.embedFont(StandardFonts.Courier);
    var clean = cleaner(hv), env = o.env, ev = [];
    // the steps up to the moment it completed. Filing and emailing after that are in the server log, not here
    (o.events || []).some(function (e) { if (EVENT[e.what] && e.what !== 'stored') ev.push(e); return e.what === 'completed'; });
    var sig = o.sig ? await pdf.embedPng(o.sig) : null, ini = o.init ? await pdf.embedPng(o.init) : null;
    var W = 595.28, H = 841.89, M = 44, page, y, n = 0;
    function newPage() {
      page = pdf.addPage([W, H]); n++; y = H - M;
      page.drawText('Envelope ID ' + env.id, { x: M, y: H - 26, size: 7, font: hv, color: GREY });
      page.drawText('Page ' + n, { x: W - M - hv.widthOfTextAtSize('Page ' + n, 7), y: H - 26, size: 7, font: hv, color: GREY });
    }
    function need(h) { if (y - h < M + 24) newPage(); }
    function text(t, x, size, font, color) { page.drawText(t, { x: x, y: y, size: size, font: font || hv, color: color || DARK }); }
    function wrap(t, size, font, maxW) {
      var words = clean(t).split(' '), lines = [], cur = '';
      words.forEach(function (w) {
        var tryIt = cur ? cur + ' ' + w : w;
        if (font.widthOfTextAtSize(tryIt, size) > maxW && cur) { lines.push(cur); cur = w; } else cur = tryIt;
      });
      if (cur) lines.push(cur);
      return lines;
    }
    function heading(t) {
      need(30); y -= 6;
      text(t.toUpperCase(), M, 8, hb, INK); y -= 5;
      page.drawRectangle({ x: M, y: y, width: W - 2 * M, height: 0.6, color: RULE }); y -= 12;
    }
    function row(label, value, opts) {
      opts = opts || {};
      var font = opts.mono ? mono : hv, size = opts.mono ? 7.4 : 8.6, x2 = M + 150, maxW = W - M - x2;
      var lines = opts.mono ? [String(value)] : wrap(value, size, font, maxW);
      need(11 * lines.length + 2);
      text(clean(label), M, 8.2, hv, GREY);
      lines.forEach(function (l, i) { page.drawText(l, { x: x2, y: y - i * 10.8, size: size, font: font, color: DARK }); });
      y -= 10.8 * lines.length + 2.6;
    }
    function find(what) { for (var i = 0; i < ev.length; i++) if (ev[i].what === what) return ev[i]; return null; }
    function last(what) { for (var i = ev.length - 1; i >= 0; i--) if (ev[i].what === what) return ev[i]; return null; }

    newPage();
    page.drawText('Signing Certificate', { x: M, y: y - 14, size: 20, font: hb, color: DARK });
    var done = last('completed') || last('signed');
    var status = env.status === 'voided' ? 'Voided' : done ? 'Completed' : 'Not completed';
    var sw = hb.widthOfTextAtSize(status, 9) + 18;
    page.drawRectangle({ x: W - M - sw, y: y - 16, width: sw, height: 17, color: status === 'Completed' ? GOOD : GREY });
    page.drawText(status, { x: W - M - sw + 9, y: y - 10.6, size: 9, font: hb, color: rgb(1, 1, 1) });
    y -= 32;
    wrap('A record of who signed, how they were checked, and the time of every step. Times are Brisbane time ' + TZNAME +
      ', with UTC beside them, from the signing server clock.', 8.6, hv, W - 2 * M).forEach(function (l) { text(l, M, 8.6, hv, GREY); y -= 11.5; });

    heading('Envelope');
    row('Envelope ID', env.id, { mono: true });
    row('Status', status);
    var pagesAll = 0; (env.docs || []).forEach(function (d) { pagesAll += d.pages || 0; });
    row('Documents', (env.docs || []).length + ' documents, ' + pagesAll + ' pages');
    row('Sent by', env.sender.name + (env.sender.email ? ', ' + env.sender.email : ''));
    var cr = find('created'), se = find('sent');
    if (cr) row('Created', when(cr.at) + '   ' + utc(cr.at));
    if (se) row('Sent', when(se.at) + '   ' + utc(se.at));
    if (done) row('Completed', when(done.at) + '   ' + utc(done.at));

    heading('Signer');
    row('Name', env.signer.name);
    if (env.signer.email) row('Email', env.signer.email);
    if (env.signer.mobile) row('Mobile', env.signer.mobile);
    var ok = find('code_ok'), sg = last('signed') || done || {};
    row('Identity check', ok ? 'Access code given to the signer separately, entered ' + when(ok.at) : 'None recorded');
    row('IP address', sg.ip || 'Not recorded');
    row('Device', device(sg.ua));
    row('Signature ID', env.signatureId || '', { mono: true });
    if (sig) {
      need(70);
      text('Signature adopted', M, 8.2, hv, GREY);
      var d = contain(sig, 150, 46);
      page.drawRectangle({ x: M + 150, y: y - 52, width: 170, height: 56, color: SOFT, borderColor: RULE, borderWidth: 0.6 });
      page.drawImage(sig, { x: M + 160, y: y - 48 + (46 - d.h) / 2, width: d.w, height: d.h });
      if (ini) {
        var di = contain(ini, 50, 30);
        page.drawRectangle({ x: M + 330, y: y - 52, width: 70, height: 56, color: SOFT, borderColor: RULE, borderWidth: 0.6 });
        page.drawImage(ini, { x: M + 340, y: y - 44 + (30 - di.h) / 2, width: di.w, height: di.h });
        page.drawText('Initials', { x: M + 330, y: y - 62, size: 6.5, font: hv, color: GREY });
      }
      page.drawText('Adopted ' + (env.sigMethod === 'typed' ? 'by typing their name' : 'by drawing on screen'), { x: M + 150, y: y - 62, size: 6.5, font: hv, color: GREY });
      y -= 70;
    }

    heading('Agreement to sign electronically');
    var cs = find('consent');
    row('Agreed', cs ? when(cs.at) + '   ' + utc(cs.at) : 'Not recorded');
    row('What they agreed to', env.consentText || '');

    heading('Documents');
    (env.docs || []).forEach(function (dct, i) {
      row('Document ' + (i + 1), dct.name + ', ' + dct.pages + (dct.pages === 1 ? ' page' : ' pages'));
      row('Fingerprint SHA 256', (dct.sha256 || '').slice(0, 32), { mono: true });
      y += 4; row('', (dct.sha256 || '').slice(32), { mono: true });
    });

    heading('Every step');
    need(16);
    var cx = [M, M + 150, M + 300, M + 368, M + 448];
    ['Step', 'Brisbane time', 'UTC', 'IP address', 'Device'].forEach(function (h, i) { text(h, cx[i], 7.2, hb, GREY); });
    y -= 12;
    ev.forEach(function (e) {
      need(13);
      page.drawRectangle({ x: M, y: y - 3.5, width: W - 2 * M, height: 0.4, color: RULE });
      text(clip(hv, EVENT[e.what] || clean(e.what), 7.6, 146), cx[0], 7.6, hv, DARK);
      text(when(e.at), cx[1], 7.6);
      text(utc(e.at), cx[2], 7.6);
      text(clip(hv, clean(e.ip || ''), 7.6, 76), cx[3], 7.6);
      text(clip(hv, e.ua ? device(e.ua) : clean(e.by || ''), 7.6, W - M - cx[4]), cx[4], 7.6);
      y -= 12.4;
    });

    need(36); y -= 8;
    wrap('Made by ' + VERSION + ' for ' + env.sender.name + '. Each step above was written to the signing server log the moment it happened. ' +
      'The fingerprint of each document is the SHA 256 of the PDF before it was signed, so any copy can be checked against it. ' +
      'The signed copy carries the envelope ID on every page and a stamp on every signature.', 7.4, hv, W - 2 * M)
      .forEach(function (l) { text(l, M, 7.4, hv, GREY); y -= 10; });

    pdf.setTitle('Signing Certificate ' + env.id);
    pdf.setProducer(VERSION); pdf.setCreator(VERSION);
    if (done) { pdf.setCreationDate(new Date(done.at)); pdf.setModificationDate(new Date(done.at)); }
    return pdf.save();
  }

  async function merge(list, title, at) {
    var out = await PDFDocument.create();
    for (var i = 0; i < list.length; i++) {
      var src = await PDFDocument.load(list[i], { updateMetadata: false });
      (await out.copyPages(src, src.getPageIndices())).forEach(function (p) { out.addPage(p); });
    }
    out.setTitle(title); out.setProducer(VERSION); out.setCreator(VERSION);
    if (at) { out.setCreationDate(new Date(at)); out.setModificationDate(new Date(at)); }
    return out.save();
  }

  /* o = { docs: [Uint8Array original PDF], fields: [{id, type, doc, page, fx, fy, fw, fh}], values: {fieldId: text or true},
           sig: png bytes, init: png bytes or null, signedAt: server time of the signing,
           env: {id, signatureId, sigMethod, status, sender:{name,email}, signer:{name,email,mobile}, consentText, docs:[{name,pages,sha256}]},
           events: [{at, what, ip, ua, by}] }
     gives { docs: [signed PDF per document], certificate, combined: all documents then the certificate } */
  async function seal(o) {
    var signed = [];
    for (var i = 0; i < o.docs.length; i++) signed.push(await signDoc(o.docs[i], i, o));
    var cert = await certificate(o);
    var combined = await merge(signed.concat([cert]), 'Signed ' + o.env.id, o.signedAt);
    return { docs: signed, certificate: cert, combined: combined };
  }

  async function sha256(bytes) {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      var h = await crypto.subtle.digest('SHA-256', bytes);
      return Array.prototype.map.call(new Uint8Array(h), function (b) { return (b < 16 ? '0' : '') + b.toString(16); }).join('');
    }
    if (typeof require === 'function') return require('crypto').createHash('sha256').update(Buffer.from(bytes)).digest('hex');
    throw new Error('This page needs https to check document fingerprints');
  }

  return { seal: seal, signDoc: signDoc, certificate: certificate, merge: merge, sha256: sha256,
    when: when, whenShort: whenShort, utc: utc, dmy: dmy, device: device, EVENT: EVENT, VERSION: VERSION };
});
