{
const $ = id => document.getElementById(id);
const DEF = { ret: 12, hold: 15, lump_on: false, lump_amt: 100000, sip_on: true, sip_amt: 10000, sip_yrs: 15, step_pct: 0,
  swp_on: false, swp_amt: 30000, swp_yrs: 20, swp_inc: 0, swp_ret: 8, infl_on: false, infl_rate: 6 };
const KEY = 'mfplan-v2';
let S = { ...DEF };
try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s) S = { ...DEF, ...s }; } catch (e) {}

const nf = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const rs = v => '₹' + nf.format(Math.round(v));
const sh = v => { const a = Math.abs(v); return a >= 1e7 ? '₹' + (v / 1e7).toFixed(2) + ' Cr' : a >= 1e5 ? '₹' + (v / 1e5).toFixed(2) + ' L' : rs(v); };
const words = v => { v = +v || 0; const t = (x, d) => x.toFixed(d).replace(/\.?0+$/, ''); return v >= 1e7 ? t(v / 1e7, 2) + ' crore' : v >= 1e5 ? t(v / 1e5, 2) + ' lakh' : v >= 1e3 ? t(v / 1e3, 1) + ' thousand' : ''; };
const yrs = n => n + (n === 1 ? ' year' : ' years');
const keys = Object.keys(DEF);

function load() { for (const k of keys) { const el = $(k); if (el.type === 'checkbox') el.checked = !!S[k]; else el.value = S[k]; } }
function read() { for (const k of keys) { const el = $(k); S[k] = el.type === 'checkbox' ? el.checked : Math.max(0, parseFloat(el.value) || 0); } }
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }

// Step-up is just a % on the monthly SIP; the engine's step-up stream handles it.
function params() {
  const step = S.sip_on && S.step_pct > 0;
  return { lump: { on: S.lump_on, amt: S.lump_amt },
    sip: { on: S.sip_on && !step, amt: S.sip_amt, yrs: S.sip_yrs },
    step: { on: step, amt: S.sip_amt, pct: S.step_pct, yrs: S.sip_yrs },
    ret: S.ret, hold: S.hold, conv: 'eff', infl: { on: S.infl_on, rate: S.infl_rate },
    swp: { on: S.swp_on, amt: S.swp_amt, yrs: S.swp_yrs, inc: S.swp_inc, ret: S.swp_ret } };
}

// Light UI sync: card on/off, number-in-words hints, step-up hint, summary chips.
function sync() {
  read(); save();
  document.querySelectorAll('.card[data-k]').forEach(c => c.classList.toggle('on', !!S[c.dataset.k + '_on']));
  document.querySelectorAll('[data-w]').forEach(h => { h.textContent = words($(h.dataset.w).value); });
  const lastYr = Math.max(1, Math.ceil(S.sip_yrs));
  $('step_hint').textContent = S.step_pct > 0
    ? 'Year 1: ' + rs(S.sip_amt) + '/month → year ' + lastYr + ': ' + rs(S.sip_amt * Math.pow(1 + S.step_pct / 100, lastYr - 1)) + '/month'
    : 'Leave at 0 to pay the same amount every month';
  const c = [['basic', S.ret + '% · ' + yrs(S.hold)]];
  if (S.lump_on) c.push(['lump', sh(S.lump_amt) + ' lumpsum']);
  if (S.sip_on) c.push(['sip', sh(S.sip_amt) + '/mo SIP' + (S.step_pct ? ' +' + S.step_pct + '%/yr' : '')]);
  if (S.swp_on) c.push(['swp', 'Withdraw ' + sh(S.swp_amt) + '/mo' + (S.swp_inc ? ' +' + S.swp_inc + '%/yr' : '')]);
  if (S.infl_on) c.push(['infl', 'Inflation ' + S.infl_rate + '%']);
  $('chips').innerHTML = c.map(x => '<span class="chip c-' + x[0] + '"><i></i>' + x[1] + '</span>').join('');
  $('err').textContent = '';
}

