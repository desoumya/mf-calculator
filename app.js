{
const $ = id => document.getElementById(id);
const copy = o => JSON.parse(JSON.stringify(o));
const DEF = { age: 30, plan_age: 85, ret: 12,
  lump_on: false, lump_amt: 100000,
  sip_on: true, sip_amt: 15000, sip_until: 55, step_pct: 10,
  swp_on: true, swp_age: 55, swp_amt: 50000, swp_inc: 5, swp_ret: 8,
  big_on: false, big: [{ age: 45, amt: 1000000 }],
  infl_on: false, infl_rate: 6 };
const KEY = 'mfplan-v3';
let S = copy(DEF);
try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s) S = { ...copy(DEF), ...s }; } catch (e) {}
if (!Array.isArray(S.big)) S.big = copy(DEF.big);

const nf = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const rs = v => '₹' + nf.format(Math.round(v));
const sh = v => { const a = Math.abs(v); return a >= 1e7 ? '₹' + (v / 1e7).toFixed(2) + ' Cr' : a >= 1e5 ? '₹' + (v / 1e5).toFixed(2) + ' L' : rs(v); };
const words = v => { v = +v || 0; const t = (x, d) => x.toFixed(d).replace(/\.?0+$/, ''); return v >= 1e7 ? t(v / 1e7, 2) + ' crore' : v >= 1e5 ? t(v / 1e5, 2) + ' lakh' : v >= 1e3 ? t(v / 1e3, 1) + ' thousand' : ''; };
const yrs = n => { n = Math.round(n * 10) / 10; return n + (n === 1 ? ' year' : ' years'); };
const keys = Object.keys(DEF).filter(k => k !== 'big');

/* ---------- Form <-> state ---------- */
function load() { for (const k of keys) { const el = $(k); if (el.type === 'checkbox') el.checked = !!S[k]; else el.value = S[k]; } renderBig(); }
function read() {
  for (const k of keys) { const el = $(k); S[k] = el.type === 'checkbox' ? el.checked : Math.max(0, parseFloat(el.value) || 0); }
  S.big = [...$('bigList').querySelectorAll('.bigrow')].map(r => ({ age: parseFloat(r.querySelector('.b-age').value) || 0, amt: Math.max(0, parseFloat(r.querySelector('.b-amt').value) || 0) }));
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }

function renderBig() {
  const list = S.big.length ? S.big : [{ age: '', amt: '' }];
  $('bigList').innerHTML = list.map(b => '<div class="bigrow">'
    + '<div class="in"><b>at age</b><input class="b-age" type="number" min="1" max="100" step="1" inputmode="numeric" aria-label="At age" placeholder="45" value="' + (b.age || '') + '"></div>'
    + '<div class="in amt"><b>₹</b><input class="b-amt" type="number" min="0" step="10000" inputmode="numeric" aria-label="Amount to withdraw" placeholder="10,00,000" value="' + (b.amt || '') + '"></div>'
    + '<button type="button" class="rm" aria-label="Remove this withdrawal">×</button><span class="hint"></span></div>').join('');
}

function params() {
  return { age: S.age, planAge: S.plan_age, ret: S.ret, conv: 'eff',
    lump: { on: S.lump_on, amt: S.lump_amt },
    sip: { on: S.sip_on, amt: S.sip_amt, untilAge: S.sip_until, step: S.step_pct },
    swp: { on: S.swp_on, startAge: S.swp_age, amt: S.swp_amt, inc: S.swp_inc, ret: S.swp_ret },
    big: { on: S.big_on, items: S.big.filter(b => b.amt > 0 && b.age > 0) },
    infl: { on: S.infl_on, rate: S.infl_rate } };
}

/* ---------- Validation: every age is checked against your age today ---------- */
function hint(id, text, bad) { const h = $(id); h.textContent = text; h.classList.toggle('bad', !!bad); h.previousElementSibling.classList.toggle('bad', !!bad); }
function validate() {
  const errs = [], a = S.age;
  const ageBad = !(a >= 1 && a <= 90);
  hint('age_h', ageBad ? 'Enter your age (1 to 90)' : '', ageBad); if (ageBad) errs.push('Enter your age today.');
  const planBad = S.plan_age <= a || S.plan_age > 100;
  hint('plan_h', planBad ? 'Must be more than ' + a + ' and at most 100' : 'That is ' + yrs(S.plan_age - a) + ' from now', planBad);
  if (planBad) errs.push('"Money should last until" must be an age after ' + a + '.');
  if (S.sip_on) {
    const bad = S.sip_until <= a || S.sip_until > 100;
    hint('sip_h', bad ? 'Must be more than your age (' + a + ')' : yrs(S.sip_until - a) + ' of SIP', bad);
    if (bad) errs.push('SIP "until age" must be after your age today.');
  } else hint('sip_h', '');
  if (S.swp_on) {
    const bad = S.swp_age < a || S.swp_age >= S.plan_age;
    const ok = S.swp_age === a ? 'Starts right away' : 'In ' + yrs(S.swp_age - a) + (S.sip_on && S.swp_age < S.sip_until ? ' · your SIP keeps running until ' + S.sip_until : '');
    hint('swp_h', S.swp_age < a ? 'Can’t be before your age today (' + a + ')' : S.swp_age >= S.plan_age ? 'Must be before ' + S.plan_age + ' (your “last until” age)' : ok, bad);
    if (bad) errs.push('Withdrawal start age must be between ' + a + ' and ' + (S.plan_age - 1) + '.');
  } else hint('swp_h', '');
  $('bigList').querySelectorAll('.bigrow').forEach((r, i) => {
    const b = S.big[i], h = r.querySelector('.hint'), inA = r.querySelector('.in');
    const bad = S.big_on && b.amt > 0 && (b.age < a || b.age > 100);
    h.textContent = !S.big_on || !b.amt ? '' : bad ? 'Age must be between ' + a + ' and 100' : words(b.amt) + (b.age ? ' · in ' + yrs(b.age - a) : '');
    h.classList.toggle('bad', bad); inA.classList.toggle('bad', bad);
    if (bad) errs.push('Each one-time withdrawal needs an age between ' + a + ' and 100.');
  });
  return errs;
}

