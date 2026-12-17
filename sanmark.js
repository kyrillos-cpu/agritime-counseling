/* AGRITIME — تاب مزرعة سان مارك (عرض بس)
   بيقرا التشغيل اليومي من أب St.mark بنفس أمر القراءة اللي أب St.mark نفسه بيستخدمه لما يفتح.
   الملف ده مابيكتبش في أي حتة: مفيش POST، ومفيش حاجة بتدخل طابور حفظ أجري تايم، وشيت St.mark مابيتلمسش.
   الملف ده لازم يتحمّل قبل app.js. */

const SM_API_DEFAULT = 'https://script.google.com/macros/s/AKfycbyr_Uwx_mvJnRzBFF1WIN1nNZu8-tc28IzPaFIy6C7vSNJfCLSP9dxF9XhTuNNGdlVJWA/exec';
const SM_EVERY = 2 * 60 * 1000; // بيتجدد لوحده كل دقيقتين طول ما التاب أو الرئيسية مفتوحين
const smGet = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } };
const smPut = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
const smDel = k => { try { localStorage.removeItem(k); } catch (e) {} };
const SM = { api: smGet('ag_sm_api', SM_API_DEFAULT), code: smGet('ag_sm_code', ''), d: smGet('ag_sm_data', null), day: '', busy: false, err: '', bad: false, v: 'day', act: false, el: 0, wc: '' };
const SM_ELS = ['N', 'P₂O₅', 'K₂O', 'CaO', 'MgO'];
const SM_SU = ['مل', 'لتر', 'جم', 'كجم'];
const smN = v => { const n = parseFloat(String(v ?? '').replace(/[٠-٩]/g, c => c.charCodeAt(0) - 1632).replace(/[٫،,]/g, '.')); return isFinite(n) ? n : 0; };
const smSplit = v => String(v ?? '').split('|').map(x => x.trim());
const smDate = v => { const m = String(v ?? '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); return m ? m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0') : ''; };

// صف البرنامج في شيت St.mark: المحصول، التاريخ، المرحلة، الري، عدد الريات، 6 أسمدة (اسم + كجم/فدان)، الرش، كمية الرش، المعاملات، الملاحظات، وحدة الرش، عدد اللترات
function smRow(r) {
  const o = { c: String(r[0] ?? '').trim(), d: smDate(r[1]), st: String(r[2] ?? '').trim(), irr: smN(r[3]), fr: smN(r[4]), f: [], s: [], m: String(r[19] ?? '').trim(), nt: String(r[20] ?? '').trim() };
  for (let i = 0; i < 6; i++) { const n = String(r[5 + i * 2] ?? '').trim(), q = smN(r[6 + i * 2]); if (n && q) o.f.push({ n, q }); }
  const ns = smSplit(r[17]), qs = smSplit(r[18]), us = smSplit(r[21]), ks = smSplit(r[22]);
  ns.forEach((n, i) => {
    if (!n) return;
    let q = smN(qs[i]), u = SM_SU.includes(us[i]) ? us[i] : '';
    if (!u) { const t = String(qs[i] || ''); u = /لتر/.test(t) ? 'لتر' : /كجم|كيلو/.test(t) ? 'كجم' : /جم|جرام/.test(t) ? 'جم' : 'مل'; }
    const k = smN(ks[i]) || (q ? 1 : 0);
    o.s.push({ n, q, u, k, tot: q * k });
  });
  return o;
}
function smPack(j) {
  const crops = (j.crops || []).map(c => Array.isArray(c) ? { name: String(c[0] || ''), area: smN(c[1]) } : { name: String(c.name || ''), area: smN(c.area) }).filter(c => c.name);
  const rows = (j.program || []).map(smRow).filter(o => o.c && o.d);
  // نسب العناصر للأصناف (من أصناف المخزن في St.mark) عشان وحدات العناصر بس — من غير أرصدة ولا أي حاجة تانية
  const items = ((j.store || {}).items || []).filter(i => i && i.name && Array.isArray(i.an) && i.an.some(n => smN(n) > 0)).map(i => ({ name: String(i.name), an: i.an.slice(0, 5).map(smN) }));
  return { at: new Date().toISOString(), start: smDate((j.settings || {}).startDate) || '2026-11-01', crops, rows, items };
}
// على الموبايل بنحفظ نسخة عشان التاب يفتح من غير نت. لو المساحة مش كفاية: 6 أسابيع قبل وبعد النهارده بس
function smSave() {
  if (smPut('ag_sm_data', SM.d)) return;
  const t = today(), a = plus(t, -42), b = plus(t, 42);
  smPut('ag_sm_data', { ...SM.d, rows: SM.d.rows.filter(o => o.d >= a && o.d <= b) });
}
const smWork = o => !!o && !!(o.irr || o.f.length || o.s.length || o.m);
const smOf = (c, d) => SM.d ? SM.d.rows.find(o => o.c === c && o.d === d) : null;
const smArea = c => ((SM.d && SM.d.crops.find(x => x.name === c)) || {}).area || 0;
const smB = (q, u) => u === 'مل' && q >= 1000 ? fmt(q / 1000) + ' لتر' : u === 'جم' && q >= 1000 ? fmt(q / 1000) + ' كجم' : fmt(q) + ' ' + u;