/* ---------- Screens ---------- */
let mode = 'setup';
function showResults() {
  sync();
  if (!(S.lump_on && S.lump_amt > 0) && !(S.sip_on && S.sip_amt > 0 && S.sip_yrs > 0)) {
    $('err').textContent = 'Turn on Lumpsum or Monthly SIP and enter an amount to see results.'; return;
  }
  if (mode === 'setup') {
    mode = 'results'; document.body.className = 'results';
    $('drawerIn').appendChild($('frm'));
    $('setupView').hidden = true; $('resView').hidden = false; $('bar').hidden = false;
    window.scrollTo(0, 0);
  } else if (!$('drawer').hidden) window.scrollTo({ top: 0, behavior: 'smooth' });
  setDrawer(false); run();
}
function setDrawer(open) {
  $('drawer').hidden = !open;
  document.body.classList.toggle('lock', open);
  if (open) $('drawer').scrollTop = 0;
  $('barBtn').setAttribute('aria-expanded', open);
  $('barBtn').querySelector('.et').textContent = open ? 'Close' : 'Edit';
}

/* ---------- Results ----------
   Every amount is shown in actual rupees (what your statement shows).
   With inflation on, a "today's money" value is added next to it — never swapped in. */
let R = null, Y = [];
const today = (v, m) => v / R.defl(m);

// One summary row per year: stage, monthly amount, yearly flow, totals, value.
function years() {
  const r = R.rows, T = R.H + R.W, out = [];
  for (let y = 1; (y - 1) * 12 < T; y++) {
    const s = (y - 1) * 12, e = Math.min(y * 12, T);
    let pin = 0, w = 0; for (let m = s + 1; m <= e; m++) { pin += r[m].c; w += r[m].w; }
    const stage = e <= R.H ? (pin > 0 ? 'Investing' : 'Growing') : 'Withdrawing';
    const monthly = stage === 'Investing' ? r[s + 1].c : stage === 'Withdrawing' ? r[Math.max(s + 1, R.H + 1)].w : 0;
    const val = r[e].bal, own = Math.min(val, Math.max(0, r[e].inv - r[e].wd));
    out.push({ y, e, stage, monthly, pin, w, inv: r[e].inv, wd: r[e].wd, val, own, growth: val - own });
  }
  return out;
}

function run() {
  R = simulate(params()); Y = years();
  const H = R.H, infl = S.infl_on, gain = R.corpus - R.inv;

  $('hLbl').textContent = 'Your money after ' + yrs(H / 12);
  $('hBig').textContent = sh(R.corpus);
  $('hSub').textContent = infl
    ? 'Worth about ' + sh(today(R.corpus, H)) + ' in today’s money, after ' + S.infl_rate + '% yearly inflation.'
    : (R.inv ? 'Every ₹1 you put in grows to ₹' + (R.corpus / R.inv).toFixed(2) + '.' : '');
  const st = [['inv', 'You invest', sh(R.inv)], ['val', 'You earn', sh(gain)]];
  if (R.W) st.push(['wd', 'You withdraw', sh(R.wd)], ['off', 'Left at the end', sh(R.final)]);
  $('stats').innerHTML = st.map(x => '<div class="stat"><span><i class="k-' + x[0] + '"></i>' + x[1] + '</span><b>' + x[2] + '</b></div>').join('');

  const n = [], sipY = S.sip_on ? S.sip_yrs : 0;
  if (sipY > S.hold) n.push('Your SIP runs for ' + yrs(sipY) + ', longer than the ' + yrs(S.hold) + ' you stay invested, so the plan uses ' + yrs(H / 12) + '.');
  if (!R.inv) n.push('Turn on Lumpsum or Monthly SIP to see results.');
  $('note').textContent = n.join(' ');

  donut(); swp(); table(); draw();
}