// Light UI sync: card on/off, number-in-words hints, step-up hint, validation, summary chips.
function sync() {
  read(); save();
  document.querySelectorAll('.card[data-k]').forEach(c => c.classList.toggle('on', !!S[c.dataset.k + '_on']));
  document.querySelectorAll('[data-w]').forEach(h => { h.textContent = words($(h.dataset.w).value); });
  const n = Math.max(1, Math.ceil(S.sip_until - S.age));
  $('step_hint').textContent = S.step_pct > 0
    ? 'Age ' + S.age + ': ' + rs(S.sip_amt) + '/month → age ' + (S.age + n - 1) + ': ' + rs(S.sip_amt * Math.pow(1 + S.step_pct / 100, n - 1)) + '/month'
    : 'Leave at 0 to pay the same amount every month';
  const errs = validate();
  const bigN = S.big.filter(b => b.amt > 0).length;
  const c = [['basic', 'Age ' + S.age + ' → ' + S.plan_age + ' · ' + S.ret + '%']];
  if (S.lump_on) c.push(['lump', sh(S.lump_amt) + ' lumpsum']);
  if (S.sip_on) c.push(['sip', sh(S.sip_amt) + '/mo SIP till ' + S.sip_until + (S.step_pct ? ' +' + S.step_pct + '%/yr' : '')]);
  if (S.swp_on) c.push(['swp', 'Withdraw ' + sh(S.swp_amt) + '/mo from ' + S.swp_age]);
  if (S.big_on && bigN) c.push(['big', bigN + ' one-time withdrawal' + (bigN > 1 ? 's' : '')]);
  if (S.infl_on) c.push(['infl', 'Inflation ' + S.infl_rate + '%']);
  $('chips').innerHTML = c.map(x => '<span class="chip c-' + x[0] + '"><i></i>' + x[1] + '</span>').join('');
  $('err').textContent = '';
  return errs;
}

/* ---------- Screens ---------- */
let mode = 'setup';
function showResults() {
  const errs = sync();
  if (!errs.length && !(S.lump_on && S.lump_amt > 0) && !(S.sip_on && S.sip_amt > 0)) errs.push('Turn on Lumpsum or Monthly SIP and enter an amount.');
  if (errs.length) { $('err').textContent = errs[0]; return; }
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

/* ---------- Count-up animation (matches the timeline's CSS easing) ---------- */
const ease = t => 1 - Math.pow(1 - t, 3);
function countTo(el, to, fmt) {
  const from = +el.dataset.v || 0, t0 = performance.now(), D = 1600;
  el.dataset.v = to; cancelAnimationFrame(el._raf);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = fmt(to); return; }
  const step = t => { const k = Math.min(1, (t - t0) / D); el.textContent = fmt(from + (to - from) * ease(k)); if (k < 1) el._raf = requestAnimationFrame(step); };
  el._raf = requestAnimationFrame(step);
}

/* ---------- Results ----------
   Amounts are actual rupees; with inflation on, today's-money values are added next to them. */
let R = null, Y = [];
const today = (v, m) => v / R.defl(m);
const ageAt = m => R.A0 + m / 12;

// One summary row per year of your life, up to the horizon.
function years() {
  const r = R.rows, out = [];
  for (let y = 1; (y - 1) * 12 < R.H; y++) {
    const s = (y - 1) * 12, e = Math.min(y * 12, R.H);
    let pin = 0, w = 0, b = 0, mIn = 0, mOut = 0;
    for (let m = s + 1; m <= e; m++) { pin += r[m].c; w += r[m].w; b += r[m].b; if (!mIn && r[m].c) mIn = r[m].c; if (!mOut && r[m].w) mOut = r[m].w; }
    const val = r[e].bal, out_ = r[e].wd, own = Math.min(val, Math.max(0, r[e].inv - out_));
    const dead = R.runOut !== null && e >= R.runOut && val === 0;
    const stage = pin > 0 && w > 0 ? 'Invest + withdraw' : pin > 0 ? 'Investing' : dead && !w ? 'Money ran out' : w > 0 ? 'Withdrawing' : 'Growing';
    out.push({ y, age: R.A0 + y - 1, e, stage, mIn, mOut, pin, w, b, val, own, growth: val - own });
  }
  return out;
}
const STAGE = { Investing: '--inv', Growing: '--val', Withdrawing: '--wd', 'Invest + withdraw': '--a-infl', 'Money ran out': '--off' };

