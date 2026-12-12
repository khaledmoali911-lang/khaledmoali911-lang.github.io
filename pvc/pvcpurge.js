/* PVC MASTER: keep only PVC sectors in saved data. Sectors that came from the older shell are dropped;
   a sector still used by an existing job is kept so a saved quote never breaks. */
(function () {
  if (typeof DB === 'undefined' || !DB.sectors) return;
  var used = {};
  (DB.jobs || []).forEach(function (j) { (j.items || []).forEach(function (it) { used[it.sectorId] = 1; }); });
  var before = DB.sectors.length;
  DB.sectors = DB.sectors.filter(function (s) { return s.pvc || used[s.id]; });
  if (DB.settings && DB.settings.company === 'ورشة ألوميتال') DB.settings.company = 'ورشة بي في سي';
  if (DB.sectors.length !== before) save();
})();
