// Investment engine: month-by-month simulation of Lumpsum + SIP + Step-up SIP, a holding period, then SWP.
// Conventions:
//  - conv "eff": monthly rate = (1+R)^(1/12)-1, so 12% p.a. is exactly 12% a year (CAGR-true, consistent with lumpsum).
//  - conv "nom": monthly rate = R/12 (what most Indian SIP calculators such as Groww use; gives slightly higher numbers).
//  - SIP instalments are paid at the START of each month (annuity due). Step-up applies every 12 instalments.
//  - SWP withdrawals are taken at the START of each month, then the rest grows for that month.
//  - Inflation: real value at month m = nominal / (1+i)^(m/12), i.e. expressed in today's rupees.
function monthlyRate(R, conv) { return conv === 'nom' ? R / 12 : Math.pow(1 + R, 1 / 12) - 1; }

function simulate(p) {
  const r = monthlyRate(p.ret / 100, p.conv);
  const sipM = p.sip.on ? Math.round(p.sip.yrs * 12) : 0;
  const stM = p.step.on ? Math.round(p.step.yrs * 12) : 0;
  const H = Math.max(Math.round(p.hold * 12), sipM, stM);
  const W = p.swp.on ? Math.round(p.swp.yrs * 12) : 0;
  const r2 = monthlyRate(p.swp.ret / 100, p.conv);
  const inf = p.infl.on ? p.infl.rate / 100 : 0;
  const defl = m => Math.pow(1 + inf, m / 12);
  const lump = p.lump.on ? p.lump.amt : 0;

  let bal = lump, inv = lump, wd = 0, invR = lump, wdR = 0;
  const src = { lump, sip: 0, step: 0 };
  const rows = [{ m: 0, bal, inv, wd, invR, wdR, w: 0, c: 0, cR: lump }];
  for (let m = 1; m <= H; m++) {
    let c = 0;
    if (m <= sipM) { c += p.sip.amt; src.sip += p.sip.amt; }
    if (m <= stM) { const a = p.step.amt * Math.pow(1 + p.step.pct / 100, Math.floor((m - 1) / 12)); c += a; src.step += a; }
    bal = (bal + c) * (1 + r); inv += c; invR += c / defl(m - 1);
    rows.push({ m, bal, inv, wd, invR, wdR, w: 0, c, cR: c / defl(m - 1) });
  }
  const corpus = bal;
  let depleted = null, firstW = 0, lastW = 0;
  for (let k = 1; k <= W; k++) {
    const want = p.swp.amt * Math.pow(1 + p.swp.inc / 100, Math.floor((k - 1) / 12));
    const take = Math.min(want, bal);
    if (k === 1) firstW = take;
    if (take > 0) lastW = take;
    bal = (bal - take) * (1 + r2); wd += take; wdR += take / defl(H + k - 1);
    if (bal < 0.005) bal = 0;
    if (depleted === null && take < want - 0.005) depleted = k;
    rows.push({ m: H + k, bal, inv, wd, invR, wdR, w: take, wR: take / defl(H + k - 1), c: 0, cR: 0 });
  }
  // Max monthly withdrawal (first-year amount, same yearly increase) that lasts exactly W months.
  let sustain = null;
  if (W > 0) {
    let S = 0;
    for (let k = 1; k <= W; k++) S += Math.pow(1 + p.swp.inc / 100, Math.floor((k - 1) / 12)) * Math.pow(1 + r2, W - k + 1);
    sustain = corpus * Math.pow(1 + r2, W) / S;
  }
  return { rows, H, W, r, r2, corpus, final: bal, inv, wd, invR, wdR, src, depleted, firstW, lastW, sustain, defl,
    perpetual: corpus * r2 / (1 + r2) };
}
if (typeof module !== 'undefined') module.exports = { simulate, monthlyRate };