function run() {
  const errs = validate();
  if (errs.length) { $('note').textContent = errs[0] + ' Fix it in Edit to update the results.'; return; }
  R = simulate(params()); Y = years();
  hero(); life(); plan(); donut(); withdrawals(); table(); draw();
  const n = [];
  if (S.sip_on && S.sip_until > S.plan_age) n.push('Your SIP runs past age ' + S.plan_age + ', so results run to age ' + ageAt(R.H) + '.');
  if (!(S.lump_on && S.lump_amt > 0) && !(S.sip_on && S.sip_amt > 0)) n.push('Turn on Lumpsum or Monthly SIP to see results.');
  const short = R.bigs.filter(b => b.paid < b.amt - 0.5);
  if (short.length) n.push('Not enough money for the one-time withdrawal at age ' + short.map(b => b.age).join(', ') + '.');
  $('note').textContent = n.join(' ');
}

/* ---------- Hero: how long your money lasts ---------- */
function hero() {
  const big = $('hBig'), unit = $('hUnit'), bigBox = big.parentElement, H = R.H, endAge = ageAt(H);
  bigBox.classList.remove('ok', 'bad');
  let st = [];
  if (S.swp_on) {
    const lasts = R.lastsAge, goal = S.plan_age, okGoal = lasts === null || lasts >= goal;
    $('hLbl').textContent = 'Your money lasts until';
    if (big.dataset.kind !== 'age') { big.dataset.kind = 'age'; big.dataset.v = S.age; }
    countTo(big, lasts === null ? 100 : Math.floor(lasts), v => Math.round(v) + (lasts === null && v > 99.5 ? '+' : ''));
    unit.textContent = 'years old';
    bigBox.classList.add(okGoal ? 'ok' : 'bad');
    const from = S.swp_age, incomeYrs = (lasts === null ? 100 : lasts) - from;
    const lastPay = lasts === null ? null : lasts;
    $('hSub').innerHTML = lasts === null
      ? 'Your monthly income from age ' + from + ' never runs out. At 100 you would still have <b>' + sh(R.rows[R.endM].bal) + '</b>.'
      : 'That’s <b>' + yrs(Math.floor(incomeYrs * 10) / 10) + '</b> of monthly income from age ' + from + '. '
        + (okGoal ? '✓ ' + yrs(Math.floor((lastPay - goal) * 10) / 10) + ' beyond your goal of ' + goal + '.' : '✗ ' + yrs(Math.ceil((goal - lastPay) * 10) / 10) + ' short of your goal of ' + goal + '.');
    st = [['inv', 'Money at age ' + from, sh(R.corpusAtSwp)], ['lump', 'You invest', sh(R.rows[H].inv)], ['wd', 'You withdraw by ' + endAge, sh(R.rows[H].wd)], ['off', 'Left at ' + endAge, sh(R.rows[H].bal)]];
  } else {
    const v = R.rows[H].bal;
    $('hLbl').textContent = 'Your money at age ' + endAge;
    if (big.dataset.kind !== 'money') { big.dataset.kind = 'money'; big.dataset.v = 0; }
    countTo(big, v, sh); unit.textContent = '';
    $('hSub').innerHTML = S.infl_on ? 'Worth about <b>' + sh(today(v, H)) + '</b> in today’s money, after ' + S.infl_rate + '% yearly inflation.'
      : (R.rows[H].inv ? 'Every ₹1 you put in grows to ₹' + (v / R.rows[H].inv).toFixed(2) + '. Turn on monthly withdrawals to see how long it lasts.' : '');
    st = [['inv', 'You invest', sh(R.rows[H].inv)], ['val', 'You earn', sh(v + R.rows[H].wd - R.rows[H].inv)]];
    if (R.rows[H].wd) st.push(['wd', 'One-time withdrawals', sh(R.rows[H].wd)]);
  }
  $('stats').innerHTML = st.map(x => '<div class="stat"><span><i class="k-' + x[0] + '"></i>' + x[1] + '</span><b>' + x[2] + '</b></div>').join('');
}

