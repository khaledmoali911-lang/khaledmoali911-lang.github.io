// ===== PVC MASTER: per-sector edit page (PVC sectors only) =====
function proSecCo(s) { if (s.co) return s.co; return s.pvc ? 'بي في سي' : 'قطاعاتي'; }
function proSecPicker() {
  var cos = [], cnt = {}; DB.sectors.forEach(function (s) { var c = proSecCo(s); if (!cnt[c]) { cnt[c] = 0; cos.push(c); } cnt[c]++; });
  var cur = UI.proCo, h = '<div class="card" style="border:2px solid #0f3d66"><h3>✏️ تعديل قطاع</h3><label>النظام</label><select onchange="UI.proCo=this.value;UI.proSid=null;render()"><option value="">— اختر —</option>' +
    cos.map(function (c) { return '<option value="' + esc(c) + '"' + (c === cur ? ' selected' : '') + '>' + esc(c) + ' (' + cnt[c] + ')</option>'; }).join('') + '</select>';
  if (cur) { h += '<label>القطاع</label><select onchange="UI.proSid=this.value;render()"><option value="">— اختر القطاع —</option>' + DB.sectors.filter(function (s) { return proSecCo(s) === cur; }).map(function (s) { return '<option value="' + s.id + '"' + (s.id === UI.proSid ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('') + '</select>'; }
  return h + '<div class="muted">اختر النظام ثم القطاع، وتفتح صفحة تعديل القطاع ده لوحده (التخصيمات والإكسسوارات والأسعار).</div></div>';
}
function proSecShow(s, i) { return !!UI.proSid && s.id === UI.proSid; }
