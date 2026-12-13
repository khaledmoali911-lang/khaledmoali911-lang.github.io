window.LIBDATA = window.LIBDATA || [];  /* PVC MASTER: no aluminium reference library in this build */
// PVC MASTER extensions (v10.2+): PWA, status flow, send warnings, backups, quote branding
var APP_VER = '2.0.0-beta.11';
STATUS = ['مسودة', 'قيد التصنيع', 'تم التركيب', 'أُرسل للعميل', 'معتمد من العميل', 'ملغي'];
var STATUS_ORDER = [0, 3, 4, 1, 2, 5];
function jobDone(j) { return j.status === 2 || j.status === 5; }

// ---------- send warnings ----------
function quoteIssues(j, plan) {
  var out = [], p = E.pricing(j, plan, ctx(j.applied ? j.applied.offcutsBefore : null, j));
  if (!j.client) out.push('اسم العميل فاضي');
  j.items.forEach(function (it, i) { if (!(+it.w > 0 && +it.h > 0)) out.push('بند #' + (i + 1) + ' مقاسه صفر ومش هيتحسب'); });
  p.rows.forEach(function (r) { if (!r.unit) out.push('بند #' + (r.idx + 1) + ' من غير سعر متر (هيتحسب صفر)'); });
  plan.groups.forEach(function (g) { if (g.errors && g.errors.length) out.push('قطعة أطول من العود في ' + g.sectorName + ' ' + g.role); });
  try { var gp = glassPlanFor(j, plan); if (gp.unplaced && gp.unplaced.length) out.push('فيه قطع زجاج مش داخلة في اللوح'); } catch (e) { }
  if (!(p.total > 0)) out.push('الإجمالي صفر');
  return out;
}
function sendOK() {
  var j = job(), is = quoteIssues(j, curPlan());
  if (!is.length) return true;
  return confirm('⚠️ تنبيه قبل الإرسال:\n- ' + is.join('\n- ') + '\n\nتكمل الإرسال برضه؟');
}
function markSent() { var j = job(); if (j && j.status === 0) { j.status = 3; save(); } }
function sendQuoteWA() { if (!sendOK()) return; whatsapp(quoteText(job(), curPlan())); markSent(); render(); }
function sendQuoteClient() { if (!sendOK()) return; whatsappToClient(); markSent(); render(); }
function sendQuotePDF() { if (!sendOK()) return; printHtml(quoteHtml(job(), curPlan()), 'عرض سعر'); markSent(); render(); }
/* ---------- إرسال عرض السعر PDF على واتساب (10.9.19) ---------- */
function quoteShareMsg(j) {
  var S = DB.settings, c = ((j && j.client) || '').trim();
  var out = ['السلام عليكم،', (S.company || 'الورشة')];
  out.push(c ? ('عرض سعر: ' + c) : 'عرض سعر للشغلانة');
  out.push('عرض السعر مرفق PDF.');
  return out.join('\n');
}
function waOpen(phone, msg) {
  var t = encodeURIComponent(msg || '');
  var url = phone ? ('https://wa.me/' + phone + '?text=' + t) : ('https://wa.me/?text=' + t);
  var w = window.open(url, '_blank');
  if (!w) { try { location.href = url; } catch (e) {} }
}
function quoteFileName(j) {
  var d = new Date();
  var iso = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  var c = ((j && j.client) || '').trim() || 'بدون اسم';
  var n = ('عرض سعر - ' + c + ' - ' + iso).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (n.length > 60) n = n.slice(0, 60).trim();
  return n || 'عرض سعر';
}
function sendQuoteWhatsApp() {
  var j = job(); if (!j) return;
  var html = quoteHtml(j, curPlan());
  var name = quoteFileName(j);
  var msg = quoteShareMsg(j), phone = normPhone(j.phone);
  /* 1) 10.9.21: التطبيق بيحفظ الملف في Downloads ويفتح شات العميل بالرسالة جاهزة */
  if (window.Android && typeof Android.saveQuotePdf === 'function') {
    try { Android.saveQuotePdf(html, name, phone || '', msg); markSent(); render(); return; } catch (e) { }
  }
  /* 2) نسخة أقدم من التطبيق: شيت المشاركة بالملف */
  if (window.Android && typeof Android.shareQuotePdf === 'function') {
    try { Android.shareQuotePdf(html, name, phone || '', msg); markSent(); render(); return; } catch (e) { }
  }
  /* 3) المتصفح: نجهز PDF من الطباعة + ننسخ الرسالة + نفتح شات العميل */
  try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(msg); } catch (e) { }
  printHtml(html, 'عرض سعر');
  alert('الرسالة اتنسخت في الحافظة — احفظ الـ PDF من الطباعة وارفقه في الشات.');
  setTimeout(function () { waOpen(phone, msg); }, 900);
  markSent(); render();
}
function sendWorkshopWA() { if (!sendOK()) return; whatsapp(workshopText(job(), curPlan())); }
function sendWorkshopPDF() { if (!sendOK()) return; printHtml(workshopHtml(job(), curPlan()), 'ورقة تقطيع'); }
function exportView(j, plan) {
  if (!j.items.length) return '<p class="muted">أضف بنودًا أولاً.</p>';
  var num = normPhone(j.phone), is = quoteIssues(j, plan), h = '';
  if (is.length) h += '<div class="err">⚠️ راجع قبل الإرسال:<br>' + is.map(function (x) { return '• ' + esc(x); }).join('<br>') + '</div>';
  h += '<div class="card"><h3>عرض سعر للعميل</h3><div class="muted">واتساب: عرض السعر PDF' + (num ? ' — هيتبعت لرقم العميل ' + esc(j.phone) + ' مباشرة' : ' — اكتب رقم العميل في بيانات العميل عشان يتبعت له مباشرة، وإلا هيفتح اختيار المحادثة') + '</div><div class="btns"><button class="btn w" onclick="sendQuoteWhatsApp()">📤 إرسال على واتساب</button><button class="btn" onclick="sendQuotePDF()">📄 عرض سعر PDF / طباعة</button></div><div class="muted">📎 الملف بيتحفظ في مجلد Download/PVC MASTER — واتساب مش بيسمح نرفقه لوحده، هتدوس 📎 وتختار أحدث ملف.</div><div class="muted">لما تبعت العرض والحالة «مسودة» بتتحول تلقائي لـ«أُرسل للعميل».</div></div>';
  h += '<div class="card"><h3>ورقة تقطيع للورشة</h3><div class="btns"><button class="btn w" onclick="sendWorkshopWA()">واتساب</button><button class="btn" onclick="sendWorkshopPDF()">PDF / طباعة</button></div></div>';
  return h;
}

// ---------- backup ----------
function backup() {
  var s = JSON.stringify(DB), name = 'alu-master-backup-' + new Date().toISOString().slice(0, 10) + '.json';
  DB.settings.lastBackup = Date.now(); save();
  if (window.Android) Android.shareFile(name, s); else { var a = document.createElement('a'); a.href = 'data:application/json;charset=utf-8,' + encodeURIComponent(s); a.download = name; a.click(); }
  render();
}
function snapKeys() { var k = []; try { for (var i = 0; i < localStorage.length; i++) { var n = localStorage.key(i); if (n && n.indexOf('alu.snap.') === 0) k.push(n); } } catch (e) { } return k.sort(); }
function autoSnap() {
  try {
    if (!DB || !DB.jobs || !DB.jobs.length) return;
    var key = 'alu.snap.' + todayISO(); if (localStorage.getItem(key)) return;
    try { localStorage.setItem(key, JSON.stringify(DB)); }
    catch (e) { snapKeys().forEach(function (k) { localStorage.removeItem(k); }); localStorage.setItem(key, JSON.stringify(DB)); }
    var ks = snapKeys(); while (ks.length > 5) localStorage.removeItem(ks.shift());
  } catch (e) { }
}
function restoreSnap(k) {
  var raw = null; try { raw = localStorage.getItem(k); } catch (e) { }
  if (!raw) { alert('النسخة مش موجودة'); return; }
  if (!confirm('هترجع كل البيانات زي ما كانت يوم ' + fmtDate(k.replace('alu.snap.', '')) + ' وأي تعديل بعده هيتمسح. تكمل؟')) return;
  var cur = JSON.stringify(DB);
  try { localStorage.setItem('alu.snap.before-restore', cur); } catch (e) { }
  localStorage.setItem(KEY, raw); load(); save(); UI.jobId = null; render(); alert('تم الاسترجاع');
}
function backupBanner() {
  if (!DB.jobs.length) return '';
  var lb = +DB.settings.lastBackup || 0, days = lb ? Math.floor((Date.now() - lb) / 864e5) : null;
  if (lb && days < 7) return '';
  return '<div class="warn">💾 ' + (lb ? 'آخر نسخة احتياطية من ' + days + ' يوم.' : 'لسه معملتش نسخة احتياطية.') + ' ابعت نسخة لنفسك على واتساب أو Drive عشان بياناتك ما تضيعش. <div class="btns"><button class="btn g sm" onclick="backup()">💾 نسخة احتياطية الآن</button></div></div>';
}
function snapCard() {
  var ks = snapKeys().filter(function (k) { return /^alu\.snap\.\d{4}-/.test(k); }).reverse();
  var h = '<div class="card"><h3>🛟 نسخ تلقائية على التليفون</h3><div class="muted">التطبيق بيحفظ نسخة تلقائية كل يوم تفتحه فيه (آخر 5 أيام). مفيدة لو مسحت حاجة بالغلط. ما بتغنيش عن النسخة الاحتياطية الخارجية.</div>';
  h += ks.length ? ks.map(function (k) { return '<div class="btns"><button class="btn s sm" onclick="restoreSnap(\'' + k + '\')">↩️ استرجاع نسخة ' + fmtDate(k.replace('alu.snap.', '')) + '</button></div>'; }).join('') : '<div class="muted">لسه مفيش نسخ.</div>';
  return h + '</div>';
}

