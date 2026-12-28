"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const N = require("../assets/navigator.js");

const agencyOf = (res) => res.agencies.slice().sort();
const titles = (items) => items.map((i) => i.key);

test("every commodity resolves to known requirement blocks and agencies", () => {
  assert.ok(N.COMMODITIES.length >= 15);
  for (const c of N.COMMODITIES) {
    for (const k of c.reqs) assert.ok(N.REQ[k], c.id + " -> " + k);
    const res = N.navigate({ commodity: c.id, dest: "US" });
    assert.ok(res.agencies.length >= 1, c.id);
    for (const a of res.agencies) assert.ok(N.AGENCIES[a], a);
  }
  assert.throws(() => N.navigate({ commodity: "nope", dest: "US" }), /Unknown commodity/);
  assert.throws(() => N.navigate({ commodity: "fresh-fruit", dest: "XX" }), /Unknown destination/);
});

test("commodity -> responsible agency (BPI, BFAR, FDA, SRA, PCA)", () => {
  assert.deepEqual(agencyOf(N.navigate({ commodity: "fresh-fruit", dest: "JP" })), ["BPI"]);
  assert.deepEqual(agencyOf(N.navigate({ commodity: "fish-fresh", dest: "JP" })), ["BFAR"]);
  assert.deepEqual(agencyOf(N.navigate({ commodity: "processed", dest: "JP" })), ["FDA"]);
  assert.deepEqual(agencyOf(N.navigate({ commodity: "sugar", dest: "JP" })), ["SRA"]);
  assert.deepEqual(agencyOf(N.navigate({ commodity: "desiccated", dest: "JP" })), ["FDA", "PCA"]);
  assert.deepEqual(agencyOf(N.navigate({ commodity: "abaca", dest: "JP" })), ["PHILFIDA"]);
});

test("one-time registrations are split from per-shipment permits", () => {
  const r = N.navigate({ commodity: "vco", dest: "SG" });
  assert.deepEqual(titles(r.once), ["pcaRegistration", "fdaLto"]);
  assert.deepEqual(titles(r.ship), ["pcaClearance"]);
  const s = N.navigate({ commodity: "sugar", dest: "US" });
  assert.deepEqual(titles(s.once), ["sraLicense"]);
  assert.deepEqual(titles(s.ship), ["sraClearance"]);
});

test("shipment facts add CITES, ISPM 15 and halal items", () => {
  const base = N.navigate({ commodity: "plants", dest: "JP" });
  assert.ok(!base.agencies.includes("DENR"));
  assert.match(base.notes.join(" "), /CITES/);
  const r = N.navigate({ commodity: "plants", dest: "JP", cites: true, woodPack: true, halal: true });
  assert.deepEqual(titles(r.ship), ["bpiPhyto", "cites", "ispm15", "halal"]);
  assert.ok(r.agencies.includes("DENR"));
  assert.ok(!r.notes.join(" ").includes("tick the CITES box"));
});

test("destination rules: EU catch certificate, US FDA, China GACC", () => {
  const eu = N.navigate({ commodity: "fish-fresh", dest: "DE" });
  assert.match(eu.destination[0].why, /1005\/2008/);
  const us = N.navigate({ commodity: "fish-fresh", dest: "US" });
  assert.equal(us.destination.length, 2);
  assert.match(us.destination[1].why, /21 CFR Part 123/);
  const cn = N.navigate({ commodity: "processed", dest: "CN" });
  assert.match(cn.destination[0].why, /Decree No\. 280 \(in force since 1 June 2026; it replaced Decree No\. 248\)/);
  assert.match(cn.destination[0].why, /17 categories/);
  assert.match(eu.destination[0].why, /CATCH/);
  assert.equal(N.navigate({ commodity: "abaca", dest: "US" }).destination.length, 0);
  assert.equal(N.navigate({ commodity: "fresh-fruit", dest: "DE" }).destination.length, 0);
});

test("destination -> preferential regime", () => {
  assert.deepEqual(N.regimesFor("TH"), ["ATIGA", "RCEP"]);
  assert.deepEqual(N.regimesFor("CN"), ["ACFTA", "RCEP"]);
  assert.deepEqual(N.regimesFor("JP"), ["PJEPA", "AJCEP", "RCEP"]);
  assert.deepEqual(N.regimesFor("KR"), ["PKFTA", "AKFTA", "RCEP"]);
  assert.deepEqual(N.regimesFor("NZ"), ["AANZFTA", "RCEP"]);
  assert.deepEqual(N.regimesFor("IN"), ["AIFTA"]);
  assert.deepEqual(N.regimesFor("FR"), ["EUGSP"]);
  assert.deepEqual(N.regimesFor("US"), []);
  assert.deepEqual(N.regimesFor("AE"), []);
  assert.equal(N.EU.length, 27);
  assert.equal(N.DESTINATIONS.filter((d) => !d.name).length, 0);
});

