/* PVC MASTER 2.0.0: adds the PVC sectors to the app once, keyed by pvc.key. */
(function () {
  if (!window.PVC_SECTORS || typeof DB === 'undefined') return;
  /* بعد التصفير اليدوي لا نعيد زرع القيم المستوردة مرة أخرى */
  if (DB.pvcReset) return;
  var added = 0;
  PVC_SECTORS.forEach(function (ps) {
    var ex = DB.sectors.filter(function (s) { return s.pvc && s.pvc.key === ps.pvc.key; })[0];
    if (ex) { ps.id = ex.id; for (var k in ps) ex[k] = ps[k]; } else { DB.sectors.push(ps); added++; }
  });
  if (added) save();
  /* beta.10: أرقام الفتحات المركّبة بتتحسب بعد ما القطاعات تتزرع (مش قبلها) */
  if (window.ensureV20) ensureV20();
  if (typeof render === 'function') render();
})();
