const { simulate } = require('./engine.js');
const base = () => ({ lump: { on: false, amt: 0 }, sip: { on: false, amt: 0, yrs: 0 }, step: { on: false, amt: 0, pct: 0, yrs: 0 },
  ret: 12, hold: 10, conv: 'eff', infl: { on: false, rate: 6 }, swp: { on: false, amt: 0, yrs: 0, inc: 0, ret: 8 } });
let fails = 0;
const eq = (name, got, exp, tol = 0.01) => { const ok = Math.abs(got - exp) <= tol; if (!ok) fails++; console.log(ok ? 'PASS' : 'FAIL', name, got.toFixed(2), exp.toFixed(2)); };

// 1 lumpsum
let p = base(); p.lump = { on: true, amt: 100000 };
eq('lumpsum 1L 12% 10y', simulate(p).corpus, 100000 * 1.12 ** 10);
// 2 SIP nominal (Groww convention)
p = base(); p.conv = 'nom'; p.sip = { on: true, amt: 10000, yrs: 10 };
eq('SIP 10k nom 10y', simulate(p).corpus, 10000 * ((1.01 ** 120 - 1) / 0.01) * 1.01);
// 3 SIP eff
p = base(); p.sip = { on: true, amt: 10000, yrs: 10 }; let r = 1.12 ** (1 / 12) - 1;
const fvSip = 10000 * ((1 + r) ** 120 - 1) / r * (1 + r);
eq('SIP 10k eff 10y', simulate(p).corpus, fvSip);
// 4 SIP 10y then hold 10 more (point 6)
p.hold = 20; eq('SIP 10y + wait 10y', simulate(p).corpus, fvSip * 1.12 ** 10);
// 5 step-up closed form by year blocks
p = base(); p.step = { on: true, amt: 5000, pct: 10, yrs: 15 }; p.hold = 15;
let e = 0; for (let y = 0; y < 15; y++) { const a = 5000 * 1.1 ** y; e += a * ((1 + r) ** 12 - 1) / r * (1 + r) * (1 + r) ** ((14 - y) * 12); }
eq('step-up 5k +10% 15y', simulate(p).corpus, e, 0.5);
let inv = 0; for (let y = 0; y < 15; y++) inv += 12 * 5000 * 1.1 ** y; eq('step-up invested', simulate(p).inv, inv);
// 6 combined = sum of parts (linearity)
p = base(); p.hold = 25; p.lump = { on: true, amt: 200000 }; p.sip = { on: true, amt: 10000, yrs: 12 }; p.step = { on: true, amt: 3000, pct: 8, yrs: 18 };
const all = simulate(p).corpus;
const a = base(); a.hold = 25; a.lump = p.lump; const b = base(); b.hold = 25; b.sip = p.sip; const c = base(); c.hold = 25; c.step = p.step;
eq('combined = sum of parts', all, simulate(a).corpus + simulate(b).corpus + simulate(c).corpus, 0.5);
// 7 SWP closed form, flat withdrawal, start-of-month
p = base(); p.lump = { on: true, amt: 5000000 }; p.hold = 0; p.swp = { on: true, amt: 30000, yrs: 20, inc: 0, ret: 8 };
const s = simulate(p); const r2 = 1.08 ** (1 / 12) - 1;
eq('SWP flat closed form', s.final, 5e6 * (1 + r2) ** 240 - 30000 * (1 + r2) * ((1 + r2) ** 240 - 1) / r2, 0.5);
// 8 sustainable withdrawal drains to ~0 exactly at end
p.swp.inc = 6; p.swp.amt = simulate(p).sustain; const s2 = simulate(p);
eq('sustainable SWP ends at 0', s2.final, 0, 1); console.log('  depleted early?', s2.depleted);
// 9 perpetual withdrawal keeps corpus constant
p.swp.inc = 0; p.swp.amt = simulate(p).perpetual; eq('perpetual keeps corpus', simulate(p).final, 5e6, 0.5);
// 10 depletion detection
p.swp.amt = 100000; const s3 = simulate(p); console.log(s3.depleted ? 'PASS' : 'FAIL', 'depletion month', s3.depleted, 'final', s3.final);
console.log(fails ? fails + ' FAILED' : 'ALL PASS');