// ---------- quote branding ----------
function brandCard() {
  var S = DB.settings;
  return '<div class="card"><h3>🧾 شكل عرض السعر</h3><div class="muted">الشعار والشروط بتظهر في عرض السعر (واتساب و PDF).</div><label>شعار الورشة</label>' + (S.logo ? '<img src="' + S.logo + '" style="max-height:70px;display:block;margin:6px 0">' : '') + '<div class="btns"><button class="btn s" onclick="$(\'logoin\').click()">' + (S.logo ? 'تغيير الشعار' : 'اختيار شعار') + '</button>' + (S.logo ? '<button class="btn r sm" onclick="DB.settings.logo=\'\';save();render()">حذف الشعار</button>' : '') + '</div><input id="logoin" type="file" accept="image/*" style="display:none" onchange="setLogo(this)"><label>مدة صلاحية العرض (يوم) — فاضي = من غير</label><input type="number" inputmode="numeric" value="' + (S.validDays || '') + '" onchange="setS(\'validDays\',+this.value)"><label>شروط الدفع والتسليم (تظهر آخر العرض)</label><textarea rows="3" onchange="setS(\'terms\',this.value)" placeholder="مثال: 50% عربون، والباقي عند التسليم">' + esc(S.terms || '') + '</textarea></div>';
}
function setLogo(inp) {
  var f = inp.files && inp.files[0]; if (!f) return; var r = new FileReader();
  r.onload = function () { var im = new Image(); im.onload = function () { var m = 240, k = Math.min(1, m / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); DB.settings.logo = c.toDataURL('image/png'); save(); render(); }; im.onerror = function () { alert('الصورة غير صالحة'); }; im.src = r.result; };
  r.readAsDataURL(f);
}
function termsText() { var S = DB.settings, t = []; if (+S.validDays > 0) t.push('العرض صالح لمدة ' + S.validDays + ' يوم'); if (S.terms && S.terms.trim()) t.push(S.terms.trim()); return t; }
var _quoteText0 = quoteText;
quoteText = function (j, plan) { var t = _quoteText0(j, plan), x = termsText(); return x.length ? t + '\n\n' + x.join('\n') : t; };
var _quoteHtml0 = quoteHtml;
quoteHtml = function (j, plan) {
  var h = _quoteHtml0(j, plan), S = DB.settings, x = termsText();
  if (S.logo) h = h.replace('<body>', '<body><img src="' + S.logo + '" style="max-height:70px;float:left;margin:0 0 8px 8px">');
  if (x.length) h = h.replace('</body>', '<div class="small" style="margin-top:14px;border-top:1px solid #ccc;padding-top:6px">' + x.map(esc).join('<br>') + '</div></body>');
  return h;
};

// ---------- PWA ----------
var _deferredInstall = null;
window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); _deferredInstall = e; if (UI.tab === 'settings') render(); });
window.addEventListener('appinstalled', function () { _deferredInstall = null; });
function doInstall() { if (_deferredInstall) { _deferredInstall.prompt(); _deferredInstall = null; } }
// support button (always visible in settings): opens the PVC MASTER Facebook page
function supportOpen() { try { if (window.Android && Android.openUrl) Android.openUrl('https://www.facebook.com/profile.php?id=61597164630342'); else window.open('https://www.facebook.com/profile.php?id=61597164630342', '_blank'); } catch (e) { } }
function supportCard() {
  return '<div class="card" style="text-align:center"><b style="font-size:17px">🛠️ الدعم الفني</b><div class="muted" style="margin-top:6px;font-size:14px">عندك مشكلة أو سؤال عن التطبيق؟ ابعتلنا على صفحة الفيسبوك وهنرد عليك.</div><div class="btns" style="margin-top:10px;justify-content:center"><button class="btn" style="background:#1877F2;color:#fff" onclick="supportOpen()">📘 صفحة PVC MASTER على فيسبوك</button></div></div>';
}
function installCard() {  if (window.Android) return '';
  var standalone = window.matchMedia && matchMedia('(display-mode: standalone)').matches;
  if (standalone) return '<div class="card"><div class="muted">✅ التطبيق متثبت وشغال كتطبيق.</div></div>';
  return '<div class="card"><h3>📲 تثبيت التطبيق من غير APK</h3>' + (_deferredInstall ? '<div class="btns"><button class="btn g" onclick="doInstall()">تثبيت على الشاشة الرئيسية</button></div>' : '<div class="muted">من كروم: اضغط ⋮ ثم «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية». هيشتغل زي أي تطبيق وحتى من غير نت.</div>') + '</div>';
}
if ('serviceWorker' in navigator && location.protocol === 'https:') { try { navigator.serviceWorker.register('sw.js'); } catch (e) { } }

// ---------- render hook ----------
var _render0 = render;
render = function () {
  _render0();
  try {
    var app = $('app');
    if (UI.tab === 'jobs' && !UI.jobId) { var b = backupBanner(); if (b) { var hero = app.querySelector('.hero'); if (hero) hero.insertAdjacentHTML('afterend', b); else app.insertAdjacentHTML('afterbegin', b); } }
    if (UI.tab === 'settings') app.insertAdjacentHTML('beforeend', brandCard() + supportCard() + installCard() + snapCard() + '<div class="card" style="text-align:center"><b style="font-size:18px">PVC MASTER إصدار ' + APP_VER + '</b><div class="btns" style="margin-top:10px;justify-content:center"><button class="btn g" onclick="updCheck(true)">البحث عن تحديث</button></div><div class="muted" style="margin-top:8px;font-size:13px">لما يظهر تحديث جديد: دوس تحديث، نزّل الملف من اللينك وافتحه — هيتثبت فوق الحالي وبياناتك ومشاريعك هتفضل زي ما هي.</div></div>');
    autoSnap();
  } catch (e) { }
};