/* ---------- Donut: where the money comes from (and where it goes) ---------- */
function donut() {
  const lump = R.src.lump, sip = R.src.sip + R.src.step;
  const total = R.wd + R.final, ret = Math.max(0, total - R.inv);
  const seg = [['Lumpsum you put in', lump, '--lumpc'], ['SIPs you put in', sip, '--inv'], ['Returns earned', ret, '--val']].filter(s => s[1] > 0);
  const sum = seg.reduce((a, s) => a + s[1], 0) || 1;
  const r = 80, C = 2 * Math.PI * r, gap = seg.length > 1 ? 3 : 0;
  let off = 0, arcs = '';
  seg.forEach((s, i) => {
    const len = s[1] / sum * C;
    arcs += '<circle class="s" data-i="' + i + '" cx="100" cy="100" r="' + r + '" fill="none" stroke="var(' + s[2] + ')" stroke-width="28" stroke-dasharray="'
      + Math.max(0, len - gap).toFixed(2) + ' ' + C.toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 100 100)"><title>' + s[0] + ': ' + rs(s[1]) + '</title></circle>';
    off += len;
  });
  const center = (a, b) => '<text x="100" y="94" text-anchor="middle" font-size="13" fill="var(--mut)">' + a + '</text><text x="100" y="118" text-anchor="middle" font-size="22" font-weight="700" font-family="Space Grotesk,sans-serif" fill="var(--ink)">' + b + '</text>';
  const row = (c, name, v, cls) => '<div class="dl' + (cls ? ' ' + cls : '') + '"><i style="background:var(' + c + ')"></i><span>' + name + '</span><b>' + sh(v) + '</b><em>' + (cls === 'tot' ? '' : Math.round(v / sum * 100) + '%') + '</em></div>';
  let leg = seg.map((s, i) => row(s[2], s[0], s[1]).replace('class="dl"', 'class="dl" data-i="' + i + '"')).join('')
    + '<div class="dl tot"><i style="background:transparent"></i><span>Total</span><b>' + sh(total) + '</b><em></em></div>';
  if (R.W) leg += '<div class="dsub">Where it goes</div>'
    + '<div class="dl"><i style="background:var(--wd)"></i><span>Withdrawn as income</span><b>' + sh(R.wd) + '</b><em>' + Math.round(R.wd / (total || 1) * 100) + '%</em></div>'
    + '<div class="dl"><i style="background:var(--off)"></i><span>Still invested at the end</span><b>' + sh(R.final) + '</b><em>' + Math.round(R.final / (total || 1) * 100) + '%</em></div>';
  $('donut').innerHTML = '<svg class="donut" viewBox="0 0 200 200" role="img" aria-label="Breakdown of total money">' + arcs + '<g id="dc">' + center('Total', sh(total)) + '</g></svg><div class="dleg">' + leg + '</div>';
  const svgD = $('donut').querySelector('.donut'), dc = $('dc');
  const focus = i => { svgD.classList.toggle('hov', i !== null); svgD.querySelectorAll('circle.s').forEach(c => c.classList.toggle('act', +c.dataset.i === i));
    const s = seg[i]; dc.innerHTML = i === null ? center('Total', sh(total)) : center(s[0].replace(' you put in', ''), sh(s[1])); };
  let picked = null;
  $('donut').querySelectorAll('[data-i]').forEach(el => {
    el.addEventListener('mouseenter', () => focus(+el.dataset.i)); el.addEventListener('mouseleave', () => focus(picked));
    el.addEventListener('click', () => { picked = picked === +el.dataset.i ? null : +el.dataset.i; focus(picked); }); // tap on phones
  });
}

