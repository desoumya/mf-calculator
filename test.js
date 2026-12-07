const { simulate, lastsUntil, maxSwp, sipNeeded } = require('./engine.js');
const base = () => ({ age: 30, planAge: 40, ret: 12, conv: 'eff', lump: { on: false, amt: 0 },
  sip: { on: false, amt: 0, untilAge: 40, step: 0 }, swp: { on: false, startAge: 40, amt: 0, inc: 0, ret: 8 },
  big: { on: false, items: [] }, infl: { on: false, rate: 6 } });
let fails = 0;
const ok = (name, cond, extra = '') => { if (!cond) fails++; console.log(cond ? 'PASS' : 'FAIL', name, extra); };
const eq = (name, got, exp, tol = 0.01) => ok(name, Math.abs(got - exp) <= tol, got.toFixed(2) + ' vs ' + exp.toFixed(2));
const r = 1.12 ** (1 / 12) - 1, r2 = 1.08 ** (1 / 12) - 1;

// 1 lumpsum
let p = base(); p.lump = { on: true, amt: 100000 };
eq('lumpsum 1L 12% 10y', simulate(p).rows[120].bal, 100000 * 1.12 ** 10);
// 2 SIP, Groww convention
p = base(); p.conv = 'nom'; p.sip = { on: true, amt: 10000, untilAge: 40, step: 0 };
eq('SIP 10k nom 10y', simulate(p).rows[120].bal, 10000 * ((1.01 ** 120 - 1) / 0.01) * 1.01);
// 3 SIP eff, then hold 10 more years
p = base(); p.sip = { on: true, amt: 10000, untilAge: 40, step: 0 }; p.planAge = 50;
const fvSip = 10000 * ((1 + r) ** 120 - 1) / r * (1 + r);
const s3 = simulate(p);
eq('SIP 10k eff 10y', s3.rows[120].bal, fvSip);
eq('SIP 10y + wait 10y', s3.rows[240].bal, fvSip * 1.12 ** 10);
ok('horizon = plan age', s3.H === 240);
// 4 step-up closed form
p = base(); p.planAge = 45; p.sip = { on: true, amt: 5000, untilAge: 45, step: 10 };
let e = 0; for (let y = 0; y < 15; y++) e += 5000 * 1.1 ** y * ((1 + r) ** 12 - 1) / r * (1 + r) * (1 + r) ** ((14 - y) * 12);
const s4 = simulate(p);
eq('step-up 5k +10% 15y', s4.rows[180].bal, e, 0.5);
let inv = 0; for (let y = 0; y < 15; y++) inv += 12 * 5000 * 1.1 ** y; eq('step-up invested', s4.rows[180].inv, inv);
// 5 SWP closed form from a lumpsum, withdrawals start immediately
p = base(); p.planAge = 50; p.lump = { on: true, amt: 5e6 }; p.swp = { on: true, startAge: 30, amt: 30000, inc: 0, ret: 8 };
const s5 = simulate(p);
eq('SWP flat closed form', s5.rows[240].bal, 5e6 * (1 + r2) ** 240 - 30000 * (1 + r2) * ((1 + r2) ** 240 - 1) / r2, 0.5);
ok('corpus at SWP start = lumpsum', s5.corpusAtSwp === 5e6);
// 6 SWP starts later: balance at start = lumpsum grown at main return
p.swp.startAge = 40; p.planAge = 60;
eq('corpus at SWP start (age 40)', simulate(p).corpusAtSwp, 5e6 * 1.12 ** 10, 0.5);
// 7 maxSwp lasts until target and not much more
p = base(); p.planAge = 85; p.sip = { on: true, amt: 20000, untilAge: 55, step: 5 }; p.swp = { on: true, startAge: 55, amt: 0, inc: 5, ret: 8 };
const mx = maxSwp(p, 85);
const q = JSON.parse(JSON.stringify(p)); q.swp.amt = mx;
ok('maxSwp lasts to 85', lastsUntil(q, 85), 'amt ' + mx.toFixed(0));
q.swp.amt = mx * 1.01; ok('maxSwp +1% fails', !lastsUntil(q, 85));
// 8 sipNeeded
p.swp.amt = 150000; const need = sipNeeded(p, 85);
const q2 = JSON.parse(JSON.stringify(p)); q2.sip.amt = need; ok('sipNeeded lasts', lastsUntil(q2, 85), 'sip ' + need.toFixed(0));
q2.sip.amt = need * 0.99; ok('sipNeeded -1% fails', !lastsUntil(q2, 85));
// 9 one-time withdrawal at age 35
p = base(); p.planAge = 40; p.lump = { on: true, amt: 1e6 }; p.big = { on: true, items: [{ age: 35, amt: 5e5 }] };
const s9 = simulate(p);
eq('one-time withdrawal', s9.rows[61].bal, (1e6 * 1.12 ** 5 - 5e5) * (1 + r), 0.5);
ok('one-time paid in full', Math.abs(s9.bigs[0].paid - 5e5) < 0.01);
// 10 run-out detection and age
p = base(); p.lump = { on: true, amt: 1e6 }; p.swp = { on: true, startAge: 30, amt: 100000, inc: 0, ret: 8 };
const s10 = simulate(p);
ok('runs out', s10.runOut !== null && s10.lastsAge > 30 && s10.lastsAge < 31, 'age ' + (s10.lastsAge || 0).toFixed(2));
// 11 never runs out: perpetual-ish withdrawal
p.swp.amt = 1000; ok('lasts beyond 100', simulate(p).runOut === null);
// 12 SIP and SWP overlap: both flows happen in the same months
p = base(); p.planAge = 50; p.sip = { on: true, amt: 10000, untilAge: 45, step: 0 }; p.swp = { on: true, startAge: 40, amt: 5000, inc: 0, ret: 8 };
const s12 = simulate(p);
ok('overlap months have SIP and SWP', s12.rows[121].c === 10000 && s12.rows[121].w === 5000);
console.log(fails ? fails + ' FAILED' : 'ALL PASS');