// ================= v10.3: client ledger, profit, shopping list =================
function planOf(j) { return planJobX(j, ctx(j.applied ? j.applied.offcutsBefore : null, j)); }
function clientKey(j) { var n = normPhone(j.phone); return n ? 'p:' + n : 'n:' + String(j.client || '').trim().toLowerCase(); }
function clientGroups() {
  var m = {}, order = [];
  DB.jobs.forEach(function (j) { if (j.status === 5) return; var k = clientKey(j); if (!m[k]) { m[k] = { key: k, name: j.client || 'بدون اسم', phone: j.phone || '', jobs: [] }; order.push(k); } m[k].jobs.push(j); if (!m[k].phone && j.phone) m[k].phone = j.phone; });
  return order.map(function (k) { var g = m[k]; g.total = g.jobs.reduce(function (a, j) { return a + jobTotal(j); }, 0); g.paid = g.jobs.reduce(function (a, j) { return a + jobPaid(j); }, 0); g.rem = g.total - g.paid; return g; }).filter(function (g) { return g.total || g.paid; }).sort(function (a, b) { return b.rem - a.rem; });
}
function jobLabel(j) { return (j.type || 'مشروع') + (j.address ? ' - ' + j.address : '') + (j.measureDate ? ' (' + fmtDate(j.measureDate) + ')' : ''); }
function clientText(g, short) {
  var S = DB.settings, t;
  if (short) {
    t = 'السلام عليكم ' + g.name + '،\nتذكير ودي من ' + (S.company || 'الورشة') + ': المتبقي على حضرتك ' + money(g.rem) + ' جنيه (إجمالي ' + money(g.total) + '، مدفوع ' + money(g.paid) + ').' + (S.phone ? '\nللتواصل: ' + S.phone : '') + '\nشكراً لتعاملكم معنا.';
    return t;
  }
  t = '*كشف حساب - ' + (S.company || '') + '*\nالعميل: ' + g.name + '\n\n*المشاريع:*\n';
  g.jobs.forEach(function (j, i) { var tt = jobTotal(j), pp = jobPaid(j); t += (i + 1) + ') ' + jobLabel(j) + ': إجمالي ' + money(tt) + ' | مدفوع ' + money(pp) + ' | باقي ' + money(tt - pp) + '\n'; });
  var pays = []; g.jobs.forEach(function (j) { (j.pays || []).forEach(function (x) { pays.push(x); }); });
  pays.sort(function (a, b) { return paySortKey(a) < paySortKey(b) ? -1 : 1; });
  if (pays.length) { t += '\n*الدفعات:*\n'; pays.forEach(function (x) { t += (isISODate(x.date) ? fmtDate(x.date) : (x.date || '')) + ' - ' + (x.k === 'dep' ? 'عربون' : 'تسديد') + ': ' + money(x.amt) + (x.note ? ' (' + x.note + ')' : '') + '\n'; }); }
  t += '\nالإجمالي: ' + money(g.total) + ' | المدفوع: ' + money(g.paid) + '\n*المتبقي: ' + money(g.rem) + ' جنيه*';
  return t;
}
function clientHtml(g) {
  var S = DB.settings, h = '<html dir="rtl"><head><meta charset="utf-8"><style>body{font-family:sans-serif;font-size:14px;padding:16px;line-height:1.6}h1{font-size:20px;color:#0f3d66}table{width:100%;border-collapse:collapse;margin:6px 0}td,th{border:1px solid #888;padding:6px;text-align:right}th{background:#e8edf2}.tot{font-size:18px;font-weight:bold}</style></head><body>';
  if (S.logo) h += '<img src="' + S.logo + '" style="max-height:60px;float:left">';
  h += '<h1>كشف حساب — ' + esc(S.company || '') + '</h1><div>العميل: <b>' + esc(g.name) + '</b>' + (g.phone ? ' · ' + esc(g.phone) : '') + '</div><div>التاريخ: ' + fmtDate(todayISO()) + '</div>';
  h += '<table><tr><th>المشروع</th><th>الإجمالي</th><th>المدفوع</th><th>الباقي</th></tr>' + g.jobs.map(function (j) { var tt = jobTotal(j), pp = jobPaid(j); return '<tr><td>' + esc(jobLabel(j)) + '</td><td>' + money(tt) + '</td><td>' + money(pp) + '</td><td>' + money(tt - pp) + '</td></tr>'; }).join('') + '</table>';
  var pays = []; g.jobs.forEach(function (j) { (j.pays || []).forEach(function (x) { pays.push(x); }); }); pays.sort(function (a, b) { return paySortKey(a) < paySortKey(b) ? -1 : 1; });
  if (pays.length) h += '<h3>الدفعات</h3><table><tr><th>التاريخ</th><th>النوع</th><th>المبلغ</th><th>ملاحظة</th></tr>' + pays.map(function (x) { return '<tr><td>' + (isISODate(x.date) ? fmtDate(x.date) : esc(x.date || '')) + '</td><td>' + (x.k === 'dep' ? 'عربون' : 'تسديد') + '</td><td>' + money(x.amt) + '</td><td>' + esc(x.note || '') + '</td></tr>'; }).join('') + '</table>';
  return h + '<div class="tot">الإجمالي ' + money(g.total) + ' · المدفوع ' + money(g.paid) + ' · المتبقي ' + money(g.rem) + ' جنيه</div></body></html>';
}
function cgFind(i) { return clientGroups()[i]; }
function cgSend(i, short) { var g = cgFind(i); if (!g) return; var t = clientText(g, short), n = normPhone(g.phone); if (n) whatsappTo(n, t); else whatsapp(t); }
function cgPDF(i) { var g = cgFind(i); if (g) printHtml(clientHtml(g), 'كشف حساب'); }
function clientsView() {
  var gs = clientGroups();
  if (!gs.length) return '<p class="muted">مفيش حسابات عملاء بعد.</p>';
  return gs.map(function (g, i) {
    return '<div class="card"><b>' + esc(g.name) + '</b>' + (g.phone ? ' <span class="muted ltr">' + esc(g.phone) + '</span>' : '') + '<div class="muted">' + g.jobs.length + ' مشروع · إجمالي ' + money(g.total) + ' · مدفوع ' + money(g.paid) + '</div><div class="big" style="color:' + (g.rem > 0 ? '#c0392b' : '#1f8a4c') + '">' + (g.rem > 0 ? 'باقي ' + money(g.rem) + ' ج' : 'مسدد ✓') + '</div>'
      + g.jobs.map(function (j) { var tt = jobTotal(j), pp = jobPaid(j); return '<div class="muted" style="cursor:pointer" onclick="UI.tab=\'jobs\';UI.sub=\'pay\';UI.jobId=\'' + j.id + '\';render()">• ' + esc(jobLabel(j)) + ': ' + money(tt - pp) + ' باقي ›</div>'; }).join('')
      + '<div class="btns">' + (g.rem > 0 ? '<button class="btn w sm" onclick="cgSend(' + i + ',1)">💬 تذكير بالمتبقي</button>' : '') + '<button class="btn w sm" onclick="cgSend(' + i + ',0)">💬 كشف حساب واتساب</button><button class="btn sm" onclick="cgPDF(' + i + ')">📄 كشف PDF</button></div></div>';
  }).join('');
}