/* ---------- Animated life timeline: now → 100 ---------- */
function life() {
  const el = $('life');
  if (!el.firstChild) {
    el.innerHTML = '<div class="tlw"><div class="mks" id="mks"></div><div class="track"><div class="fill" id="fill"></div><div id="dias"></div><div class="head" id="head"></div></div></div><div class="ticks" id="ticks"></div><div class="tleg" id="tleg"></div>';
    requestAnimationFrame(() => requestAnimationFrame(life));   // first paint at 0, then animate in
    return;
  }
  const A0 = S.age, END = 100, pct = a => Math.max(0, Math.min(100, (a - A0) / (END - A0) * 100));
  const sipEnd = S.sip_on ? S.sip_until : A0, swp = S.swp_on ? S.swp_age : null;
  const moneyEnd = S.swp_on ? (R.lastsAge === null ? END : R.lastsAge) : END;
  const seg = [];
  const add = (a, b, cls, name) => { a = Math.max(a, A0); b = Math.min(b, moneyEnd); if (b > a) seg.push({ a, b, cls, name }); };
  if (S.sip_on) add(A0, swp === null ? sipEnd : Math.min(sipEnd, swp), 's-inv', 'Investing');
  if (swp !== null && S.sip_on && swp < sipEnd) add(swp, sipEnd, 's-both', 'Investing + withdrawing');
  add(sipEnd, swp === null ? END : swp, 's-grow', 'Growing');
  if (swp !== null) add(Math.max(swp, sipEnd), END, 's-wd', 'Withdrawing');
  $('fill').innerHTML = seg.map(s => '<i class="' + s.cls + '" style="left:' + pct(s.a) + '%;width:' + (pct(s.b) - pct(s.a)) + '%"></i>').join('');
  // Reveal the bar from where it was to where the money ends, in step with the count-up number.
  const p = pct(moneyEnd), head = $('head'), fill = $('fill');
  const from = +fill.dataset.p || 0, t0 = performance.now(), D = 1600;
  fill.dataset.p = p; cancelAnimationFrame(fill._raf);
  const paint = v => { fill.style.clipPath = 'inset(0 ' + (100 - v) + '% 0 0)'; head.style.left = v + '%'; };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) paint(p);
  else { const step = t => { const k = Math.min(1, (t - t0) / D); paint(from + (p - from) * ease(k)); if (k < 1) fill._raf = requestAnimationFrame(step); }; fill._raf = requestAnimationFrame(step); }
  head.classList.toggle('dead', moneyEnd < END);
  head.title = moneyEnd < END ? 'Money runs out at ' + Math.floor(moneyEnd) : 'Still invested at 100';
  // Markers: goal age, one-time withdrawals
  const okGoal = !S.swp_on || R.lastsAge === null || R.lastsAge >= S.plan_age;
  $('mks').innerHTML = '<span class="mk goal ' + (S.swp_on ? (okGoal ? 'ok' : 'bad') : '') + '" style="left:' + pct(S.plan_age) + '%"><b>' + (S.swp_on ? (okGoal ? '✓ ' : '✗ ') : '') + 'Goal ' + S.plan_age + '</b></span>';
  $('dias').innerHTML = R.bigs.map(b => '<span class="dia" style="left:' + pct(b.age) + '%" title="Age ' + b.age + ': withdraw ' + rs(b.amt) + '"></span>').join('');
  // Age ticks every 10 years, dropping any that would crowd the "now" or "100" labels.
  const narrow = el.clientWidth < 520, minGap = narrow ? 13 : 6;
  const t = [A0]; for (let a = Math.ceil(A0 / 10) * 10; a < END; a += 10) if (pct(a) - pct(t[t.length - 1]) >= minGap && pct(END) - pct(a) >= minGap / 1.5) t.push(a);
  t.push(END);
  $('ticks').innerHTML = t.map(a => '<span style="left:' + pct(a) + '%">' + (a === A0 ? (narrow ? 'Now' : 'Now ' + a) : a) + '</span>').join('');
  const r = a => Math.floor(a);
  $('tleg').innerHTML = seg.map(s => '<span><i class="' + s.cls + '"></i>' + s.name + ' <b>' + r(s.a) + '–' + r(s.b) + '</b></span>').join('')
    + (moneyEnd < END ? '<span><i class="s-empty"></i>Money ran out <b>' + r(moneyEnd) + '–100</b></span>' : '')
    + (R.bigs.length ? '<span><i style="background:var(--a-big);transform:rotate(45deg) scale(.8)"></i>One-time withdrawal</span>' : '');
}

