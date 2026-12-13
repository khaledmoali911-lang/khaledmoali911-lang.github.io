// PVC MASTER engine: pure functions (no DOM)
var AluEngine = (function () {
  var R = function (x) { return Math.round(x * 100) / 100; };
  function ceil5(x) { return Math.ceil(x / 5 - 1e-9) * 5; }

  function netSize(item, sec) {
    var c = +sec.clr || 0;
    return { Wn: R(item.w - 2 * c), Hn: R(item.h - 2 * c) };
  }

  // returns {pieces:[{role,label,len,qty}], glass:[{w,h,qty}], sashCount, acc:{...}}
  function itemBreakdown(item, sec, S) {
    var n = netSize(item, sec), Wn = n.Wn, Hn = n.Hn, P = [], G = [], acc = {};
    var kind = sec.kind, sashes = 0, sashW = 0, sashH = 0, scrn = null;
    var mit = (S && S.mitre != null) ? +S.mitre : 12;
    function add(role, label, len, qty) {
      if (role === 'حلق') len += mit; /* frame bars are cut longer, then mitred to exact size */
      if (len > 0 && qty > 0) P.push({ role: role, label: label, len: R(len), qty: qty }); }
    if (kind === 'slide2' || kind === 'slide3' || kind === 'slide4') {
      var cnt = kind === 'slide2' ? 2 : kind === 'slide3' ? 3 : 4;
      sashes = cnt;
      sashH = Hn - sec.hDed;
      sashW = (Wn - (kind === 'slide2' ? sec.wDed : kind === 'slide3' ? (sec.wDed3 != null ? sec.wDed3 : -8) : sec.wDed4)) / cnt + sec.overlap;
      add('حلق', 'حلق أفقي', Wn, 2);
      add('حلق', 'حلق رأسي', Hn, 2);
      add('ضلفة', 'ضلفة ارتفاع', sashH, cnt * 2);
      add('ضلفة', 'ضلفة عرض', sashW, cnt * 2);
      if (item.screen) {
        var sc = Math.max(1, Math.floor(cnt / 2)); // screen sashes: 1 for 2-sash, 2 for 4-sash
        var scW = (Wn - sec.scrDed) / cnt, scH = sashH;
        if (sec.scrAddW != null) { scW = sashW + sec.scrAddW; scH = sashH + (sec.scrAddH != null ? sec.scrAddH : sec.scrAddW); }
        scrn = { w: R(scW), h: R(scH), qty: sc };
        add('سلك', 'سلك ارتفاع', scH, sc * 2);
        add('سلك', 'سلك عرض', scW, sc * 2);
        acc.screenM = (scH * 2 + scW * 2) * sc / 100;
      }
      var gdh = (S && S.slideGDedH !== false && sec.gDedH != null && sec.gDedH !== '') ? +sec.gDedH : sec.gDed; /* v10.8: separate glass-height deduction now honoured for sliding sectors (setting slideGDedH, default on) */
      G.push({ w: R(sashW - sec.gDed), h: R(sashH - gdh), qty: cnt, lw: R(sashW), lh: R(sashH), dw: sec.gDed, dh: gdh });
      acc.wheels = cnt * 2; acc.locks = cnt; acc.stoppers = cnt;
      acc.rubberM = (sashH * 2 + sashW * 2) * cnt / 100;
    } else {
      var k = +item.sashes || 1;
      sashes = k;
      var door = kind === 'door';
      var hc = (k > 1 && sec.hClr2 != null) ? sec.hClr2 : sec.hClr;
      sashH = Hn - hc - (door ? sec.floorClr : 0);
      var wd = (k === 1 && sec.wDed1 != null) ? sec.wDed1 : (k > 1 && sec.wDedK != null) ? sec.wDedK : sec.hClr;
      sashW = (Wn - wd) / k;
      add('حلق', 'حلق أفقي', Wn, door ? 1 : 2);
      add('حلق', 'حلق رأسي', Hn, 2);
      add('ضلفة', 'ضلفة ارتفاع', sashH, k * 2);
      add('ضلفة', 'ضلفة عرض', sashW, k * 2);
      if (item.glassOn !== false) G.push({ w: R(sashW - sec.gDed), h: R(sashH - (sec.gDedH != null ? sec.gDedH : sec.gDed)), qty: k, lw: R(sashW), lh: R(sashH), dw: sec.gDed, dh: (sec.gDedH != null ? sec.gDedH : sec.gDed) });
      acc.hinges = k * (door ? 3 : 2); acc.handles = k;
      acc.rubberM = (sashH * 2 + sashW * 2) * k / 100;
    }
    return { pieces: P, glass: G, sashCount: sashes, acc: acc, net: n, sashW: R(sashW), sashH: R(sashH), screen: scrn };
  }


  /* ===== PVC (preview): same shell, different math =====
     Sizes in centimetres, like the rest of this engine.
     Per-sector deductions come from the customer's deduction files (used as centimetres, magnitudes).
     Rules the files do not contain come from published UPVC fabrication practice:
       - welding burn-off 0.3 cm per welded end (3 mm), so a welded piece is cut +0.6 cm (Kavira cut list: 1200 -> 1206)
       - glass = leaf size minus 13.5 cm total (same family as the published 12.4 cm total on a 70 mm system)
       - glass thickness by pane area: <=1 m2 -> 6 mm, <=2.5 m2 -> 8 mm, above -> 10 mm
       - hinges: first within 15 cm of the corners, no more than 80 cm apart
       - wheels 2 per leaf, lock 1 per leaf, stopper 1 per leaf
       - steel reinforcement cut per piece, 0.5 cm setback each end, listed as its own role
     Anything marked DEFAULT is a changeable default, not a customer number. */
  var PVC_WB = 0.3;        /* welding burn-off per welded end, cm */
  var PVC_GLASS = 13.5;    /* total glass deduction from the leaf, cm */
  var PVC_STEEL_SET = 1.0; /* steel reinforcement total setback, cm */
  /* Mullion (the member between leaves of a multi-leaf turn window). Published structure:
     length = H - 2 x frame sight line + 2 x mullion engagement; leaves lose the mullion face width.
     Values are the published illustrative 70 mm figures, editable per sector. */
  var PVC_FRAME_SIGHT = 5.0;   /* cm */
  var PVC_MULLION_FACE = 7.0;  /* cm */
  var PVC_MULLION_ENG = 0.7;   /* cm per end */
  function pvcGlassThick(areaM2) { return areaM2 <= 1 ? 6 : (areaM2 <= 2.5 ? 8 : 10); }
  function pvcHinges(leafH) { var k = Math.ceil((leafH - 30) / 80) + 1; return Math.max(2, k); }
  function pvcKindLeaves(kind) { return kind === 'slide3' ? 3 : (kind === 'slide4' ? 4 : 2); }
  /* beta.10: الفتحات المركّبة (ثابت جوه شباك مفصلي أو جرار).
     المستخدم بيحدد ارتفاع الفتحة وسُمك عارضة الفصل، والباقي من الارتفاع هو صافي الشباك نفسه.
     مفيش رقم مخترع: لو سُمك العارضة أو خصم باكتة الفتحة مش معروف، الحساب بيقول إنه ناقص. */
  function pvcOpens(item) {
    var out = [];
    ((item && item.opens) || []).forEach(function (o) {
      var h = +o.h;
      if (h > 0) out.push({ pos: (o.pos === 'bottom' ? 'bottom' : 'top'), h: R(h) });
    });
    return out;
  }
  function transomOf(item, sec) {
    if (item && item.transom != null && item.transom !== '') return +item.transom;
    var p = (sec && (sec.kb || (sec.pvc && sec.pvc.values))) || {};
    if (p.transom != null && p.transom !== '') return +p.transom;
    var b = pvcBarOf(sec, item);
    return (b && b.f != null && b.f !== '') ? +b.f : null;
  }
  function kbMissing(p, item) {
    var need;
    if (p.type === 'slide') {
      need = ['leafH', 'track', 'glass'].concat((item && item.screen) ? ['screenH'] : []);
      if (!(p.leafAdd != null && p.leafAdd !== '')) need = need.concat(['leafW', 'leafOv']);
    }
    else if (p.type === 'turn') need = ['leafDed', 'beadDed', 'glassClr'];
    else if (p.type === 'fixed') need = ['fixedBead', 'glassClr'];
    else return ['نوع الحساب'];
    return need.filter(function (k) { return p[k] == null || p[k] === '' || isNaN(+p[k]); });
  }
  function openBeadOf(p) {
    if (p.openBead != null && p.openBead !== '') return +p.openBead;
    if (p.fixedBead != null && p.fixedBead !== '') return +p.fixedBead;
    if (p.beadDed != null && p.beadDed !== '') return +p.beadDed;
    return null;
  }
  function openGlassClrOf(p) { return (p.openGlassClr != null && p.openGlassClr !== '') ? +p.openGlassClr : ((p.glassClr != null && p.glassClr !== '') ? +p.glassClr : null); }
  function pvcBarOf(sec, item) {
    var bars = sec.bars || []; if (!bars.length) return null;
    var want = item && item.bar, pick = null;
    bars.forEach(function (x) { if (x && x.k === want) pick = x; });
    if (!pick) bars.forEach(function (x) { if (x && x.k === (sec.barDefault || 'mid')) pick = x; });
    if (!pick) pick = bars[0];
    if (!pick || pick.f == null || pick.f === '' || pick.b == null || pick.b === '') return null;
    return pick;
  }
  /* Geometry comes from the bar widths of the chosen profile variant:
     opening minus the frame face on each side, leaves split with the meeting bar,
     glass minus the sash+bead deduction on each side. Without a filled variant
     the sector falls back to the deduction numbers it was imported with. */

  /* ===== كوم بن — القواعد زي ما هي مكتوبة في الشيتات الخمسة، والأرقام على القطاع (sec.kb) =====
     مفيش زيادة لحام: الحلق والضلفة بيتقطعوا على المقاس النهائي زي الشيت.
     جرار : الحلق = الفتحة · السكينة = العرض − track · الضلفة = (العرض − leafW) ÷ عدد الضلف + leafOv
            ارتفاع الضلفة = الارتفاع − leafH · السلك = عرض الضلفة × (الارتفاع − screenH) · الزجاج = الضلفة − glass
     مفصلي: الحلق = الفتحة · الضلفة = (العرض − leafDed) ÷ عدد الضلف × (الارتفاع − leafDed)
            الباكتة = الضلفة − beadDed×2 · الزجاج = الباكتة − glassClr×2 · بوليكلر قطعة لكل تقابل بارتفاع الضلفة
     ثابت : الحلق = الفتحة · الباكتة = الفتحة − fixedBead×2 · الزجاج = الباكتة − glassClr×2 */
  function kbBreakdown(item, sec, S) {
    var p = sec.kb || {}, W = +item.w || 0, H = +item.h || 0, P = [], G = [], acc = {}, calc = null;
    function add(role, label, len, qty) { if (len > 0 && qty > 0) P.push({ role: role, label: label, len: R(len), qty: qty }); }
    var n0 = Math.max(2, Math.floor(+item.leaves || 2));
    var miss = kbMissing(p, item);
    if (miss.length) return { pieces: P, glass: G, sashCount: 0, acc: acc, net: { Wn: W, Hn: H }, sashW: 0, sashH: 0, screen: null, pvcNote: 'أرقام القطاع ناقصة: ' + miss.join('، '), calc: null };
    /* beta.10: الفتحة بتاخد ارتفاعها + عارضة الفصل من الارتفاع الكلي، والباقي هو صافي الشباك */
    var OPS = pvcOpens(item), nBar = OPS.length, sumO = 0;
    OPS.forEach(function (o) { sumO += o.h; });
    var tBar = nBar ? transomOf(item, sec) : null;
    var Hw = nBar ? R(H - sumO - (tBar || 0) * nBar) : H;
    var ob = openBeadOf(p), ogc = openGlassClrOf(p), openNote = '', OG = [];
    if (nBar) {
      add('حلق', 'عارضة فصل', W, nBar);
      if (tBar == null) openNote = 'سُمك عارضة الفصل مش محدد — الصافي محسوب من غير عارضة';
      OPS.forEach(function (o) {
        if (ob == null) return;
        var bw0 = R(W - 2 * ob), bh0 = R(o.h - 2 * ob);
        add('باكتة', 'باكتة الفتحة عرض', bw0, 2);
        add('باكتة', 'باكتة الفتحة ارتفاع', bh0, 2);
        if (ogc == null) return;
        var gw0 = R(bw0 - 2 * ogc), gh0 = R(bh0 - 2 * ogc);
        if (gw0 > 0 && gh0 > 0) OG.push({ w: gw0, h: gh0, qty: 1, lw: W, lh: R(o.h), dw: R(2 * ob + 2 * ogc), dh: R(2 * ob + 2 * ogc), thick: pvcGlassThick(gw0 * gh0 / 10000) });
      });
      if (ob == null || ogc == null) openNote = (openNote ? openNote + ' · ' : '') + 'خصم باكتة الفتحة أو خلوص زجاجها مش محدد على القطاع — الفتحة مش داخلة في التقطيع';
    }
    var opCalc = nBar ? { opens: OPS, transom: tBar, sumOpen: R(sumO), nBar: nBar, Hw: Hw, openBead: ob, openGlassClr: ogc } : null;
    /* عدد الحلق: الشيت مكتوب فيه 2 مع ضلفتين و4 مع 4 ضلف، فالقيمة بتتبع عدد الضلف للجرار (frameV:'leaves').
       لو معناه حاجة تانية، بيتغير من خانة واحدة في القطاع من غير كود. */
    var fv = (p.type === 'slide' && p.frameV === 'leaves') ? n0 : (p.frameV || 2);
    add('حلق', 'حلق أفقي', W, 2);
    add('حلق', 'حلق رأسي', H, fv);
    if (p.type === 'slide') {
      var n = n0;
      /* beta.10b: كوم بن جرار — عرض الضلفة = (العرض + leafAdd) ÷ عدد الضلف (تصحيح خالد 14 ديسمبر) */
      var lw = (p.leafAdd != null && p.leafAdd !== '') ? R((W + p.leafAdd) / n) : R((W - p.leafW) / n + p.leafOv), lh = R(Hw - p.leafH);
      add('سكينة', 'سكينة', W - p.track, 1);
      add('ضلفة', 'ضلفة عرض', lw, n * 2);
      add('ضلفة', 'ضلفة ارتفاع', lh, n * 2);
      if (item.screen) {
        var sc = Math.max(1, Math.floor(n / 2)), sh = R(Hw - p.screenH);
        add('سلك', 'سلك عرض', lw, sc * 2);
        add('سلك', 'سلك ارتفاع', sh, sc * 2);
        acc.screenM = (lw * 2 + sh * 2) * sc / 100;
      }
      var gw = R(lw - p.glass), gh = R(lh - p.glass);
      G.push({ w: gw, h: gh, qty: n, lw: lw, lh: lh, dw: p.glass, dh: p.glass, thick: pvcGlassThick(gw * gh / 10000) });
      OG.forEach(function (g) { G.push(g); });
      acc.wheels = n * 2; acc.locks = n; acc.stoppers = n; acc.rubberM = (lw * 2 + lh * 2) * n / 100;
      calc = { kb: 1, type: 'slide', W: W, H: H, Hw: Hw, n: n, leafW: p.leafW, leafOv: p.leafOv, leafAdd: (p.leafAdd != null && p.leafAdd !== '') ? +p.leafAdd : null, lw: lw, lh: lh, leafH: p.leafH,
        track: p.track, tw: R(W - p.track), glass: p.glass, gw: gw, gh: gh, screenH: p.screenH,
        screen: !!item.screen, sc: item.screen ? Math.max(1, Math.floor(n / 2)) : 0, sh: item.screen ? R(Hw - p.screenH) : 0, op: opCalc };
      return { pieces: P, glass: G, sashCount: n, acc: acc, net: { Wn: W, Hn: Hw }, sashW: lw, sashH: lh, screen: null, pvcNote: openNote, calc: calc };
    }
    if (p.type === 'turn') {
      var k = Math.max(1, Math.floor(+item.sashes || 1));
      var lw2 = R((W - p.leafDed) / k), lh2 = R(Hw - p.leafDed);
      var bw = R(lw2 - 2 * p.beadDed), bh = R(lh2 - 2 * p.beadDed);
      add('ضلفة', 'ضلفة عرض', lw2, k * 2);
      add('ضلفة', 'ضلفة ارتفاع', lh2, k * 2);
      add('باكتة', 'باكتة عرض', bw, k * 2);
      add('باكتة', 'باكتة ارتفاع', bh, k * 2);
      if (p.policor && k > 1) add('بوليكلر', 'بوليكلر', lh2, k - 1);
      var gw2 = R(bw - 2 * p.glassClr), gh2 = R(bh - 2 * p.glassClr);
      G.push({ w: gw2, h: gh2, qty: k, lw: lw2, lh: lh2, dw: R(2 * p.beadDed + 2 * p.glassClr), dh: R(2 * p.beadDed + 2 * p.glassClr), thick: pvcGlassThick(gw2 * gh2 / 10000) });
      OG.forEach(function (g) { G.push(g); });
      acc.hinges = k * 2; acc.handles = k; acc.rubberM = (lw2 * 2 + lh2 * 2) * k / 100;
      calc = { kb: 1, type: 'turn', W: W, H: H, Hw: Hw, k: k, leafDed: p.leafDed, lw: lw2, lh: lh2, beadDed: p.beadDed, bw: bw, bh: bh, glassClr: p.glassClr, gw: gw2, gh: gh2, policor: (p.policor && k > 1) ? k - 1 : 0, op: opCalc };
      return { pieces: P, glass: G, sashCount: k, acc: acc, net: { Wn: W, Hn: Hw }, sashW: lw2, sashH: lh2, screen: null, pvcNote: openNote, calc: calc };
    }
    var fw = R(W - 2 * p.fixedBead), fh = R(Hw - 2 * p.fixedBead);
    add('باكتة', 'باكتة عرض', fw, 2);
    add('باكتة', 'باكتة ارتفاع', fh, 2);
    var gw3 = R(fw - 2 * p.glassClr), gh3 = R(fh - 2 * p.glassClr);
    G.push({ w: gw3, h: gh3, qty: 1, lw: W, lh: Hw, dw: R(2 * p.fixedBead + 2 * p.glassClr), dh: R(2 * p.fixedBead + 2 * p.glassClr), thick: pvcGlassThick(gw3 * gh3 / 10000) });
    OG.forEach(function (g) { G.push(g); });
    calc = { kb: 1, type: 'fixed', W: W, H: H, Hw: Hw, fixedBead: p.fixedBead, bw: fw, bh: fh, glassClr: p.glassClr, gw: gw3, gh: gh3, op: opCalc };
    return { pieces: P, glass: G, sashCount: 0, acc: acc, net: { Wn: W, Hn: Hw }, sashW: 0, sashH: 0, screen: null, pvcNote: openNote, calc: calc };
  }

  function pvcBreakdown(item, sec, S) {
    if (sec.kb) return kbBreakdown(item, sec, S);
    var p = sec.pvc || {}, v = p.values || {}, type = p.type, P = [], G = [], acc = {};
    var W = +item.w || 0, H = +item.h || 0;
    var n = type === 'slide' ? ((+item.leaves > 0) ? Math.max(2, Math.floor(+item.leaves)) : pvcKindLeaves(sec.kind)) : Math.max(1, Math.floor(+item.sashes || 1));
    var bar = pvcBarOf(sec, item);
    var net = { Wn: R(W), Hn: R(H) }, sashW = 0, sashH = 0, bead = null, calc = null;
    var note = sec.needDed ? 'تخصيمات النظام ده مش منشورة — اكتبها من الإعدادات ← تعديل قطاع' : '';
    /* beta.10: الفتحات المركّبة */
    var OPS = pvcOpens(item), nBar = OPS.length, sumO = 0;
    OPS.forEach(function (o) { sumO += o.h; });
    var tBar = nBar ? transomOf(item, sec) : null;
    var openNote = (nBar && tBar == null) ? 'سُمك عارضة الفصل مش محدد — الصافي محسوب من غير عارضة' : '';
    var opCalc = nBar ? { opens: OPS, transom: tBar, sumOpen: R(sumO), nBar: nBar } : null;
    var cut = function (len) { return len > 0 ? len + 2 * PVC_WB : 0; };
    function add(role, label, len, qty) { if (len > 0 && qty > 0) P.push({ role: role, label: label, len: R(len), qty: qty }); }
    function frameAndSteel() {
      add('حلق', 'حلق أفقي', cut(W), 2);
      add('حلق', 'حلق رأسي', cut(H), 2);
      add('تسليح', 'تسليح حلق', W - PVC_STEEL_SET, 2);
      add('تسليح', 'تسليح حلق رأسي', H - PVC_STEEL_SET, 2);
    }
    function sashes(w, h, cnt) {
      add('ضلفة', 'ضلفة عرض', cut(w), cnt * 2);
      add('ضلفة', 'ضلفة ارتفاع', cut(h), cnt * 2);
      add('تسليح', 'تسليح ضلفة', w - PVC_STEEL_SET, cnt * 2);
      add('تسليح', 'تسليح ضلفة ارتفاع', h - PVC_STEEL_SET, cnt * 2);
    }
    function glassAt(gw, gh, cnt, lw, lh, dw, dh) {
      if (gw > 0 && gh > 0) G.push({ w: R(gw), h: R(gh), qty: cnt, lw: R(lw), lh: R(lh), dw: dw, dh: dh, thick: pvcGlassThick(gw * gh / 10000) });
    }
    function legacyGlass(w, h, cnt) { glassAt(w - PVC_GLASS, h - PVC_GLASS, cnt, w, h, PVC_GLASS, PVC_GLASS); }
    if (type !== 'turn' && type !== 'slide') { note = 'نوع غير معروف'; return { pieces: P, glass: G, sashCount: n, acc: acc, net: net, sashW: 0, sashH: 0, screen: null, pvcNote: note, calc: null }; }
    if (bar) {
      var f = +bar.f, m = +bar.m || 0, t = +bar.t || 0, bd = +bar.b;
      var Wn = R(W - 2 * f), Hn = R(H - 2 * f);
      var Hw = nBar ? R(Hn - sumO - (tBar || 0) * nBar) : Hn;
      net = { Wn: Wn, Hn: Hw };
      if (type === 'turn') {
        sashH = Hw; sashW = n > 1 ? R((Wn - m * (n - 1)) / n) : Wn;
      } else {
        sashH = R(Hw - t); sashW = R((Wn + m * (n - 1)) / n);
      }
      var gw = R(sashW - 2 * bd), gh = R(sashH - 2 * bd);
      frameAndSteel(); sashes(sashW, sashH, n);
      if (nBar) {
        add('حلق', 'عارضة فصل', cut(Wn), nBar);
        add('تسليح', 'تسليح عارضة', Wn - PVC_STEEL_SET, nBar);
        OPS.forEach(function (o) {
          var ow = R(Wn - 2 * bd), oh = R(o.h - 2 * bd);
          if (ow > 0 && oh > 0) {
            add('باد', 'باد الفتحة', R(2 * (ow + oh)), 1);
            G.push({ w: ow, h: oh, qty: 1, lw: Wn, lh: R(o.h), dw: bd * 2, dh: bd * 2, thick: pvcGlassThick(ow * oh / 10000) });
          }
        });
        opCalc.Hw = Hw;
      }
      if (gw > 0 && gh > 0) { bead = R(2 * (gw + gh)); add('باد', 'باد زجاج', bead, n); }
      glassAt(gw, gh, n, sashW, sashH, bd * 2, bd * 2);
      if (type === 'turn') { acc.hinges = pvcHinges(sashH) * n; acc.handles = n; }
      else { acc.wheels = n * 2; acc.locks = n; acc.stoppers = n; }
      acc.rubberM = (sashW * 2 + sashH * 2) * n / 100;
      if (type === 'slide' && item.screen) {
        var scN = Math.max(1, Math.floor(n / 2));
        add('سلك', 'سلك عرض', sashW, scN * 2);
        add('سلك', 'سلك ارتفاع', sashH, scN * 2);
        acc.screenM = (sashW * 2 + sashH * 2) * scN / 100;
      }
      calc = { mode: 'bars', bar: bar.name || '', f: f, m: m, t: t, b: bd, W: W, H: H, Wn: Wn, Hn: Hn, Hw: Hw, sashW: sashW, sashH: sashH, gw: gw, gh: gh, n: n, type: type, op: opCalc };
      return { pieces: P, glass: G, sashCount: n, acc: acc, net: net, sashW: R(sashW), sashH: R(sashH), screen: null, pvcNote: (note || openNote), calc: calc };
    }
    var Hv = nBar ? R(H - sumO - (tBar || 0) * nBar) : H;
    if (nBar) {
      net = { Wn: R(W), Hn: Hv };
      add('حلق', 'عارضة فصل', cut(W), nBar);
      add('تسليح', 'تسليح عارضة', W - PVC_STEEL_SET, nBar);
      if (!openNote) openNote = 'الفتحة في القطاع ده محتاجة عروض بارات عشان باكتة الفتحة وزجاجها يتحسبوا';
    }
    if (type === 'turn') {
      var d1 = v.cTOneSashDeDuct, d2 = v.cTTowSashDeDuct, dh = v.cTHeightSashDeduct;
      if (d1 == null || d2 == null || dh == null) { note = 'خصومات المصدر ناقصة لهذا القطاع'; }
      else {
        sashH = Hv - Math.abs(+dh);
        sashW = n > 1 ? (W - Math.abs(+d2)) / n : (W - Math.abs(+d1));
        frameAndSteel(); sashes(sashW, sashH, n);
        if (v.cTBead != null) { bead = 2 * (sashW + sashH) - 4 * Math.abs(+v.cTBead); add('باد', 'باد زجاج', bead, n); }
        legacyGlass(sashW, sashH, n);
        acc.hinges = pvcHinges(sashH) * n; acc.handles = n;
        acc.rubberM = (sashW * 2 + sashH * 2) * n / 100;
      }
    } else {
      var sh = v.cSHeightSashDeduct;
      if (sh == null) { note = 'خصم ارتفاع الضلفة ناقص لهذا القطاع'; }
      else {
        var wd = n >= 4 ? v.cSWidthSashDeduct4 : (n === 3 ? (v.cSWidthSashDeduct32 != null ? v.cSWidthSashDeduct32 : v.cSWidthSashDeduct4) : v.cSWidthSashDeduct2);
        if (wd == null) wd = 0;
        sashH = Hv - Math.abs(+sh);
        sashW = (W - Math.abs(+wd)) / n;
        frameAndSteel(); sashes(sashW, sashH, n);
        if (v.cSBeadSize != null) { bead = 2 * (sashW + sashH) - 4 * Math.abs(+v.cSBeadSize); add('باد', 'باد زجاج', bead, n); }
        legacyGlass(sashW, sashH, n);
        acc.wheels = n * 2; acc.locks = n; acc.stoppers = n;
        acc.rubberM = (sashW * 2 + sashH * 2) * n / 100;
        if (item.screen) {
          var fw = n >= 4 ? v.cSWidthFlyScreenDeduct4 : (n === 3 ? (v.cSWidthFlyScreenDeduct32 != null ? v.cSWidthFlyScreenDeduct32 : v.cSWidthFlyScreenDeduct4) : v.cSWidthFlyScreenDeduct2);
          var fh = v.cSHeightFluScreenDeduct;
          var scN2 = Math.max(1, Math.floor(n / 2));
          var scW = fw == null ? 0 : (W - Math.abs(+fw)) / n;
          var scH = fh == null ? 0 : (Hv - Math.abs(+fh));
          if (scW > 0 && scH > 0) {
            add('سلك', 'سلك عرض', scW, scN2 * 2);
            add('سلك', 'سلك ارتفاع', scH, scN2 * 2);
            acc.screenM = (scW * 2 + scH * 2) * scN2 / 100;
          }
        }
      }
    }
    return { pieces: P, glass: G, sashCount: n, acc: acc, net: net, sashW: R(sashW), sashH: R(sashH), screen: null, pvcNote: (note || openNote), calc: null };
  }

  function weightKg(bd, sec, S) {
    var t = 0;
    bd.pieces.forEach(function (p) { t += p.len / 100 * p.qty * (sec.wt[p.role] || 0); });
    return t * (1 + (S.wastePct || 0) / 100);
  }

  // 1D cutting stock: pieces [{len,tag}], offcuts [{id,len}], returns bins
  function cutGroup(pieces, offcuts, stockLen, kerf, minOff) {
    var list = pieces.slice().sort(function (a, b) { return b.len - a.len; });
    var bins = [], offs = offcuts.slice().sort(function (a, b) { return a.len - b.len; }).map(function (o) {
      return { cap: o.len, used: 0, cuts: [], offId: o.id, isOff: true };
    });
    var errors = [];
    list.forEach(function (p) {
      var need = p.len + kerf, placed = false, i;
      // best-fit among offcuts
      var best = null;
      for (i = 0; i < offs.length; i++) {
        var b = offs[i];
        if (b.used + need <= b.cap + 1e-9) { if (!best || (b.cap - b.used) < (best.cap - best.used)) best = b; }
      }
      if (best) { best.used += need; best.cuts.push(p); if (bins.indexOf(best) < 0) bins.push(best); return; }
      for (i = 0; i < bins.length; i++) {
        if (!bins[i].isOff && bins[i].used + need <= bins[i].cap + 1e-9) { bins[i].used += need; bins[i].cuts.push(p); placed = true; break; }
      }
      if (placed) return;
      if (need > stockLen + 1e-9) { errors.push(p); return; }
      bins.push({ cap: stockLen, used: need, cuts: [p], isOff: false });
    });
    bins.forEach(function (b) {
      b.rem = R(b.cap - b.used);
      b.kind = b.rem >= minOff ? 'offcut' : 'waste';
    });
    return { bins: bins, errors: errors };
  }

  // ---- v10.8 optional optimizer (setting cutAlgo='best'; default 'classic' = old cutGroup) ----
  // Same inputs/outputs as cutGroup. Tries best-fit-decreasing plus deterministic
  // perturbed orders, keeps the plan with the fewest new bars, then the least waste.
  // Piece lengths and kerf rules are identical to cutGroup (every cut costs len+kerf).
  function cutGroupPack(list, offcuts, stockLen, kerf, minOff, bestFit) {
    var bins = [], offs = offcuts.slice().sort(function (a, b) { return a.len - b.len; }).map(function (o) {
      return { cap: o.len, used: 0, cuts: [], offId: o.id, isOff: true };
    });
    var errors = [];
    list.forEach(function (p) {
      var need = p.len + kerf, i, best = null;
      for (i = 0; i < offs.length; i++) { var b = offs[i]; if (b.used + need <= b.cap + 1e-9) { if (!best || (b.cap - b.used) < (best.cap - best.used)) best = b; } }
      if (best) { best.used += need; best.cuts.push(p); if (bins.indexOf(best) < 0) bins.push(best); return; }
      var pick = null;
      for (i = 0; i < bins.length; i++) {
        var x = bins[i];
        if (x.isOff || x.used + need > x.cap + 1e-9) continue;
        if (!bestFit) { pick = x; break; }
        if (!pick || (x.cap - x.used) < (pick.cap - pick.used)) pick = x;
      }
      if (pick) { pick.used += need; pick.cuts.push(p); return; }
      if (need > stockLen + 1e-9) { errors.push(p); return; }
      bins.push({ cap: stockLen, used: need, cuts: [p], isOff: false });
    });
    bins.forEach(function (b) { b.rem = R(b.cap - b.used); b.kind = b.rem >= minOff ? 'offcut' : 'waste'; });
    return { bins: bins, errors: errors };
  }
  function planScore(r) {
    var nn = 0, w = 0, sq = 0;
    r.bins.forEach(function (b) { if (!b.isOff) nn++; if (b.kind === 'waste') w += b.rem; else sq += b.rem * b.rem; });
    return { nn: nn, w: w, sq: sq };
  }
  function better(a, b) { if (a.nn !== b.nn) return a.nn < b.nn; if (Math.abs(a.w - b.w) > 1e-9) return a.w < b.w; return a.sq > b.sq; }
  function cutGroupBest(pieces, offcuts, stockLen, kerf, minOff) {
    var base = pieces.slice().sort(function (a, b) { return b.len - a.len; });
    var champ = cutGroup(pieces, offcuts, stockLen, kerf, minOff), cs = planScore(champ);
    var c2 = cutGroupPack(base, offcuts, stockLen, kerf, minOff, true), s2 = planScore(c2);
    if (better(s2, cs)) { champ = c2; cs = s2; }
    var n = base.length, seed = 12345, t0 = Date.now(), budget = n > 400 ? 60 : 200, iter = 0, maxIter = n > 1500 ? 0 : 400;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    while (iter < maxIter && Date.now() - t0 < budget) {
      iter++;
      var arr = base.map(function (p) { return { p: p, k: p.len * (1 + (rnd() - 0.5) * 0.35) }; });
      arr.sort(function (a, b) { return b.k - a.k; });
      var c = cutGroupPack(arr.map(function (x) { return x.p; }), offcuts, stockLen, kerf, minOff, true), sc = planScore(c);
      if (better(sc, cs)) { champ = c; cs = sc; }
    }
    return champ;
  }

  // job: items; ctx: {sectors, S, offcuts}
  function planJob(job, ctx) {
    var groups = {}, glass = [], acc = {}, totalWeight = 0, totalMetres = 0, itemsOut = [];
    job.items.forEach(function (it, idx) {
      var sec = ctx.sectors.filter(function (s) { return s.id === it.sectorId; })[0];
      if (!sec || !(it.w > 0) || !(it.h > 0)) { itemsOut.push(null); return; }
      var qty = Math.max(1, Math.floor(+it.qty || 1)), bd = sec.pvc ? pvcBreakdown(it, sec, ctx.S) : itemBreakdown(it, sec, ctx.S);
      var mtr = 0; bd.pieces.forEach(function (p) {
        if (p.role === 'تسليح' || p.role === 'سلك') return; /* steel insert and insect mesh are bought per metre separately, not PVC profile */
        mtr += p.len / 100 * p.qty; }); mtr *= qty;
      itemsOut.push({ bd: bd, sec: sec, qty: qty, weight: weightKg(bd, sec, ctx.S) * qty, metres: R(mtr) });
      totalWeight += weightKg(bd, sec, ctx.S) * qty;
      totalMetres += mtr;
      bd.pieces.forEach(function (p) {
        var color = it.color || '';
        var key = sec.id + '|' + p.role + '|' + color;
        var g = groups[key] || (groups[key] = { key: key, sectorId: sec.id, sectorName: sec.name, role: p.role, color: color, pieces: [] });
        for (var q = 0; q < p.qty * qty; q++) g.pieces.push({ len: p.len, tag: (idx + 1) });
      });
      bd.glass.forEach(function (gl) {
        var pn = /دبل|double/i.test(it.glass || '') ? 2 : 1;
        glass.push({ w: gl.w, h: gl.h, qty: gl.qty * qty, panes: pn, sheets: gl.qty * qty * pn, lw: gl.lw, lh: gl.lh, dw: gl.dw, dh: gl.dh, type: it.glass || '', color: it.color, ref: idx + 1 });
      });
      Object.keys(bd.acc).forEach(function (k) { acc[k] = (acc[k] || 0) + bd.acc[k] * qty; });
    });
    var out = [];
    Object.keys(groups).forEach(function (key) {
      var g = groups[key], sec = ctx.sectors.filter(function (s) { return s.id === g.sectorId; })[0];
      var avail = (ctx.offcuts || []).filter(function (o) { return o.sectorId === g.sectorId && o.role === g.role && (o.color || '') === g.color; });
      var sl0 = +sec.stockLen || ctx.S.stockLen, res = cutGroup(g.pieces, avail, sl0, ctx.S.kerf, ctx.S.minOff), classicNew = res.bins.filter(function (b) { return !b.isOff; }).length, classicWaste = 0;
      res.bins.forEach(function (b) { if (b.kind === 'waste') classicWaste += b.rem; });
      if (ctx.S.cutAlgo === 'best' && !ctx.noBest) { res = cutGroupBest(g.pieces, avail, sl0, ctx.S.kerf, ctx.S.minOff); }
      var newStock = res.bins.filter(function (b) { return !b.isOff; }).length;
      var usedOff = res.bins.filter(function (b) { return b.isOff; }).length;
      var wasteCm = 0, pieceCm = 0;
      res.bins.forEach(function (b) { if (b.kind === 'waste') wasteCm += b.rem; });
      g.pieces.forEach(function (p) { pieceCm += p.len; });
      out.push({ key: key, sectorId: g.sectorId, sectorName: g.sectorName, role: g.role, color: g.color,
        bins: res.bins, errors: res.errors, classicNew: classicNew, classicWaste: R(classicWaste), newStock: newStock, usedOff: usedOff,
        stockLen: +sec.stockLen || ctx.S.stockLen, wasteCm: R(wasteCm), pieceCm: R(pieceCm), nPieces: g.pieces.length });
    });
    var warnings = [];
    itemsOut.forEach(function (o, i) {
      var it = job.items[i];
      if (!o) { if (it && !(it.w > 0 && it.h > 0)) warnings.push({ idx: i, msg: 'البند #' + (i + 1) + ': العرض أو الارتفاع غير صحيح' }); return; }
      if (o.sec && o.sec.needDed) { warnings.push({ idx: i, msg: 'البند #' + (i + 1) + ': تخصيمات النظام «' + o.sec.name + '» مش منشورة — اكتبها من الإعدادات ← تعديل قطاع' }); return; }
      if (o.bd && o.bd.pvcNote) warnings.push({ idx: i, msg: 'البند #' + (i + 1) + ': ' + o.bd.pvcNote });
      var bad = [];
      o.bd.pieces.forEach(function (p) { if (!(p.len > 0)) bad.push(p.label); });
      o.bd.glass.forEach(function (g) { if (!(g.w > 0) || !(g.h > 0)) bad.push('مقاس الزجاج'); });
      if (o.bd.sashCount > 0 && (o.bd.sashW <= 0 || o.bd.sashH <= 0)) bad.push('مقاس الضلفة'); /* v: بند ثابت من غير ضلفة مالوش لازمة يتقاس */
      if (bad.length) warnings.push({ idx: i, msg: 'البند #' + (i + 1) + ': المقاس صغير جداً بالنسبة للتخصيمات (' + bad.filter(function (x, k, a) { return a.indexOf(x) === k; }).join('، ') + ' صفر أو سالب)' });
    });
    return { groups: out, glass: glass, acc: acc, weight: totalWeight, metres: R(totalMetres), items: itemsOut, warnings: warnings };
  }

  function glassArea(glass, S) {
    var a = 0;
    glass.forEach(function (g) { a += ceil5(g.w) * ceil5(g.h) / 10000 * g.qty; });
    return a;
  }

  function unitPrice(sec, it, S) {
    if (it && +it.price > 0) return +it.price;
    return sec.priceM2 != null && sec.priceM2 !== '' ? +sec.priceM2 : 0;
  }
  function pricing(job, plan, ctx) {
    var S = ctx.S, rows = [], tArea = 0, tCost = 0;
    var gArea = glassArea(plan.glass, S);
    plan.items.forEach(function (o, i) {
      if (!o) return;
      var it = job.items[i], area = it.w * it.h / 10000;
      var billArea = Math.max(area, S.minArea || 0);
      var up = unitPrice(o.sec, it, S), m2 = R(billArea * up) * o.qty;
      rows.push({ idx: i, area: area, billArea: billArea, unit: up, m2price: m2 });
      tArea += m2;
    });
    // actual cost
    var gp = 0;
    plan.glass.forEach(function (g) {
      var gt = (ctx.S.glassTypes || []).filter(function (x) { return x.name === g.type; })[0];
      gp += ceil5(g.w) * ceil5(g.h) / 10000 * g.qty * (gt ? gt.price : 0);
    });
    var a = plan.acc, A = S.acc;
    var accCost = (a.wheels || 0) * A.wheel + (a.locks || 0) * A.lock + (a.stoppers || 0) * A.stopper +
      (a.hinges || 0) * A.hinge + (a.handles || 0) * A.handle + (a.rubberM || 0) * A.rubberM + (a.screenM || 0) * A.screenM;
    var alCost = 0;
    plan.items.forEach(function (o) {
      if (!o) return;
      var pm = (o.sec && o.sec.pricePerM != null && o.sec.pricePerM !== '') ? +o.sec.pricePerM : (+S.pricePerM || 0);
      alCost += (o.metres || 0) * pm;
    });
    var totalAreaAll = 0;
    plan.items.forEach(function (o, i) { if (o) totalAreaAll += job.items[i].w * job.items[i].h / 10000 * o.qty; });
    var labor = totalAreaAll * (S.laborM2 || 0), install = totalAreaAll * (S.installM2 || 0);
    var cost = alCost + gp + accCost + labor + install;
    var costWithMargin = cost * (1 + (S.marginPct || 0) / 100);
    var base = tArea;
    var disc = +job.discount || 0;
    return { rows: rows, m2Total: tArea, alCost: alCost, profileMetres: R(plan.metres || 0), glassCost: gp, accCost: accCost, labor: labor, install: install,
      cost: cost, costWithMargin: costWithMargin, base: base, discount: disc, total: Math.max(0, base - disc), glassArea: gArea, areaAll: totalAreaAll };
  }

  // ---- 2D glass cutting (guillotine) ----
  // rects: [{w,h,ref,type}] individual panes (already expanded per pane).
  // opts: {sheetW, sheetH, kerf, minOff, offcuts:[{id,w,h,type}],
  //   newSheets:[{type,qty}], mode:'offcut'|'new'}.
  // Kerf is reserved on the right/bottom of every piece, so placed pieces
  // never overlap. Rotation (90 deg) is allowed. Packing is best-fit
  // guillotine: good in practice, not provably optimal.
  function glassCut2D(rects, opts) {
    var o = opts || {};
    var SW = +o.sheetW || 160, SH = +o.sheetH || 200, kerf = +o.kerf || 0, minOff = +o.minOff || 20;
    var mode = o.mode === 'new' ? 'new' : 'offcut';
    var offs = (o.offcuts || []).slice();
    var pieces = [];
    (rects || []).forEach(function (r, i) {
      if (!(+r.w > 0) || !(+r.h > 0)) return;
      pieces.push({ w: +r.w, h: +r.h, ref: r.ref != null ? r.ref : (i + 1), type: r.type || '' });
    });
    pieces.sort(function (a, b) { return (b.w * b.h - a.w * a.h) || (Math.max(b.w, b.h) - Math.max(a.w, a.h)); });
    var sheets = [], unplaced = [], usedOffIds = [], newUsed = {}, seq = 0;
    function fitsSheet(w, h) { return (w + kerf <= SW + 1e-9 && h + kerf <= SH + 1e-9) || (h + kerf <= SW + 1e-9 && w + kerf <= SH + 1e-9); }
    function fitsRect(w, h, rw, rh) { return (w + kerf <= rw + 1e-9 && h + kerf <= rh + 1e-9) || (h + kerf <= rw + 1e-9 && w + kerf <= rh + 1e-9); }
    function tryPlace(sh, p) {
      var best = null;
      sh.free.forEach(function (f, fi) {
        [[p.w, p.h, false], [p.h, p.w, true]].forEach(function (o2) {
          if (p.w === p.h && o2[2]) return;
          var ew = o2[0] + kerf, eh = o2[1] + kerf;
          if (ew <= f.w + 1e-9 && eh <= f.h + 1e-9) {
            var left = f.w * f.h - ew * eh;
            if (!best || left < best.left - 1e-9) best = { fi: fi, f: f, w: o2[0], h: o2[1], rot: o2[2], left: left, ew: ew, eh: eh };
          }
        });
      });
      if (!best) return false;
      var f = best.f;
      sh.free.splice(best.fi, 1);
      sh.pieces.push({ x: R(f.x), y: R(f.y), w: best.w, h: best.h, rotated: best.rot, ref: p.ref, type: p.type });
      var right = { x: f.x + best.ew, y: f.y, w: f.w - best.ew, h: best.eh };
      var bottom = { x: f.x, y: f.y + best.eh, w: f.w, h: f.h - best.eh };
      [right, bottom].forEach(function (r) { if (r.w > 0.01 && r.h > 0.01) sh.free.push(r); });
      sh.free = sh.free.filter(function (a, i) { return !sh.free.some(function (b, j) { return i !== j && a.x >= b.x - 1e-9 && a.y >= b.y - 1e-9 && a.x + a.w <= b.x + b.w + 1e-9 && a.y + a.h <= b.y + b.h + 1e-9; }); });
      return true;
    }
    function openSheet(kind, src) {
      var sh = { id: 'sh' + (++seq), kind: kind, type: src.type || '', w: +src.w, h: +src.h, label: src.label || '', offId: src.id || null, pieces: [], free: [{ x: 0, y: 0, w: +src.w, h: +src.h }] };
      sheets.push(sh); return sh;
    }
    pieces.forEach(function (p) {
      if (!fitsSheet(p.w, p.h)) { unplaced.push(p); return; }
      var placed = false, i;
      for (i = 0; i < sheets.length; i++) { if (sheets[i].type === p.type && tryPlace(sheets[i], p)) { placed = true; break; } }
      if (placed) return;
      if (mode === 'offcut') {
        var cands = offs.filter(function (c) { return (c.type || '') === p.type && usedOffIds.indexOf(c.id) < 0 && fitsRect(p.w, p.h, +c.w, +c.h); });
        cands.sort(function (a, b) { return (+a.w * +a.h) - (+b.w * +b.h); });
        if (cands.length) {
          var c = cands[0];
          usedOffIds.push(c.id);
          var sh = openSheet('offcut', { id: c.id, w: +c.w, h: +c.h, type: c.type, label: 'فضلة ' + c.w + '×' + c.h });
          if (tryPlace(sh, p)) { placed = true; }
        }
      }
      if (!placed) {
        var sh2 = openSheet('new', { w: SW, h: SH, type: p.type, label: 'لوح ' + SW + '×' + SH });
        newUsed[p.type] = (newUsed[p.type] || 0) + 1;
        if (!tryPlace(sh2, p)) { sheets.pop(); newUsed[p.type]--; unplaced.push(p); }
      }
    });
    var totalArea = 0, usedArea = 0, cutLen = 0, placedCount = 0, newOffcuts = [];
    sheets.forEach(function (sh) {
      var ua = 0;
      sh.pieces.forEach(function (p) { ua += p.w * p.h; cutLen += p.w + p.h; placedCount++; });
      sh.usedArea = R(ua); sh.wasteArea = R(sh.w * sh.h - ua);
      totalArea += sh.w * sh.h; usedArea += ua;
      sh.free.forEach(function (f) { if (f.w >= minOff - 1e-9 && f.h >= minOff - 1e-9) newOffcuts.push({ w: R(f.w), h: R(f.h), type: sh.type, fromSheet: sh.id }); });
    });
    var stats = { sheets: sheets.length, newSheets: sheets.filter(function (s) { return s.kind === 'new'; }).length, offcutSheets: sheets.filter(function (s) { return s.kind === 'offcut'; }).length,
      totalArea: R(totalArea), usedArea: R(usedArea), usedPct: totalArea ? R(usedArea / totalArea * 100) : 0,
      wasteArea: R(totalArea - usedArea), wastePct: totalArea ? R((totalArea - usedArea) / totalArea * 100) : 0,
      cuts: placedCount, cutLength: R(cutLen), unplaced: unplaced.length, pieces: pieces.length };
    return { sheets: sheets, unplaced: unplaced, usedOffIds: usedOffIds, newUsed: newUsed, newOffcuts: newOffcuts, stats: stats };
  }

  // Expand plan.glass into individual panes (type 'بدون' has no glass to cut).
  function glassRectsFromPlan(plan) {
    var out = [];
    (plan.glass || []).forEach(function (g) {
      if (g.type === 'بدون') return;
      var n = +g.sheets || 0, i;
      for (i = 0; i < n; i++) out.push({ w: +g.w, h: +g.h, ref: g.ref, type: g.type || '' });
    });
    return out;
  }

  return { itemBreakdown: itemBreakdown, pvcBreakdown: pvcBreakdown, cutGroup: cutGroup, cutGroupBest: cutGroupBest, planJob: planJob, pricing: pricing, weightKg: weightKg, netSize: netSize, R: R, ceil5: ceil5, glassArea: glassArea, unitPrice: unitPrice, glassCut2D: glassCut2D, glassRectsFromPlan: glassRectsFromPlan };
})();
if (typeof module !== 'undefined') module.exports = AluEngine;