test("no FTA -> PCCI non-preferential CoO is the route", () => {
  const r = N.navigate({ commodity: "processed", dest: "US" });
  assert.equal(r.coo.regimes.length, 0);
  assert.equal(r.coo.nonPref.primary, true);
  assert.match(r.coo.nonPref.text, /PCCI/);
  assert.ok(r.steps.some((s) => /PCCI/.test(s.title)));
});

test("wholly obtained goods qualify for Form D / RCEP without a value test", () => {
  const r = N.navigate({ commodity: "fresh-fruit", dest: "VN" });
  assert.equal(r.coo.wo, true);
  assert.deepEqual(r.coo.qualifying, ["ATIGA", "RCEP"]);
  assert.equal(r.coo.nonPref.primary, false);
  assert.match(r.coo.regimes[0].doc, /Form D/);
});

test("RVC origin test: exact integer comparison at the threshold", () => {
  // FOB 100,000.00, non-originating 60,000.00 -> RVC exactly 40 %: qualifies.
  let t = N.rvc(10000000, 6000000, 4000);
  assert.deepEqual(t, { ok: true, rvcBp: 4000, pass: true });
  // One centavo more of imported material -> 39.99999 %: fails, even though it rounds to 40.00.
  t = N.rvc(10000000, 6000001, 4000);
  assert.equal(t.pass, false);
  assert.equal(t.rvcBp, 3999);
  assert.equal(N.rvc(0, 0, 4000).ok, false);
  assert.equal(N.rvc(100, 200, 4000).ok, false);
  // Large values stay exact (BigInt).
  assert.equal(N.rvc(900719925474099, 540431955284459, 4000).pass, true);
});

test("worked example: processed food, RVC 44 %, China vs India", () => {
  const fob = N.parseCentavos("250,000.00"), vnm = N.parseCentavos("140000");
  const cn = N.navigate({ commodity: "processed", dest: "CN", fob, vnm });
  assert.equal(cn.coo.wo, false);
  assert.deepEqual(cn.coo.qualifying, ["ACFTA", "RCEP"]);
  assert.match(cn.coo.regimes[0].origin.text, /RVC 44 % meets the 40 % threshold/);
  // 34 % RVC to India misses AIFTA's 35 % -> no preferential route, PCCI is primary.
  const inn = N.navigate({ commodity: "processed", dest: "IN", fob, vnm: N.parseCentavos("165000") });
  assert.equal(inn.coo.regimes[0].origin.pass, false);
  assert.equal(inn.coo.nonPref.primary, true);
  // The threshold is a user parameter: lowering it to 30 % flips the result.
  const edited = N.navigate({ commodity: "processed", dest: "IN", fob, vnm: N.parseCentavos("165000"), thresholdBp: { AIFTA: 3000 } });
  assert.deepEqual(edited.coo.qualifying, ["AIFTA"]);
  // The WO override beats the value test.
  assert.deepEqual(N.navigate({ commodity: "processed", dest: "IN", wo: true }).coo.qualifying, ["AIFTA"]);
  // Without values the RVC result is unknown, not a pass.
  assert.equal(N.navigate({ commodity: "processed", dest: "CN" }).coo.regimes[0].origin.pass, null);
  // Self-declared EU scheme: product-specific rule, never auto-pass.
  assert.equal(N.navigate({ commodity: "processed", dest: "IT", fob, vnm }).coo.regimes[0].origin.pass, null);
});

test("exact decimal parsing and peso formatting", () => {
  assert.equal(N.parseCentavos("1,234.5"), 123450);
  assert.equal(N.parseCentavos("₱ 0.07"), 7);
  assert.equal(N.parseCentavos("10"), 1000);
  assert.equal(N.parseCentavos("1.234"), null);
  assert.equal(N.parseCentavos("-5"), null);
  assert.equal(N.parseCentavos("abc"), null);
  assert.equal(N.parseCentavos(""), null);
  // Trap 25: commas only as well-formed thousands separators.
  assert.equal(N.parseCentavos("100,000"), 10000000);
  assert.equal(N.parseCentavos("1,00,000.50"), 10000050);
  assert.equal(N.parseCentavos("1,5"), null);
  assert.equal(N.parseCentavos("150,00"), null);
  assert.equal(N.parseCentavos("1,00,00"), null);
  assert.equal(N.parseCentavos("80,50"), null);
  assert.equal(N.parseCentavos(",100"), null);
  assert.equal(N.parseFixed("40.5", 2), 4050);
  assert.equal(N.pesos(123456789), "₱1,234,567.89");
  assert.equal(N.pesos(5), "₱0.05");
  assert.equal(N.fmtPct(4000), "40 %");
  assert.equal(N.fmtPct(4050), "40.5 %");
  assert.equal(N.fmtPct(4005), "40.05 %");
});

