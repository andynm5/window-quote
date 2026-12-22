/* Page logic: state, fields, drawing and quote. Pricing lives in engine.js. */
(function () {
  const E = window.Engine;
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = n => '$' + Number(n || 0).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const money0 = n => '$' + Math.round(Number(n || 0)).toLocaleString('en-AU');
  const STORE = 'window-quote.v1';
  const SAVED = 'window-quote.saved.v1';
    const SETTING_FIELDS = ['upliftPct', 'labourRate', 'fabBase', 'fabPerPanel', 'installBase', 'installPerPanel', 'sundriesPct', 'roundTo', 'fabPerDoor', 'installPerDoor'];

  const clone = o => JSON.parse(JSON.stringify(o));
  const exampleLine = () => ({ name: 'Example shopfront', qty: 1, width: 3600, height: 2700, cols: 3, rows: 2, colWidths: '1300, 1000, 1300', rowHeights: '600, 2100', types: ['fixed', 'door', 'fixed'], hinges: [], finish: 'white', glass: 'lam1038', example: true });
  const blankLine = () => ({ name: '', qty: 1, width: '', height: '', cols: 1, rows: 1, colWidths: '', rowHeights: '', types: [], finish: 'white', glass: 'lam1038' });
  const freshState = () => ({ customer: '', jobref: '', lines: [exampleLine()], sel: 0, settings: clone(E.DEFAULT_SETTINGS), discountPct: 0, override: '', order: {}, savedId: null, clean: null });

  let state = freshState();

  function mergeSettings(src) {
    const s = Object.assign(clone(E.DEFAULT_SETTINGS), src && typeof src === 'object' ? clone(src) : {});
    s.glass = Object.assign(clone(E.DEFAULT_SETTINGS.glass), (src && src.glass) || {});
    s.hardware = Array.isArray(s.hardware) ? s.hardware.filter(h => h && typeof h === 'object') : [];
    if (!s.hardware.length) s.hardware = clone(E.DEFAULT_SETTINGS.hardware);
    for (const d of E.DEFAULT_SETTINGS.hardware) if (!s.hardware.some(h => h.key === d.key)) s.hardware.push(clone(d));   // items added in later versions
    return s;
  }
  function adopt(d) {
    if (!d || !Array.isArray(d.lines) || !d.lines.length) return false;
    const s = freshState();
    s.customer = String(d.customer || ''); s.jobref = String(d.jobref || '');
    s.lines = d.lines.slice(0, 40).map(l => Object.assign(blankLine(), l));
    s.sel = Math.min(Math.max(0, d.sel | 0), s.lines.length - 1);
    s.settings = mergeSettings(d.settings);
    s.savedId = typeof d.savedId === 'string' ? d.savedId : null; s.clean = typeof d.clean === 'string' ? d.clean : null;
    s.discountPct = d.discountPct || 0; s.override = d.override ?? '';
    s.order = d.order && typeof d.order === 'object' ? d.order : {};
    state = s; return true;
  }
  function save() { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) { /* storage may be off */ } }
  function load() { try { return JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) { return null; } }

  // ---------- drawing ----------
  function drawing(n) {
    if (!(n.width >= 300 && n.height >= 300)) return '';
    const L = n.rows > 1 ? 96 : 62, T = n.cols > 1 ? 48 : 20, R = 20, B = 58;
    const s = Math.min(520 / n.width, 340 / n.height);
    const w = n.width * s, h = n.height * s;
    const VW = L + w + R, VH = T + h + B;
    const mm = v => Math.round(v);
    let xs = [0], ys = [0];
    n.colW.forEach(c => xs.push(xs[xs.length - 1] + c * s));
    n.rowH.forEach(r => ys.push(ys[ys.length - 1] + r * s));
    let o = `<svg viewBox="0 0 ${VW.toFixed(1)} ${VH.toFixed(1)}" role="img" aria-label="Elevation ${mm(n.width)} by ${mm(n.height)} millimetres, ${n.cols} across by ${n.rows} high">`;
    for (let c = 0; c < n.cols; c++) for (let r = 0; r < n.rows; r++) {
      const x = L + xs[c], y = T + ys[r], pw = xs[c + 1] - xs[c], ph = ys[r + 1] - ys[r];
      const type = r === n.rows - 1 ? n.types[c] : 'fixed';
      if (type === 'fixed') {
        o += `<rect class="dw-pane${r === n.rows - 1 ? ' dw-hit' : ''}" data-col="${c}" x="${(x + 4).toFixed(1)}" y="${(y + 4).toFixed(1)}" width="${Math.max(1, pw - 8).toFixed(1)}" height="${Math.max(1, ph - 8).toFixed(1)}"/>`;
        if (pw > 76 && ph > 40) o += `<text class="dw-s" x="${(x + pw / 2).toFixed(1)}" y="${(y + ph / 2 + 5).toFixed(1)}" text-anchor="middle">Fixed</text>`;
        continue;
      }
      if (type === 'bifold') {
        const N = n.folds[c], lw = (pw - 8) / N, st = Math.max(4, 75 * s), rl = Math.max(5, 89 * s);
        const stackLeft = n.hinges[c] !== 'R', ly = y + 4, lh = ph - 8;
        for (let k = 0; k < N; k++) {
          const lx = x + 4 + k * lw, j = stackLeft ? k : N - 1 - k;   // j = 0 is the panel at the stacking jamb
          const apexLeft = stackLeft ? j % 2 === 0 : j % 2 === 1;
          const hx = apexLeft ? lx + 1 : lx + lw - 1, kx = apexLeft ? lx + lw - 1 : lx + 1;
          o += `<rect class="dw-leaf dw-hit" data-col="${c}" x="${(lx + 1).toFixed(1)}" y="${(ly + 1).toFixed(1)}" width="${Math.max(1, lw - 2).toFixed(1)}" height="${Math.max(1, lh - 2).toFixed(1)}"/>`;
          o += `<rect class="dw-pane" pointer-events="none" x="${(lx + 1 + st).toFixed(1)}" y="${(ly + 1 + rl).toFixed(1)}" width="${Math.max(1, lw - 2 - 2 * st).toFixed(1)}" height="${Math.max(1, lh - 2 - 2 * rl).toFixed(1)}"/>`;
          o += `<path class="dw-swing" pointer-events="none" d="M${kx.toFixed(1)} ${(ly + 1).toFixed(1)}L${hx.toFixed(1)} ${(ly + lh / 2).toFixed(1)}L${kx.toFixed(1)} ${(ly + lh - 1).toFixed(1)}"/>`;
        }
        const px = stackLeft ? x + pw - 5 - st / 2 : x + 5 + st / 2;   // handle on the lead panel
        o += `<line class="dw-bar" pointer-events="none" x1="${px.toFixed(1)}" y1="${(ly + lh / 2 - 14).toFixed(1)}" x2="${px.toFixed(1)}" y2="${(ly + lh / 2 + 14).toFixed(1)}"/>`;
        if (pw > 150) {
          const lab = `Bifold, folds ${stackLeft ? 'left' : 'right'}`, tw = lab.length * 7.4 + 14, ty = y + ph - rl - 14;
          o += `<rect class="dw-tag" pointer-events="none" x="${(x + pw / 2 - tw / 2).toFixed(1)}" y="${(ty - 15).toFixed(1)}" width="${tw.toFixed(1)}" height="21" rx="3"/><text class="dw-t2" x="${(x + pw / 2).toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="middle">${lab}</text>`;
        }
        continue;
      }
      const leaves = type === 'double' ? 2 : 1, lw = (pw - 8) / leaves;
      const st = Math.max(5, 75 * s), rl = Math.max(5, 89 * s);
      for (let k = 0; k < leaves; k++) {
        const lx = x + 4 + k * lw, ly = y + 4, lh = ph - 8;
        const hingeLeft = leaves === 2 ? k === 0 : n.hinges[c] !== 'R';   // pairs hinge on the outside
        const hx = hingeLeft ? lx + 1 : lx + lw - 1, kx = hingeLeft ? lx + lw - 1 : lx + 1;
        o += `<rect class="dw-leaf dw-hit" data-col="${c}" x="${(lx + 1).toFixed(1)}" y="${(ly + 1).toFixed(1)}" width="${Math.max(1, lw - 2).toFixed(1)}" height="${Math.max(1, lh - 2).toFixed(1)}"/>`;
        o += `<rect class="dw-pane" pointer-events="none" x="${(lx + 1 + st).toFixed(1)}" y="${(ly + 1 + rl).toFixed(1)}" width="${Math.max(1, lw - 2 - 2 * st).toFixed(1)}" height="${Math.max(1, lh - 2 - 2 * rl).toFixed(1)}"/>`;
        o += `<path class="dw-swing" pointer-events="none" d="M${kx.toFixed(1)} ${(ly + 1).toFixed(1)}L${hx.toFixed(1)} ${(ly + lh / 2).toFixed(1)}L${kx.toFixed(1)} ${(ly + lh - 1).toFixed(1)}"/>`;
        const px = hingeLeft ? kx - st / 2 : kx + st / 2;
        o += `<line class="dw-bar" pointer-events="none" x1="${px.toFixed(1)}" y1="${(ly + lh / 2 - 14).toFixed(1)}" x2="${px.toFixed(1)}" y2="${(ly + lh / 2 + 14).toFixed(1)}"/>`;
      }
      if (pw > 60) o += `<text class="dw-s" x="${(x + pw / 2).toFixed(1)}" y="${(y + ph - rl - 12).toFixed(1)}" text-anchor="middle">${type === 'double' ? 'Pair' : 'Door'}</text>`;
    }
    for (let c = 1; c < n.cols; c++) o += `<line class="dw-bar" x1="${(L + xs[c]).toFixed(1)}" y1="${T}" x2="${(L + xs[c]).toFixed(1)}" y2="${(T + h).toFixed(1)}"/>`;
    for (let r = 1; r < n.rows; r++) o += `<line class="dw-bar" x1="${L}" y1="${(T + ys[r]).toFixed(1)}" x2="${(L + w).toFixed(1)}" y2="${(T + ys[r]).toFixed(1)}"/>`;
    o += `<rect class="dw-frame" x="${L}" y="${T}" width="${w.toFixed(1)}" height="${h.toFixed(1)}"/>`;
    const hdim = (x1, x2, y, label, cls) => `<path class="dw-dim" d="M${x1.toFixed(1)} ${y - 5}V${y + 5}M${x2.toFixed(1)} ${y - 5}V${y + 5}M${x1.toFixed(1)} ${y}H${x2.toFixed(1)}"/><text class="${cls}" x="${((x1 + x2) / 2).toFixed(1)}" y="${y - 7}" text-anchor="middle">${label}</text>`;
    const vdim = (y1, y2, x, label, cls) => `<path class="dw-dim" d="M${x - 5} ${y1.toFixed(1)}H${x + 5}M${x - 5} ${y2.toFixed(1)}H${x + 5}M${x} ${y1.toFixed(1)}V${y2.toFixed(1)}"/><text class="${cls}" transform="translate(${x - 7} ${((y1 + y2) / 2).toFixed(1)}) rotate(-90)" text-anchor="middle">${label}</text>`;
    if (n.cols > 1) for (let c = 0; c < n.cols; c++) if (xs[c + 1] - xs[c] > 44) o += hdim(L + xs[c], L + xs[c + 1], T - 12, mm(n.colW[c]), 'dw-s');
    if (n.rows > 1) for (let r = 0; r < n.rows; r++) if (ys[r + 1] - ys[r] > 30) o += vdim(T + ys[r], T + ys[r + 1], L - 14, mm(n.rowH[r]), 'dw-s');
    o += hdim(L, L + w, T + h + 38, mm(n.width), 'dw-t');
    o += vdim(T, T + h, n.rows > 1 ? L - 58 : L - 26, mm(n.height), 'dw-t');
    return o + '</svg>';
  }

  // ---------- render ----------
  function lineTitle(l, i) { return l.name || 'Window ' + (i + 1); }
  function lineSummary(n) {
    let fixed = 0, doors = 0, pairs = 0;
    const bifolds = [];
    n.types.forEach((t, c) => { if (t === 'door') doors++; else if (t === 'double') pairs++; else if (t === 'bifold') bifolds.push(n.folds[c]); });
    fixed = n.cols * n.rows - doors - pairs - bifolds.length;
    const bits = [];
    if (fixed) bits.push(`${fixed} fixed ${fixed === 1 ? 'panel' : 'panels'}`);
    if (doors) bits.push(`${doors} ${doors === 1 ? 'door' : 'doors'}`);
    if (pairs) bits.push(`${pairs} double ${pairs === 1 ? 'door' : 'doors'}`);
    bifolds.forEach(f => bits.push(`${f} panel bifold`));
    return `${n.width} x ${n.height} mm, ${bits.join(', ')}, ${E.FINISHES[n.finish]}, ${E.GLASS[n.glass].name}`;
  }

  const KEYS = [['alu', 'Aluminium'], ['glass', 'Glass'], ['hw', 'Door hardware'], ['lab', 'Labour'], ['other', 'Gaskets and sundries'], ['keep', 'What you keep']];
  const dot = k => `<i class="dot" style="background:var(--k-${k})"></i>`;
  let shownTotal = null, tweenId = 0;
  function showTotal(v) {
    const set = x => { $('total').textContent = money(x); $('dockTotal').textContent = money(x); };
    const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (shownTotal == null || still || shownTotal === v) { shownTotal = v; set(v); return; }
    const from = shownTotal, t0 = performance.now(), id = ++tweenId; shownTotal = v;
    const tick = t => {
      if (id !== tweenId) return;
      const k = Math.min(1, (t - t0) / 320), e = 1 - Math.pow(1 - k, 3);
      set(from + (v - from) * e);
      if (k < 1) requestAnimationFrame(tick); else set(v);
    };
    requestAnimationFrame(tick);
  }
  let lastDrawKey = '';

  function render() {
    const q = E.priceQuote(state.lines, Object.assign({}, state.settings), state.discountPct, state.override);
    const scale = q.sell > 0 ? q.final / q.sell : 0;

    $('lineList').innerHTML = state.lines.map((l, i) => {
      const p = q.priced[i];
      const sub = p.valid ? `${p.n.width} x ${p.n.height}  ${money0(p.sell * scale)}` : 'Needs a size';
      return `<button type="button" class="line" data-i="${i}" aria-pressed="${i === state.sel}"><b>${esc(lineTitle(l, i))}${p.n.qty > 1 ? ' x ' + p.n.qty : ''}</b><span>${esc(sub)}</span></button>`;
    }).join('') + '<button type="button" class="line add" id="addLine">+ Add a window</button>';

    const cur = q.priced[state.sel];
    const n = cur.n;
    const key = cur.valid ? JSON.stringify([n.width, n.height, n.colW, n.rowH, n.types, n.hinges, n.folds]) : '';
    if (key !== lastDrawKey) {
      lastDrawKey = key;
      $('drawing').innerHTML = cur.valid ? drawing(n) : '<p>Enter a width and height of at least 300 mm to see the drawing.</p>';
    }
    $('drawWarn').textContent = cur.warnings.join(' ');
    $('tbName').textContent = lineTitle(state.lines[state.sel], state.sel) + (n.qty > 1 ? ' x ' + n.qty : '');
    $('tbGlass').textContent = cur.valid ? (cur.area / n.qty).toFixed(2) + ' m²' : '';
    $('drawing').classList.toggle('one', n.cols === 1);
    $('tbPrice').textContent = cur.valid ? money0(cur.sell * scale) : '';

    const l = state.lines[state.sel];
    const colBad = String(l.colWidths || '').trim() && !n.customCols;
    const rowBad = String(l.rowHeights || '').trim() && !n.customRows;
    $('splitNote').textContent = [
      colBad ? `Panel widths need ${n.cols} numbers that add up to ${n.width}. Using equal widths for now.` : '',
      rowBad ? `Panel heights need ${n.rows} numbers that add up to ${n.height}. Using equal heights for now.` : '',
    ].filter(Boolean).join(' ');

    const up = Number(state.settings.upliftPct) || 0;
    const other = q.gasket + q.sundries;
    const hours = q.priced.reduce((a, p) => a + p.fabH + p.insH, 0);
    const rows = [
      ['alu', 'Aluminium', `Alspec 2023 list plus ${up}%`, q.alu],
      ['glass', 'Glass', 'Placeholder rates', q.glass],
      ['hw', 'Door hardware', `Guessed standard set, Alspec 2023 list plus ${up}%`, q.hardware],
      ['lab', 'Labour', `${hours.toFixed(1)} hours at ${money0(state.settings.labourRate)}`, q.labour],
      ['other', 'Gaskets and sundries', `Gaskets plus ${Number(state.settings.sundriesPct) || 0}% for screws and sealant`, other],
    ];
    $('breakdown').innerHTML = rows.filter(r => r[0] !== 'hw' || r[3] > 0).map(r => `<tr><td>${dot(r[0])}${r[1]}<small>${esc(r[2])}</small></td><td>${money(r[3])}</td></tr>`).join('')
      + `<tr class="sum"><td>Cost to you</td><td>${money(q.cost)}</td></tr>`
      + `<tr class="sum"><td>${dot('keep')}What you keep</td><td>${money(q.profit)}</td></tr>`;
    const segs = { alu: q.alu, glass: q.glass, hw: q.hardware, lab: q.labour, other, keep: Math.max(0, q.profit) };
    const bar = $('bar');
    if (!bar.children.length) bar.innerHTML = KEYS.map(([k]) => `<i data-k="${k}" style="background:var(--k-${k});flex:0 0 0"></i>`).join('');
    for (const el of bar.children) { el.style.flex = `${Math.max(0, segs[el.dataset.k]).toFixed(2)} 0 0`; }
    bar.setAttribute('aria-label', 'Where the price goes: ' + KEYS.map(([k, t]) => `${t} ${money0(segs[k])}`).join(', '));

    $('suggestHint').textContent = `Suggested ${money0(q.suggested)}. Type over it to set your own, or clear the box to go back.`;
    const fp = $('finalPrice');
    fp.placeholder = String(q.suggested);
    if (document.activeElement !== fp) fp.value = state.override === '' ? q.suggested : state.override;
    showTotal(q.total);
    $('marginLine').textContent = q.final > 0
      ? `${money(q.final)} plus ${money(q.gst)} GST. A ${q.actualMarginPct.toFixed(1)}% margin${q.overridden ? ' at your price' : ''}.`
      : '';

    lastQuote = q;
    renderOrder();
    save();
    showSaveState();
  }
  let lastQuote = null;

  // ---------- order list ----------
  // One line per section and finish, or per hardware item, added up across the whole job.
  // state.order[key] = { qty: his own quantity, skip: true when unticked }
  function orderItems() {
    const q = lastQuote, map = new Map();
    if (!q) return [];
    const add = (key, o) => { const e = map.get(key); if (e) e.need += o.need; else map.set(key, Object.assign({ key }, o)); };
    q.priced.forEach(p => {
      if (!p.valid) return;
      p.parts.forEach(x => add('alu|' + x.code + '|' + p.n.finish, { code: x.code, desc: x.desc, detail: x.finish + ', 6.5 m bar', finish: x.finish, unit: 'bar', need: x.bars, price: x.listPrice }));
      p.hardwareItems.forEach(h => add('hw|' + h.code, { code: h.code, desc: h.name, detail: 'Alspec part ' + h.code, finish: '', unit: 'each', need: h.qty, price: h.price }));
      if (p.gasketM > 0) add('gasket', { code: '', desc: 'Glazing gasket', detail: 'Metres. Tick it and pick the wedge to suit the glass', finish: '', unit: 'm', need: p.gasketM, price: E.GASKET.perM });
    });
    return [...map.values()].map(o => {
      o.need = Math.ceil(o.need - 1e-9);
      const st = state.order[o.key] || {};
      const own = st.qty != null && st.qty !== '' && Number.isFinite(Number(st.qty));
      o.qty = own ? Math.max(0, Math.round(Number(st.qty))) : o.need;
      o.on = st.skip == null ? o.unit !== 'm' : !st.skip;   // gasket starts unticked: the app does not know which wedge he uses
      return o;
    });
  }
  const unitWord = (u, n) => u === 'bar' ? (n === 1 ? 'bar' : 'bars') : u === 'm' ? 'm' : '';
  function renderOrder() {
    const items = orderItems();
    $('parts').innerHTML = items.map((o, i) => `<tr><td><input type="checkbox" id="o_c${i}" data-okey="${esc(o.key)}" data-k="on"${o.on ? ' checked' : ''} aria-label="Include ${esc(o.desc)} in the order"></td>`
      + `<td>${esc(o.unit === 'bar' ? o.code + ' ' + o.desc : o.desc)}<small style="padding-left:0">${esc(o.detail)}</small><small style="padding-left:0">${money(o.price)} ${o.unit === 'm' ? 'a metre' : 'each'}</small></td>`
      + `<td>${o.need}</td><td><input type="number" id="o_q${i}" data-okey="${esc(o.key)}" data-k="qty" inputmode="numeric" min="0" step="1" value="${o.qty}" placeholder="${o.need}" aria-label="${esc(o.desc)} quantity to order"></td></tr>`).join('')
      || '<tr><td colspan="4">Nothing to order yet.</td></tr>';
    orderNote();
  }
  function orderNote() {
    const items = orderItems(), going = items.filter(o => o.on && o.qty > 0).length;
    const list = items.reduce((a, o) => a + (o.on ? o.qty * o.price : 0), 0), up = Number(state.settings.upliftPct) || 0;
    $('orderNote').textContent = items.length ? `${going} of ${items.length} lines will go on the order. About ${money(list)} at 2023 list prices, or ${money(list * (1 + up / 100))} with the ${up}% uplift, before GST. Prices are for your reference and are not copied into the order.` : '';
  }
  function orderEdit(e) {
    const key = e.target.dataset.okey; if (!key) return;
    const st = state.order[key] || (state.order[key] = {});
    if (e.target.dataset.k === 'on') st.skip = !e.target.checked; else st.qty = e.target.value;
    $('orderStatus').textContent = '';
    orderNote(); save();   // no full redraw, so the box being typed in keeps focus
  }
  function orderLines() { return orderItems().filter(o => o.on && o.qty > 0); }
  function orderText() {
    const out = ['ORDER', new Date().toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' })];
    if (state.jobref) out.push('Job: ' + state.jobref);
    out.push('');
    orderLines().forEach(o => out.push(o.unit === 'bar' ? `${o.qty} x ${o.code} ${o.desc}, ${o.detail}` : o.unit === 'm' ? `${o.qty} m ${o.desc}` : `${o.qty} x ${o.desc} (${o.detail})`));
    return out.join('\n');
  }
  function orderCsv() {
    const cell = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const rows = [['Quantity', 'Unit', 'Code', 'Description', 'Finish']];
    orderLines().forEach(o => rows.push([o.qty, o.unit === 'bar' ? '6.5 m bar' : o.unit === 'm' ? 'metre' : 'each', o.code, o.desc, o.finish]));
    return '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
  }
  async function copyOrder() {
    const st = $('orderStatus');
    if (!orderLines().length) { st.textContent = 'Nothing is ticked, so there is nothing to copy.'; return; }
    try { await navigator.clipboard.writeText(orderText()); st.textContent = 'Order copied. Paste it into an email to the supplier.'; }
    catch (e) { st.textContent = 'Could not copy. Use the save as a file button instead.'; }
  }
  function saveOrder() {
    const st = $('orderStatus');
    if (!orderLines().length) { st.textContent = 'Nothing is ticked, so there is nothing to save.'; return; }
    try { saveFile('Order ' + fileBase() + '.csv', orderCsv(), 'text/csv'); st.textContent = 'Order saved. Look in your Downloads or Files, then attach it to an email to the supplier.'; }
    catch (e) { st.textContent = 'Could not save the file. Use Copy order for now.'; }
  }

  // ---------- fields ----------
  function chips(el, field, pairs, value) {
    el.innerHTML = pairs.map(([v, t, sub]) => `<button type="button" class="chip" data-field="${field}" data-value="${esc(v)}" aria-pressed="${v === value}">${esc(t)}${sub ? `<small>${esc(sub)}</small>` : ''}</button>`).join('');
  }
  function lineToFields() {
    const l = state.lines[state.sel];
    const n = E.normalise(l);
    l.finish = n.finish; l.glass = n.glass;
    for (const f of ['name', 'qty', 'width', 'height', 'cols', 'rows', 'colWidths', 'rowHeights']) $('f_' + f).value = l[f] ?? '';
    chips($('c_finish'), 'finish', Object.entries(E.FINISHES), l.finish);
    chips($('c_glass'), 'glass', Object.entries(E.GLASS).map(([k, v]) => [k, v.name]), l.glass);
    typeChips();
    $('delLine').hidden = state.lines.length < 2;
  }
  function typeChips() {
    const n = E.normalise(state.lines[state.sel]);
    $('c_types').innerHTML = n.types.map((t, c) => `<div class="prow"><span>Panel ${c + 1}<small>${Math.round(n.colW[c])} wide</small></span><div class="chips">`
      + Object.entries(E.PANEL_TYPES).map(([k, v]) => `<button type="button" class="chip" data-type="${k}" data-col="${c}" aria-pressed="${k === t}">${esc(v)}</button>`).join('') + '</div>'
      + (t === 'door' ? `<div class="chips hinge" role="group" aria-label="Panel ${c + 1} hinge side">` + [['L', 'Hinges on left'], ['R', 'Hinges on right']].map(([k, v]) => `<button type="button" class="chip" data-hinge="${k}" data-col="${c}" aria-pressed="${k === n.hinges[c]}">${v}</button>`).join('') + '</div>' : '')
      + (t === 'bifold' ? `<div class="chips hinge" role="group" aria-label="Panel ${c + 1} bifold panels"><small class="clab">How many folding panels</small>` + [2, 3, 4, 5, 6, 7, 8].map(k => `<button type="button" class="chip" data-fold="${k}" data-col="${c}" aria-pressed="${k === n.folds[c]}" aria-label="${k} folding panels">${k}</button>`).join('') + '</div>'
        + `<div class="chips hinge" role="group" aria-label="Panel ${c + 1} folding side">` + [['L', 'Folds to left'], ['R', 'Folds to right']].map(([k, v]) => `<button type="button" class="chip" data-hinge="${k}" data-col="${c}" aria-pressed="${k === n.hinges[c]}">${v}</button>`).join('') + '</div>' : '')
      + '</div>').join('');
  }
  function setType(col, type) {
    const l = state.lines[state.sel];
    const n = E.normalise(l);
    const order = Object.keys(E.PANEL_TYPES);
    l.types = n.types.slice(); l.hinges = n.hinges.slice();
    if (type) l.types[col] = type;
    else if (l.types[col] === 'door' && l.hinges[col] === 'L') l.hinges[col] = 'R';   // a tap on the drawing steps through: fixed, door left, door right, pair
    else { l.types[col] = order[(order.indexOf(l.types[col]) + 1) % order.length]; l.hinges[col] = 'L'; }
    delete l.example; typeChips(); render();
  }
  function setFold(col, count) {
    const l = state.lines[state.sel];
    l.folds = E.normalise(l).folds.map((f, c) => (l.folds || [])[c] || 0); l.folds[col] = count;
    delete l.example; typeChips(); render();
  }
  function setHinge(col, side) {
    const l = state.lines[state.sel];
    l.hinges = E.normalise(l).hinges.slice(); l.hinges[col] = side;
    delete l.example; typeChips(); render();
  }
  const PER = { leaf: 'Per hinged door leaf', door: 'Per hinged door', double: 'Per double door', bifold: 'Per bifold', bfHinge: 'Bifold, per joint without a carrier', bfCarrier: 'Bifold, per joint with a carrier', bfEnd: 'Bifold with an even panel count' };
  function stateToFields() {
    $('customer').value = state.customer; $('jobref').value = state.jobref;
    $('marginPct').value = state.settings.marginPct; $('discountPct').value = state.discountPct;
    for (const f of SETTING_FIELDS) $('s_' + f).value = state.settings[f];
    $('hardwareRates').innerHTML = state.settings.hardware.map((h, i) => `<tr><td>${esc(h.name)}<small style="padding-left:0">${PER[h.per] || 'Per door'}</small></td><td><input id="h_q${i}" data-hw="${i}" data-k="qty" type="number" inputmode="numeric" min="0" step="1" value="${esc(h.qty)}" aria-label="${esc(h.name)} quantity"></td><td><input id="h_p${i}" data-hw="${i}" data-k="price" type="number" inputmode="decimal" min="0" step="1" value="${esc(h.price)}" aria-label="${esc(h.name)} price"></td></tr>`).join('');
    $('glassRates').innerHTML = Object.entries(E.GLASS).map(([k, v]) => `<label>${esc(v.name)} <input id="g_${k}" data-glass="${k}" type="number" inputmode="decimal" min="0" step="5" value="${esc(state.settings.glass[k])}"></label>`).join('');
    lineToFields();
  }

  function wire() {
    $('customer').addEventListener('input', e => { state.customer = e.target.value; save(); showSaveState(); });
    $('jobref').addEventListener('input', e => { state.jobref = e.target.value; save(); showSaveState(); });
    for (const f of ['name', 'qty', 'width', 'height', 'cols', 'rows', 'colWidths', 'rowHeights']) {
      $('f_' + f).addEventListener('input', e => { const l = state.lines[state.sel]; l[f] = e.target.value; delete l.example; if (f === 'cols' || f === 'width' || f === 'colWidths') typeChips(); render(); });
    }
    document.addEventListener('click', e => {
      const chip = e.target.closest('.chip');
      if (chip && chip.dataset.fold) { setFold(Number(chip.dataset.col), Number(chip.dataset.fold)); return; }
      if (chip && chip.dataset.hinge) { setHinge(Number(chip.dataset.col), chip.dataset.hinge); return; }
      if (chip && chip.dataset.type) { setType(Number(chip.dataset.col), chip.dataset.type); return; }
      if (chip) {
        const l = state.lines[state.sel];
        l[chip.dataset.field] = chip.dataset.value; delete l.example;
        lineToFields(); render(); return;
      }
      const hit = e.target.closest('.dw-hit');
      if (hit && hit.closest('#drawing')) { setType(Number(hit.dataset.col)); return; }
      const st = e.target.closest('[data-step]');
      if (st) {
        const inp = $(st.dataset.step);
        const lo = inp.min === '' ? -Infinity : Number(inp.min), hi = inp.max === '' ? Infinity : Number(inp.max);
        const v = Math.min(hi, Math.max(lo, (Number(inp.value) || 0) + Number(st.dataset.d)));
        inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); return;
      }
      if (e.target.closest('#addLine')) {
        state.lines.push(blankLine()); state.sel = state.lines.length - 1; lineToFields(); render(); $('f_width').focus(); return;
      }
      const b = e.target.closest('.line');
      if (b) { state.sel = Number(b.dataset.i); lineToFields(); render(); }
    });
    $('delLine').addEventListener('click', () => {
      if (state.lines.length < 2) return;
      state.lines.splice(state.sel, 1); state.sel = Math.max(0, state.sel - 1); lineToFields(); render();
    });
    $('marginPct').addEventListener('input', e => { state.settings.marginPct = e.target.value; render(); });
    $('discountPct').addEventListener('input', e => { state.discountPct = e.target.value; render(); });
    $('finalPrice').addEventListener('input', e => { state.override = e.target.value; render(); });
    $('finalPrice').addEventListener('blur', e => {
      if (lastQuote && Number(e.target.value) === lastQuote.suggested) state.override = '';
      render();
    });
    for (const f of SETTING_FIELDS) $('s_' + f).addEventListener('input', e => { state.settings[f] = e.target.value; render(); });
    $('hardwareRates').addEventListener('input', e => { const i = e.target.dataset.hw; if (i != null) { state.settings.hardware[i][e.target.dataset.k] = e.target.value; render(); } });
    $('glassRates').addEventListener('input', e => { const k = e.target.dataset.glass; if (k) { state.settings.glass[k] = e.target.value; render(); } });
    $('resetBtn').addEventListener('click', () => { state.settings = clone(E.DEFAULT_SETTINGS); stateToFields(); render(); });
    $('parts').addEventListener('input', orderEdit);
    $('copyOrderBtn').addEventListener('click', copyOrder);
    $('saveOrderBtn').addEventListener('click', saveOrder);
    $('resetOrderBtn').addEventListener('click', () => { state.order = {}; $('orderStatus').textContent = ''; renderOrder(); save(); });
    $('copyBtn').addEventListener('click', copyQuote);
    $('saveBtn').addEventListener('click', saveQuote);
    $('dockLink').addEventListener('click', () => $('h-quote').scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  // ---------- quote out ----------
  function quoteText() {
    const q = lastQuote; if (!q) return '';
    const scale = q.sell > 0 ? q.final / q.sell : 0;
    const out = ['QUOTE', new Date().toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' })];
    if (state.customer) out.push('For: ' + state.customer);
    if (state.jobref) out.push('Job: ' + state.jobref);
    out.push('');
    q.priced.forEach((p, i) => {
      if (!p.valid) return;
      out.push(`${lineTitle(state.lines[i], i)}${p.n.qty > 1 ? ' x ' + p.n.qty : ''}: ${money(p.sell * scale)}`);
      out.push('  ' + lineSummary(p.n) + ', supplied and installed');
      if (p.hardwareItems.length) out.push('  Hardware: ' + p.hardwareItems.map(h => `${h.qty} x ${h.name}`).join(', '));
    });
    out.push('', `Price before GST: ${money(q.final)}`, `GST: ${money(q.gst)}`, `Total: ${money(q.total)}`);
    return out.join('\n');
  }
  async function copyQuote() {
    const st = $('quoteStatus');
    try { await navigator.clipboard.writeText(quoteText()); st.textContent = 'Quote copied. Paste it into an email or message.'; }
    catch (e) { st.textContent = 'Could not copy. Use the save as a file button instead.'; }
  }
  function quoteHtml() {
    const q = lastQuote;
    const scale = q.sell > 0 ? q.final / q.sell : 0;
    const items = q.priced.map((p, i) => !p.valid ? '' : `<section><h2>${esc(lineTitle(state.lines[i], i))}${p.n.qty > 1 ? ' x ' + p.n.qty : ''}<span>${money(p.sell * scale)}</span></h2><p>${esc(lineSummary(p.n))}, supplied and installed.</p>${drawing(p.n)}</section>`).join('');
    return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Quote ${esc(state.jobref)}</title><style>
body{font:16px/1.45 Arial,Helvetica,sans-serif;color:#15202a;max-width:760px;margin:0 auto;padding:32px 20px}
h1{margin:0 0 4px}h2{font-size:1.1rem;display:flex;justify-content:space-between;gap:16px;margin:28px 0 4px}p{margin:0 0 8px;color:#444}
svg{max-width:560px;width:100%;height:auto;display:block;margin:8px 0}
.dw-frame{fill:none;stroke:#15202a;stroke-width:5}.dw-pane{fill:#d6ebf4;stroke:#15202a;stroke-width:1}.dw-bar{stroke:#15202a;stroke-width:4}.dw-leaf{fill:#fff;stroke:#15202a;stroke-width:2}.dw-swing{fill:none;stroke:#586874;stroke-width:1;stroke-dasharray:6 4}.dw-tag{fill:#fff}.dw-t2{fill:#15202a;font:14px Arial}.dw-dim{stroke:#586874;stroke-width:1;fill:none}.dw-t{fill:#15202a;font:17px Arial}.dw-s{fill:#586874;font:14px Arial}
table{border-collapse:collapse;margin:28px 0 0 auto;font-size:1.05rem}td{padding:6px 0 6px 32px;text-align:right}tr:last-child td{font-weight:bold;border-top:2px solid #15202a}
section{break-inside:avoid}</style></head><body>
<h1>Quote</h1><p>${esc(new Date().toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' }))}${state.customer ? '<br>For: ' + esc(state.customer) : ''}${state.jobref ? '<br>Job: ' + esc(state.jobref) : ''}</p>
${items}
<table><tr><td>Price before GST</td><td>${money(q.final)}</td></tr><tr><td>GST</td><td>${money(q.gst)}</td></tr><tr><td>Total</td><td>${money(q.total)}</td></tr></table>
</body></html>`;
  }
  // Saves a file straight from the browser to the device. Nothing is uploaded.
  function saveFile(filename, data, type) {
    const url = URL.createObjectURL(new Blob([data], { type }));
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.hidden = true;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  function fileBase() {
    return (state.jobref || state.customer || '').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 60) || 'windows';
  }
  function saveQuote() {
    const st = $('quoteStatus');
    if (!lastQuote) return;
    try { saveFile('Quote ' + fileBase() + '.html', quoteHtml(), 'text/html'); st.textContent = 'Quote saved. Look in your Downloads or Files. Open the file and print it to PDF to send.'; }
    catch (e) { st.textContent = 'Could not save the file. Use Copy quote for now.'; }
  }

  // ---------- saved quotes ----------
  // Kept in this browser's own storage, on this device only. Nothing is uploaded.
  // A saved quote holds the job, its windows, margin, discount, price and order. Rates belong to the device, not to a quote.
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  function cleanRecord(r) {
    if (!r || typeof r !== 'object' || !r.data || !Array.isArray(r.data.lines) || !r.data.lines.length) return null;
    const d = r.data;
    return {
      id: String(r.id || newId()).slice(0, 40), name: String(r.name || 'Quote').slice(0, 80), customer: String(r.customer || '').slice(0, 80),
      savedAt: Number.isFinite(Date.parse(r.savedAt)) ? new Date(r.savedAt).toISOString() : new Date().toISOString(), total: Number(r.total) || 0,
      data: { customer: String(d.customer || ''), jobref: String(d.jobref || ''), lines: d.lines.slice(0, 40).map(l => Object.assign(blankLine(), l)), marginPct: d.marginPct, discountPct: d.discountPct || 0, override: d.override ?? '', order: d.order && typeof d.order === 'object' ? d.order : {} },
    };
  }
  function loadSaved() { try { const a = JSON.parse(localStorage.getItem(SAVED) || '[]'); return Array.isArray(a) ? a.map(cleanRecord).filter(Boolean) : []; } catch (e) { return []; } }
  function storeSaved() { try { localStorage.setItem(SAVED, JSON.stringify(savedList)); return true; } catch (e) { return false; } }
  let savedList = loadSaved();
  const FULL = 'Could not save. The storage on this device may be full or switched off.';
  const LOSE = 'The quote on screen has changes that are not saved, and they will be lost.';
  const savedStatus = t => { $('savedStatus').textContent = t; };
  const currentSaved = () => savedList.find(r => r.id === state.savedId);
  const quoteData = () => clone({ customer: state.customer, jobref: state.jobref, lines: state.lines, marginPct: state.settings.marginPct, discountPct: state.discountPct, override: state.override, order: state.order });
  const snap = () => JSON.stringify(quoteData());
  // True when the quote on screen holds work that is not in the saved list.
  function hasWork() {
    if (currentSaved()) return state.clean !== snap();
    return !!(state.customer || state.jobref || state.lines.some(l => !l.example && Number(l.width) > 0 && Number(l.height) > 0));
  }
  function showSaveState() {
    const r = currentSaved();
    $('saveState').textContent = r ? (hasWork() ? `You have changes to "${r.name}" that are not saved yet.` : `Saved as "${r.name}".`) : (hasWork() ? 'This quote is not saved yet.' : '');
  }
  function renderSaved() {
    const day = t => new Date(t).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
    const list = savedList.slice().sort((a, b) => a.savedAt < b.savedAt ? 1 : -1);
    $('savedList').innerHTML = list.map(r => {
      const cur = r.id === state.savedId, id = esc(r.id), nm = esc(r.name);
      const sub = [r.customer && r.customer !== r.name ? r.customer : '', 'Saved ' + day(r.savedAt), money(r.total) + ' inc GST', cur ? 'On screen now' : ''].filter(Boolean).join(' · ');
      return `<div class="sq${cur ? ' cur' : ''}"><b>${nm}</b><span>${esc(sub)}</span><div class="row">`
        + `<button type="button" class="btn" data-act="open" data-id="${id}" aria-label="Open ${nm}">Open</button>`
        + `<button type="button" class="btn ghost" data-act="copy" data-id="${id}" aria-label="Duplicate ${nm}">Duplicate</button>`
        + `<button type="button" class="btn plain" data-act="del" data-id="${id}" aria-label="Delete ${nm}">Delete</button></div></div>`;
    }).join('') || '<p class="hint">No saved quotes yet. Tap Save this quote, near the top of the page.</p>';
    $('showSavedBtn').textContent = `My saved quotes (${savedList.length})`;
  }
  function saveCurrent() {
    let r = currentSaved();
    const isNew = !r;
    const fields = { name: (state.jobref || state.customer).trim().slice(0, 80) || 'Quote', customer: state.customer.trim().slice(0, 80), savedAt: new Date().toISOString(), total: lastQuote ? lastQuote.total : 0, data: quoteData() };
    const before = r && clone(r);
    if (r) Object.assign(r, fields); else { r = Object.assign({ id: newId() }, fields); savedList.push(r); }
    if (!storeSaved()) {
      if (isNew) savedList.pop(); else Object.assign(r, before);
      $('saveState').textContent = FULL; return;
    }
    state.savedId = r.id; state.clean = snap(); save();
    renderSaved(); showSaveState(); savedStatus('');
  }
  function putOnScreen(d, id) {
    state.customer = d.customer; state.jobref = d.jobref; state.lines = d.lines; state.sel = 0;
    if (d.marginPct != null && d.marginPct !== '') state.settings.marginPct = d.marginPct;
    state.discountPct = d.discountPct; state.override = d.override; state.order = d.order;
    state.savedId = id; state.clean = null;
    stateToFields(); render();
    if (id) { state.clean = snap(); save(); }
    renderSaved(); showSaveState();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function openSaved(id) {
    const r = savedList.find(x => x.id === id); if (!r) return;
    if (hasWork() && !confirm(`Open "${r.name}"? ${LOSE}`)) return;
    putOnScreen(clone(r.data), r.id);
    savedStatus('');
  }
  function duplicateSaved(id) {
    const r = savedList.find(x => x.id === id); if (!r) return;
    const c = clone(r); c.id = newId(); c.name = ('Copy of ' + r.name).slice(0, 80); c.savedAt = new Date().toISOString();
    savedList.push(c);
    if (!storeSaved()) { savedList.pop(); savedStatus(FULL); return; }
    renderSaved(); savedStatus(`"${c.name}" is now in the list. Tap Open to work on it.`);
  }
  function deleteSaved(id) {
    const r = savedList.find(x => x.id === id); if (!r) return;
    if (!confirm(`Delete "${r.name}"? This cannot be undone.`)) return;
    savedList = savedList.filter(x => x.id !== id); storeSaved();
    if (state.savedId === id) { state.savedId = null; state.clean = null; save(); }
    renderSaved(); showSaveState(); savedStatus(`"${r.name}" was deleted.`);
  }
  function newQuote() {
    if (hasWork() && !confirm(`Start a new quote? ${LOSE}`)) return;
    putOnScreen({ customer: '', jobref: '', lines: [blankLine()], discountPct: 0, override: '', order: {} }, null);
    save(); savedStatus('');
  }
  function backupAll() {
    if (!savedList.length) { savedStatus('There are no saved quotes to back up yet. Save a quote first.'); return; }
    const d = new Date(), two = n => String(n).padStart(2, '0');
    const name = `Window quotes backup ${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.json`;
    try {
      saveFile(name, JSON.stringify({ app: 'window-quote', version: 1, savedAt: d.toISOString(), settings: state.settings, quotes: savedList }, null, 1), 'application/json');
      savedStatus(`Backed up ${savedList.length} ${savedList.length === 1 ? 'quote' : 'quotes'} and your rates. Look in your Downloads or Files and keep the file somewhere safe.` + (hasWork() ? ' The changes on screen are not saved yet, so they are not in the backup.' : ''));
    } catch (e) { savedStatus('Could not save the backup file.'); }
  }
  async function restoreFrom(file) {
    const BAD = 'That file is not a backup from this app. Pick the file whose name starts with "Window quotes backup".';
    let b;
    try { b = JSON.parse(await file.text()); } catch (e) { savedStatus(BAD); return; }
    if (!b || b.app !== 'window-quote' || !Array.isArray(b.quotes)) { savedStatus(BAD); return; }
    const incoming = b.quotes.slice(0, 5000).map(cleanRecord).filter(Boolean);
    if (!confirm(`Restore ${incoming.length} ${incoming.length === 1 ? 'quote' : 'quotes'} from this backup? Quotes already on this device are kept. Your rates will be set to the ones in the backup.`)) return;
    const keep = clone(savedList);
    let added = 0, updated = 0;
    for (const r of incoming) {
      const i = savedList.findIndex(x => x.id === r.id);
      if (i < 0) { savedList.push(r); added++; } else if (r.savedAt > savedList[i].savedAt) { savedList[i] = r; updated++; }
    }
    if (!storeSaved()) { savedList = keep; savedStatus(FULL); return; }
    if (b.settings && typeof b.settings === 'object') { const m = state.settings.marginPct; state.settings = mergeSettings(b.settings); state.settings.marginPct = m; }
    stateToFields(); render(); renderSaved();
    savedStatus(`Restored. ${added} added, ${updated} updated, ${incoming.length - added - updated} already here.`);
  }
  function wireSaved() {
    $('saveQuoteBtn').addEventListener('click', saveCurrent);
    $('showSavedBtn').addEventListener('click', () => { $('savedBox').open = true; $('savedBox').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    $('newQuoteBtn').addEventListener('click', newQuote);
    $('savedList').addEventListener('click', e => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      ({ open: openSaved, copy: duplicateSaved, del: deleteSaved })[b.dataset.act](b.dataset.id);
    });
    $('backupBtn').addEventListener('click', backupAll);
    $('restoreBtn').addEventListener('click', () => $('restoreFile').click());
    $('restoreFile').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) restoreFrom(f); });
  }

  // ---------- boot ----------
  // The quote in progress and the saved quotes are kept in this browser's own storage.
  adopt(load());
  if (!currentSaved()) { state.savedId = null; state.clean = null; }
  stateToFields(); wire(); wireSaved(); render(); renderSaved();
})();