async function smLoad(loud) {
  if (!SM.code || SM.busy) return;
  if (navigator.onLine === false) { SM.err = 'مفيش نت'; smUI(); if (loud) toast('مفيش نت — ده آخر تحديث اتحفظ'); return; }
  SM.busy = true; SM.err = ''; smUI();
  try {
    const r = await fetch(SM.api + '?action=getAll&code=' + encodeURIComponent(SM.code), { cache: 'no-store' });
    let j; try { j = JSON.parse(await r.text()); } catch (e) { throw new Error('رابط St.mark مارجعش رد مفهوم'); }
    if (!j.ok) throw new Error(j.error || 'St.mark رجّع خطأ');
    const was = SM.d ? JSON.stringify({ c: SM.d.crops, r: SM.d.rows, s: SM.d.start, i: SM.d.items }) : '';
    SM.d = smPack(j); SM.bad = false; smSave();
    SM.busy = false;
    if (was !== JSON.stringify({ c: SM.d.crops, r: SM.d.rows, s: SM.d.start, i: SM.d.items })) smRedraw(); else smUI();
    if (loud) toast('سان مارك اتحدّثت');
  } catch (e) {
    SM.busy = false; SM.err = e instanceof TypeError ? 'مفيش نت' : e.message;
    if (/كود|مسج|غلط/.test(SM.err)) SM.bad = true;
    smRedraw(); if (loud) toast(SM.err);
  }
}
function smRedraw() {
  if (typeof S === 'undefined' || !['sm', 'home'].includes(S.tab) || document.getElementById('app').hidden) return;
  const a = document.activeElement;
  if (a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) || document.querySelector('.modal')) { smUI(); return; }
  render(true);
}
function smUI() {
  const e = document.getElementById('smst'); if (!e) return;
  e.textContent = SM.busy ? 'بيتحدّث…' : smStamp();
  e.className = 'mut' + (SM.err ? ' smerr' : '');
}
function smStamp() {
  if (!SM.d) return SM.err || '';
  const t = new Date(SM.d.at), h = t.getHours(), hm = (h % 12 || 12) + ':' + String(t.getMinutes()).padStart(2, '0') + (h < 12 ? ' ص' : ' م');
  const when = iso(t) === today() ? 'النهارده ' + hm : dmy(iso(t)) + ' ' + hm;
  return 'آخر تحديث: ' + when + (SM.err ? ' — ' + SM.err : '');
}