test("TradeNet steps are ordered and numbered; text checklist covers everything", () => {
  const r = N.navigate({ commodity: "fish-fresh", dest: "NL", woodPack: true });
  assert.deepEqual(r.steps.map((s) => s.n), r.steps.map((_, i) => i + 1));
  const firstShip = r.steps.findIndex((s) => s.phase === "Each shipment");
  assert.ok(r.steps.slice(0, firstShip).every((s) => s.phase === "Before your first shipment"));
  assert.ok(r.steps.some((s) => /TradeNet/.test(s.title)));
  assert.ok(r.steps.some((s) => /export declaration/.test(s.title)));
  assert.ok(r.steps.some((s) => /preferential proof of origin/.test(s.title)));
  const txt = N.toText(r);
  assert.match(txt, /Netherlands/);
  assert.match(txt, /DA-BFAR, DA-BPI/);
  assert.match(txt, /EU catch certificate/);
  assert.match(txt, /REX/);
  assert.equal((txt.match(/^\[ \] \d+\./gm) || []).length, r.steps.length);
});

test("South Korea: PH-KR FTA offered, never auto-passed on a value test", () => {
  const fob = N.parseCentavos("100000"), vnm = N.parseCentavos("90000"); // RVC 10 %: fails AKFTA and RCEP
  const r = N.navigate({ commodity: "processed", dest: "KR", fob, vnm });
  const pk = r.coo.regimes.find((x) => x.code === "PKFTA");
  assert.match(pk.doc, /Form PH-KR/);
  assert.equal(pk.origin.pass, null);
  assert.match(pk.origin.text, /PH-KR FTA, AKFTA and RCEP/);
  // AKFTA and RCEP fail, but the PH-KR rule is unknown, so the tool must not say "no preferential route".
  assert.equal(r.coo.nonPref.primary, false);
  const hi = N.navigate({ commodity: "processed", dest: "KR", fob, vnm: N.parseCentavos("1000") });
  assert.deepEqual(hi.coo.qualifying, ["AKFTA", "RCEP"]);
  // Wholly obtained goods qualify under all three.
  assert.deepEqual(N.navigate({ commodity: "fresh-fruit", dest: "KR" }).coo.qualifying, ["PKFTA", "AKFTA", "RCEP"]);
});

test("halal certificate: PAB-accredited body (RA 10817); Indonesia date only for Indonesia", () => {
  const jp = N.navigate({ commodity: "processed", dest: "JP", halal: true }).ship.find((i) => i.key === "halal");
  assert.match(jp.title, /Philippine Accreditation Bureau/);
  assert.match(jp.why, /RA 10817/);
  assert.doesNotMatch(jp.why, /Indonesia/);
  const id = N.navigate({ commodity: "processed", dest: "ID", halal: true }).ship.find((i) => i.key === "halal");
  assert.match(id.why, /October 2028.*BPJPH/);
  // The shared requirement text is not mutated by the Indonesia note.
  assert.doesNotMatch(N.REQ.halal.why, /Indonesia/);
});

test("South Korea: when AKFTA and RCEP pass at exactly 40 %, the unchecked PH-KR route is still named", () => {
  // Review fix: the headline listed only the passing forms, so the PH-KR FTA dropped out of the summary.
  const at = N.navigate({ commodity: "processed", dest: "KR", fob: N.parseCentavos("100000"), vnm: N.parseCentavos("60000") });
  assert.deepEqual(at.coo.qualifying, ["AKFTA", "RCEP"]); // RVC exactly 40 % meets the threshold
  assert.deepEqual(at.coo.unchecked, ["PKFTA"]);
  const below = N.navigate({ commodity: "processed", dest: "KR", fob: N.parseCentavos("100000"), vnm: N.parseCentavos("60000.01") });
  assert.deepEqual(below.coo.qualifying, []);
  assert.deepEqual(below.coo.unchecked, ["PKFTA"]);
  assert.equal(below.coo.nonPref.primary, false);
  assert.deepEqual(N.navigate({ commodity: "processed", dest: "TH", fob: N.parseCentavos("100000"), vnm: N.parseCentavos("1") }).coo.unchecked, []);
});

test("an unreadable amount is not tested: no FOB means no pass, never a 100 % RVC", () => {
  // app.js passes fob: null when either amount fails to parse; a zero VNM must not then read as qualifying.
  assert.equal(N.parseCentavos("150,00"), null);
  const r = N.navigate({ commodity: "processed", dest: "KR", fob: null, vnm: 0 });
  assert.deepEqual(r.coo.qualifying, []);
  assert.deepEqual(r.coo.unchecked, ["PKFTA", "AKFTA", "RCEP"]);
  assert.equal(r.coo.nonPref.primary, false);
});