// ---- cost & profit ----
function jobFin(j) {
  var plan = planOf(j), p = E.pricing(j, plan, ctx(j.applied ? j.applied.offcutsBefore : null, j)), total = jobTotal(j);
  var ax = aluCostX(plan); if (ax != null) { p.cost += ax - p.alCost; p.alCost = ax; }
  var tr = (+DB.settings.transAl || 0) + (+DB.settings.transGlass || 0); p.trans = tr; if (tr) p.cost += tr;
  p.costWithMargin = p.cost * (1 + (+DB.settings.marginPct || 0) / 100);
  return { plan: plan, p: p, total: total, cost: p.cost, profit: total - p.cost, margin: total > 0 ? (total - p.cost) / total * 100 : 0 };
}
function costCard(j, plan) {
  if (!j.items.length) return '';
  var f = jobFin(j), p = f.p;
  return '<div class="card" style="border:2px solid #7a4fb3"><h3>📊 التكلفة والربح (تقديري)</h3><table>'
    + '<tr><td>بي في سي (وزن × سعر الكيلو)</td><td><b>' + money(p.alCost) + '</b></td></tr><tr><td>زجاج</td><td><b>' + money(p.glassCost) + '</b></td></tr><tr><td>إكسسوارات</td><td><b>' + money(p.accCost) + '</b></td></tr><tr><td>مصنعية</td><td><b>' + money(p.labor) + '</b></td></tr><tr><td>تركيب</td><td><b>' + money(p.install) + '</b></td></tr>' + (p.trans ? '<tr><td>نقل (بي في سي + زجاج)</td><td><b>' + money(p.trans) + '</b></td></tr>' : '')
    + '<tr><td><b>إجمالي التكلفة</b></td><td><b>' + money(f.cost) + '</b></td></tr><tr><td><b>سعر البيع للعميل</b></td><td><b>' + money(f.total) + '</b></td></tr></table><div class="big" style="color:' + (f.profit >= 0 ? '#1f8a4c' : '#c0392b') + '">' + (f.profit >= 0 ? 'ربح ' : 'خسارة ') + money(Math.abs(f.profit)) + ' ج (' + n1(f.margin) + '%)</div><div class="muted">الأرقام تقريبية حسب أسعار التكلفة في الإعدادات («تكاليف لحساب الربح») وأوزان القطاعات. راجعها قبل ما تعتمد عليها.</div></div>';
}
var _priceView0 = priceView;
priceView = function (j, plan) { return _priceView0(j, plan); };
function profitView() {
  var rows = DB.jobs.filter(function (j) { return j.status !== 5 && j.items.length; }).map(function (j) { try { var f = jobFin(j); f.j = j; return f; } catch (e) { return null; } }).filter(Boolean);
  if (!rows.length) return '<p class="muted">مفيش مشاريع.</p>';
  var T = rows.reduce(function (a, f) { a.t += f.total; a.c += f.cost; return a; }, { t: 0, c: 0 });
  var h = '<div class="card"><div class="muted">إجمالي البيع</div><div class="big">' + money(T.t) + ' ج</div><div class="muted">إجمالي التكلفة (تقديري)</div><div class="big">' + money(T.c) + ' ج</div><div class="muted">الربح المتوقع</div><div class="big" style="color:' + (T.t - T.c >= 0 ? '#1f8a4c' : '#c0392b') + '">' + money(T.t - T.c) + ' ج' + (T.t > 0 ? ' (' + n1((T.t - T.c) / T.t * 100) + '%)' : '') + '</div></div>';
  h += rows.sort(function (a, b) { return a.profit - b.profit; }).map(function (f) { return '<div class="card" onclick="UI.tab=\'jobs\';UI.sub=\'price\';UI.jobId=\'' + f.j.id + '\';render()"><b>' + esc(f.j.client || 'بدون اسم') + '</b> <span class="tag st' + (f.j.status + 1) + '">' + STATUS[f.j.status] + '</span><div class="muted">بيع ' + money(f.total) + ' · تكلفة ' + money(f.cost) + '</div><div style="font-weight:bold;color:' + (f.profit >= 0 ? '#1f8a4c' : '#c0392b') + '">' + (f.profit >= 0 ? 'ربح ' : 'خسارة ') + money(Math.abs(f.profit)) + ' ج (' + n1(f.margin) + '%)</div></div>'; }).join('');
  return h + '<div class="muted">مرتبة من الأقل ربحاً. الأرقام تقديرية.</div>';
}
function costSettingsCard() {
  var S = DB.settings, A = S.acc || {};
  function f(lbl, k, isAcc) { return '<div><label>' + lbl + '</label><input type="number" inputmode="decimal" value="' + (isAcc ? A[k] : S[k]) + '" onchange="' + (isAcc ? 'setA' : 'setS') + '(\'' + k + '\',+this.value)"></div>'; }
  return '<div class="card"><h3>💵 تكاليف لحساب الربح</h3><div class="muted">بتستخدم في كارت «التكلفة والربح» وتبويب الربح. مش بتغير سعر العميل.</div><div class="row">' + f('سعر كيلو البي في سي', 'kgPrice') + f('مصنعية للمتر²', 'laborM2') + f('تركيب للمتر²', 'installM2') + '</div><div class="row">' + f('نقل بي في سي (للمشروع)', 'transAl') + f('نقل زجاج (للمشروع)', 'transGlass') + '</div><div class="row">' + f('عجلة', 'wheel', 1) + f('سكاكة', 'lock', 1) + f('مصد', 'stopper', 1) + f('مفصلة', 'hinge', 1) + '</div><div class="row">' + f('مقبض', 'handle', 1) + f('كاوتش للمتر', 'rubberM', 1) + f('سلك للمتر', 'screenM', 1) + '</div><div class="muted">سعر متر الزجاج لكل نوع: من خانة «أنواع الزجاج» (الاسم:السعر).</div></div>';
}

// ---- shopping list ----
function shopData(all) {
  var okSt = all ? [0, 1, 3, 4] : [1, 4], bars = {}, glass = {}, acc = {}, n = 0, errs = 0;
  DB.jobs.forEach(function (j) {
    if (okSt.indexOf(j.status) < 0 || !j.items.length) return; n++;
    try {
      var plan = planOf(j);
      plan.groups.forEach(function (g) { var k = g.sectorId + '|' + (g.color || ''); bars[k] = bars[k] || { sectorId: g.sectorId, color: g.color || '', need: 0 }; bars[k].need += g.newStock; });
      var res = glassPlanFor(j, plan); Object.keys(res.newUsed || {}).forEach(function (t) { glass[t] = (glass[t] || 0) + res.newUsed[t]; });
      var a = plan.acc; [['عجل', 'wheels'], ['سكاكة', 'locks'], ['مصدات', 'stoppers'], ['مفصلات', 'hinges'], ['مقابض', 'handles'], ['كاوتش (م)', 'rubberM'], ['سلك (م)', 'screenM']].forEach(function (r) { if (a[r[1]]) acc[r[0]] = (acc[r[0]] || 0) + a[r[1]]; });
    } catch (e) { errs++; }
  });
  var barRows = Object.keys(bars).map(function (k) { var b = bars[k], have = stockAvail(b.sectorId, b.color); return { name: secName(b.sectorId), color: b.color, need: b.need, have: have, buy: Math.max(0, b.need - have) }; });
  var glassRows = Object.keys(glass).map(function (t) { var have = glassStockOf(t); return { type: t || 'زجاج', need: glass[t], have: have, buy: Math.max(0, glass[t] - have) }; });
  var accRows = Object.keys(acc).map(function (k) { return { name: k, qty: Math.ceil(acc[k] * 10) / 10 }; });
  return { jobs: n, errs: errs, bars: barRows, glass: glassRows, acc: accRows };
}
function shopText(d) {
  var t = '*قائمة المشتريات - ' + (DB.settings.company || '') + '*\n(مشاريع: ' + d.jobs + ')\n\n*أعواد بي في سي (المطلوب شراؤه):*\n';
  var any = false; d.bars.forEach(function (b) { if (b.buy > 0) { any = true; t += '- ' + b.name + ' / ' + b.color + ': ' + b.buy + ' عود (محتاج ' + b.need + '، في المخزن ' + b.have + ')\n'; } }); if (!any) t += 'لا يوجد\n';
  t += '\n*ألواح زجاج:*\n'; any = false; d.glass.forEach(function (g) { if (g.buy > 0) { any = true; t += '- ' + g.type + ': ' + g.buy + ' لوح (محتاج ' + g.need + '، في المخزن ' + g.have + ')\n'; } }); if (!any) t += 'لا يوجد\n';
  t += '\n*إكسسوارات (الإجمالي المطلوب):*\n'; d.acc.forEach(function (a) { t += '- ' + a.name + ': ' + a.qty + '\n'; }); if (!d.acc.length) t += 'لا يوجد\n';
  return t;
}
function shopHtml(d) {
  var h = '<html dir="rtl"><head><meta charset="utf-8"><style>body{font-family:sans-serif;font-size:14px;padding:16px}h1{font-size:20px;color:#0f3d66}table{width:100%;border-collapse:collapse;margin:6px 0}td,th{border:1px solid #888;padding:6px;text-align:right}th{background:#e8edf2}</style></head><body><h1>قائمة المشتريات — ' + esc(DB.settings.company || '') + '</h1><div>' + fmtDate(todayISO()) + ' · عدد المشاريع: ' + d.jobs + '</div>';
  h += '<h3>أعواد بي في سي</h3><table><tr><th>القطاع</th><th>اللون</th><th>محتاج</th><th>في المخزن</th><th>اشتري</th></tr>' + d.bars.map(function (b) { return '<tr><td>' + esc(b.name) + '</td><td>' + esc(b.color) + '</td><td>' + b.need + '</td><td>' + b.have + '</td><td><b>' + b.buy + '</b></td></tr>'; }).join('') + '</table>';
  h += '<h3>ألواح زجاج</h3><table><tr><th>النوع</th><th>محتاج</th><th>في المخزن</th><th>اشتري</th></tr>' + d.glass.map(function (g) { return '<tr><td>' + esc(g.type) + '</td><td>' + g.need + '</td><td>' + g.have + '</td><td><b>' + g.buy + '</b></td></tr>'; }).join('') + '</table>';
  h += '<h3>إكسسوارات</h3><table>' + d.acc.map(function (a) { return '<tr><td>' + esc(a.name) + '</td><td><b>' + a.qty + '</b></td></tr>'; }).join('') + '</table></body></html>';
  return h;
}
function shopView() {
  var d = shopData(!!UI.shopAll);
  var h = '<div class="card"><label style="display:flex;gap:10px;align-items:center;color:#1b2430;font-size:15px"><input type="checkbox"' + (UI.shopAll ? ' checked' : '') + ' onchange="UI.shopAll=this.checked;render()"> احسب كمان المسودات والمُرسَل للعميل</label><div class="muted">بيحسب المشاريع «معتمد من العميل» و«قيد التصنيع» (' + d.jobs + ' مشروع) ويطرح اللي في مخزن الأعواد والألواح. كل مشروع بيتحسب لوحده، فالفضلات اللي هتطلع من مشروع مش بتتخصم من مشروع تاني.</div></div>';
  if (d.errs) h += '<div class="err">⚠️ ' + d.errs + ' مشروع ما اتحسبش (راجع مقاساته).</div>';
  if (!d.jobs) return h + '<p class="muted">مفيش مشاريع بالحالات دي.</p>';
  h += '<div class="card"><h3>أعواد بي في سي</h3>' + (d.bars.length ? '<table><tr><th>القطاع</th><th>اللون</th><th>محتاج</th><th>مخزن</th><th>اشتري</th></tr>' + d.bars.map(function (b) { return '<tr><td>' + esc(b.name) + '</td><td>' + esc(b.color) + '</td><td>' + b.need + '</td><td>' + b.have + '</td><td><b style="color:' + (b.buy ? '#c0392b' : '#1f8a4c') + '">' + b.buy + '</b></td></tr>'; }).join('') + '</table>' : '<div class="muted">لا يوجد</div>') + '</div>';
  h += '<div class="card"><h3>ألواح زجاج</h3>' + (d.glass.length ? '<table><tr><th>النوع</th><th>محتاج</th><th>مخزن</th><th>اشتري</th></tr>' + d.glass.map(function (g) { return '<tr><td>' + esc(g.type) + '</td><td>' + g.need + '</td><td>' + g.have + '</td><td><b style="color:' + (g.buy ? '#c0392b' : '#1f8a4c') + '">' + g.buy + '</b></td></tr>'; }).join('') + '</table>' : '<div class="muted">لا يوجد</div>') + '</div>';
  h += '<div class="card"><h3>إكسسوارات (الإجمالي)</h3>' + (d.acc.length ? '<table>' + d.acc.map(function (a) { return '<tr><td>' + esc(a.name) + '</td><td><b>' + a.qty + '</b></td></tr>'; }).join('') + '</table>' : '<div class="muted">لا يوجد</div>') + '</div>';
  h += '<div class="btns"><button class="btn w" onclick="whatsapp(shopText(shopData(!!UI.shopAll)))">💬 واتساب</button><button class="btn" onclick="printHtml(shopHtml(shopData(!!UI.shopAll)),\'قائمة مشتريات\')">📄 PDF / طباعة</button></div>';
  return h;
}

