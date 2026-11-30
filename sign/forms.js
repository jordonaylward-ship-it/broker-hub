/* Hub Sign forms: the forms Zink makes that the Sign tab knows, and where every box goes for client 1 and client 2.
   The Sign tab loads this from the repo at sign/forms.js, so a form added or moved here needs no new private file.
   Every box hangs off a label printed on the form, so a form that runs a line longer still gets its boxes right.
   Positions are PDF points from the top left. The settlement forms were measured on 30 Nov 2026 against a real
   application, read only, where DocuSign had put its own boxes: ours land where theirs did. No client is named here. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.HubForms = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var VERSION = 'Hub Sign forms 1';
  var CONFIRM = /^APPLICANT CONFIRMATION$/, VEC = /^Verification Exchange Consent:?$/;
  // who: the client the box is for. dyj, hj, wj: the top, height and width a client 1 box takes when there are two
  // clients, where their lines sit closer together than a signature is tall
  var FORMS = [
    { id: 'faf', name: 'Finance Application Form', test: /FINANCE APPLICATION FORM[\s\S]*APPLICANT CONFIRMATION[\s\S]*Verification Exchange Consent/,
      boxes: [
        // the confirmation page: Signature, Name and Date down the left for client 1, down the right for client 2
        { type: 'sign', who: 1, pageOf: CONFIRM, at: /^Signature$/, n: 0, from: 'left', dx: 122, w: 130, dy: -23, h: 28 },
        { type: 'date', who: 1, pageOf: CONFIRM, at: /^Date$/, n: 0, from: 'left', dx: 124, w: 120, dy: -9.8, h: 12.5 },
        { type: 'sign', who: 2, pageOf: CONFIRM, at: /^Signature$/, n: 1, from: 'left', dx: 122, w: 130, dy: -23, h: 28 },
        { type: 'date', who: 2, pageOf: CONFIRM, at: /^Date$/, n: 1, from: 'left', dx: 124, w: 120, dy: -9.8, h: 12.5 },
        // the consents page: the email and text consent, then the Verification Exchange one, an Applicant 1 row and an Applicant 2 row each
        { type: 'sign', who: 1, pageOf: VEC, at: /^Signature:$/, n: 0, from: 'right', dx: 13, w: 110, dy: -21, h: 34, dyj: -19, hj: 22 },
        { type: 'date', who: 1, pageOf: VEC, at: /^Date:$/, n: 0, from: 'right', dx: 6, w: 108, dy: -9.5, h: 12.5 },
        { type: 'sign', who: 2, pageOf: VEC, at: /^Signature:$/, n: 1, from: 'right', dx: 13, w: 110, dy: -19, h: 22 },
        { type: 'date', who: 2, pageOf: VEC, at: /^Date:$/, n: 1, from: 'right', dx: 6, w: 108, dy: -9.5, h: 12.5 },
        { type: 'sign', who: 1, pageOf: VEC, at: /^Signature:$/, n: 2, from: 'right', dx: 16, w: 110, dy: -15, h: 30, dyj: -16.5, hj: 19.5 },
        { type: 'date', who: 1, pageOf: VEC, at: /^Date:$/, n: 2, from: 'right', dx: 3, w: 110, dy: -9.5, h: 12.5 },
        { type: 'sign', who: 2, pageOf: VEC, at: /^Signature:$/, n: 3, from: 'right', dx: 16, w: 110, dy: -16.5, h: 19.5 },
        { type: 'date', who: 2, pageOf: VEC, at: /^Date:$/, n: 3, from: 'right', dx: 3, w: 110, dy: -9.5, h: 12.5 }
      ] },
    // Zink dates these two itself, so they get a signature only. Both Client Signature lines sit on one line,
    // so they are found as printed, before the Sign tab joins the words on a line
    { id: 'cp', name: 'Credit Proposal', pages: 1, test: /(^|\n)Credit Proposal(\n|$)[\s\S]*Client Signature/,
      boxes: [
        { type: 'sign', who: 1, page: 0, raw: true, at: /^Client Signature:/, n: 0, from: 'left', dx: 63.5, w: 150, dy: -20, h: 34 },
        { type: 'sign', who: 2, page: 0, raw: true, at: /^Client Signature:/, n: 1, from: 'left', dx: 63.5, w: 150, dy: -20, h: 34,
          alt: { at: /Client Signature:.*Client Signature:/, n: 0, dx: 315.5 } }   // when a PDF reader runs the two lines into one
      ] },
    { id: 'mdn', name: 'Mandatory Disclosure Notice', pages: 1, test: /MANDATORY DISCLOSURE NOTICE[\s\S]*Client Signature/,
      boxes: [
        { type: 'sign', who: 1, page: 0, raw: true, at: /^Client Signature:/, n: 0, from: 'left', dx: 63.5, w: 150, dy: -20, h: 34 },
        { type: 'sign', who: 2, page: 0, raw: true, at: /^Client Signature:/, n: 1, from: 'left', dx: 63.5, w: 120, dy: -20, h: 34,
          alt: { at: /Client Signature:.*Client Signature:/, n: 0, dx: 351.5 } }
      ] },
    // the three from build 91, client 1 exactly as they were, client 2 added
    { id: 'privacy', name: 'Privacy Consent', pages: 3, test: /PRIVACY CONSENT[\s\S]*Verification Exchange Consent/,
      tick: [0, 2],
      boxes: [
        { type: 'sign', who: 1, page: 1, at: /^Signature:?$/, n: 0, from: 'right', dx: 8, w: 112, dy: -18, h: 26, dyj: -19.5, hj: 22 },
        { type: 'date', who: 1, page: 1, at: /^Date:?$/, n: 0, from: 'right', dx: 6, w: 104, dy: -10, h: 17 },
        { type: 'sign', who: 2, page: 1, at: /^Signature:?$/, n: 1, from: 'right', dx: 8, w: 112, dy: -19.5, h: 22 },
        { type: 'date', who: 2, page: 1, at: /^Date:?$/, n: 1, from: 'right', dx: 6, w: 104, dy: -10, h: 17 },
        { type: 'sign', who: 1, page: 1, at: /^Signature:?$/, n: 3, from: 'right', dx: 6, w: 118, dy: -18.5, h: 24, dyj: -18, hj: 20 },
        { type: 'date', who: 1, page: 1, at: /^Date:?$/, n: 3, from: 'right', dx: 5, w: 110, dy: -10.5, h: 15 },
        { type: 'sign', who: 2, page: 1, at: /^Signature:?$/, n: 4, from: 'right', dx: 6, w: 118, dy: -18, h: 20 },
        { type: 'date', who: 2, page: 1, at: /^Date:?$/, n: 4, from: 'right', dx: 5, w: 110, dy: -10.5, h: 15 },
        { type: 'sign', who: 1, page: 2, at: /^Signature\/s:?$/, n: 0, from: 'right', dx: 6, w: 180, dy: -28.6, h: 30, wj: 88 },
        { type: 'sign', who: 2, page: 2, at: /^Signature\/s:?$/, n: 0, from: 'right', dx: 98, w: 88, dy: -28.6, h: 30 }
      ] },
    { id: 'bud', name: 'Business Use Declaration', pages: 1, test: /BUSINESS USE DECLARATION[\s\S]*Applicant One/,
      boxes: [
        { type: 'sign', who: 1, page: 0, at: /^Signature$/, n: 0, from: 'left', dx: 0, w: 200, dy: -71.4, h: 44 },
        { type: 'date', who: 1, page: 0, at: /^Date:/, n: 0, from: 'left', dx: 36, w: 166, dy: -14.2, h: 15 },
        { type: 'sign', who: 2, page: 0, at: /^Signature$/, n: 1, from: 'left', dx: 0, w: 200, dy: -71.4, h: 44 },
        { type: 'date', who: 2, page: 0, at: /^Date:/, n: 1, from: 'left', dx: 36, w: 166, dy: -14.2, h: 15 }
      ] },
    { id: 'cidn', name: 'Comprehensive Insurance Disclosure Notice', pages: 1, test: /COMPREHENSIVE INSURANCE DISCLOSURE NOTICE[\s\S]*Client Signature/,
      boxes: [
        { type: 'sign', who: 1, page: 0, at: /^Client Signature:?$/, n: 0, from: 'right', dx: 14, w: 166, dy: -29, h: 29 },
        { type: 'sign', who: 2, page: 0, at: /^Client Signature:?$/, n: 1, from: 'right', dx: 14, w: 166, dy: -29, h: 29 }
      ] }
  ];

  function norm(s) { return String(s || '').replace(/[‐-―−-]/g, ' ').replace(/[_.]{2,}/g, '').replace(/\s+/g, ' ').trim(); }
  // out: what the Sign tab read off the PDF. pages [{w, h}], segs [[{s, x0, x1, y}]] words joined on a line, raw the same as printed, text
  function find(out) {
    for (var i = 0; i < FORMS.length; i++) {
      var f = FORMS[i];
      if ((!f.pages || f.pages === out.pages.length) && f.test.test(out.text || '')) return f;
    }
    return null;
  }
  function byId(id) { for (var i = 0; i < FORMS.length; i++) if (FORMS[i].id === id) return FORMS[i]; return null; }
  function pageOf(out, re) {
    for (var p = 0; p < out.segs.length; p++) if ((out.segs[p] || []).some(function (g) { return re.test(norm(g.s)); })) return p;
    return -1;
  }
  // the boxes for one form, client 2's too when there are two. null when a label for client 1 is not where it should be
  function place(form, out, joint) {
    var fields = [];
    for (var i = 0; i < form.boxes.length; i++) {
      var b = form.boxes[i], two = joint && b.who === 1;
      if (b.who === 2 && !joint) continue;
      var page = b.pageOf ? pageOf(out, b.pageOf) : b.page, p = out.pages[page];
      var list = ((b.raw ? out.raw : out.segs) || [])[page] || [];
      var a = list.filter(function (g) { return b.at.test(norm(g.s)); })[b.n], dx = b.dx;
      if (!a && b.alt) { a = list.filter(function (g) { return b.alt.at.test(norm(g.s)); })[b.alt.n]; dx = b.alt.dx; }
      if (!a || !p) { if (b.who === 2) continue; return null; }
      var dy = two && b.dyj != null ? b.dyj : b.dy, h = two && b.hj != null ? b.hj : b.h, w = two && b.wj != null ? b.wj : b.w;
      var x = (b.from === 'left' ? a.x0 : a.x1) + dx, top = a.y + dy;
      fields.push({ type: b.type, who: b.who || 1, page: page, fx: x / p.w, fy: top / p.h, fw: Math.min(w, p.w - x - 4) / p.w, fh: h / p.h, required: true, label: '' });
    }
    return fields;
  }
  // a label that says it is for a second applicant, on a form the Hub does not know
  function secondOf(text) { return /(?:\b(?:2|two|second|joint)\b|\bco ?(?:applicant|borrower)\b)/i.test(norm(text)); }
  return { VERSION: VERSION, FORMS: FORMS, norm: norm, find: find, byId: byId, place: place, secondOf: secondOf };
});
