/* Pricing engine. Pure functions, no DOM. The page and the tests both use this file.
   Prices: Alspec price list dated 23 Jan 2023 (ex GST, per 6.5 m bar unless noted).
   Bifolds: Swan Evo SE70 stiles with Hawkesbury head, jambs and sill and Centor E2 hardware. That recipe is a guess.
   Parts and rules: Alspec technical manuals, McArthur Evo 101.6mm (Jan 2020) and Swan Evo 45mm door (June 2021). */
(function (root) {
  const BAR_MM = 6500;
  const KERF_MM = 5;

  const FINISHES = { mill: 'Mill', white: 'Pearl White', anod: 'Clear anodised' };

  const SYSTEM = { name: 'McArthur Evo 101.6mm framing, Swan Evo 45mm doors', short: 'McArthur Evo' };

  // code -> description and price per 6.5 m bar by finish
  const PARTS = {
    ME1: { desc: 'Frame / jamb', price: { mill: 89.40, white: 116.52, anod: 118.86 } },
    ME2: { desc: 'Sill', price: { mill: 76.84, white: 99.68, anod: 101.66 } },
    ME3: { desc: 'Sill bead', price: { mill: 25.86, white: 36.74, anod: 37.66 } },
    ME10: { desc: 'Male mullion', price: { mill: 73.96, white: 98.38, anod: 100.48 } },
    ME11: { desc: 'Female mullion', price: { mill: 73.52, white: 96.28, anod: 98.30 } },
    ME25: { desc: 'Hollow transom', price: { mill: 101.38, white: 124.38, anod: 126.24 } },
    ME4: { desc: 'Glazing adaptor (door jamb)', price: { mill: 47.56, white: 64.32, anod: 65.84 } },
    ME7: { desc: '45mm door stop', price: { mill: 19.80, white: 29.18, anod: 30.04 } },
    AS2366: { desc: 'Door threshold, outward opening', price: { mill: 147.06, white: 185.88, anod: 196.25 } },
    SE24: { desc: 'Door hinge stile', price: { mill: 103.64, white: 124.65, anod: 126.43 } },
    SE22: { desc: 'Door lock stile', price: { mill: 107.30, white: 129.35, anod: 131.24 } },
    SE48: { desc: 'Door meeting stile', price: { mill: 109.78, white: 133.00, anod: 134.98 } },
    SE25: { desc: 'Door top / bottom rail', price: { mill: 105.01, white: 125.24, anod: 127.04 } },
    SE12: { desc: 'Door glazing bead', price: { mill: 20.54, white: 30.26, anod: 31.10 } },
    SE70: { desc: 'Bifold stile', price: { mill: 112.01, white: 134.19, anod: 136.01 } },
    MFE1: { desc: 'Bifold head track (Hawkesbury E2/E3)', price: { mill: 252.25, white: 299.00, anod: 303.14 } },
    MFE5: { desc: 'Bifold jamb (Hawkesbury E2)', price: { mill: 136.62, white: 177.27, anod: 180.81 } },
    MFE23: { desc: 'Bifold sill (Hawkesbury plain)', price: { mill: 127.16, white: 150.71, anod: 152.84 } },
  };
  // Stand-in rate: the wedges and backing gaskets the manuals call for are not in the price list.
  const GASKET = { code: 'GR63', desc: 'Glazing gasket (stand-in rate)', perM: 1.93 };

  // Glass rates are placeholders, not from the price list.
  const GLASS = {
    lam638: { name: '6.38mm clear laminated' },
    lam1038: { name: '10.38mm clear laminated' },
    tough10: { name: '10mm clear toughened' },
  };

  const PANEL_TYPES = { fixed: 'Fixed', door: 'Door', double: 'Double door', bifold: 'Bifold' };

  // A guessed standard hardware set. per: 'leaf' = every hinged door leaf, 'door' = each hinged door, 'double' = each double door,
  // 'bifold' = each bifold, 'bfHinge' / 'bfCarrier' = bifold joints without / with a top carrier, 'bfEnd' = end carrier (even panel counts).
  const DEFAULT_HARDWARE = [
    { key: 'hinge', name: 'No39 stainless hinge', code: '1364004', per: 'leaf', qty: 3, price: 7.34 },
    { key: 'closer', name: 'Efco 80 door closer, size 3', code: '1351007', per: 'leaf', qty: 1, price: 125.92 },
    { key: 'pull', name: 'Capri back to back pull handle 332mm', code: '1379528', per: 'leaf', qty: 1, price: 182.81 },
    { key: 'lock', name: 'Lockwood 3772 mortice lock kit', code: '1370625', per: 'door', qty: 1, price: 392.56 },
    { key: 'cyl', name: 'Alspec A570 oval cylinder', code: '1360211', per: 'door', qty: 1, price: 21.46 },
    { key: 'bolt', name: 'Flush bolt 266mm', code: '1360055', per: 'double', qty: 2, price: 8.27 },
    { key: 'bfPivot', name: 'Centor E2 concealed pivot set', code: '1378624', per: 'bifold', qty: 1, price: 232.21 },
    { key: 'bfHinge', name: 'Centor E2 hinge set with handle', code: '1378625', per: 'bfHinge', qty: 1, price: 112.48 },
    { key: 'bfCarrier', name: 'Centor E2 intermediate carrier set', code: '1378622', per: 'bfCarrier', qty: 1, price: 237.93 },
    { key: 'bfEnd', name: 'Centor E2 end carrier set', code: '1378620', per: 'bfEnd', qty: 1, price: 193.93 },
    { key: 'bfBolt', name: 'Centor keyed drop bolt 200mm', code: '1378118', per: 'bifold', qty: 2, price: 76.51 },
  ];

  const DEFAULT_SETTINGS = {
    upliftPct: 30,      // on 2023 supplier prices
    marginPct: 30,      // margin on sell price
    gstPct: 10,
    labourRate: 85,     // $/h
    fabBase: 1.5, fabPerPanel: 0.75, fabPerDoor: 2.5,          // hours
    installBase: 2, installPerPanel: 1, installPerDoor: 1.5,   // hours
    sundriesPct: 5,     // screws, sealant, packers, door seals: % of materials
    roundTo: 10,
    glass: { lam638: 95, lam1038: 160, tough10: 150 },         // $/m2
    hardware: DEFAULT_HARDWARE.map(h => Object.assign({}, h)),
  };

  const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const r2 = n => Math.round(n * 100) / 100;

  // "900, 1800, 900" -> [900,1800,900] ; null if empty or it does not add up
  function parseSplits(text, total, count) {
    if (text == null) return null;
    const parts = (Array.isArray(text) ? text : String(text).split(/[^0-9.]+/)).map(Number).filter(n => n > 0);
    if (parts.length !== count) return null;
    const sum = parts.reduce((a, b) => a + b, 0);
    if (Math.abs(sum - total) > 2) return null;
    return parts;
  }

  function normalise(w) {
    const width = clamp(Math.round(num(w.width, 0)), 0, 30000);
    const height = clamp(Math.round(num(w.height, 0)), 0, 12000);
    const cols = clamp(Math.round(num(w.cols, 1)), 1, 12);
    const rows = clamp(Math.round(num(w.rows, 1)), 1, 6);
    const finish = FINISHES[w.finish] ? w.finish : 'white';
    const glass = GLASS[w.glass] ? w.glass : 'lam1038';
    const customCols = !!parseSplits(w.colWidths, width, cols);
    const customRows = !!parseSplits(w.rowHeights, height, rows);
    const colW = parseSplits(w.colWidths, width, cols) || Array(cols).fill(width / cols);
    const rowH = parseSplits(w.rowHeights, height, rows) || Array(rows).fill(height / rows);
    const types = [];
    for (let c = 0; c < cols; c++) types.push(PANEL_TYPES[(w.types || [])[c]] ? w.types[c] : 'fixed');
    const hinges = [];   // side a single door is hinged on, viewed from outside
    for (let c = 0; c < cols; c++) hinges.push((w.hinges || [])[c] === 'R' ? 'R' : 'L');
    const folds = [];    // panels in a bifold; defaults to about 800 mm each
    for (let c = 0; c < cols; c++) { const f = Math.round(num((w.folds || [])[c], 0)); folds.push(clamp(f >= 2 ? f : Math.round(colW[c] / 800), 2, 8)); }
    const doorH = rowH[rows - 1];   // a door fills the bottom row of its column
    return {
      name: String(w.name || '').slice(0, 60), qty: clamp(Math.round(num(w.qty, 1)), 1, 99),
      width, height, cols, rows, finish, glass, colW, rowH, customCols, customRows, types, hinges, folds, doorH,
    };
  }

  // Everything one window needs: cut lengths by section, glass panes, door leaves
  function takeoff(n) {
    const cuts = {};
    const add = (code, len) => { if (len > 0) (cuts[code] ||= []).push(len); };
    const isDoor = c => n.types[c] !== 'fixed';
    const panes = [];   // [w, h] in mm of glass
    let leaves = 0, doors = 0, doubles = 0, fixedPanels = 0;
    let bifolds = 0, bfLeaves = 0, bfHinges = 0, bfCarriers = 0, bfEnds = 0;
    const warnings = [];

    add('ME1', n.width); add('ME1', n.height); add('ME1', n.height);
    // sill under runs of fixed panels, threshold under each door
    let run = 0;
    for (let c = 0; c <= n.cols; c++) {
      if (c < n.cols && !isDoor(c)) { run += n.colW[c]; continue; }
      if (run > 0) { add('ME2', run); add('ME3', run); run = 0; }
      if (c < n.cols) add(n.types[c] === 'bifold' ? 'MFE23' : 'AS2366', n.colW[c]);
    }
    // mullions: split pair between fixed panels, frame + adaptor beside a door
    for (let c = 1; c < n.cols; c++) {
      if (isDoor(c - 1) || isDoor(c)) { add('ME1', n.height); add('ME4', n.height); }
      else { add('ME10', n.height); add('ME11', n.height); }
    }
    for (let r = 0; r < n.rows - 1; r++) for (const cw of n.colW) add('ME25', cw);

    for (let c = 0; c < n.cols; c++) {
      const cw = n.colW[c];
      const lastFixedRow = isDoor(c) ? n.rows - 1 : n.rows;
      for (let r = 0; r < lastFixedRow; r++) { panes.push([cw, n.rowH[r]]); fixedPanels++; }
      if (!isDoor(c)) continue;
      const dh = n.doorH;
      if (n.types[c] === 'bifold') {
        const N = n.folds[c], lw = cw / N, rail = lw - 150;
        bifolds++; bfLeaves += N;
        bfHinges += Math.ceil((N - 1) / 2); bfCarriers += Math.floor((N - 1) / 2); if (N % 2 === 0) bfEnds++;
        add('MFE1', cw); add('MFE5', dh); add('MFE5', dh);
        for (let k = 0; k < N; k++) {
          add('SE70', dh); add('SE70', dh);
          add('SE25', rail); add('SE25', rail); add('SE12', rail); add('SE12', rail);
          panes.push([Math.max(0, lw - 130), Math.max(0, dh - 150)]);
        }
        if (lw > 1000) warnings.push(`Bifold panels ${Math.round(lw)} mm wide are over the 1000 mm the SE70 stile tables cover. Add a panel.`);
        if (lw < 500) warnings.push(`Bifold panels ${Math.round(lw)} mm wide are very narrow. Use fewer panels.`);
        if (dh > 3000) warnings.push('The bifold is over the 3000 mm height the stile tables cover.');
        if (dh < 1900) warnings.push(`The bifold is only ${Math.round(dh)} mm high. Check the panel heights.`);
        continue;
      }
      const pair = n.types[c] === 'double';
      const lw = pair ? cw / 2 : cw;
      doors++; if (pair) doubles++;
      add('ME7', dh); add('ME7', dh); add('ME7', cw);
      for (let k = 0; k < (pair ? 2 : 1); k++) {
        leaves++;
        add('SE24', dh);
        add(pair && k === 1 ? 'SE48' : 'SE22', dh);
        const rail = lw - 150;                     // manual: rail length = door width - 150
        add('SE25', rail); add('SE25', rail);
        add('SE12', rail); add('SE12', rail);
        panes.push([Math.max(0, lw - 130), Math.max(0, dh - 150)]);   // manual: glass width = door width - 130
      }
      if (lw > 1100) warnings.push(`A door leaf ${Math.round(lw)} mm wide is over the 1100 mm limit for a hinged Swan Evo door.`);
      if (lw < 600) warnings.push(`A door leaf ${Math.round(lw)} mm wide is very narrow. Check the panel width.`);
      if (dh > 3000) warnings.push('The door is over the 3000 mm height limit.');
      if (dh < 1900) warnings.push(`The door is only ${Math.round(dh)} mm high. Check the panel heights.`);
    }
    return { cuts, panes, leaves, doors, doubles, fixedPanels, bifolds, bfLeaves, bfHinges, bfCarriers, bfEnds, warnings };
  }

  // How many 6.5 m bars a set of cut lengths needs (first fit, longest first)
  function packBars(lengths) {
    const pieces = [];
    let overLength = false;
    for (const L of lengths) {
      if (L <= 0) continue;
      if (L > BAR_MM) {
        overLength = true;
        const k = Math.ceil(L / BAR_MM);
        for (let i = 0; i < k; i++) pieces.push(L / k);
      } else pieces.push(L);
    }
    pieces.sort((a, b) => b - a);
    const bars = [];
    for (const p of pieces) {
      let placed = false;
      for (let i = 0; i < bars.length; i++) {
        if (bars[i] >= p) { bars[i] -= p + KERF_MM; placed = true; break; }
      }
      if (!placed) bars.push(BAR_MM - p - KERF_MM);
    }
    return { bars: bars.length, usedMm: pieces.reduce((a, b) => a + b, 0), overLength };
  }

  const ZERO = { panels: 0, doors: 0, leaves: 0, area: 0, gasketM: 0, alu: 0, gasket: 0, glass: 0, glassRate: 0, hardware: 0, sundries: 0, fabH: 0, insH: 0, labour: 0, cost: 0, sell: 0 };

  // Cost and sell price for one line (a window type x qty)
  function priceLine(w, s) {
    const n = normalise(w);
    const valid = n.width >= 300 && n.height >= 300;
    const out = Object.assign({ n, valid, parts: [], hardwareItems: [], warnings: [] }, ZERO);
    if (!valid) return out;
    const uplift = 1 + num(s.upliftPct, 0) / 100;
    const t = takeoff(n);
    out.warnings.push(...t.warnings);

    let alu = 0;
    for (const code of Object.keys(t.cuts)) {
      const part = PARTS[code];
      const lengths = [];
      for (let q = 0; q < n.qty; q++) lengths.push(...t.cuts[code]);
      const pk = packBars(lengths);
      const listPrice = part.price[n.finish];
      const cost = pk.bars * listPrice * uplift;
      alu += cost;
      if (pk.overLength) out.warnings.push(code + ' is longer than a 6.5 m bar and needs a join.');
      out.parts.push({ code, desc: part.desc, finish: FINISHES[n.finish], pieces: lengths.length, metres: r2(pk.usedMm / 1000), bars: pk.bars, listPrice, cost: r2(cost) });
    }

    let area = 0, perim = 0, bigPane = false;
    for (const [pw, ph] of t.panes) { area += pw * ph / 1e6; perim += 2 * (pw + ph) / 1000; if (pw > 2400 && ph > 2400) bigPane = true; }
    if (bigPane) out.warnings.push('A pane is over 2.4 m both ways. Check glass size and thickness.');
    area *= n.qty; perim *= n.qty;
    const gasketM = perim * 2;
    const gasket = gasketM * GASKET.perM * uplift;
    const glassRate = num(s.glass && s.glass[n.glass], 0);
    const glass = area * glassRate;

    let hardware = 0;
    {
      const counts = { leaf: t.leaves, door: t.doors, double: t.doubles, bifold: t.bifolds, bfHinge: t.bfHinges, bfCarrier: t.bfCarriers, bfEnd: t.bfEnds };
      for (const h of (Array.isArray(s.hardware) ? s.hardware : [])) {
        const mult = counts[h.per] || 0;
        const qty = Math.max(0, num(h.qty, 0)) * mult * n.qty;
        if (!qty) continue;
        const cost = qty * Math.max(0, num(h.price, 0)) * uplift;
        hardware += cost;
        out.hardwareItems.push({ name: String(h.name || ''), code: String(h.code || ''), qty, price: num(h.price, 0), cost: r2(cost) });
      }
    }

    const sundries = (alu + gasket + glass + hardware) * num(s.sundriesPct, 0) / 100;
    const fabH = (num(s.fabBase, 0) + num(s.fabPerPanel, 0) * t.fixedPanels + num(s.fabPerDoor, 0) * (t.leaves + t.bfLeaves)) * n.qty;
    const insH = (num(s.installBase, 0) + num(s.installPerPanel, 0) * t.fixedPanels + num(s.installPerDoor, 0) * (t.leaves + t.bfLeaves)) * n.qty;
    const labour = (fabH + insH) * num(s.labourRate, 0);
    const cost = alu + gasket + glass + hardware + sundries + labour;
    const m = clamp(num(s.marginPct, 0), 0, 90) / 100;
    return Object.assign(out, {
      panels: t.fixedPanels, doors: t.doors, leaves: t.leaves, area: r2(area), gasketM: r2(gasketM),
      alu: r2(alu), gasket: r2(gasket), glass: r2(glass), glassRate, hardware: r2(hardware), sundries: r2(sundries),
      fabH: r2(fabH), insH: r2(insH), labour: r2(labour), cost: r2(cost), sell: r2(cost / (1 - m)),
    });
  }

  // Whole quote. override = final ex GST price typed by the user, or '' / null
  function priceQuote(lines, settings, discountPct, override) {
    const priced = lines.map(l => priceLine(l, settings));
    const sum = k => r2(priced.reduce((a, p) => a + p[k], 0));
    const cost = sum('cost');
    const sell = sum('sell');
    const disc = clamp(num(discountPct, 0), 0, 100);
    const afterDiscount = sell * (1 - disc / 100);
    const step = Math.max(1, num(settings.roundTo, 1));
    const suggested = Math.round(afterDiscount / step) * step;
    const ov = override === '' || override == null ? null : num(override, null);
    const final = ov != null && ov >= 0 ? ov : suggested;
    const gst = r2(final * num(settings.gstPct, 0) / 100);
    return {
      priced, cost, sell, discountPct: disc, discount: r2(sell - afterDiscount), suggested, final,
      overridden: ov != null && ov >= 0 && ov !== suggested,
      gst, total: r2(final + gst),
      profit: r2(final - cost), actualMarginPct: final > 0 ? r2((final - cost) / final * 100) : 0,
      alu: sum('alu'), gasket: sum('gasket'), glass: sum('glass'), hardware: sum('hardware'), sundries: sum('sundries'), labour: sum('labour'),
    };
  }

  const api = { BAR_MM, FINISHES, SYSTEM, PARTS, GASKET, GLASS, PANEL_TYPES, DEFAULT_HARDWARE, DEFAULT_SETTINGS, normalise, takeoff, packBars, priceLine, priceQuote, parseSplits };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Engine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