// ---- accounts tab modes ----
var _acctView0 = acctView;
acctView = function () {
  var m = UI.acctMode || 'job', modes = [['job', 'المشاريع'], ['client', 'العملاء']]; if (UI.acctMode === 'profit' || UI.acctMode === 'shop') UI.acctMode = 'job'; m = UI.acctMode || 'job';
  var bar = '<div class="tabs">' + modes.map(function (x) { return '<button class="' + (m === x[0] ? 'on' : '') + '" onclick="UI.acctMode=\'' + x[0] + '\';render()">' + x[1] + '</button>'; }).join('') + '</div>';
  if (m === 'job') return bar + _acctView0();
  $('title').textContent = 'PVC MASTER - ' + modes.filter(function (x) { return x[0] === m; })[0][1];
  return bar + (m === 'client' ? clientsView() : m === 'profit' ? profitView() : shopView());
};
var _render1 = render;

// ---------- v10.4: window drawing in cutting sheet (#3), piece labels (#7), cloud versions (#10) ----------
// v10.9.6-test.1: item figures drawn in code (SVG + CSS) as cards. Same data as before: opening size, sash size/count, glass size. No calculation is touched.
function winGlass(x, y, w, h, id) {
  if (!(w > 2 && h > 2)) return '';
  var s = '<clipPath id="gc' + id + '"><rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '"/></clipPath><g clip-path="url(#gc' + id + ')">';
  s += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="url(#sky)"/>';
  s += '<ellipse cx="' + (x + w * 0.28) + '" cy="' + (y + h * 0.2) + '" rx="' + (w * 0.2) + '" ry="' + (h * 0.07) + '" fill="#fff" opacity="0.9"/><ellipse cx="' + (x + w * 0.62) + '" cy="' + (y + h * 0.13) + '" rx="' + (w * 0.17) + '" ry="' + (h * 0.055) + '" fill="#fff" opacity="0.85"/>';
  var by = y + h * 0.5;
  s += '<rect x="' + (x + w * 0.5) + '" y="' + (by - h * 0.06) + '" width="' + (w * 0.2) + '" height="' + (h * 0.6) + '" fill="#d9c4a1"/><rect x="' + (x + w * 0.7) + '" y="' + (by + h * 0.04) + '" width="' + (w * 0.22) + '" height="' + (h * 0.5) + '" fill="#c6ae88"/><rect x="' + (x + w * 0.3) + '" y="' + (by + h * 0.12) + '" width="' + (w * 0.22) + '" height="' + (h * 0.4) + '" fill="#e6d7bb"/>';
  s += '<ellipse cx="' + (x + w * 0.15) + '" cy="' + (y + h * 0.88) + '" rx="' + (w * 0.28) + '" ry="' + (h * 0.22) + '" fill="#3f8f45"/><ellipse cx="' + (x + w * 0.5) + '" cy="' + (y + h * 0.96) + '" rx="' + (w * 0.34) + '" ry="' + (h * 0.18) + '" fill="#2f7a37"/><ellipse cx="' + (x + w * 0.88) + '" cy="' + (y + h * 0.9) + '" rx="' + (w * 0.26) + '" ry="' + (h * 0.2) + '" fill="#3a8740"/>';
  s += '<polygon points="' + (x + w * 0.15) + ',' + y + ' ' + (x + w * 0.4) + ',' + y + ' ' + (x + w * 0.05) + ',' + (y + h) + ' ' + x + ',' + (y + h) + ' ' + x + ',' + (y + h * 0.7) + '" fill="#fff" opacity="0.14"/>';
  return s + '</g><rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="none" stroke="#5d6770" stroke-width="1"/>';
}
function winSvg(j, plan, i) {
  var o = plan.items[i], it = j.items[i]; if (!o || !o.bd) return '';
  var W = +it.w || 0, H = +it.h || 0; if (!(W > 0 && H > 0)) return '';
  var kind = o.sec.kind, slide = kind.indexOf('slide') === 0, door = kind === 'door';
  var k = Math.max(1, o.bd.sashCount || 1), cx = o.bd.calc || null;
  var maxW = 100, maxH = 92, sc = Math.min(maxW / W, maxH / H), w = W * sc, h = H * sc, m = 6, id = 'w' + i;
  var fcm = cx ? (+cx.f || 0) : 0, t = Math.max(5, Math.min(w, h) * 0.07);
  if (fcm > 0) t = Math.max(4, Math.min(fcm * sc, Math.min(w, h) * 0.2));
  var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + (w + 2 * m) + '" height="' + (h + 2 * m) + '" viewBox="0 0 ' + (w + 2 * m) + ' ' + (h + 2 * m) + '" style="direction:ltr;flex:none"><defs>' +
    '<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5aa9ee"/><stop offset="1" stop-color="#cfe6fa"/></linearGradient>' +
    '<linearGradient id="met" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f7f9fb"/><stop offset="0.5" stop-color="#b9c0c8"/><stop offset="1" stop-color="#eef1f4"/></linearGradient>' +
    '<linearGradient id="met2" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e3e7eb"/><stop offset="0.5" stop-color="#fafbfc"/><stop offset="1" stop-color="#aab1b9"/></linearGradient></defs>';
  svg += '<rect x="' + (m + 3) + '" y="' + (m + 4) + '" width="' + w + '" height="' + h + '" rx="3" fill="#000" opacity="0.18"/>';
  svg += '<rect x="' + m + '" y="' + m + '" width="' + w + '" height="' + h + '" rx="2" fill="url(#met)" stroke="#7f8890" stroke-width="1.5"/>';
  var ix = m + t, iy = m + t, iw = w - 2 * t, ih = h - 2 * t;
  svg += '<rect x="' + ix + '" y="' + iy + '" width="' + iw + '" height="' + ih + '" fill="#8e969e" stroke="#6c747c"/>';
  var ts = Math.max(5, t * 0.75), n = 0;
  /* beta.10: الفتحة المركّبة بتتقسم في الرسم — شريط الفتحة فوق/تحت + عارضة الفصل */
  var ops = (cx && cx.op && cx.op.nBar) ? cx.op.opens : [];
  var tB = (cx && cx.op && cx.op.transom != null) ? cx.op.transom * sc : 0;
  var topH = 0, botH = 0, topN = 0, botN = 0;
  ops.forEach(function (x) { if (x.pos === 'bottom') { botH += x.h * sc; botN++; } else { topH += x.h * sc; topN++; } });
  var winY = iy + topH + topN * tB, winH = Math.max(4, ih - topH - botH - (topN + botN) * tB);
  function sash(x, y, sw2, sh2, hand, side) {
    svg += '<rect x="' + x + '" y="' + y + '" width="' + sw2 + '" height="' + sh2 + '" fill="url(#met2)" stroke="#6c747c" stroke-width="1"/>';
    svg += winGlass(x + ts, y + ts, sw2 - 2 * ts, sh2 - 2 * ts, id + '_' + (n++));
    if (hand === 'lever') { var hx = side === 'l' ? x + ts * 0.15 : x + sw2 - ts * 0.85 - 1, hy = y + sh2 / 2 - Math.min(18, sh2 * 0.12); svg += '<rect x="' + hx + '" y="' + hy + '" width="' + Math.max(4, ts * 0.7) + '" height="' + Math.min(36, sh2 * 0.24) + '" rx="2.5" fill="url(#met2)" stroke="#555d65"/>'; }
    if (hand === 'slide') { var hx2 = side === 'l' ? x + 1 : x + sw2 - ts + 1, hy2 = y + sh2 / 2 - Math.min(14, sh2 * 0.1); svg += '<rect x="' + hx2 + '" y="' + hy2 + '" width="' + (ts - 2) + '" height="' + Math.min(28, sh2 * 0.2) + '" rx="2" fill="#1f2328"/>'; }
  }
  if (slide) {
    /* sliding: a top and a bottom track with the leaves riding in them, overlapping on the meeting stiles. No hinges. */
    var tt = Math.max(3, Math.min((cx && cx.t > 0 ? cx.t * sc : t * 0.5), winH * 0.14));
    svg += '<rect x="' + ix + '" y="' + winY + '" width="' + iw + '" height="' + tt + '" fill="url(#met2)" stroke="#6c747c" stroke-width="1"/>';
    svg += '<rect x="' + ix + '" y="' + (winY + winH - tt) + '" width="' + iw + '" height="' + tt + '" fill="url(#met2)" stroke="#6c747c" stroke-width="1"/>';
    var ov = Math.max(2, Math.min((cx && cx.m > 0 ? cx.m * sc : tt * 1.1), iw * 0.12));
    var swp = (iw + (k - 1) * ov) / k, sy = winY + tt, shp = winH - 2 * tt;
    for (var a = 0; a < k; a++) {
      var sx = ix + a * (swp - ov);
      sash(sx, sy, swp, shp, 'slide', a === k - 1 ? 'l' : 'r');
    }
    svg += '<line x1="' + ix + '" y1="' + (winY + tt / 2) + '" x2="' + (ix + iw) + '" y2="' + (winY + tt / 2) + '" stroke="#8d949c" stroke-width="1"/>';
    svg += '<line x1="' + ix + '" y1="' + (winY + winH - tt / 2) + '" x2="' + (ix + iw) + '" y2="' + (winY + winH - tt / 2) + '" stroke="#8d949c" stroke-width="1"/>';
  } else {
    var lw = iw / k;
    for (var b2 = 0; b2 < k; b2++) {
      var lx = ix + b2 * lw, side = k === 1 ? 'l' : (b2 === 0 ? 'r' : 'l');
      sash(lx, winY, lw, winH, 'lever', side);
      var hxh = k === 1 ? lx + lw - 1 : (b2 === 0 ? lx - 1 : lx + lw - 2);
      [0.12, 0.8].forEach(function (f) { svg += '<rect x="' + hxh + '" y="' + (winY + winH * f) + '" width="4" height="' + Math.min(24, winH * 0.12) + '" rx="1.5" fill="url(#met2)" stroke="#555d65" stroke-width="0.8"/>'; });
    }
    if (door) { var th = Math.max(3, Math.min(t * 0.8, winH * 0.1)); svg += '<rect x="' + ix + '" y="' + (winY + winH - th) + '" width="' + iw + '" height="' + th + '" fill="url(#met2)" stroke="#6c747c" stroke-width="1"/>'; }
  }
  if (ops.length) {
    var yTop = iy;
    ops.filter(function (x) { return x.pos !== 'bottom'; }).forEach(function (x) {
      var bh = x.h * sc;
      svg += '<rect x="' + ix + '" y="' + yTop + '" width="' + iw + '" height="' + bh + '" fill="url(#met2)" stroke="#6c747c" stroke-width="1"/>';
      svg += winGlass(ix + ts, yTop + ts, Math.max(1, iw - 2 * ts), Math.max(1, bh - 2 * ts), id + '_o' + (n++));
      yTop += bh;
      if (tB > 0) { svg += '<rect x="' + ix + '" y="' + yTop + '" width="' + iw + '" height="' + tB + '" fill="url(#met2)" stroke="#6c747c" stroke-width="1"/>'; yTop += tB; }
    });
    var yBot = winY + winH;
    ops.filter(function (x) { return x.pos === 'bottom'; }).forEach(function (x) {
      var bh2 = x.h * sc;
      if (tB > 0) { svg += '<rect x="' + ix + '" y="' + yBot + '" width="' + iw + '" height="' + tB + '" fill="url(#met2)" stroke="#6c747c" stroke-width="1"/>'; yBot += tB; }
      svg += '<rect x="' + ix + '" y="' + yBot + '" width="' + iw + '" height="' + bh2 + '" fill="url(#met2)" stroke="#6c747c" stroke-width="1"/>';
      svg += winGlass(ix + ts, yBot + ts, Math.max(1, iw - 2 * ts), Math.max(1, bh2 - 2 * ts), id + '_o' + (n++));
      yBot += bh2;
    });
  }
  return svg + '</svg>';
}
function winBox(lbl, val) { return '<div style="display:flex;align-items:center;gap:6px;border:1px solid #b6cdea;border-radius:8px;background:#f2f7fd;margin-bottom:4px;overflow:hidden"><div style="background:#d3e4f8;color:#0f2f66;font-weight:800;font-size:12px;padding:4px 6px;min-width:50px;white-space:nowrap;text-align:center;align-self:stretch;display:flex;align-items:center;justify-content:center">' + lbl + '</div><div style="font-weight:800;font-size:13px;color:#14233a;padding:2px 4px;white-space:nowrap;line-height:1.35">' + val + '</div></div>'; }
function winCard(j, plan, i, print) {
  var o = plan.items[i], it = j.items[i], sv = winSvg(j, plan, i); if (!sv) return '';
  var k = Math.max(1, o.bd.sashCount || 1), sw = o.bd.sashW || 0, sh = o.bd.sashH || 0, gl = (plan.glass || []).filter(function (g) { return g.ref === i + 1; })[0];
  var L = function (a, b) { return '<span dir="rtl">عرض <span dir="ltr">' + n1(a) + '</span> × ارتفاع <span dir="ltr">' + n1(b) + '</span></span>'; };
  var boxes = winBox('المقاس', L(+it.w, +it.h));
  if (sw > 0) boxes += winBox('ضلفة ×' + k, L(sw, sh));
  if (gl) boxes += winBox('زجاج ×' + (k > 1 ? k : 1), L(gl.w, gl.h));
  /* beta.10: زجاج الفتحة المركّبة بيظهر في نفس الكارت */
  try { (plan.glass || []).filter(function (g) { return g.ref === i + 1; }).slice(1).forEach(function (g2) { boxes += winBox('فتحة ×1', L(g2.w, g2.h)); }); } catch (e) { }
  var title = '<span style="color:#ffd84a">#' + (i + 1) + '</span> ' + esc(itemLabel(o.sec)) + (it.qty > 1 ? ' <span style="font-size:12px;font-weight:600">(عدد ' + it.qty + ')</span>' : '');
  return '<div style="' + (print ? 'display:inline-block;vertical-align:top;width:46%;margin:1.5%;' : 'display:block;margin:6px 0;') + 'box-sizing:border-box;border:1.5px solid #1e4a8a;border-radius:10px;overflow:hidden;background:linear-gradient(#fff,#eaf2fb);direction:rtl;text-align:right;page-break-inside:avoid;-webkit-print-color-adjust:exact;print-color-adjust:exact"><div style="background:linear-gradient(90deg,#0f2f66,#1e4a8a);color:#fff;font-weight:800;font-size:14px;padding:4px 10px">' + title + '</div><div style="display:flex;gap:8px;align-items:center;justify-content:center;padding:6px"><div style="flex:1;min-width:0">' + boxes + '</div>' + sv + '</div></div>';
}
var _wsHtml = workshopHtml;
workshopHtml = function (j, plan) {
  var h = _wsHtml(j, plan);
  try {
    var d = '<h2>رسم البنود (الفتحة والضلف والزجاج)</h2><div class="small">مقاسات الفتحة والضلفة والزجاج بالسم.</div>';
    plan.items.forEach(function (o, i) { if (!o) return; d += winCard(j, plan, i, true); });
    var at = h.indexOf('<h2>2)'); if (at > 0) h = h.slice(0, at) + d + h.slice(at);
  } catch (e) { }
  return h;
};
function labelsHtml(j, plan) {
  var css = '<style>*{-webkit-print-color-adjust:exact;print-color-adjust:exact}body{font-family:sans-serif;padding:8px}h1{font-size:16px}.l{display:inline-block;width:46%;margin:1.5%;border:2px dashed #555;border-radius:6px;padding:6px 8px;box-sizing:border-box;page-break-inside:avoid;font-size:13px;line-height:1.5}.l b{font-size:20px}</style>';
  var h = '<html dir="rtl"><head><meta charset="utf-8">' + css + '</head><body><h1>ملصقات القطع - ' + esc(j.client || '') + '</h1>', n = 0, tot = 0;
  plan.groups.forEach(function (g) { g.bins.forEach(function (b) { tot += b.cuts.length; }); });
  plan.groups.forEach(function (g) { g.bins.forEach(function (b, bi) { b.cuts.forEach(function (c) { n++;
    h += '<div class="l"><div>' + esc(j.client || '') + ' · بند <b>#' + c.tag + '</b></div><div><b>' + n1(c.len) + '</b> سم · ' + esc(g.role) + '</div><div>' + esc(g.sectorName) + ' · ' + esc(g.color) + '</div><div class="small">' + (b.isOff ? 'من فضلة' : 'عود ' + (bi + 1)) + ' · قطعة ' + n + ' من ' + tot + '</div></div>'; }); }); });
  return h + '</body></html>';
}
function sendLabels() { if (!sendOK()) return; printHtml(labelsHtml(job(), curPlan()), 'ملصقات القطع'); }
var _exV = exportView;
exportView = function (j, plan) {
  var h = _exV(j, plan);
  if (j.items && j.items.length) h += '<div class="card"><h3>🏷️ ملصقات القطع</h3><div class="muted">ورقة فيها ملصق لكل قطعة مقصوصة: العميل ورقم البند والطول والقطاع واللون. اطبعها وقص الملصقات والزقها على القطع.</div><div class="btns"><button class="btn" onclick="sendLabels()">طباعة الملصقات PDF</button></div></div>';
  return h;
};
function fmtDT(t) { var d = new Date(+t); return d.toLocaleDateString('ar-EG') + ' ' + d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }); }
function histCard() {
  if (!window.Sync) return '';
  return '<div class="card"><h3>🕘 نسخ السحابة السابقة</h3><div class="muted">آخر 5 نسخ محفوظة على النت (بحد أدنى 20 دقيقة بين كل نسخة). لو حصل مسح بالغلط ارجع لنسخة قديمة. وتقدر تعرف آخر جهاز حفظ.</div><div id="histBox" class="muted" style="margin-top:6px"></div><div class="btns"><button class="btn s" onclick="showHist()">عرض النسخ</button></div></div>';
}
function showHist() {
  var b = $('histBox'); if (!b) return; b.textContent = 'جاري التحميل...';
  Promise.all([Sync.lastDev(), Sync.hist()]).then(function (r) {
    var m = r[0], l = r[1], h = '';
    if (m && m.updated) h += '<div>آخر حفظ على السحابة: ' + fmtDT(m.updated) + (m.dev ? ' من جهاز: <b>' + esc(m.dev) + '</b>' + (m.dev === Sync.myDev() ? ' (ده جهازك)' : ' (جهاز تاني)') : '') + '</div>';
    if (!l.length) h += '<div style="margin-top:6px">لا توجد نسخ سابقة لسه. بتتحفظ تلقائي بعد الرفع.</div>';
    l.forEach(function (x) { h += '<div style="margin-top:6px;border-top:1px solid #ddd;padding-top:6px">' + fmtDT(x.ts) + ' · ' + x.jobs + ' مشروع' + (x.dev ? ' · ' + esc(x.dev) : '') + ' <button class="btn s sm" onclick="restoreHistUI(\'' + x.id + '\')">استرجاع</button></div>'; });
    b.innerHTML = h;
  }).catch(function () { b.textContent = 'مش قادر أحمّل النسخ (تأكد من النت وتسجيل الدخول).'; });
}
function restoreHistUI(id) {
  if (!confirm('هترجع بيانات الورشة لنسخة السحابة دي، وأي تعديل بعدها هيتبدل (بنحفظ نسخة من الحالية عندك أولاً). تكمل؟')) return;
  Sync.restoreHist(id).then(function () { alert('تم الاسترجاع'); }).catch(function () { alert('فشل الاسترجاع'); });
}
render = function () {
  _render1();
  try { if (UI.tab === 'settings') $('app').insertAdjacentHTML('beforeend', histCard()); } catch (e) { }
};
// ---------- v10.5: drawings on the cutting screen + visible version ----------
var _cutView0 = cutView;
cutView = function (j, plan) {
  var h = _cutView0(j, plan);
  try {
    if (!plan.groups.length) return h;
    var d = '<div class="card"><h3>📐 رسم البنود (الفتحة والضلف والزجاج)</h3><div class="muted">مقاسات الفتحة والضلفة والزجاج بالسم.</div><div style="text-align:center">';
    plan.items.forEach(function (o, i) { if (!o) return; d += winCard(j, plan, i, false); });
    d += '</div></div>';
    h = d + h;
  } catch (e) { }
  return h;
};
var _render2 = render;
render = function () {
  _render2();
  try {
    var hd = document.querySelector('header'), v = document.getElementById('verBadge');
    if (!v && hd) { v = document.createElement('span'); v.id = 'verBadge'; v.style.cssText = 'font-size:11px;opacity:.85;background:rgba(255,255,255,.2);border-radius:8px;padding:1px 6px;margin-inline-start:6px;white-space:nowrap'; hd.appendChild(v); }
    if (v) v.textContent = 'v' + APP_VER;
    if (UI.tab === 'jobs' && UI.jobId && !document.getElementById('stSel')) {
      var jj = job(), tb = document.querySelector('#app .tabs');
      if (jj && tb) { tb.insertAdjacentHTML('afterend', '<div class="card" style="display:flex;align-items:center;gap:8px;padding:8px 12px"><b>حالة المشروع:</b><select id="stSel" style="flex:1" onchange="setJ(\'status\',+this.value)">' + STATUS_ORDER.map(function (k) { return '<option value="' + k + '"' + (jj.status === k ? ' selected' : '') + '>' + STATUS[k] + '</option>'; }).join('') + '</select></div>'); }
    }
  } catch (e) { }
};

