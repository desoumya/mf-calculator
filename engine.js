// Investment engine (age-based): one balance simulated month by month from your age today.
// Conventions:
//  - conv "eff": monthly rate = (1+R)^(1/12)-1, so 12% p.a. is exactly 12% a year (default).
//  - conv "nom": monthly rate = R/12 (what Groww and most Indian calculators use).
//  - Month m (1-based) starts at age A0 + (m-1)/12. Within a month, in this order:
//      SIP instalment paid in -> monthly SWP taken -> any one-time withdrawal taken -> balance grows.
//  - SIP runs until "untilAge" (the last instalment is in the month before that birthday); step-up every 12 instalments.
//  - SWP starts in the month you turn "startAge" and rises by "inc"% every 12 payments. It can overlap the SIP.
//  - Before SWP starts the balance grows at "ret"; from then on at "swp.ret".
//  - If the balance cannot cover a withdrawal, whatever is left is paid and the money has run out.
//  - Survival is checked up to age 100.
//  - Inflation: today's value at month m = amount / (1+i)^(m/12).
const MAX_AGE = 100;
function monthlyRate(R, conv) { return conv === 'nom' ? R / 12 : Math.pow(1 + R, 1 / 12) - 1; }

function simulate(p, opt) {
  const lite = !!(opt && opt.lite);
  const A0 = p.age;
  const r1 = monthlyRate(p.ret / 100, p.conv), r2 = monthlyRate(p.swp.ret / 100, p.conv);
  const toM = age => Math.round((age - A0) * 12);
  const sipM = p.sip.on ? Math.max(0, toM(p.sip.untilAge)) : 0;
  const swpS = p.swp.on ? Math.max(0, toM(p.swp.startAge)) : Infinity;   // withdrawals from month swpS+1
  const bigs = (p.big && p.big.on ? p.big.items : []).filter(b => b.amt > 0 && b.age >= A0)
    .map(b => ({ age: b.age, amt: b.amt, m: toM(b.age) + 1, paid: 0 }));
  const lastBig = bigs.reduce((a, b) => Math.max(a, b.m), 0);
  // Horizon shown to the user: plan age, stretched to cover the SIP, the first SWP year and every one-time withdrawal.
  const H = Math.ceil(Math.max(12, toM(p.planAge), sipM, p.swp.on ? swpS + 12 : 0, lastBig) / 12) * 12;
  const endM = Math.max(H, toM(MAX_AGE));
  const inf = p.infl && p.infl.on ? p.infl.rate / 100 : 0;
  const defl = m => Math.pow(1 + inf, m / 12);
  const lump = p.lump.on ? p.lump.amt : 0;

  let bal = lump, inv = lump, wd = 0, runOut = null, corpusAtSwp = swpS === 0 ? bal : null, sipPaid = 0;
  const rows = lite ? null : [{ m: 0, bal, inv, wd, c: 0, w: 0, b: 0 }];
  for (let m = 1; m <= endM; m++) {
    let c = 0;
    if (m <= sipM) { c = p.sip.amt * Math.pow(1 + (p.sip.step || 0) / 100, Math.floor((m - 1) / 12)); bal += c; inv += c; sipPaid += c; }
    let w = 0, b = 0;
    if (m > swpS) {
      const want = p.swp.amt * Math.pow(1 + p.swp.inc / 100, Math.floor((m - swpS - 1) / 12));
      w = Math.min(want, bal); bal -= w;
      if (runOut === null && want > 0 && w < want - 0.005) runOut = m;
    }
    for (const x of bigs) if (x.m === m) { const t = Math.min(x.amt, bal); x.paid = t; b += t; bal -= t; }
    bal *= 1 + (m > swpS ? r2 : r1);
    if (bal < 0.005) bal = 0;
    wd += w + b;
    if (m === swpS) corpusAtSwp = bal;
    if (!lite) rows.push({ m, bal, inv, wd, c, w, b });
    // Stop early once past the horizon with nothing left to pay in or out.
    if (lite && m >= H && (runOut !== null || !p.swp.on) && m > sipM) break;
  }
  const lastsAge = runOut === null ? null : A0 + (runOut - 1) / 12;   // age of the first payment that could not be made in full
  return { rows, A0, H, sipM, swpS, endM, runOut, lastsAge, bigs, corpusAtSwp, defl, lump, sipPaid, r1, r2 };
}

const clone = p => JSON.parse(JSON.stringify(p));
// Do monthly withdrawals get paid in full up to (not including) the given age?
function lastsUntil(p, age) { const s = simulate(p, { lite: true }); return s.runOut === null || s.runOut > Math.round((age - p.age) * 12); }

// Largest first-year monthly SWP (same yearly raise) that lasts until `age`. Needs SWP settings in p.
function maxSwp(p, age) {
  const q = clone(p); q.swp.on = true;
  const ok = x => { q.swp.amt = x; return lastsUntil(q, age); };
  let lo = 0, hi = 1e4;
  while (ok(hi) && hi < 1e11) { lo = hi; hi *= 2; }
  for (let i = 0; i < 60 && hi - lo > 0.5; i++) { const mid = (lo + hi) / 2; if (ok(mid)) lo = mid; else hi = mid; }
  return lo;
}

// Smallest starting monthly SIP (same step-up) so the SWP lasts until `age`. null if impossible.
function sipNeeded(p, age) {
  const q = clone(p); q.swp.on = true; q.sip.on = true;
  if (!p.sip.on) q.sip.untilAge = p.swp.startAge;
  if (q.sip.untilAge <= q.age) return null;
  const ok = x => { q.sip.amt = x; return lastsUntil(q, age); };
  if (ok(0)) return 0;
  let hi = 1e4;
  while (!ok(hi)) { hi *= 2; if (hi > 1e10) return null; }
  let lo = 0;
  for (let i = 0; i < 60 && hi - lo > 0.5; i++) { const mid = (lo + hi) / 2; if (ok(mid)) hi = mid; else lo = mid; }
  return hi;
}

if (typeof module !== 'undefined') module.exports = { simulate, monthlyRate, lastsUntil, maxSwp, sipNeeded };