/* ---------- Make it work for your age: solve for withdrawal, SIP, or start age ---------- */
function plan() {
  const p = params(), goal = S.plan_age, box = $('planBody');
  const opt = (k, v, d, act, cur) => '<div class="opt' + (cur ? ' cur' : '') + '"><span class="k">' + k + '</span><span class="v">' + v + '</span><span class="d">' + d + '</span>' + (act ? '<button type="button" class="use" data-act="' + act + '">Use this</button>' : '') + '</div>';
  const inc = S.swp_inc ? ', rising ' + S.swp_inc + '% a year' : '';
  const acts = {};
  if (!S.swp_on) {
    const q = copy(p), sa = Math.max(S.age, Math.min(S.swp_age, goal - 1));
    q.swp.on = true; q.swp.startAge = sa;
    const mx = Math.floor(maxSwp(q, goal) / 100) * 100;
    $('planTitle').textContent = 'How much income could this give you?';
    acts.on = () => { $('swp_on').checked = true; $('swp_amt').value = mx; $('swp_age').value = sa; };
    box.innerHTML = '<div class="opts">' + opt('Monthly income from age ' + sa,rs(mx) + '/mo', 'The most you could take every month' + inc + ', lasting until age ' + goal + '. Change the start age in Edit.', 'on') + '</div>';
  } else {
    const works = lastsUntil(p, goal);
    $('planTitle').textContent = works ? '✓ Your plan lasts until age ' + goal : '✗ Your money runs out before age ' + goal;
    const mx = Math.floor(maxSwp(p, goal) / 100) * 100;
    acts.amt = () => { $('swp_amt').value = mx; };
    let h = opt(works ? 'You could take up to' : 'Take less each month', rs(mx) + '/mo',
      'From age ' + S.swp_age + inc + ', this lasts exactly until ' + goal + '. You plan ' + rs(S.swp_amt) + '.', Math.abs(mx - S.swp_amt) >= 100 ? 'amt' : null);
    const need = sipNeeded(p, goal), sipTill = S.sip_on ? S.sip_until : S.swp_age;
    if (need === null) h += opt('Invest more', 'Not enough time', 'There are too few years before ' + sipTill + ' for a SIP to cover this. Try a later start age.');
    else {
      const n = Math.ceil(need / 100) * 100;
      acts.sip = () => { $('sip_on').checked = true; $('sip_amt').value = n; if (!S.sip_on) $('sip_until').value = S.swp_age; };
      h += opt(works ? 'SIP you actually need' : 'Or invest more', rs(n) + '/mo',
        'A SIP of this' + (S.step_pct ? ', rising ' + S.step_pct + '% a year,' : '') + ' until age ' + sipTill + ' keeps ' + rs(S.swp_amt) + '/mo going until ' + goal + '.' + (S.sip_on ? ' You plan ' + rs(S.sip_amt) + '.' : ''),
        Math.abs(n - (S.sip_on ? S.sip_amt : 0)) >= 100 ? 'sip' : null);
    }
    // Start age: earliest that still works (if it works now) or the first later age that works.
    const at = a => { const q = copy(p); q.swp.startAge = a; return lastsUntil(q, goal); };
    let a = null;
    if (works) { a = S.swp_age; while (a - 1 >= S.age && at(a - 1)) a--; if (a === S.swp_age) a = null; }
    else for (let x = S.swp_age + 1; x < goal; x++) if (at(x)) { a = x; break; }
    if (a !== null) { acts.age = () => { $('swp_age').value = a; }; h += opt(works ? 'You could start earlier' : 'Or start later', 'Age ' + a, 'Start ' + rs(S.swp_amt) + '/mo at ' + a + ' instead of ' + S.swp_age + ' and it still lasts until ' + goal + '.', 'age'); }
    box.innerHTML = '<div class="opts">' + h + '</div>';
  }
  box.querySelectorAll('[data-act]').forEach(b => b.onclick = () => { acts[b.dataset.act](); sync(); run(); });
}

/* ---------- Donut: where the money comes from (and where it goes) ---------- */
function donut() {
  const H = R.H, row = R.rows[H], lump = R.lump, sip = row.inv - lump;
  const total = row.wd + row.bal, ret = Math.max(0, total - row.inv);
  const seg = [['Lumpsum you put in', lump, '--lumpc'], ['SIPs you put in', sip, '--inv'], ['Returns earned', ret, '--val']].filter(s => s[1] > 0.5);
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
  const pcOf = (v, of) => { const x = v / (of || 1) * 100; return x > 0 && x < 1 ? '<1%' : Math.round(x) + '%'; };
  const pc = v => pcOf(v, total);
  let leg = seg.map((s, i) => '<div class="dl" data-i="' + i + '"><i style="background:var(' + s[2] + ')"></i><span>' + s[0] + '</span><b>' + sh(s[1]) + '</b><em>' + pcOf(s[1], sum) + '</em></div>').join('')
    + '<div class="dl tot"><i style="background:transparent"></i><span>Total by age ' + ageAt(H) + '</span><b>' + sh(total) + '</b><em></em></div>';
  if (row.wd > 0) leg += '<div class="dsub">Where it goes</div>'
    + '<div class="dl"><i style="background:var(--wd)"></i><span>Withdrawn</span><b>' + sh(row.wd) + '</b><em>' + pc(row.wd) + '</em></div>'
    + '<div class="dl"><i style="background:var(--off)"></i><span>Still invested at ' + ageAt(H) + '</span><b>' + sh(row.bal) + '</b><em>' + pc(row.bal) + '</em></div>';
  $('donut').innerHTML = '<svg class="donut" viewBox="0 0 200 200" role="img" aria-label="Breakdown of total money">' + arcs + '<g id="dc">' + center('Total', sh(total)) + '</g></svg><div class="dleg">' + leg + '</div>';
  const svgD = $('donut').querySelector('.donut'), dc = $('dc');
  const focus = i => { svgD.classList.toggle('hov', i !== null); svgD.querySelectorAll('circle.s').forEach(c => c.classList.toggle('act', +c.dataset.i === i));
    dc.innerHTML = i === null ? center('Total', sh(total)) : center(seg[i][0].replace(' you put in', ''), sh(seg[i][1])); };
  let picked = null;
  $('donut').querySelectorAll('[data-i]').forEach(el => {
    el.addEventListener('mouseenter', () => focus(+el.dataset.i)); el.addEventListener('mouseleave', () => focus(picked));
    el.addEventListener('click', () => { picked = picked === +el.dataset.i ? null : +el.dataset.i; focus(picked); });
  });
}