render();

// ---------- v10.6: in-app new-version notice (user chooses Update / Not now; never installs silently) ----------
// PVC MASTER: no in-app update feed in this build.
// Only the Android app checks (it has the native bridge). The check fails silently when offline.
var __updInfo = null;
function updToday() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
var __updManual = false;
function updMsg(t) { var o = document.createElement('div'); o.style.cssText = 'position:fixed;left:0;right:0;bottom:90px;z-index:10001;display:flex;justify-content:center;pointer-events:none'; o.innerHTML = '<div style="background:#0f3d66;color:#fff;border-radius:12px;padding:10px 18px;font-size:15px;direction:rtl">' + esc(t) + '</div>'; document.body.appendChild(o); setTimeout(function () { o.remove(); }, 3500); }
function updCheck(manual) {
  __updManual = !!manual;
  try { if (window.Android && Android.checkUpdate && Android.versionCode) Android.checkUpdate(''); else if (manual) { __updManual = false; updMsg('التحديث بيشتغل من داخل التطبيق بس'); } } catch (e) { if (manual) { __updManual = false; updMsg('مفيش اتصال — حاول تاني'); } }
  if (manual) setTimeout(function () { if (__updManual) { __updManual = false; updMsg('مفيش اتصال — حاول تاني'); } }, 12000);
}
window.__onUpdate = function (txt) {
  var manual = __updManual; __updManual = false;
  try {
    var d = JSON.parse(txt); if (!d || !d.versionCode || !d.apk) { if (manual) updMsg('مفيش اتصال — حاول تاني'); return; }
    if (!(window.Android && Android.versionCode)) return;
    if (!(d.versionCode > Android.versionCode())) { if (manual) updMsg('أنت على آخر إصدار'); return; }
    if (!manual) { try { var sn = JSON.parse(localStorage.getItem('alu.upd.snooze') || 'null'); if (sn && sn.code === d.versionCode && sn.day === updToday()) return; } catch (e) { } }
    __updInfo = d; updShow();
  } catch (e) { if (manual) updMsg('مفيش اتصال — حاول تاني'); }
};
function updShow() {
  var d = __updInfo; if (!d || document.getElementById('upd')) return;
  var o = document.createElement('div'); o.id = 'upd';
  o.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.65);z-index:10000;display:flex;align-items:center;justify-content:center;padding:16px';
  var notes = d.notes ? '<div style="font-size:15px;line-height:1.7;margin-top:8px;white-space:pre-wrap">' + esc(String(d.notes).slice(0, 400)) + '</div>' : '';
  o.innerHTML = '<div style="background:#fff;border-radius:16px;padding:18px;max-width:420px;width:100%;direction:rtl;text-align:right"><h2 style="margin:0 0 8px;color:#0f3d66">إصدار جديد من PVC MASTER</h2><div style="font-size:17px;line-height:1.7">الإصدار الجديد: <b>' + esc(String(d.versionName || d.versionCode)) + '</b> (عندك دلوقتي: ' + esc(String(Android.versionName ? Android.versionName() : '')) + ')</div>' + notes + '<div class="muted" style="margin-top:8px">بياناتك ومشاريعك هتفضل زي ما هي بعد التحديث. هتنزل الملف من موقعنا وتفتحه وأندرويد هيسألك تثبّت.</div><div class="btns" style="margin-top:16px"><button class="btn g" onclick="updGo()">تحديث</button><button class="btn s" onclick="updLater()">مش دلوقتي</button></div></div>';
  document.body.appendChild(o);
}
function updGo() { var d = __updInfo; var o = document.getElementById('upd'); if (o) o.remove(); updProg('down', 0, '');
  try { if (Android.installApk) Android.installApk(d.apk); else Android.openUrl(d.apk); } catch (e) { updProg('err', 0, 'تعذر بدء التحديث'); } }