/* ---------- SWP panel ---------- */
function swp() {
  const el = $('swpBody');
  if (!R.W) {
    el.innerHTML = '<p class="empty">Want a monthly income from this money? <button type="button" class="lnk" id="swpOn">Turn on withdrawals</button></p>'
      + '<div class="kv" style="margin-top:10px"><span>You could take this every month, forever, without touching the principal</span><b>' + rs(R.perpetual) + '</b></div>';
    $('swpOn').onclick = () => { $('swp_on').checked = true; sync(); run(); setDrawer(true); $('swp_amt').focus(); };
    return;
  }
  const yW = R.W / 12, ok = !R.depleted, lastY = Y[Y.length - 1];
  const icon = ok ? '<svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M12 8v5M12 17h0M10.3 3.9L2 18a2 2 0 0 0 1.7 3h16.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg>';
  const msg = ok ? 'Lasts the full ' + yrs(yW) + ', with ' + sh(R.final) + ' left over.' : 'Money runs out in year ' + Math.ceil(R.depleted / 12) + ' of ' + yW + '.';
  const lastMonthly = ok ? lastY.monthly : R.lastW;
  let h = '<div class="status ' + (ok ? 'ok' : 'bad') + '">' + icon + '<span>' + msg + '</span></div>'
    + '<div class="kv"><span>Monthly income, first year</span><b>' + rs(R.firstW) + '</b></div>'
    + (S.swp_inc ? '<div class="kv"><span>Monthly income, ' + (ok ? 'last year' : 'last payment') + '</span><b>' + rs(lastMonthly) + '</b></div>' : '')
    + '<div class="kv"><span>Total withdrawn</span><b>' + sh(R.wd) + '</b></div>'
    + '<div class="kv"><span>Most you can take and last ' + yrs(yW) + '</span><span><b>' + rs(R.sustain) + '</b><button type="button" class="use" id="useMax">Use</button></span></div>'
    + '<div class="kv"><span>Take forever without touching principal</span><b>' + rs(R.perpetual) + '</b></div>';
  if (S.infl_on) {
    const t0 = today(R.firstW, R.H);
    h += '<div class="info">In today’s money, your first ' + rs(R.firstW) + ' buys what about ' + rs(t0) + ' buys now.'
      + (S.swp_inc < S.infl_rate ? ' Your income rises ' + S.swp_inc + '% a year but prices rise ' + S.infl_rate + '%, so it buys a little less each year.' : '') + '</div>';
  }
  el.innerHTML = h;
  $('useMax').onclick = () => { $('swp_amt').value = Math.floor(R.sustain); sync(); run(); };
}

/* ---------- Year-by-year table (actual rupees) ---------- */
function table() {
  const infl = S.infl_on;
  $('th').innerHTML = '<tr><th>Year</th><th>Stage</th><th>Per month</th><th>This year</th><th>Total invested</th><th>Value at year end</th>' + (infl ? '<th>In today’s money</th>' : '') + '</tr>';
  const tag = (t, c) => '<span class="tag" style="--c:var(' + c + ')">' + t + '</span>';
  const col = { Investing: '--inv', Growing: '--val', Withdrawing: '--wd' };
  const out = [];
  if (R.rows[0].bal) out.push('<tr><td>0</td><td>' + tag('Start', '--lumpc') + '</td><td>–</td><td>+' + sh(R.rows[0].bal) + '</td><td>' + sh(R.rows[0].inv) + '</td><td>' + sh(R.rows[0].bal) + '</td>' + (infl ? '<td class="mut">' + sh(R.rows[0].bal) + '</td>' : '') + '</tr>');
  for (const y of Y) {
    const flow = y.stage === 'Investing' ? '+' + sh(y.pin) : y.stage === 'Withdrawing' ? '−' + sh(y.w) : '–';
    out.push('<tr><td>' + y.y + '</td><td>' + tag(y.stage, col[y.stage]) + '</td><td>' + (y.monthly ? rs(y.monthly) : '–') + '</td><td>' + flow + '</td><td>' + sh(y.inv) + '</td><td>' + sh(y.val) + '</td>'
      + (infl ? '<td class="mut">' + sh(today(y.val, y.e)) + '</td>' : '') + '</tr>');
  }
  $('tb').innerHTML = out.join('');
}