/* ---------- Withdrawals detail ---------- */
function withdrawals() {
  const el = $('swpBody');
  if (!S.swp_on && !R.bigs.length) {
    el.innerHTML = '<p class="empty">No withdrawals planned. <button type="button" class="lnk" id="swpOn">Add a monthly income</button> or a one-time withdrawal in Edit.</p>';
    $('swpOn').onclick = () => { $('swp_on').checked = true; sync(); run(); setDrawer(true); $('swp_age').focus(); };
    return;
  }
  let h = '';
  if (S.swp_on) {
    const s = R.swpS, first = R.rows[s + 1] ? R.rows[s + 1].w : 0;
    const lastM = R.runOut === null ? R.H : Math.min(R.H, R.runOut - 1), last = lastM > s ? R.rows[lastM].w : first;
    h += '<div class="kv"><span>Monthly income starts at age ' + S.swp_age + '</span><b>' + rs(first) + '</b></div>'
      + (S.swp_inc && lastM > s + 12 ? '<div class="kv"><span>Monthly income at age ' + Math.floor(ageAt(lastM - 1)) + '</span><b>' + rs(last) + '</b></div>' : '')
      + '<div class="kv"><span>Total monthly income received by age ' + ageAt(R.H) + '</span><b>' + sh(R.rows[R.H].wd - R.bigs.reduce((a, b) => a + b.paid, 0)) + '</b></div>';
    if (!(S.sip_on && S.sip_until > S.swp_age)) h += '<div class="kv"><span>Take forever without touching the principal</span><b>' + rs(R.corpusAtSwp * R.r2 / (1 + R.r2)) + '/mo</b></div>';
  }
  if (R.bigs.length) {
    h += '<div class="dsub">One-time withdrawals</div>' + R.bigs.map(b => {
      const ok = b.paid >= b.amt - 0.5;
      return '<div class="kv"><span>At age ' + b.age + (ok ? '' : ' · <b style="color:var(--warn);font:inherit">only ' + sh(b.paid) + ' was left</b>') + '</span><b>' + (ok ? '✓ ' : '✗ ') + sh(b.amt) + '</b></div>';
    }).join('');
  }
  if (S.infl_on && S.swp_on) {
    const fw = R.rows[R.swpS + 1] ? R.rows[R.swpS + 1].w : 0;
    h += '<div class="info">At age ' + S.swp_age + ', ' + rs(fw) + ' will buy about what ' + rs(today(fw, R.swpS)) + ' buys today.'
      + (S.swp_inc < S.infl_rate ? ' Your income rises ' + S.swp_inc + '% a year but prices rise ' + S.infl_rate + '%, so it buys a little less each year.' : '') + '</div>';
  }
  el.innerHTML = h;
}

/* ---------- Age-by-age table (actual rupees) ---------- */
function table() {
  const infl = S.infl_on;
  $('th').innerHTML = '<tr><th>Age</th><th>Stage</th><th>Per month</th><th>Money in</th><th>Money out</th><th>Value at year end</th>' + (infl ? '<th>In today’s money</th>' : '') + '</tr>';
  const tag = (t, c) => '<span class="tag" style="--c:var(' + c + ')">' + t + '</span>';
  const out = [];
  for (const y of Y) {
    const pm = [y.mIn ? '+' + rs(y.mIn) : '', y.mOut ? '−' + rs(y.mOut) : ''].filter(Boolean).join(' / ') || '–';
    const outT = y.w + y.b ? '−' + sh(y.w + y.b) + (y.b ? ' <span class="tag" style="--c:var(--a-big)">one-time ' + sh(y.b) + '</span>' : '') : '–';
    out.push('<tr><td>' + y.age + '</td><td>' + tag(y.stage, STAGE[y.stage]) + '</td><td>' + pm + '</td><td>' + ((y.pin || (y.y === 1 && R.lump)) ? '+' + sh(y.pin + (y.y === 1 ? R.lump : 0)) : '–') + '</td><td>' + outT + '</td><td>' + sh(y.val) + '</td>'
      + (infl ? '<td class="mut">' + sh(today(y.val, y.e)) + '</td>' : '') + '</tr>');
  }
  $('tb').innerHTML = out.join('');
}

