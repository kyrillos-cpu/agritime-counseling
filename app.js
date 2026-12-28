'use strict';
// رابط الـ Web app هو مفتاح البيانات، فبيتحفظ على جهازك بس ومايتكتبش هنا (المشروع ده عام).

/* ================= أدوات ================= */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parse = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d, 12); };
const plus = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const diff = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
const DN = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const dayName = s => DN[parse(s).getDay()], dm = s => { const p = s.split('-'); return p[2] + '/' + p[1]; }, dmy = s => s.split('-').reverse().join('/');
const today = () => iso(new Date());
const D2 = t => String(t ?? '').replace(/[٠-٩]/g, c => c.charCodeAt(0) - 1632).replace(/[٫،,]/g, '.');
const num = v => { const n = parseFloat(D2(v)); return isFinite(n) ? n : 0; };
const clean = v => D2(v).replace(/[^\d.]/g, '');
const fmt = n => String(Math.round(n * 1000) / 1000);
const norm = t => D2(t).toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();
const LS = { get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }, del(k) { try { localStorage.removeItem(k); } catch (e) {} } };
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2800); }

/* ================= البيانات ================= */
const NF = 6, NS = 6, SU = ['مل', 'لتر', 'جم', 'كجم'], ELS = ['N', 'P₂O₅', 'K₂O', 'CaO', 'MgO'];
let API = LS.get('ag_api', '');
const S = { farms: [], items: [], stages: [], notes: [], hAll: true, hf: '', ht: '', prog: new Map(), fid: LS.get('ag_fid', ''), tab: 'home', crop: '', from: '', to: '', totAll: false, optTot: true, optAct: true };
const key = (f, c, d) => f + '|' + c + '|' + d;
const farm = () => S.farms.find(f => f.id === S.fid);
const farmTitle = f => /^مزرع/.test(f.name) ? f.name : 'مزرعة ' + f.name;
const itemOf = n => S.items.find(i => i.name === n);
const unitOf = n => (itemOf(n) || {}).unit || 'كجم';
const get = (c, d, f = S.fid) => S.prog.get(key(f, c, d));
const blank = () => ({ stage: '', irr: '', freq: '', f: [], s: [], tk: '', cap: '', mech: '', notes: '' });
const empty = o => !o || !(o.stage || o.irr || o.freq || o.mech || o.notes || o.f.some(x => x.n || x.q) || o.s.some(x => x.n || x.q) || o.tk);
// يوم يستاهل يتبعت للمزرعة (المرحلة لوحدها مش شغل)
const work = o => !!o && !!(num(o.irr) || o.mech || o.notes || o.f.some(x => x.n) || o.s.some(x => x.n));

// الرش بالملوة: الكمية لكل ملوة × عدد الملوات = الإجمالي. بتتكتب في الشيت كده: "5 ملوة × 1200 لتر"، والتسجيل القديم كان رقم الملوات لوحده
const CAP = '1200';
function setTank(o, t) { const m = String(t || '').match(/^([\d.]+|؟)\s*ملوة\s*×\s*([\d.]+)/); o.tk = m ? (m[1] === '؟' ? '' : m[1]) : clean(t || ''); o.cap = m ? m[2] : ''; return o; }
const tankCell = o => o.s.length || o.tk ? `${o.tk || '؟'} ملوة × ${o.cap || CAP} لتر` : '';
const mig = o => { if (o.tk === undefined) { setTank(o, (o.s.find(x => x.k) || {}).k); o.s = o.s.filter(x => x.n || x.q).map(({ n, q, u }) => ({ n, q, u })); } return o; };
function rowToObj(r) {
  const sp = v => String(v || '').split('|').map(x => x.trim()), o = blank();
  o.stage = r[4]; o.irr = r[5]; o.freq = r[6];
  for (let i = 0; i < NF; i++) if (r[7 + i * 2] || r[8 + i * 2]) o.f.push({ n: r[7 + i * 2], q: r[8 + i * 2] });
  const n = sp(r[19]), q = sp(r[20]), u = sp(r[21]), k = sp(r[22]);
  for (let i = 0; i < Math.max(n.length, q.length); i++) if (n[i] || q[i]) o.s.push({ n: n[i] || '', q: q[i] || '', u: SU.includes(u[i]) ? u[i] : 'مل' });
  setTank(o, k.find(Boolean));
  o.mech = r[23]; o.notes = r[24]; return o;
}
function objToRow(f, crop, date, o) {
  const j = k => o.s.map(x => String(x[k] || '').replace(/\|/g, '/')).join(' | ').replace(/^[\s|]+$/, ''), r = [f.id, f.name, crop, date, o.stage, o.irr, o.freq];
  for (let i = 0; i < NF; i++) { const x = o.f[i] || { n: '', q: '' }; r.push(x.n, x.q); }
  return r.concat(j('n'), j('q'), o.s.length ? j('u') : '', tankCell(o), o.mech, o.notes);
}
function applyServer(d) {
  S.farms = d.farms.filter(r => r[0] && r[1]).map(r => ({ id: r[0], name: r[1], contact: r[2], phone: r[3], crops: d.crops.filter(c => c[0] === r[0] && c[2]).map(c => ({ name: c[2], area: num(c[3]) })) }));
  S.items = d.items.filter(r => r[0]).map(r => ({ name: r[0], type: r[1], unit: r[2] || 'كجم', an: r.slice(3, 8).map(num) }));
  S.stages = d.stages.map(r => r[0]).filter(Boolean);
  S.notes = (d.notes || []).filter(r => r[0] && r[5]).map(r => ({ id: r[0], fid: r[1], date: r[3], crop: r[4], text: r[5], done: r[6] === DONE, send: (String(r[6]).match(SEND_RE) || [])[1] || '' }));
  S.prog = new Map(); d.prog.forEach(r => { if (r[0] && r[2] && r[3]) S.prog.set(key(r[0], r[2], r[3]), rowToObj(r)); });
  fix();
}
function fix() { if (!farm()) S.fid = (S.farms[0] || {}).id || ''; const f = farm(); if (f && !f.crops.some(c => c.name === S.crop)) S.crop = (f.crops[0] || {}).name || ''; }
function saveLocal() { if (!LS.set('ag_data', { farms: S.farms, items: S.items, stages: S.stages, notes: S.notes, prog: [...S.prog] })) toast('⚠️ مساحة التخزين على الموبايل مليانة'); }
function loadLocal() { const d = LS.get('ag_data', null); if (!d) return false; S.farms = d.farms; S.items = d.items; S.stages = d.stages; S.notes = d.notes || []; S.prog = new Map(d.prog.map(([k, o]) => [k, mig(o)])); fix(); return true; }

/* ================= الحفظ والمزامنة =================
   أي تعديل بيتحفظ على الموبايل فورًا وبيدخل طابور، والطابور بيتبعت للشيت لما يكون فيه نت.
   مفيش حاجة بتتشال من الطابور غير لما الشيت يرد إنه سجّلها. */
let sending = false, lastErr = '', noNet = false, flushT;
const box = () => LS.get('ag_outbox', []);
async function post(body) {
  const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
  let j; try { j = JSON.parse(await r.text()); } catch (e) { throw new Error('الرابط مارجعش رد مفهوم — راجع إعدادات الـ Deploy'); }
  if (!j.ok) { throw new Error(j.error || 'حصل خطأ'); }
  return j;
}
function queue(op) {
  const q = box(), last = q[q.length - 1];
  op.qid = Date.now() + '-' + Math.random().toString(36).slice(2, 7);
  const one = x => x && x.action === 'saveDays' && x.items.length === 1 ? x.fid + '|' + x.items[0].crop + '|' + x.items[0].date : null;
  if (!sending && one(op) && one(last) === one(op)) q[q.length - 1] = op; else q.push(op);
  if (!LS.set('ag_outbox', q)) alert('الموبايل مفيهوش مساحة يحفظ التعديل. وصّل نت وسيب الأب مفتوح لحد ما يتبعت.');
  saveLocal(); syncUI(); clearTimeout(flushT); flushT = setTimeout(flush, 1200);
}
async function flush() {
  if (sending || !API || navigator.onLine === false) { syncUI(); return; }
  const ops = box().slice(0, 40); if (!ops.length) { syncUI(); return; }
  sending = true; syncUI();
  try {
    await post({ action: 'batch', ops });
    const ids = new Set(ops.map(o => o.qid)); LS.set('ag_outbox', box().filter(o => !ids.has(o.qid))); lastErr = ''; noNet = false;
  } catch (e) { noNet = e instanceof TypeError; lastErr = noNet ? '' : e.message; sending = false; syncUI(); return; }
  sending = false; syncUI(); if (box().length) flush();
}
async function refresh(loud) {
  commit(); await flush();
  if (box().length) { if (loud) toast(lastErr || 'مفيش نت — التعديلات محفوظة على الموبايل'); return; }
  try {
    const d = (await post({ action: 'getAll' })).data;
    if (box().length || sending || dayT) return; // حصل تعديل أثناء التحميل: المحلي أحدث
    const was = JSON.stringify(LS.get('ag_data', null)); applyServer(d); saveLocal();
    const typing = /^(INPUT|SELECT|TEXTAREA)$/.test((document.activeElement || {}).tagName) || $('.modal');
    if (was !== JSON.stringify(LS.get('ag_data', null)) && !typing) render(true);
    if (loud) toast('اتحدّث من الشيت');
  } catch (e) { if (loud) toast(e instanceof TypeError ? 'مفيش نت' : e.message); }
}
function syncUI() {
  const b = $('#sync'), n = box().length;
  b.className = lastErr && n ? 'err' : n ? 'wait' : '';
  b.textContent = sending ? 'بيتحفظ…' : n ? (lastErr ? '⚠ ' + n + ' لسه' : noNet || navigator.onLine === false ? n + ' مستني النت' : 'بيتحفظ…') : '✓ محفوظ';
  b.setAttribute('aria-label', 'حالة الحفظ: ' + b.textContent + ' — اضغط للتحديث');
}
window.addEventListener('online', () => setTimeout(flush, 600));
document.addEventListener('visibilitychange', () => { if (document.hidden) commit(); else flush(); });
window.addEventListener('pagehide', () => commit());
setInterval(() => { if (box().length) flush(); }, 25000);