function updProg(st, pct, msg) {
  var o = document.getElementById('updp');
  if (!o) { o = document.createElement('div'); o.id = 'updp'; o.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.65);z-index:10002;display:flex;align-items:center;justify-content:center;padding:16px'; document.body.appendChild(o); }
  var t, bar = '';
  if (st === 'down') { t = 'جاري تحميل التحديث... ' + pct + '%'; bar = '<div style="height:14px;background:#ddd;border-radius:7px;margin-top:12px"><div style="height:14px;width:' + pct + '%;background:#0f3d66;border-radius:7px"></div></div>'; }
  else if (st === 'inst') t = 'تم التحميل. هيفتح التثبيت، اضغط «تثبيت».';
  else if (st === 'perm') t = msg;
  else t = '⚠️ ' + msg;
  var close = (st === 'down' || st === 'inst') ? '' : '<div class="btns" style="margin-top:12px"><button class="btn" onclick="document.getElementById(\'updp\').remove()">حسناً</button></div>';
  o.innerHTML = '<div style="background:#fff;border-radius:16px;padding:18px;max-width:420px;width:100%;direction:rtl;text-align:right;font-size:17px;line-height:1.7">' + esc(t) + bar + close + '</div>';
  if (st === 'inst') setTimeout(function () { var q = document.getElementById('updp'); if (q) q.remove(); }, 6000);
}
window.__dl = function (st, pct, msg) { updProg(st, pct, msg); };
function updLater() { var d = __updInfo; var o = document.getElementById('upd'); if (o) o.remove(); try { localStorage.setItem('alu.upd.snooze', JSON.stringify({ code: d.versionCode, day: updToday() })); } catch (e) { } }
setTimeout(function () { try { updCheck(false); } catch (e) { } }, 4000);