/* ---------- Bar chart by age: value at each year end = your money + growth ---------- */
const svg = $('chart'), tip = $('tip');
function draw() {
  if (!R || mode !== 'results' || !Y.length) return;
  const W = svg.clientWidth, Ht = svg.clientHeight; if (!W) return;
  const infl = S.infl_on, small = W < 520, n = Y.length;
  const top = Math.max(1, ...Y.map(y => y.val)), stp = nice(top / 4), ymax = stp * Math.ceil(top * 1.1 / stp);
  const pl = small ? 52 : 64, pr = 8, pt = 34, pb = 26, iw = W - pl - pr, ih = Ht - pt - pb;
  const bw = iw / n, gap = bw > 10 ? Math.min(6, bw * .25) : bw > 4 ? 1 : 0, w = bw - gap;
  const X = i => pl + i * bw + gap / 2, Yp = v => pt + ih - v / ymax * ih;
  const rTop = (x, y, ww, hh) => { if (hh <= 0) return ''; const r = Math.min(3, ww / 2, hh); return 'M' + x + ',' + (y + hh) + 'V' + (y + r) + 'Q' + x + ',' + y + ' ' + (x + r) + ',' + y + 'H' + (x + ww - r) + 'Q' + (x + ww) + ',' + y + ' ' + (x + ww) + ',' + (y + r) + 'V' + (y + hh) + 'Z'; };
  let g = '';
  for (let v = 0; v <= ymax + 1e-6; v += stp) g += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + Yp(v) + '" y2="' + Yp(v) + '" stroke="var(--line)"/><text x="' + (pl - 8) + '" y="' + (Yp(v) + 4) + '" text-anchor="end" font-size="12" fill="var(--mut)">' + (v ? sh(v).replace('.00', '') : '0') + '</text>';
  // Stage bands across the top
  const bands = []; Y.forEach((y, i) => { const b = bands[bands.length - 1]; if (b && b.s === y.stage) b.to = i; else bands.push({ s: y.stage, from: i, to: i }); });
  const short = { Investing: 'Invest', Growing: 'Grow', Withdrawing: 'Withdraw', 'Invest + withdraw': 'Both', 'Money ran out': 'Empty' };
  bands.forEach((b, k) => {
    const x0 = pl + b.from * bw, x1 = pl + (b.to + 1) * bw, a0 = Y[b.from].age, a1 = Y[b.to].age + 1;
    g += '<rect x="' + (x0 + 1) + '" y="4" width="' + Math.max(0, x1 - x0 - 2) + '" height="20" rx="5" fill="var(' + STAGE[b.s] + ')" opacity=".16"/>';
    const label = [b.s + ' · ' + a0 + '–' + a1, b.s, short[b.s]].find(t => x1 - x0 - 8 > t.length * 6.6);
    if (label) g += '<text x="' + ((x0 + x1) / 2) + '" y="18" text-anchor="middle" font-size="12" font-weight="600" fill="var(--ink)">' + label + '</text>';
    if (k) g += '<line x1="' + x0 + '" x2="' + x0 + '" y1="4" y2="' + (pt + ih) + '" stroke="var(--mut)" stroke-dasharray="3 4" opacity=".6"/>';
  });
  // Bars
  Y.forEach((y, i) => {
    const x = X(i), yOwn = Yp(y.own), yVal = Yp(y.val), sep = y.growth > 0 && y.own > 0 && w > 4 ? 2 : 0;
    if (y.growth > 0) {
      g += '<path d="' + rTop(x, yVal, w, Math.max(0, yOwn - yVal - sep)) + '" fill="var(--val)"/>';
      if (y.own > 0) g += '<rect x="' + x + '" y="' + yOwn + '" width="' + w + '" height="' + Math.max(0, Yp(0) - yOwn) + '" fill="var(--inv)"/>';
    } else g += '<path d="' + rTop(x, yOwn, w, Yp(0) - yOwn) + '" fill="var(--inv)"/>';
    if (y.b > 0) { const cx = x + w / 2, ty = Math.min(yVal, Yp(0)) - 6; g += '<path d="M' + (cx - 6) + ',' + (ty - 9) + 'H' + (cx + 6) + 'L' + cx + ',' + ty + 'Z" fill="var(--a-big)"/>'; }
  });
  if (infl) g += '<path d="' + Y.map((y, i) => (i ? 'L' : 'M') + (X(i) + w / 2).toFixed(1) + ',' + Yp(today(y.val, y.e)).toFixed(1)).join('') + '" fill="none" stroke="var(--ink)" stroke-width="2" stroke-dasharray="5 4"/>';
  // Peak label
  let pk = 0; Y.forEach((y, i) => { if (y.val > Y[pk].val) pk = i; });
  // Anchor the label so it never runs off either edge.
  const pTxt = (pk === n - 1 ? '' : 'Peak ') + sh(Y[pk].val) + ' at ' + (Y[pk].age + 1), pw = pTxt.length * 7, pcx = X(pk) + w / 2;
  const [px, anc] = pcx + pw / 2 > W - pr ? [X(pk) + w, 'end'] : pcx - pw / 2 < pl ? [X(pk), 'start'] : [pcx, 'middle'];
  g += '<text x="' + px + '" y="' + (Yp(Y[pk].val) - (Y[pk].b ? 20 : 7)) + '" text-anchor="' + anc + '" font-size="12.5" font-weight="700" fill="var(--ink)">' + pTxt + '</text>';
  // Age labels
  const ys = Math.max(1, Math.ceil(n / (small ? 6 : 12)));
  Y.forEach((y, i) => { if (i % ys === 0) g += '<text x="' + (X(i) + w / 2) + '" y="' + (Ht - 7) + '" text-anchor="' + (i ? 'middle' : 'start') + '" font-size="12" fill="var(--mut)">' + (i || small ? y.age : 'Age ' + y.age) + '</text>'; });
  g += '<rect id="hl" y="' + pt + '" height="' + ih + '" fill="var(--ink)" opacity=".07" style="display:none" rx="3"/><rect id="hit" x="' + pl + '" y="0" width="' + iw + '" height="' + Ht + '" fill="transparent"/>';
  svg.innerHTML = g;
  $('legR').style.display = infl ? '' : 'none';
  $('legB').style.display = R.bigs.length ? '' : 'none';

  const hit = svg.querySelector('#hit'), hl = svg.querySelector('#hl');
  const mv = e => {
    const bx = svg.getBoundingClientRect(), cx = (e.touches ? e.touches[0].clientX : e.clientX) - bx.left;
    const i = Math.max(0, Math.min(n - 1, Math.floor((cx - pl) / bw))), y = Y[i];
    hl.style.display = ''; hl.setAttribute('x', pl + i * bw); hl.setAttribute('width', bw);
    const line = (c, k, v) => '<br><i style="background:var(' + c + ')"></i>' + k + ' <b>' + rs(v) + '</b>';
    tip.innerHTML = '<b>Age ' + y.age + '</b> · ' + y.stage
      + '<br>Value at year end <b>' + rs(y.val) + '</b>'
      + line('--inv', 'Your money', y.own) + line('--val', 'Growth', y.growth)
      + (y.pin ? '<br>Paid in this year ' + rs(y.pin) + ' (' + rs(y.mIn) + '/mo)' : '')
      + (y.w ? '<br>Withdrawn this year ' + rs(y.w) + ' (' + rs(y.mOut) + '/mo)' : '')
      + (y.b ? '<br><i style="background:var(--a-big)"></i>One-time withdrawal ' + rs(y.b) : '')
      + (infl ? '<br><span style="color:var(--mut)">In today’s money ' + rs(today(y.val, y.e)) + '</span>' : '');
    tip.style.display = 'block'; const tw = tip.offsetWidth, x = pl + (i + .5) * bw;
    const left = x + 14 + tw > W - 4 ? x - tw - 14 : x + 14;
    tip.style.left = Math.max(4, Math.min(left, W - tw - 4)) + 'px'; tip.style.top = pt + 'px';
  };
  hit.addEventListener('mousemove', mv); hit.addEventListener('touchmove', mv, { passive: true }); hit.addEventListener('touchstart', mv, { passive: true });
  hit.addEventListener('mouseleave', () => { tip.style.display = 'none'; hl.style.display = 'none'; });
}
function nice(x) { const p = Math.pow(10, Math.floor(Math.log10(x))), f = x / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; }
new ResizeObserver(draw).observe(svg);
let tipT = 0;
svg.addEventListener('touchstart', () => clearTimeout(tipT), { passive: true });
svg.addEventListener('touchend', () => { clearTimeout(tipT); tipT = setTimeout(() => { tip.style.display = 'none'; const h = svg.querySelector('#hl'); if (h) h.style.display = 'none'; }, 2500); }, { passive: true });

/* ---------- Events ---------- */
let raf = 0;
const update = () => { sync(); if (mode === 'results') { cancelAnimationFrame(raf); raf = requestAnimationFrame(run); } };
$('frm').addEventListener('input', update);
$('frm').addEventListener('submit', e => { e.preventDefault(); showResults(); });
$('bigList').addEventListener('click', e => {
  const b = e.target.closest('.rm'); if (!b) return;
  b.closest('.bigrow').remove(); read(); renderBig(); update();
});
$('bigAdd').addEventListener('click', () => {
  read(); const last = S.big[S.big.length - 1];
  S.big.push({ age: Math.min(100, Math.max(S.age + 1, (last && last.age ? last.age : S.age) + 5)), amt: '' });
  renderBig(); update(); const r = $('bigList').lastElementChild; r.querySelector('.b-amt').focus();
});
$('reset').addEventListener('click', () => { S = copy(DEF); load(); sync(); if (mode === 'results') run(); });
$('barBtn').addEventListener('click', () => setDrawer($('drawer').hidden));
document.addEventListener('keydown', e => { if (e.key === 'Escape' && mode === 'results' && !$('drawer').hidden) { setDrawer(false); $('barBtn').focus(); } });

load(); sync();
}
