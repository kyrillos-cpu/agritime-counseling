/* AGRITIME FOR AGRICULTURAL COUNSELING — سيرفر الشيت (Apps Script)
   الكود ده بيتحط من جوه الشيت نفسه: Extensions > Apps Script
   الكود السري بيتكتب في تاب "الإعدادات" قدام خانة "الكود السري" — مش هنا. */

const T = { farms: 'المزارع', crops: 'المحاصيل', prog: 'البرنامج', items: 'الأصناف', stages: 'المراحل', set: 'الإعدادات' };
const HEAD = {
  farms: ['كود المزرعة', 'اسم المزرعة', 'اسم المسئول', 'واتساب'],
  crops: ['كود المزرعة', 'المزرعة', 'المحصول', 'المساحة (فدان)'],
  prog: ['كود المزرعة', 'المزرعة', 'المحصول', 'التاريخ', 'المرحلة', 'مدة الري (دقيقة)', 'عدد الريات',
    'سماد 1', 'كمية 1', 'سماد 2', 'كمية 2', 'سماد 3', 'كمية 3', 'سماد 4', 'كمية 4', 'سماد 5', 'كمية 5', 'سماد 6', 'كمية 6',
    'نوع الرش', 'كمية الرش (لكل لتر)', 'وحدة الرش', 'عدد اللترات', 'المعاملات الميكانيكية', 'ملاحظات'],
  items: ['الصنف', 'النوع', 'الوحدة', 'N %', 'P2O5 %', 'K2O %', 'CaO %', 'MgO %'],
  stages: ['مراحل النمو'],
  set: ['الإعداد', 'القيمة']
};

function doGet() { return out_({ ok: true, app: 'AGRITIME', msg: 'السيرفر شغال' }); }

function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (x) { return out_({ ok: false, error: 'طلب غير مفهوم' }); }
  try {
    const bad = checkCode_(req.code);
    if (bad) { Utilities.sleep(700); return out_({ ok: false, auth: true, error: bad }); }
    if (req.action === 'getAll') return out_({ ok: true, data: getAll_() });
    if (req.action === 'batch') {
      const lock = LockService.getScriptLock();
      lock.waitLock(25000);
      try { (req.ops || []).forEach(runOp_); SpreadsheetApp.flush(); } finally { lock.releaseLock(); }
      return out_({ ok: true });
    }
    return out_({ ok: false, error: 'أمر غير معروف' });
  } catch (x) { return out_({ ok: false, error: String(x && x.message || x) }); }
}

function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function ss_() { return SpreadsheetApp.getActiveSpreadsheet(); }
function str_(v) { return v === null || v === undefined ? '' : String(v).trim(); }
function digits_(s) { return str_(s).replace(/[٠-٩]/g, function (c) { return c.charCodeAt(0) - 1632; }); }

function sheet_(k) {
  let sh = ss_().getSheetByName(T[k]);
  if (!sh) {
    sh = ss_().insertSheet(T[k]); sh.setRightToLeft(true); sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEAD[k].length).setValues([HEAD[k]]).setFontWeight('bold');
    if (k === 'set') sh.getRange(2, 1).setValue('الكود السري');
  }
  return sh;
}
function rows_(k) {
  const sh = sheet_(k), n = sh.getLastRow(), w = HEAD[k].length;
  if (n < 2) return [];
  const tz = ss_().getSpreadsheetTimeZone();
  return sh.getRange(2, 1, n - 1, w).getValues().map(function (r) {
    return r.map(function (v) { return v instanceof Date ? Utilities.formatDate(v, tz, 'yyyy-MM-dd') : str_(v); });
  });
}
function checkCode_(c) {
  const r = rows_('set').filter(function (x) { return x[0] === 'الكود السري'; })[0], code = r ? digits_(r[1]) : '';
  if (code.length < 6) return 'اكتب الكود السري (٦ حروف أو أرقام على الأقل) في تاب "الإعدادات" في الشيت الأول';
  return digits_(c) === code ? '' : 'الكود السري غلط';
}
function getAll_() { return { farms: rows_('farms'), crops: rows_('crops'), prog: rows_('prog'), items: rows_('items'), stages: rows_('stages') }; }

// كتابة كنص عشان التواريخ وأرقام الموبايل ماتتغيرش
function write_(sh, row, vals) { sh.getRange(row, 1, 1, vals.length).setNumberFormat('@').setValues([vals.map(str_)]); }
function upsert_(k, match, vals) {
  const sh = sheet_(k), i = rows_(k).findIndex(match);
  write_(sh, i >= 0 ? i + 2 : Math.max(sh.getLastRow(), 1) + 1, vals);
}
function remove_(k, match) {
  const sh = sheet_(k), R = rows_(k);
  for (let i = R.length - 1; i >= 0; i--) if (match(R[i])) { if (sh.getMaxRows() <= 2) sh.insertRowAfter(sh.getMaxRows()); sh.deleteRow(i + 2); }
}

function runOp_(p) {
  if (p.action === 'saveDays') return saveDays_(p);
  if (p.action === 'saveFarm') return saveFarm_(p);
  if (p.action === 'deleteFarm') { remove_('crops', function (r) { return r[0] === p.id; }); remove_('farms', function (r) { return r[0] === p.id; }); return; }
  if (p.action === 'saveItem') return upsert_('items', function (r) { return r[0] === p.row[0]; }, p.row);
  if (p.action === 'deleteItem') return remove_('items', function (r) { return r[0] === p.name; });
  if (p.action === 'addStage') return upsert_('stages', function (r) { return r[0] === p.name; }, [p.name]);
  throw new Error('أمر غير معروف: ' + p.action);
}

// items: [{crop, date, row}] — row فاضي يعني امسح اليوم
function saveDays_(p) {
  const sh = sheet_('prog'), at = {}, del = [], W = HEAD.prog.length;
  rows_('prog').forEach(function (r, i) { if (r[0] === p.fid) at[r[2] + '|' + r[3]] = i + 2; });
  let next = Math.max(sh.getLastRow(), 1) + 1;
  p.items.forEach(function (it) {
    const k = it.crop + '|' + it.date, row = at[k];
    if (it.row) {
      if (it.row.length !== W) throw new Error('صف غير مكتمل');
      if (next > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 200);
      write_(sh, row || next, it.row);
      if (!row) { at[k] = next; next++; }
    } else if (row) del.push(row);
  });
  del.sort(function (a, b) { return b - a; }).forEach(function (r) { if (sh.getMaxRows() <= 2) sh.insertRowAfter(sh.getMaxRows()); sh.deleteRow(r); });
}

function saveFarm_(p) {
  const f = p.farm, ren = p.ren || {};
  upsert_('farms', function (r) { return r[0] === f.id; }, [f.id, f.name, f.contact, f.phone]);
  remove_('crops', function (r) { return r[0] === f.id; });
  const sc = sheet_('crops');
  p.crops.forEach(function (c) { write_(sc, Math.max(sc.getLastRow(), 1) + 1, [f.id, f.name, c.name, c.area]); });
  // اسم المزرعة أو المحصول اتغير: نعدّل البرنامج المسجل
  const sp = sheet_('prog'), R = rows_('prog');
  if (!R.length) return;
  let ch = false;
  const two = R.map(function (r) {
    if (r[0] !== f.id) return [r[1], r[2]];
    const c = Object.prototype.hasOwnProperty.call(ren, r[2]) ? ren[r[2]] : r[2];
    if (r[1] !== f.name || c !== r[2]) ch = true;
    return [f.name, c];
  });
  if (ch) sp.getRange(2, 2, two.length, 2).setValues(two);
}