/* ================= الدخول ================= */
function showLogin(msg) { $('#app').hidden = true; $('#login').hidden = false; $('#lApi').value = API; $('#lErr').textContent = msg || ''; }
const API_OK = u => /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u) || !!window.AG_TEST;
async function connect(url) {
  const old = API, b = $('#lGo'); API = url.trim();
  if (!API_OK(API)) { $('#lErr').textContent = 'الرابط لازم يبدأ بـ script.google.com وينتهي بـ exec'; API = old; return; }
  b.disabled = true; $('#lErr').textContent = '';
  try { const d = (await post({ action: 'getAll' })).data; LS.set('ag_api', API); if (!box().length) { applyServer(d); saveLocal(); } else loadLocal(); start(); flush(); }
  catch (e) { $('#lErr').textContent = e instanceof TypeError ? 'مقدرتش أوصل للشيت — راجع النت والرابط' : e.message; API = old; }
  b.disabled = false;
}
// يقبل رابط الشيت، أو رابط الأب اللي فيه #k=…
$('#lGo').onclick = () => { const v = $('#lApi').value.trim(), k = (v.match(/#k=([\w-]{20,})/) || [])[1]; connect(k ? `https://script.google.com/macros/s/${k}/exec` : v); };
function start() { $('#login').hidden = true; $('#app').hidden = false; loadRange(); syncUI(); render(); }

/* ================= الفترة ================= */
function loadRange() {
  const r = LS.get('ag_rng', {})[S.fid], t = today(); let a, b;
  if (r) { [a, b] = r; const n = diff(a, b) + 1; while (b < t) { a = plus(a, n); b = plus(b, n); } }
  else { a = plus(t, -((parse(t).getDay() + 1) % 7)); b = plus(a, 6); } // الافتراضي: السبت → الجمعة
  S.from = a; S.to = b;
}
function setRange(a, b) {
  if (!a || !b) return; if (b < a) b = plus(a, 6);
  if (diff(a, b) > 30) { b = plus(a, 30); toast('أقصى فترة ٣١ يوم'); }
  S.from = a; S.to = b; const r = LS.get('ag_rng', {}); r[S.fid] = [a, b]; LS.set('ag_rng', r); render(true);
}
const days = () => Array.from({ length: diff(S.from, S.to) + 1 }, (_, i) => plus(S.from, i));
const rngTxt = () => `من ${dayName(S.from)} ${dmy(S.from)} إلى ${dayName(S.to)} ${dmy(S.to)}`;
const rngBar = () => `<div class="card"><div class="rng"><button class="btn sec" data-act="prev" aria-label="الفترة السابقة">‹</button>
  <div><label for="rf">بداية الأسبوع</label><input type="date" id="rf" value="${S.from}"></div><div><label for="rt">نهاية الأسبوع</label><input type="date" id="rt" value="${S.to}"></div>
  <button class="btn sec" data-act="next" aria-label="الفترة التالية">›</button></div><div class="rngt">${rngTxt()} — ${diff(S.from, S.to) + 1} يوم</div></div>`;

/* ================= التنقل ================= */
const TABS = [['notes', 'ملاحظات'], ['prog', 'البرنامج'], ['week', 'الأسبوع'], ['send', 'إرسال'], ['tot', 'الإجمالي'], ['set', 'إعدادات']];
function render(keep) {
  const y = scrollY; fix();
  const inF = !['home', 'sm'].includes(S.tab); // سان مارك تاب عرض بس جاي من أب St.mark (sanmark.js)
  $('#farms').innerHTML = S.farms.map(f => `<button role="tab" aria-selected="${f.id === S.fid && inF}" class="${f.id === S.fid && inF ? 'on' : ''}" data-fid="${esc(f.id)}">${esc(f.name)}</button>`).join('') + smTab() + '<button class="add" data-fid="+" aria-label="إضافة مزرعة">＋</button>';
  // الرئيسية لكل المزارع، فتابات المزرعة بتظهر بس لما تختار مزرعة
  $('#home').className = S.tab === 'home' ? 'on' : ''; $('#home').setAttribute('aria-pressed', S.tab === 'home'); $('#nav').hidden = !inF;
  $('#nav').innerHTML = TABS.map(([k, n]) => `<button class="${S.tab === k ? 'on' : ''}" data-tab="${k}">${n}</button>`).join('');
  const v = $('#view'), f = farm();
  if (S.tab === 'sm') vSM(v);
  else if (!f) v.innerHTML = '<div class="card">ضيف أول مزرعة من علامة ＋ فوق.</div>';
  else if (!f.crops.length && !['home', 'set', 'notes'].includes(S.tab)) v.innerHTML = `<div class="card"><h2>${esc(farmTitle(f))}</h2><p>لسه مفيش محاصيل متسجلة للمزرعة دي. ضيف المحاصيل ومساحاتها الأول.</p><button class="btn" data-act="goset">إضافة محاصيل</button></div>`;
  else ({ home: vHome, notes: vNotes, prog: vProg, week: vWeek, send: vSend, tot: vTot, set: vSet })[S.tab](v, f);
  scrollTo(0, keep ? y : 0);
}
$('#farms').onclick = e => {
  const b = e.target.closest('[data-fid]'); if (!b) return; commit(); if (!leaveSet()) return;
  if (b.dataset.fid === 'SM') { S.tab = 'sm'; SM.day = today(); render(); smLoad(); return; }
  if (b.dataset.fid === '+') { const name = (prompt('اسم المزرعة الجديدة:') || '').trim(); if (!name) return; if (S.farms.some(f => norm(f.name) === norm(name))) { toast('المزرعة دي موجودة'); return; }
    const f = { id: 'F' + Date.now().toString(36).toUpperCase(), name, contact: '', phone: '', crops: [] }; S.farms.push(f); S.fid = f.id; S.tab = 'set'; queue({ action: 'saveFarm', farm: { id: f.id, name, contact: '', phone: '' }, crops: [], ren: {} }); }
  else { S.fid = b.dataset.fid; if (S.tab === 'home' || S.tab === 'sm') S.tab = 'week'; }
  LS.set('ag_fid', S.fid); S.crop = ''; loadRange(); render();
};
$('#home').onclick = () => { commit(); if (!leaveSet()) return; S.tab = 'home'; render(); };
$('#nav').onclick = e => { const b = e.target.closest('[data-tab]'); if (!b) return; commit(); if (!leaveSet()) return; S.tab = b.dataset.tab; render(); };
$('#sync').onclick = () => refresh(true);
let setDirty = false;
function leaveSet() { if (setDirty && !confirm('فيه تعديلات في بيانات المزرعة متحفظتش. تكمل من غير حفظ؟')) return false; setDirty = false; return true; }

/* ================= نصوص مشتركة ================= */
const areaOf = (f, c) => (f.crops.find(x => x.name === c) || {}).area || 0;
const big = (q, u) => u === 'مل' && q >= 1000 ? fmt(q / 1000) + ' لتر' : u === 'جم' && q >= 1000 ? fmt(q / 1000) + ' كجم' : fmt(q) + ' ' + u;
const irrT = o => num(o.irr) ? `${fmt(num(o.irr))} دقيقة${num(o.freq) === 2 ? ' × مرتين' : num(o.freq) > 1 ? ' × ' + fmt(num(o.freq)) + ' مرات' : ''}` : '';
const ferT = x => x.n + (num(x.q) ? `: ${fmt(num(x.q))} ${unitOf(x.n)}/فدان` : '');
const sprT = x => x.n + (num(x.q) ? `: ${fmt(num(x.q))} ${x.u}/ملوة` : '');
const sprTot = (x, o) => num(x.q) * num(o.tk);
const cap = o => num(o.cap) || num(CAP);
const tankN = n => n === 1 ? 'ملوة واحدة' : n === 2 ? 'ملوتين' : fmt(n) + (n >= 3 && n <= 10 && n % 1 === 0 ? ' ملوات' : ' ملوة');
const tankT = o => num(o.tk) ? `${tankN(num(o.tk))} × ${fmt(cap(o))} لتر مياه` : `الملوة ${fmt(cap(o))} لتر مياه`;
const ferts = o => o.f.filter(x => x.n), sprs = o => o.s.filter(x => x.n);
const tags = o => (irrT(o) ? `<span class="tg i">ري ${esc(irrT(o))}</span>` : '') + ferts(o).map(x => `<span class="tg f">${esc(ferT(x))}</span>`).join('') + (sprs(o).length ? `<span class="tg s">رش ${tankT(o)}</span>` : '') + sprs(o).map(x => `<span class="tg s">${esc(sprT(x))}${sprTot(x, o) ? ' = ' + big(sprTot(x, o), x.u) : ''}</span>`).join('') + (o.mech ? `<span class="tg m">${esc(o.mech)}</span>` : '') + (o.notes ? `<div class="mut">${esc(o.notes)}</div>` : '');

/* ================= البرنامج ================= */
const chips = (f, act) => `<div class="chips">${f.crops.map(c => `<button class="${c.name === S.crop ? 'on' : ''}" data-act="${act}" data-c="${esc(c.name)}">${esc(c.name)}${c.area ? ' · ' + fmt(c.area) + ' ف' : ''}</button>`).join('')}</div>`;
const sumT = o => !o || empty(o) ? 'فاضي' : [num(o.irr) ? 'ري' : '', ferts(o).length ? ferts(o).length + ' سماد' : '', sprs(o).length ? sprs(o).length + ' رش' : '', o.mech ? 'ميكانيكي' : ''].filter(Boolean).join(' · ') || 'ملاحظات';
const inp = (k, v, ph, dec = true) => `<input data-k="${k}" ${dec ? 'inputmode="decimal"' : ''} value="${esc(v)}" placeholder="${ph || ''}" aria-label="${ph || k}">`;
const pick = (kind, v) => `<div class="pk"><input class="pki" data-k="n" data-kind="${kind}" data-v="${esc(v)}" value="${esc(v)}" placeholder="اكتب اسم الصنف…" aria-label="الصنف" autocomplete="off" spellcheck="false"><div class="pkl" hidden></div></div>`;
const fRow = x => `<div class="fr">${pick('f', x.n)}<div class="q">${inp('q', x.q, 'للفدان')}<i>${esc(unitOf(x.n))}</i></div></div>`;
const sRow = (x, o) => `<div class="sr">${pick('s', x.n)}<div class="r2"><div><label>الكمية للملوة</label>${inp('q', x.q, 'الكمية')}</div><div><label>الوحدة</label><select data-k="u" aria-label="الوحدة">${SU.map(u => `<option ${u === x.u ? 'selected' : ''}>${u}</option>`).join('')}</select></div></div><div class="stt">${sumS(x, o)}</div></div>`;
const sumS = (x, o) => sprTot(x, o) ? `الإجمالي: ${fmt(num(x.q))} ${esc(x.u)} × ${tankN(num(o.tk))} = <b>${big(sprTot(x, o), x.u)}</b>` : num(x.q) ? 'اكتب عدد الملوات عشان الإجمالي يتحسب' : '';
const sumW = o => num(o.tk) ? `إجمالي المياه: ${fmt(num(o.tk) * cap(o))} لتر` : '';
function live(c) { const o = { tk: clean($('[data-k=tk]', c).value), cap: clean($('[data-k=cap]', c).value) }; $('.sw', c).textContent = sumW(o); $$('.sr', c).forEach(r => { $('.stt', r).innerHTML = sumS({ q: clean($('[data-k=q]', r).value), u: $('[data-k=u]', r).value }, o); }); }
function dayCard(d, o, open) {
  o = o || blank(); const st = S.stages.slice(); if (o.stage && !st.includes(o.stage)) st.push(o.stage);
  return `<details class="day ${empty(o) ? '' : 'has'} ${d === today() ? 'today' : ''}" data-d="${d}" ${open ? 'open' : ''}><summary><span class="dn">${dayName(d)} ${dm(d)}${d === today() ? ' — النهارده' : ''}</span><span class="ds">${esc(sumT(o))}</span></summary><div class="body">
    <div><label>المرحلة</label><select data-k="stage" aria-label="المرحلة"><option value="">— اختر —</option>${st.map(x => `<option ${x === o.stage ? 'selected' : ''}>${esc(x)}</option>`).join('')}<option value="__new">＋ مرحلة جديدة…</option></select></div>
    <div class="r2"><div><label>مدة الري (دقيقة)</label>${inp('irr', o.irr, 'دقيقة')}</div><div><label>عدد الريات في اليوم</label>${inp('freq', o.freq, 'عدد')}</div></div>
    <div class="sub">التسميد (الكمية للفدان)</div><div class="fl" style="display:grid;gap:6px">${(o.f.length ? o.f : [{ n: '', q: '' }]).map(fRow).join('')}</div><button class="link" data-act="addf">＋ سماد تاني</button>
    <div class="sub s">الرش (الكمية للملوة الواحدة)</div><div class="r2"><div><label>عدد الملوات</label>${inp('tk', o.tk, 'مثلاً 5')}</div><div><label>سعة الملوة (لتر مياه)</label>${inp('cap', o.cap || CAP, 'لتر')}</div></div><div class="stt sw">${sumW(o)}</div><div class="sl" style="display:grid;gap:8px">${(o.s.length ? o.s : [{ n: '', q: '', u: 'مل' }]).map(x => sRow(x, o)).join('')}</div><button class="link" data-act="adds">＋ رش تاني</button>
    <div><label>المعاملات الميكانيكية</label>${inp('mech', o.mech, '', false)}</div><div><label>ملاحظات</label><textarea data-k="notes" aria-label="ملاحظات">${esc(o.notes)}</textarea></div>
    <div class="r2"><button class="btn sec sm" data-act="copyprev">نسخ اليوم اللي قبله</button><button class="btn warn sm" data-act="clear">مسح اليوم</button></div></div></details>`;
}
function vProg(v, f) {
  const D = days();
  v.innerHTML = rngBar() + chips(f, 'crop') + progNotes() + `<div id="days">${D.map(d => dayCard(d, get(S.crop, d), openD.has(key(S.fid, S.crop, d)))).join('')}</div>
    <div class="r2"><button class="btn sec" data-act="copy">نسخ البرنامج لـ…</button><button class="btn" data-act="gosend">إرسال للمزرعة</button></div>`;
}
// الأيام بتبدأ مقفولة، واللي تفتحه بيفضل مفتوح لو الشاشة اتحدّثت
const openD = new Set();
let dayT = null, dayC = new Set();
const readDay = c => { const g = (k, r = c) => { const e = $(`[data-k="${k}"]`, r); return e ? e.value.trim() : ''; };
  const nm = r => { const e = $('.pki', r); return document.activeElement === e ? (itemOf(e.value.trim()) ? e.value.trim() : e.dataset.v) : e.dataset.v; };
  return { stage: g('stage') === '__new' ? '' : g('stage'), irr: clean(g('irr')), freq: clean(g('freq')), mech: g('mech'), notes: g('notes'),
    f: $$('.fr', c).map(r => ({ n: nm(r), q: clean(g('q', r)) })).filter(x => x.n || x.q), s: $$('.sr', c).map(r => ({ n: nm(r), q: clean(g('q', r)), u: g('u', r) || 'مل' })).filter(x => x.n || x.q), tk: clean(g('tk')), cap: clean(g('cap')) }; };
function touch(card) { live(card); dayC.add(card); clearTimeout(dayT); dayT = setTimeout(commit, 700); }
function commit() {
  clearTimeout(dayT); dayT = null; const cs = [...dayC]; dayC.clear();
  cs.forEach(c => { if (!c.isConnected) return; const o = readDay(c), d = c.dataset.d; putDays(S.fid, [{ crop: S.crop, date: d, o }]); c.classList.toggle('has', !empty(o)); $('.ds', c).textContent = sumT(o); });
}
function putDays(fid, list) {
  const f = S.farms.find(x => x.id === fid);
  const items = list.map(({ crop, date, o }) => { const k = key(fid, crop, date); if (empty(o)) { S.prog.delete(k); return { crop, date, row: null }; } S.prog.set(k, o); return { crop, date, row: objToRow(f, crop, date, o) }; });
  queue({ action: 'saveDays', fid, items });
}

/* قائمة الأصناف بالبحث */
function pkShow(i) {
  const L = i.nextElementSibling, q = i.value === i.dataset.v ? '' : i.value.trim(), ws = norm(q).split(' ').filter(Boolean), isF = i.dataset.kind === 'f';
  const hit = S.items.filter(x => { const t = norm(x.name); return ws.every(w => t.includes(w)); }).sort((a, b) => ((/سماد أرضي|سماد ارضي/.test(b.type) ? 1 : 0) - (/سماد أرضي|سماد ارضي/.test(a.type) ? 1 : 0)) * (isF ? 1 : -1) || a.name.localeCompare(b.name, 'ar'));
  L.innerHTML = (i.dataset.v ? '<div data-clr="1" class="mut">✕ شيل الصنف</div>' : '') + hit.map(x => `<div data-n="${esc(x.name)}"><span>${esc(x.name)}</span><small>${esc(x.type)}</small></div>`).join('')
    + (q && !hit.some(x => norm(x.name) === norm(q)) ? ['كجم', 'لتر'].map(u => `<div class="new" data-new="${esc(q.replace(/\|/g, '/'))}" data-u="${u}"><span>＋ إضافة «${esc(q)}»</span><small>بالـ${u}</small></div>`).join('') : ''); L.hidden = false;
}
function pkSet(i, n) { i.value = i.dataset.v = n; i.nextElementSibling.hidden = true; const u = i.closest('.fr'); if (u) $('.q i', u).textContent = unitOf(n); const c = i.closest('.day'); if (c) touch(c); }
document.addEventListener('focusin', e => { if (e.target.matches('.pki')) { e.target.select(); pkShow(e.target); } });
document.addEventListener('focusout', e => { const i = e.target; if (!i.matches('.pki')) return; i.nextElementSibling.hidden = true; const v = i.value.trim(); if (v === i.dataset.v) return;
  if (!v) return pkSet(i, ''); const h = S.items.find(x => norm(x.name) === norm(v)); if (h) pkSet(i, h.name); else { i.value = i.dataset.v; toast('اختار الصنف من القايمة أو دوس «إضافة»'); } });
document.addEventListener('mousedown', e => { if (e.target.closest('.pkl')) e.preventDefault(); });
document.addEventListener('click', e => { const d = e.target.closest('.pkl>div'); if (!d) return; const i = d.closest('.pk').querySelector('.pki');
  if (d.dataset.new) { const x = { name: d.dataset.new, type: i.dataset.kind === 'f' ? 'سماد أرضي' : 'رش', unit: d.dataset.u, an: [0, 0, 0, 0, 0] }; S.items.push(x); saveItem(x); }
  pkSet(i, d.dataset.clr ? '' : d.dataset.new || d.dataset.n); i.blur(); });
const saveItem = x => queue({ action: 'saveItem', row: [x.name, x.type, x.unit, ...x.an.map(n => n || '')] });

function modal(html) { const m = document.createElement('div'); m.className = 'modal'; m.innerHTML = `<div role="dialog" aria-modal="true">${html}</div>`; m.onclick = e => { if (e.target === m || e.target.closest('[data-x]')) m.remove(); }; document.body.append(m); return m; }
function openCopy() {
  commit(); const D = days(), src = D.map(d => get(S.crop, d)), n = D.length, fs = [farm(), ...S.farms.filter(f => f.id !== S.fid)];
  if (!src.some(o => !empty(o))) { toast('الفترة دي فاضية للمحصول ده'); return; }
  const m = modal(`<h2>نسخ برنامج ${esc(S.crop)} (${n} يوم)</h2><div><label for="cpd">يبدأ من يوم</label><input type="date" id="cpd" value="${plus(S.from, n)}"></div>
    ${fs.filter(f => f.crops.length).map(f => `<div><b>${esc(farmTitle(f))}</b>${f.crops.map(c => `<label class="ck"><input type="checkbox" data-f="${esc(f.id)}" data-c="${esc(c.name)}" ${f.id === S.fid && c.name === S.crop ? 'checked' : ''}> ${esc(c.name)}</label>`).join('')}</div>`).join('')}
    <div class="r2"><button class="btn" id="cpgo">نسخ</button><button class="btn sec" data-x>إلغاء</button></div>`);
  $('#cpgo', m).onclick = () => {
    const a = $('#cpd', m).value, T = $$('input:checked', m).map(x => [x.dataset.f, x.dataset.c]).filter(([f, c]) => !(f === S.fid && c === S.crop && a === S.from)); if (!a || !T.length) { toast('اختار محصول أو تاريخ مختلف'); return; }
    const over = T.reduce((t, [f, c]) => t + src.filter((_, i) => { const x = get(c, plus(a, i), f); return !empty(x); }).length, 0);
    if (over && !confirm(`فيه ${over} يوم عليهم برنامج مسجل هيتبدلوا بالجديد. تكمل؟`)) return;
    const by = {}; T.forEach(([f, c]) => src.forEach((o, i) => (by[f] = by[f] || []).push({ crop: c, date: plus(a, i), o: o ? structuredClone(o) : blank() })));
    Object.entries(by).forEach(([f, l]) => putDays(f, l)); m.remove(); toast('اتنسخ'); render(true);
  };
}

/* ================= ملاحظات الزيارة =================
   ملاحظات خاصة بيك وانت بتلف في المزرعة: بتظهر فوق البرنامج، ومابتدخلش في الـ PDF أو الرسالة. */
const DONE = 'اتاخد بيها';
// ملاحظة متعلّم عليها «تتبعت» بتدخل الـ PDF والرسالة للأسبوع اللي اتعلّمت فيه. بتتكتب في عمود الحالة: «تتبعت للمزرعة 2026-12-26»
const SEND = 'تتبعت للمزرعة', SEND_RE = /تتبعت للمزرعة (\d{4}-\d{2}-\d{2})/;
const sentOf = f => S.notes.filter(n => n.fid === f.id && n.send && inRng(n.send)).sort((a, b) => a.date.localeCompare(b.date));
const noteRow = n => [n.id, n.fid, (S.farms.find(f => f.id === n.fid) || {}).name || '', n.date, n.crop, n.text, n.send ? SEND + ' ' + n.send : n.done ? DONE : ''];
const saveNote = n => queue({ action: 'saveNote', row: noteRow(n) });
const notesOf = () => S.notes.filter(n => n.fid === S.fid).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
const noteCard = n => `<div class="note ${n.done ? 'done' : ''}"><button class="ne" data-act="nedit" data-id="${esc(n.id)}" aria-label="تعديل الملاحظة">✏️ تعديل</button><label class="ck"><input type="checkbox" data-nd="${esc(n.id)}" ${n.done ? 'checked' : ''} aria-label="اتاخد بيها"></label><button class="nt" data-act="nedit" data-id="${esc(n.id)}"><small>${dayName(n.date)} ${dmy(n.date)} · ${esc(n.crop || 'المزرعة كلها')}</small>${esc(n.text)}${n.send ? `<span class="tg s">بتتبعت للمزرعة</span>` : ''}</button></div>`;
const progCard = n => `<label class="note pnote ${n.send ? 'on' : ''}"><input type="checkbox" data-ns="${esc(n.id)}" ${n.send ? 'checked' : ''}><span class="nt"><small>${dayName(n.date)} ${dmy(n.date)} · ${esc(n.crop || 'المزرعة كلها')}</small>${esc(n.text)}</span></label>`;
function progNotes() {
  const L = notesOf().filter(n => (!n.crop || n.crop === S.crop) && (n.send ? inRng(n.send) : !n.done)); if (!L.length) return '';
  return `<details class="card pn" open><summary>ملاحظات الزيارة (${L.length})</summary><p class="mut" style="margin:4px 0">علّم ✓ على الملاحظة اللي عايزها تتبعت للمزرعة مع برنامج الفترة دي. الباقي بيفضل ليك إنت.</p>${L.map(progCard).join('')}<p class="mut">تعديل الكلام نفسه من تاب «ملاحظات».</p></details>`;
}
const draftKey = () => 'ag_nd_' + S.fid;
function vNotes(v, f) {
  const d = LS.get(draftKey(), {}), L = notesOf(), open = L.filter(n => !n.done), shut = L.filter(n => n.done);
  v.innerHTML = `<div class="card"><h2>ملاحظة جديدة — ${esc(farmTitle(f))}</h2><textarea id="nx" rows="4" placeholder="اكتب اللي شفته في المزرعة…" aria-label="الملاحظة">${esc(d.text || '')}</textarea>
    <div class="r2" style="margin-top:8px"><div><label for="nc">المحصول</label><select id="nc"><option value="">المزرعة كلها</option>${f.crops.map(c => `<option ${c.name === d.crop ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div><div><label for="ndt">تاريخ الزيارة</label><input type="date" id="ndt" value="${today()}"></div></div>
    <button class="btn" style="width:100%;margin-top:10px" data-act="nadd">حفظ الملاحظة</button></div>
    ${open.length ? `<div class="card"><h2>لسه ما دخلتش البرنامج (${open.length})</h2>${open.map(noteCard).join('')}</div>` : '<div class="card mut">مفيش ملاحظات مفتوحة. اللي هتسجله هنا هيظهرلك فوق البرنامج وانت بتكتبه.</div>'}
    ${shut.length ? `<details class="card"><summary>اتاخد بيها (${shut.length})</summary>${shut.map(noteCard).join('')}</details>` : ''}`;
}
function addNote() {
  const text = $('#nx').value.trim(), date = $('#ndt').value || today(); if (!text) return toast('اكتب الملاحظة الأول');
  const n = { id: 'N' + Date.now().toString(36).toUpperCase(), fid: S.fid, date, crop: $('#nc').value, text, done: false };
  S.notes.push(n); saveNote(n); LS.set(draftKey(), { crop: n.crop }); render(true); toast('اتحفظت');
}
function editNote(n) {
  const f = farm(), cs = f.crops.map(c => c.name); if (n.crop && !cs.includes(n.crop)) cs.push(n.crop);
  const m = modal(`<h2>تعديل الملاحظة</h2><textarea id="ex" rows="5" aria-label="الملاحظة">${esc(n.text)}</textarea><div class="r2"><div><label>المحصول</label><select id="ec"><option value="">المزرعة كلها</option>${cs.map(c => `<option ${c === n.crop ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div><div><label>التاريخ</label><input type="date" id="ed" value="${n.date}"></div></div>
    <div class="r2"><button class="btn" id="es">حفظ</button><button class="btn sec" data-x>إلغاء</button></div><button class="btn warn sm" id="edl">حذف الملاحظة</button>`);
  $('#es', m).onclick = () => { const t = $('#ex', m).value.trim(); if (!t) return toast('الملاحظة فاضية'); if (!confirm('تحفظ التعديل على الملاحظة دي؟')) return; n.text = t; n.crop = $('#ec', m).value; n.date = $('#ed', m).value || n.date; saveNote(n); m.remove(); render(true); };
  $('#edl', m).onclick = () => { if (!confirm('تحذف الملاحظة دي؟')) return; S.notes = S.notes.filter(x => x !== n); queue({ action: 'deleteNote', id: n.id }); m.remove(); render(true); };
}

/* ================= الأسبوع ================= */
// الرئيسية: شغل النهارده في كل المزارع
function vHome(v) { v.innerHTML = todayAll() + homeTotals(); }
function homeTotals() {
  if (!S.hf) { const t = today(); S.hf = plus(t, -((parse(t).getDay() + 1) % 7)); S.ht = plus(S.hf, 6); }
  const test = S.hAll ? () => true : d => d >= S.hf && d <= S.ht, T = S.farms.map(f => [f, totals(f, test)]), F = new Map(), P = new Map(), noK = new Set(), noA = [];
  T.forEach(([f, t]) => {
    t.F.forEach((x, n) => { const q = sum(x.by); if (!q) return; const m = F.get(n) || { n, u: x.u, by: {} }; m.by[f.id] = q; F.set(n, m); });
    t.P.forEach((x, k) => { const m = P.get(k) || { n: x.n, u: x.u, by: {} }; m.by[f.id] = sum(x.by); P.set(k, m); });
    t.noK.forEach(n => noK.add(n)); f.crops.forEach(c => { if (!c.area && [...t.F.values()].some(x => c.name in x.per)) noA.push(`${c.name} (${f.name})`); });
  });
  const val = (q, u) => big(q, u), table = (M, h) => { const R = [...M.values()].sort((a, b) => a.n.localeCompare(b.n, 'ar')), fs = S.farms.filter(f => R.some(x => f.id in x.by));
    return R.length ? `<div class="tw"><table><tr><th>${h}</th>${fs.map(f => `<th>${esc(f.name)}</th>`).join('')}<th class="tot">الإجمالي</th></tr>${R.map(x => `<tr><td>${esc(x.n)}</td>${fs.map(f => `<td>${f.id in x.by ? val(x.by[f.id], x.u) : '<span class="mut">–</span>'}</td>`).join('')}<td class="tot">${val(sum(x.by), x.u)}</td></tr>`).join('')}</table></div>` : '<div class="mut">مفيش حاجة مسجلة في الفترة دي.</div>'; };
  return `<div class="card"><h2>الإجماليات</h2><div class="chips" style="margin-bottom:8px"><button class="${S.hAll ? 'on' : ''}" data-act="ha">كل المسجل</button><button class="${S.hAll ? '' : 'on'}" data-act="hr">فترة محددة</button></div>
    ${S.hAll ? '' : `<div class="r2" style="margin-bottom:10px"><div><label for="hf">من</label><input type="date" id="hf" value="${S.hf}"></div><div><label for="ht">إلى</label><input type="date" id="ht" value="${S.ht}"></div></div>`}
    <h3 class="cf">إجمالي التسميد لكل مزرعة</h3>${table(F, 'السماد')}${noA.length ? `<p class="mut">مش محسوب لأن المساحة مش متسجلة: ${noA.map(esc).join('، ')}</p>` : ''}
    <h3 class="cs">إجمالي الرش لكل مزرعة</h3>${table(P, 'الصنف')}${noK.size ? `<p class="mut">فيه رشات مش محسوبة لأن عدد الملوات ناقص: ${[...noK].map(esc).join('، ')}</p>` : ''}</div>`;
}
function todayAll() {
  const t = today();
  return `<div class="card"><h2>تشغيل اليوم — ${dayName(t)} ${dm(t)}</h2>${S.farms.map(f => { const cs = f.crops.filter(c => work(get(c.name, t, f.id)));
    return `<div class="tf"><button class="tfn" data-act="gofarm" data-f="${esc(f.id)}">${esc(farmTitle(f))} ‹</button>${cs.length ? cs.map(c => `<div class="tfc"><b>${esc(c.name)}</b><div>${tags(get(c.name, t, f.id))}</div></div>`).join('') : '<div class="mut">مفيش شغل مسجل النهارده</div>'}</div>`; }).join('')}${smToday()}</div>`;
}
function selBox(f) {
  const x = S.sel; if (!x || x.fid !== f.id || !days().includes(x.d) || !f.crops.some(c => c.name === x.c)) return '<p class="mut">دوس على أي يوم في الجدول يظهرلك برنامجه هنا.</p>';
  const o = get(x.c, x.d), a = areaOf(f, x.c);
  const fer = o ? ferts(o).map(i => `<li>${esc(ferT(i))}${a && num(i.q) ? ` <span class="mut">(الإجمالي ${fmt(num(i.q) * a)} ${esc(unitOf(i.n))})</span>` : ''}</li>`).join('') : '';
  const spr = o ? sprs(o).map(i => `<li>${esc(sprT(i))}${sprTot(i, o) ? ` <span class="mut">(الإجمالي ${big(sprTot(i, o), i.u)})</span>` : ''}</li>`).join('') : '';
  return `<div class="selb"><h2>${esc(x.c)} — ${dayName(x.d)} ${dm(x.d)}</h2>${empty(o) ? '<div class="mut">مفيش برنامج مسجل في اليوم ده.</div>' : `${o.stage ? `<div class="mut">المرحلة: ${esc(o.stage)}</div>` : ''}${irrT(o) ? `<div><b class="ci">الري:</b> ${esc(irrT(o))}</div>` : ''}
    ${fer ? `<div><b class="cf">التسميد</b><ul>${fer}</ul></div>` : ''}${spr ? `<div><b class="cs">الرش</b> — ${tankT(o)}<ul>${spr}</ul></div>` : ''}${o.mech ? `<div><b class="cm">معاملات:</b> ${esc(o.mech)}</div>` : ''}${o.notes ? `<div><b>ملاحظات:</b> ${esc(o.notes)}</div>` : ''}`}
    <button class="btn sec sm" data-act="edit" data-c="${esc(x.c)}" data-d="${x.d}">${empty(o) ? 'إضافة برنامج لليوم ده' : 'تعديل اليوم ده'}</button></div>`;
}
function vWeek(v, f) {
  const D = days(), t = today(), x = S.sel || {};
  v.innerHTML = rngBar() +
    `<div class="card"><h2>برنامج ${esc(farmTitle(f))}</h2><div class="tw"><table class="grid gw" style="--n:${D.length}"><tr><th>المحصول</th>${D.map(d => `<th class="${d === t ? 'today' : ''}">${dayName(d).replace('ال', '')}<small>${dm(d)}</small></th>`).join('')}</tr>
    ${f.crops.map(c => `<tr><td>${esc(c.name)}</td>${D.map(d => { const o = get(c.name, d) || blank(), on = x.fid === f.id && x.c === c.name && x.d === d; return `<td class="${d === t ? 'today' : ''} ${on ? 'sel' : ''}"><button data-act="open" data-c="${esc(c.name)}" data-d="${d}" aria-pressed="${on}" aria-label="${esc(c.name)} ${dm(d)}: ${esc(sumT(o))}">${num(o.irr) ? '<i class="dot i"></i>' : ''}${ferts(o).length ? '<i class="dot f"></i>' : ''}${sprs(o).length ? '<i class="dot s"></i>' : ''}${o.mech ? '<i class="dot m"></i>' : ''}</button></td>`; }).join('')}</tr>`).join('')}</table></div>
    <div class="lg"><span><i class="dot i"></i> ري</span><span><i class="dot f"></i> تسميد</span><span><i class="dot s"></i> رش</span><span><i class="dot m"></i> ميكانيكي</span></div>${selBox(f)}</div>`;
}

/* ================= التجميع والتصدير ================= */
function totals(f, test) {
  const F = new Map(), P = new Map(), U = {}, miss = new Set(), noK = new Set();
  f.crops.forEach(c => { U[c.name] = [0, 0, 0, 0, 0]; });
  S.prog.forEach((o, k) => { const [fid, crop, d] = k.split('|'); if (fid !== f.id || !U[crop] || !test(d)) return; const a = areaOf(f, crop);
    ferts(o).forEach(x => { const q = num(x.q); if (!q) return; const r = F.get(x.n) || { by: {}, per: {}, u: unitOf(x.n) }; r.by[crop] = (r.by[crop] || 0) + q * a; r.per[crop] = (r.per[crop] || 0) + q; F.set(x.n, r);
      const an = (itemOf(x.n) || {}).an; if (an && an.some(n => n)) an.forEach((n, i) => { U[crop][i] += q * n / 100; }); else miss.add(x.n); });
    sprs(o).forEach(x => { const q = sprTot(x, o); if (!q) { if (num(x.q)) noK.add(x.n); return; } const fam = x.u === 'لتر' ? ['مل', 1000] : x.u === 'كجم' ? ['جم', 1000] : [x.u, 1], id = x.n + '|' + fam[0]; const r = P.get(id) || { n: x.n, u: fam[0], by: {} }; r.by[crop] = (r.by[crop] || 0) + q * fam[1]; P.set(id, r); }); });
  return { F, P, U, miss, noK };
}
const sum = o => Object.values(o).reduce((a, b) => a + b, 0);
const inRng = d => d >= S.from && d <= S.to;
const secsOf = f => f.crops.map(c => ({ c, rows: days().map(d => ({ d, o: get(c.name, d) })).filter(r => work(r.o)) })).filter(s => s.rows.length);

function docOf(f) {
  const C = PDF.C, secs = secsOf(f), T = totals(f, inRng), L = t => [{ t }];
  const out = secs.map(({ c, rows }) => ({ title: c.name, note: c.area ? `المساحة: ${fmt(c.area)} فدان` : '', cols: [{ t: 'اليوم', w: .13 }, { t: 'الري', w: .12 }, { t: 'التسميد', w: .3 }, { t: 'الرش', w: .27 }, { t: 'معاملات وملاحظات', w: .18 }],
    rows: rows.map(({ d, o }) => [[{ t: dayName(d), b: 1 }, { t: dm(d), c: C.mut }, ...(o.stage ? [{ t: o.stage, s: 10.5, c: C.g }] : [])], irrT(o) ? L(irrT(o)) : [],
      ferts(o).flatMap(x => [{ t: ferT(x), b: 1 }, ...(S.optAct && c.area && num(x.q) ? [{ t: `إجمالي المساحة: ${fmt(num(x.q) * c.area)} ${unitOf(x.n)}`, s: 11, c: C.mut }] : [])]),
      [...(sprs(o).length ? [{ t: tankT(o), b: 1, c: '#92500a' }] : []), ...sprs(o).flatMap(x => [{ t: sprT(x), b: 1 }, ...(sprTot(x, o) ? [{ t: `الإجمالي: ${big(sprTot(x, o), x.u)}`, s: 11, c: C.mut }] : [])])],
      [...(o.mech ? [{ t: o.mech, b: 1 }] : []), ...(o.notes ? [{ t: o.notes }] : [])]]) }));
  const sn = sentOf(f);
  if (sn.length) out.push({ title: 'ملاحظات وتوصيات', cols: [{ t: 'المحصول', w: .24 }, { t: 'الملاحظة', w: .76 }], rows: sn.map(n => [[{ t: n.crop || 'المزرعة كلها', b: 1 }], L(n.text)]) });
  if (S.optTot && secs.length) {
    const by = (r, u) => Object.entries(r.by).map(([c, q]) => `${c}: ${u ? big(q, u) : fmt(q)}`).join(' — ');
    const FF = [...T.F].filter(([, r]) => sum(r.by) > 0);
    if (FF.length) out.push({ title: 'إجمالي الأسمدة المطلوبة للفترة', cols: [{ t: 'السماد', w: .36 }, { t: 'الإجمالي', w: .18 }, { t: 'التفصيل', w: .46 }], rows: FF.map(([n, r]) => [[{ t: n, b: 1 }], [{ t: fmt(sum(r.by)) + ' ' + r.u, b: 1 }], L(by(r))]) });
    if (T.P.size) out.push({ title: 'إجمالي أصناف الرش المطلوبة للفترة', cols: [{ t: 'الصنف', w: .36 }, { t: 'الإجمالي', w: .18 }, { t: 'التفصيل', w: .46 }], rows: [...T.P.values()].map(r => [[{ t: r.n, b: 1 }], [{ t: big(sum(r.by), r.u), b: 1 }], L(by(r, r.u))]) });
  }
  return { farm: farmTitle(f), sub: 'برنامج الري والتسميد والرش', range: rngTxt(), sections: out };
}
function waText(f) {
  let t = `*AGRITIME*\n*${farmTitle(f)}* — برنامج الري والتسميد والرش\n${rngTxt()}\n`;
  secsOf(f).forEach(({ c, rows }) => { t += `\n*${c.name}*${c.area ? ` (${fmt(c.area)} فدان)` : ''}\n`;
    rows.forEach(({ d, o }) => { t += `\n▪ *${dayName(d)} ${dm(d)}*\n`; if (irrT(o)) t += `الري: ${irrT(o)}\n`; ferts(o).forEach(x => { t += `تسميد: ${ferT(x)}${S.optAct && c.area && num(x.q) ? ` (الإجمالي ${fmt(num(x.q) * c.area)} ${unitOf(x.n)})` : ''}\n`; });
      if (sprs(o).length) t += `الرش: ${tankT(o)}\n`; sprs(o).forEach(x => { t += `- ${sprT(x)}${sprTot(x, o) ? ` (الإجمالي ${big(sprTot(x, o), x.u)})` : ''}\n`; }); if (o.mech) t += `معاملات: ${o.mech}\n`; if (o.notes) t += `ملاحظات: ${o.notes}\n`; }); });
  const sn = sentOf(f); if (sn.length) { t += `\n*ملاحظات وتوصيات*\n`; sn.forEach(n => { t += `- ${n.crop ? n.crop + ': ' : ''}${n.text}\n`; }); }
  return t;
}
const fileName = (f, x) => `${farmTitle(f)} ${S.from.split('-').reverse().join('-')} الى ${S.to.split('-').reverse().join('-')}.${x}`.replace(/[\\/:*?"<>|]/g, '-');
function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
function issues(f) {
  const r = []; secsOf(f).forEach(({ c, rows }) => rows.forEach(({ d, o }) => { const w = `${c.name} — ${dayName(d)} ${dm(d)}: `;
    o.f.forEach(x => { if (x.n && !num(x.q)) r.push(w + x.n + ' من غير كمية'); if (!x.n && x.q) r.push(w + 'كمية سماد من غير اسم (مش هتظهر)'); });
    o.s.forEach(x => { if (x.n && !num(x.q)) r.push(w + x.n + ' من غير كمية'); if (!x.n && x.q) r.push(w + 'كمية رش من غير اسم (مش هتظهر)'); }); if (sprs(o).length && !num(o.tk)) r.push(w + 'الرش من غير عدد الملوات'); }));
  f.crops.forEach(c => { if (!c.area && get && secsOf(f).some(s => s.c === c)) r.push(c.name + ': المساحة مش متسجلة، فالإجماليات مش محسوبة'); }); return r;
}
let PF = null, sendRun = 0;
async function vSend(v, f) {
  const run = ++sendRun; PF = null; const secs = secsOf(f), sn = sentOf(f), is = issues(f), n = secs.reduce((a, s) => a + s.rows.length, 0), ph = waPhone(f.phone);
  v.innerHTML = rngBar() + (!secs.length && !sn.length ? `<div class="card">مفيش برنامج مسجل لـ${esc(farmTitle(f))} في الفترة دي. غيّر التاريخ أو سجّل البرنامج الأول.</div>` : `
    ${is.length ? `<div class="warnb"><b>راجع قبل ما تبعت:</b><br>${is.slice(0, 8).map(esc).join('<br>')}${is.length > 8 ? `<br>و${is.length - 8} كمان` : ''}</div>` : ''}
    <div class="card"><h2>${esc(farmTitle(f))}</h2><div class="mut">${secs.length} محصول · ${n} يوم عليه شغل${sn.length ? ` · ${sn.length} ملاحظة` : ''}</div>
    <label class="ck"><input type="checkbox" id="oAct" ${S.optAct ? 'checked' : ''}> اكتب الكمية على مساحة المحصول كلها</label><label class="ck"><input type="checkbox" id="oTot" ${S.optTot ? 'checked' : ''}> ضيف جدول إجمالي الأصناف المطلوبة</label>
    <div style="display:grid;gap:8px;margin-top:8px"><button class="btn wa" data-act="share" disabled>بجهّز الـ PDF…</button><div class="r2"><button class="btn sec sm" data-act="dl" disabled>تنزيل PDF</button><button class="btn sec sm" data-act="xls">تنزيل Excel</button></div>
    <button class="btn sec sm" data-act="txt">إرسال كرسالة نصية${ph ? ' لـ' + esc(f.contact || f.phone) : ''}</button></div></div><h2 style="font-size:15px;margin:4px 0 8px">شكل الملف</h2><div class="pages"></div>`);
  if (!secs.length && !sn.length) return;
  try {
    const pages = await PDF.render(docOf(f)), blob = await PDF.build(pages); if (run !== sendRun || S.tab !== 'send') return;
    PF = { file: new File([blob], fileName(f, 'pdf'), { type: 'application/pdf' }), f };
    $('.pages', v).innerHTML = pages.map((p, i) => `<img alt="صفحة ${i + 1}" src="${p.toDataURL('image/jpeg', .8)}">`).join('');
    const b = $('[data-act=share]', v); b.disabled = $('[data-act=dl]', v).disabled = false; b.textContent = 'إرسال PDF على واتساب';
  } catch (e) { toast('مقدرتش أجهز الـ PDF: ' + e.message); }
}
const waPhone = p => { let d = D2(p || '').replace(/\D/g, ''); if (d.startsWith('00')) d = d.slice(2); else if (/^01\d{9}$/.test(d)) d = '2' + d; return d.length >= 11 ? d : ''; };
async function share() {
  if (!PF) return; const data = { files: [PF.file], title: PF.file.name };
  if (navigator.canShare && navigator.canShare(data)) { try { await navigator.share(data); } catch (e) { if (e.name !== 'AbortError') { download(PF.file, PF.file.name); toast('نزّلت الملف — ابعته من واتساب'); } } }
  else { download(PF.file, PF.file.name); toast('الجهاز ده مابيشاركش ملفات مباشرة — الملف نزل، ابعته من واتساب'); }
}
async function excel(f) {
  if (!window.XLSX) { try { await new Promise((y, n) => { const s = document.createElement('script'); s.src = 'vendor/xlsx.mini.min.js'; s.onload = y; s.onerror = n; document.head.append(s); }); } catch (e) { toast('مقدرتش أحمّل أداة Excel'); return; } }
  const T = totals(f, inRng), A = [['المزرعة', 'المحصول', 'المساحة (فدان)', 'اليوم', 'التاريخ', 'المرحلة', 'الري', 'نوع العملية', 'الصنف', 'الكمية', 'الوحدة', 'عدد الملوات', 'سعة الملوة (لتر)', 'الإجمالي', 'وحدة الإجمالي', 'معاملات ميكانيكية', 'ملاحظات']];
  secsOf(f).forEach(({ c, rows }) => rows.forEach(({ d, o }) => { const b = [f.name, c.name, c.area || '', dayName(d), dmy(d), o.stage, irrT(o)], z = [o.mech, o.notes], n = A.length;
    ferts(o).forEach(x => A.push([...b, 'تسميد', x.n, num(x.q) || '', unitOf(x.n) + '/فدان', '', '', num(x.q) * c.area ? +fmt(num(x.q) * c.area) : '', unitOf(x.n), ...z]));
    sprs(o).forEach(x => A.push([...b, 'رش', x.n, num(x.q) || '', x.u + '/ملوة', num(o.tk) || '', cap(o), sprTot(x, o) ? +fmt(sprTot(x, o)) : '', x.u, ...z])); if (A.length === n) A.push([...b, '', '', '', '', '', '', '', '', ...z]); }));
  const wb = XLSX.utils.book_new(), add = (a, w, n) => { const s = XLSX.utils.aoa_to_sheet(a); s['!cols'] = w.map(x => ({ wch: x })); XLSX.utils.book_append_sheet(wb, s, n); };
  add(A, [12, 14, 10, 10, 12, 16, 18, 10, 26, 9, 12, 10, 12, 10, 10, 22, 30], 'البرنامج');
  if (T.F.size) add([['السماد', 'الإجمالي', 'الوحدة'], ...[...T.F].map(([n, r]) => [n, +fmt(sum(r.by)), r.u])], [28, 12, 10], 'إجمالي الأسمدة');
  if (T.P.size) add([['الصنف', 'الإجمالي', 'الوحدة'], ...[...T.P.values()].map(r => [r.n, +fmt(sum(r.by)), r.u])], [28, 12, 10], 'إجمالي الرش');
  wb.Workbook = { Views: [{ RTL: true }] }; download(new Blob([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), fileName(f, 'xlsx'));
}

/* ================= الإجماليات ================= */
function vTot(v, f) {
  const T = totals(f, S.totAll ? () => true : inRng), cs = f.crops.filter(c => [...T.F.values(), ...T.P.values()].some(r => c.name in r.by)), th = cs.map(c => `<th>${esc(c.name)}</th>`).join(''), g = x => x || '<span class="mut">–</span>';
  const us = f.crops.filter(c => T.U[c.name].some(x => x));
  v.innerHTML = `<div class="chips"><button class="${S.totAll ? '' : 'on'}" data-act="tr">فترة محددة</button><button class="${S.totAll ? 'on' : ''}" data-act="ta">كل المسجل</button></div>${S.totAll ? '' : rngBar()}
    <div class="card"><h2>الأسمدة المطلوبة على المساحة</h2>${T.F.size ? `<div class="tw"><table><tr><th>السماد</th><th class="tot">الإجمالي</th>${th}</tr>${[...T.F].sort((a, b) => sum(b[1].by) - sum(a[1].by)).map(([n, r]) => `<tr><td>${esc(n)}</td><td class="tot">${g(sum(r.by) ? fmt(sum(r.by)) + ' ' + r.u : '')}</td>${cs.map(c => `<td>${g(r.by[c.name] ? fmt(r.by[c.name]) : '')}</td>`).join('')}</tr>`).join('')}</table></div>` : '<div class="mut">مفيش تسميد مسجل.</div>'}</div>
    <div class="card"><h2>أصناف الرش المطلوبة</h2>${T.P.size ? `<div class="tw"><table><tr><th>الصنف</th><th class="tot">الإجمالي</th>${th}</tr>${[...T.P.values()].map(r => `<tr><td>${esc(r.n)}</td><td class="tot">${big(sum(r.by), r.u)}</td>${cs.map(c => `<td>${g(r.by[c.name] ? big(r.by[c.name], r.u) : '')}</td>`).join('')}</tr>`).join('')}</table></div>` : '<div class="mut">مفيش رش محسوب.</div>'}${T.noK.size ? `<p class="mut">مش محسوب لأن عدد الملوات ناقص: ${[...T.noK].map(esc).join('، ')}</p>` : ''}</div>
    <div class="card"><h2>وحدات العناصر (وحدة/فدان)</h2>${us.length ? `<div class="tw"><table><tr><th>المحصول</th>${ELS.map(e => `<th dir="ltr">${e}</th>`).join('')}</tr>${us.map(c => `<tr><td>${esc(c.name)}</td>${T.U[c.name].map(x => `<td>${g(x ? fmt(Math.round(x * 100) / 100) : '')}</td>`).join('')}</tr>`).join('')}</table></div>` : '<div class="mut">مفيش أسمدة ليها نسب عناصر مسجلة.</div>'}${T.miss.size ? `<p class="mut">أصناف من غير نسب عناصر (مش محسوبة): ${[...T.miss].map(esc).join('، ')}. تقدر تكتب نسبها من الإعدادات.</p>` : ''}</div>`;
}

/* ================= الإعدادات ================= */
const cRow = (c = { name: '', area: '' }) => `<div class="croprow" data-old="${esc(c.name)}"><input class="cn" value="${esc(c.name)}" placeholder="اسم المحصول" aria-label="اسم المحصول"><input class="ca" inputmode="decimal" value="${esc(c.area || '')}" placeholder="فدان" aria-label="المساحة بالفدان"><button class="btn warn" data-act="delc" aria-label="حذف المحصول">✕</button></div>`;
function vSet(v, f) {
  setDirty = false;
  v.innerHTML = `<div class="card" id="fset"><h2>بيانات المزرعة</h2><label>اسم المزرعة</label><input id="fn" value="${esc(f.name)}"><div class="r2" style="margin-top:8px"><div><label>اسم المسئول (اختياري)</label><input id="fc" value="${esc(f.contact)}"></div><div><label>رقم الواتساب (اختياري)</label><input id="fp" dir="ltr" inputmode="tel" value="${esc(f.phone)}" placeholder="01xxxxxxxxx"></div></div>
    <h2 style="margin-top:14px">المحاصيل والمساحات</h2><div id="crs">${f.crops.length ? f.crops.map(cRow).join('') : cRow()}</div><button class="link" data-act="addc">＋ محصول</button>
    <div class="r2"><button class="btn" data-act="savef">حفظ</button><button class="btn warn" data-act="delf">حذف المزرعة</button></div></div>
    <div class="card"><h2>الأصناف ونسب العناصر</h2><input id="iq" placeholder="ابحث عن صنف…" aria-label="بحث في الأصناف"><div id="il"></div></div>
    <div class="card"><button class="btn sec sm" data-act="out">فصل الشيت عن الجهاز ده</button></div>`; itemList('');
}
function itemList(q) { const L = S.items.filter(x => norm(x.name).includes(norm(q))).sort((a, b) => a.name.localeCompare(b.name, 'ar')); $('#il').innerHTML = L.slice(0, 25).map(x => `<button class="item" data-act="item" data-n="${esc(x.name)}"><span>${esc(x.name)}</span><small class="mut" dir="ltr">${x.an.some(n => n) ? x.an.map(fmt).join(' - ') : ''} ${esc(x.unit)}</small></button>`).join('') + (L.length > 25 ? `<p class="mut">و${L.length - 25} صنف كمان — اكتب في البحث.</p>` : ''); }
function openItem(x) {
  const m = modal(`<h2>${esc(x.name)}</h2><div class="r2"><div><label>النوع</label><input id="it" value="${esc(x.type)}"></div><div><label>الوحدة</label><select id="iu">${['كجم', 'لتر'].map(u => `<option ${u === x.unit ? 'selected' : ''}>${u}</option>`).join('')}</select></div></div><div><label>نسب العناصر %</label><div class="an">${ELS.map((e, i) => `<div><label>${e}</label><input inputmode="decimal" aria-label="${e}" value="${x.an[i] || ''}"></div>`).join('')}</div></div>
    <div class="r2"><button class="btn" id="is">حفظ</button><button class="btn sec" data-x>إلغاء</button></div><button class="btn warn sm" id="idl">حذف الصنف من القايمة</button>`);
  $('#is', m).onclick = () => { if (!confirm('تحفظ التعديل على الصنف ده؟')) return; x.type = $('#it', m).value.trim(); x.unit = $('#iu', m).value; x.an = $$('.an input', m).map(i => num(i.value)); saveItem(x); m.remove(); itemList($('#iq').value); toast('اتحفظ'); };
  $('#idl', m).onclick = () => { if (!confirm('تحذف الصنف من القايمة؟ البرامج المسجلة بيه مش هتتأثر.')) return; S.items = S.items.filter(i => i !== x); queue({ action: 'deleteItem', name: x.name }); m.remove(); itemList($('#iq').value); };
}
function saveFarm(f) {
  const name = $('#fn').value.trim(), C = $$('.croprow').map(r => ({ name: $('.cn', r).value.replace(/\|/g, '/').trim(), area: num($('.ca', r).value), old: r.dataset.old })).filter(c => c.name);
  if (!name) return toast('اكتب اسم المزرعة'); if (new Set(C.map(c => c.name)).size !== C.length) return toast('فيه محصول مكرر');
  if (!confirm('تحفظ التعديلات على بيانات المزرعة؟')) return;
  const gone = f.crops.filter(c => !C.some(x => x.old === c.name)).map(c => c.name); if (gone.length && !confirm(`هتشيل من المزرعة: ${gone.join('، ')}. البرنامج القديم بيفضل في الشيت. تكمل؟`)) return;
  const ren = {}; C.forEach(c => { if (c.old && c.old !== c.name) ren[c.old] = c.name; });
  if (Object.keys(ren).length) { const N = new Map(); S.prog.forEach((o, k) => { const [a, c, d] = k.split('|'); N.set(a === f.id && Object.hasOwn(ren, c) ? key(a, ren[c], d) : k, o); }); S.prog = N; if (Object.hasOwn(ren, S.crop)) S.crop = ren[S.crop];
    S.notes.forEach(n => { if (n.fid === f.id && Object.hasOwn(ren, n.crop)) { n.crop = ren[n.crop]; saveNote(n); } }); }
  Object.assign(f, { name, contact: $('#fc').value.trim(), phone: D2($('#fp').value.trim()), crops: C.map(({ name, area }) => ({ name, area })) });
  queue({ action: 'saveFarm', farm: { id: f.id, name, contact: f.contact, phone: f.phone }, crops: f.crops, ren }); setDirty = false; toast('اتحفظ'); render(true);
}

/* ================= الأحداث ================= */
const view = $('#view');
view.addEventListener('toggle', e => { const c = e.target; if (!c.matches || !c.matches('.day') || !c.isConnected) return; openD[c.open ? 'add' : 'delete'](key(S.fid, S.crop, c.dataset.d)); }, true);
view.addEventListener('input', e => { const t = e.target, c = t.closest('.day'); if (t.matches('.pki')) pkShow(t); else if (c) touch(c); else if (t.id === 'nx' || t.id === 'nc') LS.set(draftKey(), { text: $('#nx').value, crop: $('#nc').value }); else if (t.id === 'iq') itemList(t.value); else if (t.closest('#fset')) setDirty = true; });
view.addEventListener('change', e => { const t = e.target;
  if (t.dataset.ns) { if (!confirm(t.checked ? 'تحط الملاحظة دي في البرنامج اللي هيتبعت؟' : 'تشيل الملاحظة دي من البرنامج اللي هيتبعت؟')) { t.checked = !t.checked; return; } const x = S.notes.find(z => z.id === t.dataset.ns); commit(); x.send = t.checked ? S.from : ''; if (t.checked) x.done = false; saveNote(x); t.closest('.pnote').classList.toggle('on', t.checked); return; }
  if (t.dataset.nd) { if (!confirm(t.checked ? 'تعلّم الملاحظة دي إنها خلصت ✔؟' : 'ترجّع الملاحظة دي إنها لسه متخلصتش؟')) { t.checked = !t.checked; return; } const x = S.notes.find(z => z.id === t.dataset.nd); commit(); x.done = t.checked; if (t.checked) x.send = ''; saveNote(x); render(true); return; }
  if (t.id === 'hf' || t.id === 'ht') { if (!t.value) return; S[t.id] = t.value; if (S.ht < S.hf) { if (t.id === 'hf') S.ht = plus(S.hf, 6); else S.hf = S.ht; } render(true); return; }
  if (t.id === 'rf') { commit(); setRange(t.value, t.value && plus(t.value, diff(S.from, S.to))); } else if (t.id === 'rt') { commit(); if (t.value && t.value < S.from) { toast('النهاية لازم تكون بعد البداية'); t.value = S.to; } else setRange(S.from, t.value); }
  else if (t.id === 'oAct') { S.optAct = t.checked; render(true); } else if (t.id === 'oTot') { S.optTot = t.checked; render(true); }
  else if (t.dataset.k === 'stage' && t.value === '__new') { const n = (prompt('اسم المرحلة:') || '').trim(); if (n && !S.stages.includes(n)) { S.stages.push(n); queue({ action: 'addStage', name: n }); } if (n) t.add(new Option(n, n), t.options[t.options.length - 1]); t.value = n; touch(t.closest('.day')); } });
view.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return; const f = farm(), c = b.closest('.day'), n = diff(S.from, S.to) + 1;
  if (!c) commit();
  ({ prev: () => setRange(plus(S.from, -n), plus(S.to, -n)), next: () => setRange(plus(S.from, n), plus(S.to, n)), crop: () => { S.crop = b.dataset.c; render(true); }, goset: () => { S.tab = 'set'; render(); }, gosend: () => { S.tab = 'send'; render(); }, copy: openCopy,
    addf: () => { const l = $('.fl', c); if (l.children.length >= NF) toast('أقصى عدد ٦'); else l.insertAdjacentHTML('beforeend', fRow({ n: '', q: '' })); },
    adds: () => { const l = $('.sl', c), x = { tk: clean($('[data-k=tk]', c).value), cap: '' }; if (l.children.length >= NS) toast('أقصى عدد ٦'); else l.insertAdjacentHTML('beforeend', sRow({ n: '', q: '', u: 'مل' }, x)); },
    clear: () => { if (!confirm('تمسح برنامج اليوم ده؟')) return; dayC.delete(c); putDays(S.fid, [{ crop: S.crop, date: c.dataset.d, o: blank() }]); c.outerHTML = dayCard(c.dataset.d, null, true); },
    copyprev: () => { commit(); const o = get(S.crop, plus(c.dataset.d, -1)); if (empty(o)) return toast('اليوم اللي قبله فاضي'); if (!empty(get(S.crop, c.dataset.d)) && !confirm('اليوم ده عليه برنامج. تبدله؟')) return; const x = structuredClone(o); putDays(S.fid, [{ crop: S.crop, date: c.dataset.d, o: x }]); c.outerHTML = dayCard(c.dataset.d, x, true); },
    open: () => { S.sel = { fid: S.fid, c: b.dataset.c, d: b.dataset.d }; const w = $('.tw', view), x = w ? w.scrollLeft : 0; render(true); const n = $('.tw', view); if (n) n.scrollLeft = x; const q = $('.selb', view); if (q) q.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); },
    gofarm: () => { S.fid = b.dataset.f; LS.set('ag_fid', S.fid); S.crop = ''; S.tab = 'week'; loadRange(); render(); },
    edit: () => { S.crop = b.dataset.c; S.tab = 'prog'; openD.add(key(S.fid, S.crop, b.dataset.d)); render(); const q = $(`.day[data-d="${b.dataset.d}"]`); if (q) q.scrollIntoView({ block: 'start' }); },
    nadd: addNote, nedit: () => editNote(S.notes.find(x => x.id === b.dataset.id)), share, dl: () => PF && download(PF.file, PF.file.name), xls: () => excel(f), txt: () => window.open('https://wa.me/' + waPhone(f.phone) + '?text=' + encodeURIComponent(waText(f)), '_blank', 'noopener'),
    ha: () => { S.hAll = true; render(true); }, hr: () => { S.hAll = false; render(true); },
    tr: () => { S.totAll = false; render(); }, ta: () => { S.totAll = true; render(); }, addc: () => { setDirty = true; $('#crs').insertAdjacentHTML('beforeend', cRow()); $$('.cn').pop().focus(); }, delc: () => { setDirty = true; b.closest('.croprow').remove(); }, savef: () => saveFarm(f),
    delf: () => { if (!confirm(`تحذف ${farmTitle(f)} من الأب؟ البرنامج المسجل ليها بيفضل في الشيت.`)) return; S.farms = S.farms.filter(x => x !== f); queue({ action: 'deleteFarm', id: f.id }); S.fid = ''; setDirty = false; fix(); loadRange(); render(); },
    item: () => openItem(itemOf(b.dataset.n)), out: () => { if (box().length) return toast('فيه تعديلات لسه ماتبعتتش للشيت — وصّل نت الأول'); if (!confirm('تفصل الشيت عن الجهاز ده؟ هتحتاج الرابط عشان ترجع تدخل.')) return; LS.del('ag_api'); LS.del('ag_data'); API = ''; showLogin(); } }[b.dataset.act] || (() => {}))();
});

// نسخة جديدة نزلت: الأب يتحدّث لوحده أول ما يبقى مش في نص الكتابة
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  const had = !!navigator.serviceWorker.controller; let fresh = false;
  const swap = () => { if (!fresh || dayT || dayC.size || setDirty || $('.modal') || /^(INPUT|SELECT|TEXTAREA)$/.test((document.activeElement || {}).tagName)) return; fresh = false; location.reload(); };
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) { fresh = true; swap(); } });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { commit(); swap(); } });
  navigator.serviceWorker.register('sw.js').then(r => document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); })).catch(() => {});
}
// لينك التشغيل لأول مرة: …/agritime-counseling/#k=كود_الديبلوي — بيتحفظ على الجهاز وبيتشال من العنوان
const hk = (location.hash.match(/^#k=([\w-]{20,})$/) || [])[1]; if (hk) history.replaceState(null, '', location.pathname);
if (!hk && API && loadLocal()) { start(); refresh(); } else { showLogin(); if (hk) { $('#lApi').value = `https://script.google.com/macros/s/${hk}/exec`; connect($('#lApi').value); } else if (API) connect(API); }