/* ---------- Bar chart: value at each year end = your money + growth ---------- */
const svg = $('chart'), tip = $('tip');
function draw() {
  if (!R || mode !== 'results' || !Y.length) return;
  const W = svg.clientWidth, Ht = svg.clientHeight; if (!W) return;
  const infl = S.infl_on, small = W < 520, n = Y.length;
  const top = Math.max(1, ...Y.map(y => y.val)), stp = nice(top / 4), ymax = stp * Math.ceil(top * 1.08 / stp);
  const pl = small ? 52 : 64, pr = 8, pt = 34, pb = 26, iw = W - pl - pr, ih = Ht - pt - pb;
  const bw = iw / n, gap = bw > 10 ? Math.min(6, bw * .25) : bw > 4 ? 1 : 0, w = bw - gap;
  const X = i => pl + i * bw + gap / 2, Yp = v => pt + ih - v / ymax * ih;
  const rTop = (x, y, ww, hh) => { if (hh <= 0) return ''; const r = Math.min(3, ww / 2, hh); return 'M' + x + ',' + (y + hh) + 'V' + (y + r) + 'Q' + x + ',' + y + ' ' + (x + r) + ',' + y + 'H' + (x + ww - r) + 'Q' + (x + ww) + ',' + y + ' ' + (x + ww) + ',' + (y + r) + 'V' + (y + hh) + 'Z'; };
  let g = '';
  for (let v = 0; v <= ymax + 1e-6; v += stp) g += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + Yp(v) + '" y2="' + Yp(v) + '" stroke="var(--line)"/><text x="' + (pl - 8) + '" y="' + (Yp(v) + 4) + '" text-anchor="end" font-size="12" fill="var(--mut)">' + (v ? sh(v).replace('.00', '') : '0') + '</text>';
  // Stage bands across the top: Investing / Growing / Withdrawing
  const bands = []; Y.forEach((y, i) => { const b = bands[bands.length - 1]; if (b && b.s === y.stage) b.to = i; else bands.push({ s: y.stage, from: i, to: i }); });
  const col = { Investing: '--inv', Growing: '--val', Withdrawing: '--wd' };
  bands.forEach((b, k) => {
    const x0 = pl + b.from * bw, x1 = pl + (b.to + 1) * bw, len = b.to - b.from + 1;
    g += '<rect x="' + (x0 + 1) + '" y="4" width="' + Math.max(0, x1 - x0 - 2) + '" height="20" rx="5" fill="var(' + col[b.s] + ')" opacity=".14"/>';
    // Longest label that fits: "Investing · 15 yrs" → "Investing · 15y" → "Investing" → "Invest" → nothing
    const short = { Investing: 'Invest', Growing: 'Grow', Withdrawing: 'Withdraw' }[b.s];
    const label = [b.s + ' · ' + len + (len === 1 ? ' yr' : ' yrs'), b.s + ' · ' + len + 'y', b.s, short].find(t => x1 - x0 - 8 > t.length * 6.6);
    if (label) g +='<text x="' + ((x0 + x1) / 2) + '" y="18" text-anchor="middle" font-size="12" font-weight="600" fill="var(--ink)">' + label + '</text>';
    if (k) g += '<line x1="' + x0 + '" x2="' + x0 + '" y1="4" y2="' + (pt + ih) + '" stroke="var(--mut)" stroke-dasharray="3 4" opacity=".6"/>';
  });
  // Bars
  Y.forEach((y, i) => {
    const x = X(i), yOwn = Yp(y.own), yVal = Yp(y.val), sep = y.growth > 0 && y.own > 0 && w > 4 ? 2 : 0;
    g += '<g class="bb" data-i="' + i + '">';
    if (y.growth > 0) {
      g += '<path d="' + rTop(x, yVal, w, Math.max(0, yOwn - yVal - sep)) + '" fill="var(--val)"/>';
      if (y.own > 0) g += '<rect x="' + x + '" y="' + yOwn + '" width="' + w + '" height="' + Math.max(0, Yp(0) - yOwn) + '" fill="var(--inv)"/>';
    } else g += '<path d="' + rTop(x, yOwn, w, Yp(0) - yOwn) + '" fill="var(--inv)"/>';
    g += '</g>';
  });
  // Today's-money line
  if (infl) g += '<path d="' + Y.map((y, i) => (i ? 'L' : 'M') + (X(i) + w / 2).toFixed(1) + ',' + Yp(today(y.val, y.e)).toFixed(1)).join('') + '" fill="none" stroke="var(--ink)" stroke-width="2" stroke-dasharray="5 4"/>';
  // Peak label
  let pk = 0; Y.forEach((y, i) => { if (y.val > Y[pk].val) pk = i; });
  const px = Math.min(Math.max(X(pk) + w / 2, pl + 40), W - pr - 40);
  g += '<text x="' + px + '" y="' + (Yp(Y[pk].val) - 7) + '" text-anchor="middle" font-size="12.5" font-weight="700" fill="var(--ink)">' + (pk === n - 1 ? '' : 'Peak ') + sh(Y[pk].val) + '</text>';
  // X labels
  const ys = Math.max(1, Math.ceil(n / (small ? 6 : 12)));
  Y.forEach((y, i) => { if (y.y % ys === 0 || i === 0) g += '<text x="' + (X(i) + w / 2) + '" y="' + (Ht - 7) + '" text-anchor="middle" font-size="12" fill="var(--mut)">' + (small ? y.y : 'Yr ' + y.y) + '</text>'; });
  g += '<rect id="hl" y="' + pt + '" height="' + ih + '" fill="var(--ink)" opacity=".07" style="display:none" rx="3"/><rect id="hit" x="' + pl + '" y="0" width="' + iw + '" height="' + Ht + '" fill="transparent"/>';
  svg.innerHTML = g;
  $('legR').style.display = infl ? '' : 'none';

  const hit = svg.querySelector('#hit'), hl = svg.querySelector('#hl');
  const mv = e => {
    const bx = svg.getBoundingClientRect(), cx = (e.touches ? e.touches[0].clientX : e.clientX) - bx.left;
    const i = Math.max(0, Math.min(n - 1, Math.floor((cx - pl) / bw))), y = Y[i];
    hl.style.display = ''; hl.setAttribute('x', pl + i * bw); hl.setAttribute('width', bw);
    const line = (c, k, v) => '<br><i style="background:var(' + c + ')"></i>' + k + ' <b>' + rs(v) + '</b>';
    tip.innerHTML = '<b>Year ' + y.y + '</b> · ' + y.stage
      + '<br>Value <b>' + rs(y.val) + '</b>'
      + line('--inv', 'Your money', y.own) + line('--val', 'Growth', y.growth)
      + (y.stage === 'Investing' ? '<br>Paid in this year ' + rs(y.pin) : '')
      + (y.stage === 'Withdrawing' ? '<br>Withdrawn this year ' + rs(y.w) + ' (' + rs(y.monthly) + '/mo)' : '')
      + (infl ? '<br><span style="color:var(--mut)">In today’s money ' + rs(today(y.val, y.e)) + '</span>' : '');
    tip.style.display = 'block'; const tw = tip.offsetWidth, x = pl + (i + .5) * bw;
    let left = x + 14 + tw > W - 4 ? x - tw - 14 : x + 14;
    tip.style.left = Math.max(4, Math.min(left, W - tw - 4)) + 'px'; tip.style.top = pt + 'px';
  };
  hit.addEventListener('mousemove', mv); hit.addEventListener('touchmove', mv, { passive: true }); hit.addEventListener('touchstart', mv, { passive: true });
  hit.addEventListener('mouseleave', () => { tip.style.display = 'none'; hl.style.display = 'none'; });
}
function nice(x) { const p = Math.pow(10, Math.floor(Math.log10(x))), f = x / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; }
new ResizeObserver(draw).observe(svg);
// On touch screens the tooltip has no "mouse leave", so hide it a moment after the finger lifts.
let tipT = 0;
svg.addEventListener('touchstart', () => clearTimeout(tipT), { passive: true });
svg.addEventListener('touchend', () => { clearTimeout(tipT); tipT = setTimeout(() => { tip.style.display = 'none'; const h = svg.querySelector('#hl'); if (h) h.style.display = 'none'; }, 2500); }, { passive: true });

/* ---------- Events ---------- */
let raf = 0;
$('frm').addEventListener('input', () => { sync(); if (mode === 'results') { cancelAnimationFrame(raf); raf = requestAnimationFrame(run); } });
$('frm').addEventListener('submit', e => { e.preventDefault(); showResults(); });
$('reset').addEventListener('click', () => { S = { ...DEF }; load(); sync(); if (mode === 'results') run(); });
$('barBtn').addEventListener('click', () => setDrawer($('drawer').hidden));
document.addEventListener('keydown', e => { if (e.key === 'Escape' && mode === 'results' && !$('drawer').hidden) { setDrawer(false); $('barBtn').focus(); } });

load(); sync();
}