/* ===== الشاشات ===== */
const smTab = () => `<button role="tab" aria-selected="${S.tab === 'sm'}" class="smt ${S.tab === 'sm' ? 'on' : ''}" data-fid="SM">سان مارك</button>`;
function smTags(o, area) {
  if (!o) return '';
  return (o.irr ? `<span class="tg i">ري ${fmt(o.irr)} دقيقة${o.fr > 1 ? ' × ' + fmt(o.fr) : ''}</span>` : '')
    + o.f.map(x => `<span class="tg f">${esc(x.n)}: ${fmt(x.q)} كجم/فدان${area ? ' = ' + fmt(x.q * area) + ' كجم' : ''}</span>`).join('')
    + o.s.map(x => `<span class="tg s">${esc(x.n)}${x.q ? `: ${fmt(x.q)} ${esc(x.u)}/لتر${x.k > 1 ? ' × ' + fmt(x.k) + ' لتر = ' + smB(x.tot, x.u) : ''}` : ''}</span>`).join('')
    + (o.m ? `<span class="tg m">${esc(o.m)}</span>` : '') + (o.st ? `<div class="mut">المرحلة: ${esc(o.st)}</div>` : '') + (o.nt ? `<div class="mut">${esc(o.nt)}</div>` : '');
}
// جزء سان مارك في «تشغيل اليوم» على الرئيسية
function smToday() {
  if (!SM.code && !SM.d) return '';
  const t = today(), cs = SM.d ? SM.d.crops.filter(c => smWork(smOf(c.name, t))) : [];
  return `<div class="tf"><button class="tfn" data-act="gosm">مزرعة سان مارك <span class="smb">عرض بس</span> ‹</button>${!SM.d ? '<div class="mut">لسه بيحمّل من St.mark…</div>' : cs.length ? cs.map(c => `<div class="tfc"><b>${esc(c.name)}</b><div>${smTags(smOf(c.name, t), c.area)}</div></div>`).join('') : '<div class="mut">مفيش شغل مسجل النهارده</div>'}</div>`;
}
function vSM(v) {
  if (!SM.code || (SM.bad && !SM.d)) { v.innerHTML = smSetup(); return; }
  if (!SM.d) { v.innerHTML = `<div class="card"><h2>مزرعة سان مارك</h2><p id="smst" class="mut">${SM.busy ? 'بيحمّل من St.mark…' : esc(SM.err || 'بيحمّل…')}</p><button class="btn sec sm" data-act="smre">تحديث</button></div>`; return; }
  const head = `<div class="card"><div class="smh"><h2>مزرعة سان مارك</h2><span class="smb">عرض بس</span></div>
    <p class="mut">البيانات دي جاية من أب St.mark وبتتحدّث لوحدها. أي تعديل بيتعمل من أب St.mark.</p>
    <div class="smr"><span id="smst" class="mut">${esc(SM.busy ? 'بيتحدّث…' : smStamp())}</span><button class="btn sec sm" data-act="smre">تحديث</button></div>
    <div class="chips smv"><button class="${SM.v === 'day' ? 'on' : ''}" data-act="smvday">التشغيل اليومي</button><button class="${SM.v === 'tot' ? 'on' : ''}" data-act="smvtot">الإجمالي</button></div></div>`;
  v.innerHTML = head + (SM.v === 'tot' ? smTotals() : smDayView());
}
function smDayView() {
  const t = today(); if (!SM.day) SM.day = t;
  const d = SM.day, crops = SM.d.crops;
  const has = crops.filter(c => smWork(smOf(c.name, d))), idle = crops.filter(c => !has.includes(c));
  const fT = new Map(), sT = new Map();
  has.forEach(c => { const o = smOf(c.name, d);
    o.f.forEach(x => { if (c.area) fT.set(x.n, (fT.get(x.n) || 0) + x.q * c.area); });
    o.s.forEach(x => { if (x.tot) { const k = x.n + '|' + x.u; sT.set(k, (sT.get(k) || 0) + x.tot); } }); });
  const tot = fT.size || sT.size ? `<h3>إجمالي اليوم</h3><div>${[...fT].map(([n, q]) => `<span class="tg f">${esc(n)}: ${fmt(q)} كجم</span>`).join('')}${[...sT].map(([k, q]) => { const [n, u] = k.split('|'); return `<span class="tg s">${esc(n)}: ${smB(q, u)}</span>`; }).join('')}</div>` : '';
  const k0 = Math.floor(diff(SM.d.start, d) / 7), ws = plus(SM.d.start, k0 * 7), W = Array.from({ length: 7 }, (_, i) => plus(ws, i));
  const grid = `<div class="tw"><table class="grid gw" style="--n:7"><tr><th>المحصول</th>${W.map(x => `<th class="${x === t ? 'today' : ''}">${dayName(x).replace('ال', '')}<small>${dm(x)}</small></th>`).join('')}</tr>
    ${crops.map(c => `<tr><td>${esc(c.name)}</td>${W.map(x => { const o = smOf(c.name, x); return `<td class="${x === t ? 'today' : ''} ${SM.sel && SM.sel.c === c.name && SM.sel.d === x ? 'sel' : ''}"><button data-act="smday" data-c="${esc(c.name)}" data-d="${x}" aria-pressed="${!!(SM.sel && SM.sel.c === c.name && SM.sel.d === x)}" aria-label="${esc(c.name)} ${dm(x)}">${o && o.irr ? '<i class="dot i"></i>' : ''}${o && o.f.length ? '<i class="dot f"></i>' : ''}${o && o.s.length ? '<i class="dot s"></i>' : ''}${o && o.m ? '<i class="dot m"></i>' : ''}</button></td>`; }).join('')}</tr>`).join('')}</table></div>
    <div class="lg"><span><i class="dot i"></i> ري</span><span><i class="dot f"></i> تسميد</span><span><i class="dot s"></i> رش</span><span><i class="dot m"></i> ميكانيكي</span></div>${smSelBox(W)}`;
  return `<div class="card"><div class="rng smrng"><button class="btn sec" data-act="smprev" aria-label="اليوم اللي قبله">‹</button><div><label for="smd">اليوم</label><input type="date" id="smd" value="${d}"></div><button class="btn sec" data-act="smnext" aria-label="اليوم اللي بعده">›</button></div>
    <div class="rngt">${dayName(d)} ${dmy(d)}${d === t ? ' — النهارده' : ` — <button class="link" data-act="smtoday">ارجع للنهارده</button>`}</div></div>
  <div class="card"><h2>تشغيل ${d === t ? 'اليوم' : 'يوم ' + dm(d)}</h2>${has.length ? has.map(c => `<div class="tfc smc"><b>${esc(c.name)}</b>${c.area ? ` <span class="mut">${fmt(c.area)} فدان</span>` : ''}<div>${smTags(smOf(c.name, d), c.area)}</div></div>`).join('') : '<div class="mut">مفيش شغل مسجل في اليوم ده.</div>'}
    ${idle.length && has.length ? `<div class="mut smi">مفيش شغل في: ${idle.map(c => esc(c.name)).join('، ')}</div>` : ''}${tot}</div>
  <div class="card"><h2>الأسبوع</h2>${grid}</div>
  <div class="card"><button class="link" data-act="smout">فصل St.mark عن الموبايل ده</button></div>`;
}
// تفاصيل الخلية اللي اتداس عليها في جدول الأسبوع: بتظهر تحت الجدول على طول
function smSelBox(W) {
  const x = SM.sel; if (!x || !W.includes(x.d) || !SM.d.crops.some(c => c.name === x.c)) return '<p class="mut">دوس على أي يوم في الجدول يظهرلك برنامجه هنا.</p>';
  const o = smOf(x.c, x.d);
  return `<div class="selb"><h2>${esc(x.c)} — ${dayName(x.d)} ${dm(x.d)}</h2>${smWork(o) || (o && (o.st || o.nt)) ? `<div>${smTags(o, smArea(x.c))}</div>` : '<div class="mut">مفيش برنامج مسجل في اليوم ده.</div>'}</div>`;
}
// الإجمالي بنفس حساب أب St.mark: الموسم = 52 أسبوع من تاريخ بداية البرنامج
function smTotals() {
  const D = SM.d, a = D.start, b = plus(a, 52 * 7 - 1), crops = D.crops, inS = o => o.d >= a && o.d <= b, sum = x => x.reduce((s, n) => s + n, 0);
  const fer = new Map(), spr = new Map(), wk = new Map();
  D.rows.forEach(o => { if (!inS(o)) return; const w = Math.floor(diff(a, o.d) / 7);
    o.f.forEach(x => { let m = fer.get(x.n); if (!m) fer.set(x.n, m = {}); m[o.c] = (m[o.c] || 0) + x.q;
      if (o.c === SM.wc) { let r = wk.get(x.n); if (!r) wk.set(x.n, r = new Array(52).fill(0)); r[w] += x.q; } });
    o.s.forEach(x => { if (!x.tot) return; const k = x.n + '|' + x.u; let m = spr.get(k); if (!m) spr.set(k, m = {}); m[o.c] = (m[o.c] || 0) + x.tot; }); });
  const mul = c => SM.act ? smArea(c) : 1, cell = n => n ? fmt(n) : '<span class="mut">–</span>';
  // الأسمدة: صنف × محصول
  const fc = crops.filter(c => [...fer.values()].some(m => m[c.name])), fk = [...fer.keys()].sort((x, y) => x.localeCompare(y, 'ar')), colT = fc.map(() => 0);
  const ferT = fk.length ? `<table class="smt2"><tr><th>السماد</th>${fc.map(c => `<th>${esc(c.name)}${SM.act ? `<small>${fmt(c.area)} فدان</small>` : ''}</th>`).join('')}<th>الإجمالي</th></tr>${fk.map(n => { const m = fer.get(n); let rt = 0;
    const cs = fc.map((c, i) => { const x = (m[c.name] || 0) * mul(c.name); colT[i] += x; rt += x; return `<td>${cell(x)}</td>`; }).join(''); return `<tr><td>${esc(n)}</td>${cs}<td><b>${fmt(rt)}</b></td></tr>`; }).join('')}
    <tr class="smtt"><td>الإجمالي</td>${colT.map(x => `<td>${fmt(x)}</td>`).join('')}<td>${fmt(sum(colT))}</td></tr></table>` : '<p class="mut">لسه مفيش تسميد مسجل في الموسم.</p>';
  // المبيدات
  const sc = crops.filter(c => [...spr.values()].some(m => m[c.name]));
  const sprT = spr.size ? `<table class="smt2"><tr><th>المبيد</th>${sc.map(c => `<th>${esc(c.name)}</th>`).join('')}<th>الإجمالي</th></tr>${[...spr.entries()].sort((x, y) => x[0].localeCompare(y[0], 'ar')).map(([k, m]) => { const [n, u] = k.split('|'); let rt = 0;
    return `<tr><td>${esc(n)} <span class="mut">(${esc(u)})</span></td>${sc.map(c => { const x = m[c.name] || 0; rt += x; return `<td>${cell(x)}</td>`; }).join('')}<td><b>${fmt(rt)}</b></td></tr>`; }).join('')}</table>` : '';
  // وحدات العناصر للفدان
  const it = n => (D.items || []).find(i => i.name === n), miss = new Set(), per = crops.map(() => [0, 0, 0, 0, 0]), src = new Map();
  crops.forEach((c, ci) => fer.forEach((m, n) => { const q = m[c.name] || 0; if (!q) return; const x = it(n);
    if (!x) { miss.add(n); return; } x.an.forEach((p, i) => { per[ci][i] += q * p / 100; });
    if (x.an[SM.el] > 0) { let r = src.get(n); if (!r) src.set(n, r = crops.map(() => 0)); r[ci] += q * x.an[SM.el] / 100; } }));
  const f2 = n => n ? fmt(Math.round(n * 100) / 100) : '<span class="mut">–</span>';
  const uc = crops.map((c, i) => [c, i]).filter(([, i]) => per[i].some(n => n > 0));
  const units = uc.length ? `<table class="smt2"><tr><th>المحصول</th>${SM_ELS.map(e => `<th>${e}</th>`).join('')}</tr>${uc.map(([c, i]) => `<tr><td>${esc(c.name)}</td>${per[i].map(n => `<td>${f2(n)}</td>`).join('')}</tr>`).join('')}</table>
    <div style="margin-top:10px"><label for="smel">مصادر العنصر</label><select id="smel">${SM_ELS.map((e, i) => `<option value="${i}" ${i === SM.el ? 'selected' : ''}>${e}</option>`).join('')}</select></div>
    <div class="tw" style="margin-top:6px"><table class="smt2"><tr><th>المصدر</th>${uc.map(([c]) => `<th>${esc(c.name)}</th>`).join('')}<th>الإجمالي</th></tr>${[...src.entries()].sort((x, y) => sum(y[1]) - sum(x[1])).map(([n, r]) => `<tr><td>${esc(n)} <span class="mut">(${fmt(it(n).an[SM.el])}%)</span></td>${uc.map(([, i]) => `<td>${f2(r[i])}</td>`).join('')}<td><b>${f2(sum(r))}</b></td></tr>`).join('')}
    <tr class="smtt"><td>إجمالي ${SM_ELS[SM.el]}</td>${uc.map(([, i]) => `<td>${f2(per[i][SM.el])}</td>`).join('')}<td>${f2(sum(uc.map(([, i]) => per[i][SM.el])))}</td></tr></table></div>` : '<p class="mut">مفيش نسب عناصر متسجلة للأصناف المستخدمة في St.mark.</p>';
  const missH = miss.size ? `<p class="mut">أصناف ملهاش نسب عناصر في St.mark (مش داخلة في الحساب): ${[...miss].map(esc).join('، ')}</p>` : '';
  // التفصيل الأسبوعي لمحصول واحد
  const wOpts = crops.map(c => `<option ${c.name === SM.wc ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
  const wRows = [...wk.entries()].filter(([, r]) => sum(r)), wT = new Array(52).fill(0); wRows.forEach(([, r]) => r.forEach((x, i) => { wT[i] += x; }));
  const weekly = !SM.wc ? '<p class="mut">اختار المحصول.</p>' : wRows.length ? `<div class="tw"><table class="smt2"><tr><th>السماد</th>${Array.from({ length: 52 }, (_, i) => `<th title="${dm(plus(a, i * 7))}">${i + 1}</th>`).join('')}<th>السنة</th></tr>${wRows.map(([n, r]) => `<tr><td>${esc(n)}</td>${r.map(x => `<td>${x ? fmt(x) : ''}</td>`).join('')}<td><b>${fmt(sum(r))}</b></td></tr>`).join('')}
    <tr class="smtt"><td>إجمالي الأسبوع</td>${wT.map(x => `<td>${x ? fmt(x) : ''}</td>`).join('')}<td>${fmt(sum(wT))}</td></tr></table></div>` : '<p class="mut">مفيش تسميد مسجل للمحصول ده في الموسم.</p>';
  return `<div class="card"><p class="mut" style="margin:0">الموسم: من ${dmy(a)} إلى ${dmy(b)} (52 أسبوع من بداية برنامج St.mark).</p></div>
  <div class="card"><h2>وحدات العناصر لكل محصول (كجم/فدان)</h2><div class="tw">${units}</div>${missH}</div>
  <div class="card"><h2>إجمالي الموسم — كل سماد لكل محصول</h2><div><label for="smact">الحساب</label><select id="smact"><option value="0" ${SM.act ? '' : 'selected'}>كجم/فدان</option><option value="1" ${SM.act ? 'selected' : ''}>كجم فعلي (× مساحة المحصول)</option></select></div><div class="tw" style="margin-top:8px">${ferT}</div></div>
  ${sprT ? `<div class="card"><h2>إجمالي الموسم — كل مبيد لكل محصول</h2><p class="mut">الكمية على اللتر × عدد اللترات.</p><div class="tw">${sprT}</div></div>` : ''}
  <details class="card" ${SM.wc ? 'open' : ''}><summary><b>التفصيل الأسبوعي (52 أسبوع)</b></summary><div style="margin:8px 0"><label for="smwc">المحصول (كجم/فدان)</label><select id="smwc"><option value="">—</option>${wOpts}</select></div>${weekly}</details>`;
}
function smSetup() {
  return `<div class="card"><h2>مزرعة سان مارك</h2>
    <p>عشان التشغيل اليومي لسان مارك يظهر هنا، اكتب كود الأدمن بتاع أب St.mark مرة واحدة. الكود بيتحفظ على الموبايل ده بس، وأجري تايم بيقرا من St.mark ومابيكتبش فيه.</p>
    <label for="smc">كود الأدمن بتاع St.mark</label><input id="smc" dir="ltr" autocomplete="off" autocapitalize="off" spellcheck="false" value="">
    <details style="margin-top:8px"><summary class="mut">رابط St.mark (مش محتاج تغيّره)</summary><input id="sma" dir="ltr" autocomplete="off" value="${esc(SM.api)}"></details>
    <p id="smerr" class="smerr" role="alert">${SM.bad ? esc(SM.err) : ''}</p>
    <button class="btn" data-act="smgo">ربط</button></div>`;
}
async function smConnect() {
  const c = (document.getElementById('smc').value || '').trim(), a = ((document.getElementById('sma') || {}).value || SM.api).trim(), er = document.getElementById('smerr');
  if (!c) { er.textContent = 'اكتب الكود الأول'; return; }
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(a)) { er.textContent = 'الرابط لازم يبدأ بـ script.google.com وينتهي بـ exec'; return; }
  const old = { code: SM.code, api: SM.api }; SM.code = c; SM.api = a; er.textContent = 'بيتأكد…';
  document.activeElement && document.activeElement.blur && document.activeElement.blur();
  await smLoad();
  if (SM.d && !SM.bad && !SM.err) { smPut('ag_sm_code', c); smPut('ag_sm_api', a); SM.day = today(); render(); toast('سان مارك اتربطت'); }
  else { const m = SM.err || 'مقدرتش أوصل لـ St.mark'; SM.code = old.code; SM.api = old.api; if (!old.code) { SM.d = null; smDel('ag_sm_data'); } render(); const e2 = document.getElementById('smerr'); if (e2) e2.textContent = m; }
}

/* ===== الأحداث (كلها عرض بس) ===== */
document.getElementById('view').addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b || !/^(sm|gosm)/.test(b.dataset.act)) return;
  const a = b.dataset.act;
  if (a === 'gosm') { S.tab = 'sm'; SM.day = today(); render(); smLoad(); }
  else if (a === 'smre') smLoad(true);
  else if (a === 'smgo') smConnect();
  else if (a === 'smday') { SM.sel = { c: b.dataset.c, d: b.dataset.d }; const w = document.querySelector('#view .gw'), x = w ? w.closest('.tw').scrollLeft : 0; render(true); const n = document.querySelector('#view .gw'); if (n) n.closest('.tw').scrollLeft = x; const q = document.querySelector('#view .selb'); if (q) q.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  else if (a === 'smprev' || a === 'smnext') { SM.day = plus(SM.day || today(), a === 'smprev' ? -1 : 1); render(true); }
  else if (a === 'smtoday') { SM.day = today(); render(true); }
  else if (a === 'smvday' || a === 'smvtot') { SM.v = a === 'smvtot' ? 'tot' : 'day'; render(true); }
  else if (a === 'smout') { if (!confirm('تفصل St.mark عن الموبايل ده؟ هتحتاج كود الأدمن عشان ترجع تربطه.')) return; smDel('ag_sm_code'); smDel('ag_sm_data'); SM.code = ''; SM.d = null; SM.err = ''; SM.bad = false; render(); }
});
document.getElementById('view').addEventListener('change', e => { const t = e.target;
  if (t.id === 'smd' && t.value) { SM.day = t.value; render(true); }
  else if (t.id === 'smact') { SM.act = t.value === '1'; render(true); }
  else if (t.id === 'smel') { SM.el = +t.value || 0; render(true); }
  else if (t.id === 'smwc') { SM.wc = t.value; render(true); } });
document.getElementById('view').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'smc') smConnect(); });
window.addEventListener('online', () => setTimeout(() => smLoad(), 900));
document.addEventListener('visibilitychange', () => { if (!document.hidden && typeof S !== 'undefined' && ['sm', 'home'].includes(S.tab)) smLoad(); });
setInterval(() => { if (!document.hidden && typeof S !== 'undefined' && ['sm', 'home'].includes(S.tab)) smLoad(); }, SM_EVERY);
setTimeout(() => smLoad(), 1500);