// PVC MASTER: the PVC MASTER lock, activation codes, Firebase control and sign-up gate are removed from this build.

// PVC MASTER: the reference-library screen is removed; the profile picker lists only the PVC sectors.
var LIB = { open: false, s: -1, c: -1, p: -1, q: '' };
function libOK(p) {
  if (p[1] !== 'جرار' && p[1] !== 'مفصلي') return false;
  for (var i = 3; i <= 6; i++) if (p[i] === '' || p[i] == null || isNaN(+p[i])) return false;
  return p[1] === 'مفصلي' || [2, 3, 4].indexOf(+p[2]) >= 0;
}
function libCos() {
  var L = []; LIBDATA.forEach(function (s, si) { s[1].forEach(function (c, ci) { L.push({ v: si + '.' + ci, name: c[0], sec: s[0], profs: c[1] }); }); });
  return L;
}
function libCoOptions(cur) {
  var cos = libCos();
  return '<option value=""' + (!cur ? ' selected' : '') + '>قطاعاتي الحالية</option>' + cos.map(function (c) {
    return '<option value="' + c.v + '"' + (c.v === cur ? ' selected' : '') + '>' + esc(c.name) + ' (' + c.profs.length + ')</option>'; }).join('');
}
function libProfOpts(cur, selKey) {
  var a = cur.split('.'), c = LIBDATA[+a[0]][1][+a[1]];
  return c[1].map(function (p, pi) {
    var k = 'LIB|' + cur + '.' + pi, ok = libOK(p);
    return '<option value="' + k + '"' + (ok ? '' : ' disabled') + (k === selKey ? ' selected' : '') + '>' + esc(p[0]) + (ok ? '' : ' (مرجع فقط)') + '</option>'; }).join('');
}
function libSectorId(key) {
  var ex = DB.sectors.filter(function (s) { return s.fkey === key; })[0]; if (ex) return ex.id;
  var a = key.slice(4).split('.'), p = LIBDATA[+a[0]][1][+a[1]][1][+a[2]], o;
  var h = libNum(p[4]), w = libNum(p[3]), gw = libNum(p[5]), gh = libNum(p[6]), s;
  if (p[1] === 'جرار') { var n = +p[2]; s = mkSector(p[0], 'slide' + n, { fkey: key, lib: 1, hDed: h, wDed: w, wDed3: w, wDed4: w, overlap: 0, gDed: gw, gDedH: gh, priceM2: null }); }
  else { var o2 = { fkey: key, lib: 1, hClr: h, wDed1: w, gDed: gw, gDedH: gh, priceM2: null }; if (+p[2] >= 2) o2.wDedK = w; s = mkSector(p[0], 'hinged', o2); }
  DB.sectors.push(s); return s.id;
}
function fillXco() {
  var v = $('xco').value; LAST.co = v;
  var w = $('xserw'); if (w) w.style.display = v ? 'none' : '';
  if (!v) { fillXs(); return; }
  $('xs').innerHTML = libProfOpts(v, ''); var f = $('xs').querySelector('option:not([disabled])'); if (f) $('xs').value = f.value; setXgDef();
  }
