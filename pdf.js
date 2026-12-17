/* رسم البرنامج على صفحات A4 وتحويلها لملف PDF — من غير أي مكتبة، وبيشتغل من غير نت.
   المتصفح نفسه هو اللي بيرسم العربي، فالحروف والاتجاه بيطلعوا مظبوطين. */
const PDF = (() => {
  const W = 794, H = 1123, M = 28, SC = 2, IN = W - 2 * M;
  const F = (s, w) => `${w || 500} ${s}px Cairo, Tahoma, sans-serif`;
  const C = { dark: '#123f35', g: '#1c6b55', gl: '#e4f0eb', ac: '#d99a2b', acl: '#fdf3df', tx: '#16241f', mut: '#5c6d66', bd: '#c9d6d0' };

  function wrap(ctx, text, width) {
    const out = [];
    String(text).split('\n').forEach(par => {
      let line = '';
      par.split(/\s+/).filter(Boolean).forEach(word => {
        const t = line ? line + ' ' + word : word;
        if (ctx.measureText(t).width <= width) { line = t; return; }
        if (line) out.push(line);
        while (ctx.measureText(word).width > width && word.length > 1) {
          let n = word.length; while (n > 1 && ctx.measureText(word.slice(0, n)).width > width) n--;
          out.push(word.slice(0, n)); word = word.slice(n);
        }
        line = word;
      });
      if (line) out.push(line);
    });
    return out;
  }

  // doc: {farm, sub, range, sections:[{title, note, cols:[{t,w}], rows:[[cell]]}]} ، cell = [{t, b, c, s}]
  async function render(doc) {
    if (document.fonts) await Promise.all(['500', '700', '800'].flatMap(w => [document.fonts.load(w + ' 14px Cairo', 'برنامج'), document.fonts.load(w + ' 14px Cairo', 'AGRITIME 123')])).catch(() => {});
    const pages = []; let cv, ctx, y;
    const text = (t, x, yy, font, color, align, dir) => { ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align || 'right'; ctx.direction = dir || 'rtl'; ctx.textBaseline = 'middle'; ctx.fillText(t, x, yy); };
    const box = (x, yy, w, h, fill, stroke) => { if (fill) { ctx.fillStyle = fill; ctx.fillRect(x, yy, w, h); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = .8; ctx.strokeRect(x, yy, w, h); } };
    const newPage = () => {
      cv = document.createElement('canvas'); cv.width = W * SC; cv.height = H * SC; ctx = cv.getContext('2d'); ctx.scale(SC, SC);
      box(0, 0, W, H, '#fff'); pages.push(cv);
      if (pages.length === 1) {
        box(0, 0, W, 92, C.dark); box(0, 92, W, 5, C.ac);
        text('AGRITIME', M, 36, F(30, 800), '#fff', 'left', 'ltr');
        text('FOR AGRICULTURAL COUNSELING', M, 66, F(12, 600), '#d5e6df', 'left', 'ltr');
        let fs = 25; ctx.font = F(fs, 800); while (fs > 14 && ctx.measureText(doc.farm).width > 400) ctx.font = F(--fs, 800);
        text(doc.farm, W - M, 35, F(fs, 800), '#fff'); text(doc.sub, W - M, 67, F(13, 600), '#d5e6df');
        box(M, 110, IN, 34, C.acl); text(doc.range, W / 2, 128, F(15, 800), C.tx, 'center'); y = 158;
      } else {
        box(0, 0, W, 34, C.dark); text('AGRITIME', M, 18, F(14, 800), '#fff', 'left', 'ltr');
        text(doc.farm + '  —  ' + doc.range, W - M, 18, F(12, 700), '#fff'); y = 48;
      }
    };
    const bottom = H - 38;
    newPage();
    doc.sections.forEach(s => {
      const xs = []; let x = W - M; s.cols.forEach(c => { const w = c.w * IN; x -= w; xs.push([x, w]); });
      const rows = s.rows.map(r => {
        const cells = r.map((cell, i) => cell.flatMap(l => { const font = F(l.s || 12.5, l.b ? 800 : 500); ctx.font = font; return wrap(ctx, l.t, xs[i][1] - 12).map(t => ({ t, font, c: l.c || C.tx, h: (l.s || 12.5) * 1.55 })); }));
        return { cells, h: Math.max(26, ...cells.map(c => c.reduce((a, l) => a + l.h, 0) + 10)) };
      });
      const title = cont => { box(M, y, IN, 28, C.g); text(s.title + (cont ? ' (تابع)' : ''), W - M - 10, y + 15, F(15, 800), '#fff'); if (s.note) text(s.note, M + 10, y + 15, F(12, 600), '#e4f0eb', 'left'); y += 28; };
      const head = () => { s.cols.forEach((c, i) => { box(xs[i][0], y, xs[i][1], 24, C.gl, C.bd); text(c.t, xs[i][0] + xs[i][1] - 6, y + 13, F(12, 800), C.dark); }); y += 24; };
      if (y + 52 + Math.min(rows[0] ? rows[0].h : 0, 300) > bottom) newPage();
      title(); head();
      rows.forEach((r, ri) => {
        if (y + r.h > bottom && y > 160) { newPage(); title(true); head(); }
        r.cells.forEach((lines, i) => { box(xs[i][0], y, xs[i][1], r.h, ri % 2 ? '#f8fbf9' : '#fff', C.bd); let yy = y + 5; lines.forEach(l => { text(l.t, xs[i][0] + xs[i][1] - 6, yy + l.h / 2, l.font, l.c); yy += l.h; }); });
        y += r.h;
      });
      y += 14;
    });
    pages.forEach((p, i) => { ctx = p.getContext('2d'); text(`صفحة ${i + 1} من ${pages.length}`, W / 2, H - 18, F(11, 600), C.mut, 'center'); });
    return pages;
  }

  const jpeg = cv => new Promise((res, rej) => cv.toBlob(b => b ? b.arrayBuffer().then(a => res(new Uint8Array(a)), rej) : rej(new Error('مقدرتش أرسم الصفحة')), 'image/jpeg', .9));

  async function build(pages) {
    const enc = new TextEncoder(), parts = [], off = []; let len = 0;
    const put = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
    const obj = (n, s) => { off[n] = len; put(`${n} 0 obj\n${s}\nendobj\n`); };
    put('%PDF-1.4\n'); put(new Uint8Array([37, 226, 227, 207, 211, 10]));
    const N = pages.length;
    obj(1, '<</Type/Catalog/Pages 2 0 R>>');
    obj(2, `<</Type/Pages/Count ${N}/Kids[${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}]>>`);
    for (let i = 0; i < N; i++) {
      const a = 3 + i * 3, data = await jpeg(pages[i]), cs = 'q 595.28 0 0 841.89 0 0 cm /I Do Q';
      obj(a, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 595.28 841.89]/Resources<</XObject<</I ${a + 2} 0 R>>>>/Contents ${a + 1} 0 R>>`);
      obj(a + 1, `<</Length ${cs.length}>>\nstream\n${cs}\nendstream`);
      off[a + 2] = len; put(`${a + 2} 0 obj\n<</Type/XObject/Subtype/Image/Width ${pages[i].width}/Height ${pages[i].height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${data.length}>>\nstream\n`); put(data); put('\nendstream\nendobj\n');
    }
    const n = 3 + N * 3, x = len;
    put(`xref\n0 ${n}\n0000000000 65535 f \n${Array.from({ length: n - 1 }, (_, i) => String(off[i + 1]).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${n}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`);
    return new Blob(parts, { type: 'application/pdf' });
  }
  return { render, build, C };
})();
