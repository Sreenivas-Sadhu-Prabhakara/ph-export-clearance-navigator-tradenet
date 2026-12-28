/* PH export clearance navigator — pure logic. No DOM, no network.
   Loaded as a browser global (window.ExportNav) and as a CommonJS module for node --test.

   Input: a commodity, a destination and a few yes/no facts about the shipment.
   Output: the agency clearances, one-time registrations, TradeNet steps and the
   certificate-of-origin route (preferential form vs PCCI non-preferential CoO).

   Every agency rule here is a checklist item to confirm with the agency, not a ruling.
   Rates/thresholds are parameters the user can edit. Money is integer centavos. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.ExportNav = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /* ---------- agencies ---------- */
  var AGENCIES = {
    BPI: { name: "Bureau of Plant Industry", dept: "Department of Agriculture", short: "DA-BPI" },
    BFAR: { name: "Bureau of Fisheries and Aquatic Resources", dept: "Department of Agriculture", short: "DA-BFAR" },
    BAI: { name: "Bureau of Animal Industry", dept: "Department of Agriculture", short: "DA-BAI" },
    NMIS: { name: "National Meat Inspection Service", dept: "Department of Agriculture", short: "DA-NMIS" },
    FDA: { name: "Food and Drug Administration Philippines", dept: "Department of Health", short: "FDA-PH" },
    SRA: { name: "Sugar Regulatory Administration", dept: "Department of Agriculture", short: "SRA" },
    PCA: { name: "Philippine Coconut Authority", dept: "Department of Agriculture", short: "PCA" },
    PHILFIDA: { name: "Philippine Fiber Industry Development Authority", dept: "Department of Agriculture", short: "PhilFIDA" },
    DENR: { name: "Biodiversity Management Bureau", dept: "Department of Environment and Natural Resources", short: "DENR-BMB" },
    BOC: { name: "Bureau of Customs", dept: "Department of Finance", short: "BOC" },
    PCCI: { name: "Philippine Chamber of Commerce and Industry", dept: "private chamber", short: "PCCI" }
  };

  /* ---------- requirement building blocks ----------
     kind: "once" = one-time registration/licence; "ship" = per-shipment permit/clearance/certificate.
     Each item names the agency and says why it applies. */
  var REQ = {
    bpiPhyto: { agency: "BPI", kind: "ship", title: "Phytosanitary certificate for export",
      why: "Plants and plant products leave the Philippines with a phytosanitary certificate from the national plant protection organisation (DA-BPI). The importing country's phytosanitary import conditions decide the inspection, treatment and additional declarations." },
    bpiProtocol: { agency: "BPI", kind: "once", title: "Registered farm / packing house / treatment facility for the target market (if the market's protocol requires it)",
      why: "Some markets admit fresh fruit only from registered farms or packing houses, or after an approved treatment (e.g. vapour heat). Ask DA-BPI whether your fruit-and-market pair has a bilateral protocol." },
    bfarHealth: { agency: "BFAR", kind: "ship", title: "Fishery health / sanitary certificate for export",
      why: "DA-BFAR is the competent authority that certifies fish and fishery products for export. Sampling and laboratory results may be required before release." },
    bfarClearance: { agency: "BFAR", kind: "ship", title: "BFAR export commodity clearance for the fishery product",
      why: "Exports of fish, other aquatic animals and aquatic products are cleared by DA-BFAR shipment by shipment. Check the current clearance name, fees and attachments with BFAR." },
    bfarRegistration: { agency: "BFAR", kind: "once", title: "BFAR registration / accreditation of the exporter and processing establishment",
      why: "Fishery exporters and their processing plants are registered with DA-BFAR; markets such as the EU accept product only from establishments on their approved list." },
    baiVet: { agency: "BAI", kind: "ship", title: "Veterinary health certificate / export clearance",
      why: "Animal-origin products are certified by the DA veterinary authority. DA-BAI covers animals and animal by-products; check whether your product falls under BAI or NMIS." },
    nmisCert: { agency: "NMIS", kind: "ship", title: "Meat inspection / export certificate from an NMIS-accredited establishment",
      why: "Meat and meat products for export must come from an establishment accredited by DA-NMIS, which certifies the consignment." },
    fdaLto: { agency: "FDA", kind: "once", title: "FDA License to Operate (LTO) as food manufacturer / exporter",
      why: "Food business establishments are licensed by FDA-PH under the FDA Act of 2009 (RA 9711) and the Food Safety Act of 2013 (RA 10611)." },
    fdaCpr: { agency: "FDA", kind: "once", title: "FDA Certificate of Product Registration (CPR) for the packaged product",
      why: "Pre-packaged processed food is registered product by product. Whether an export-only product needs a CPR depends on current FDA rules and what the buyer asks for — check current rules." },
    fdaCfs: { agency: "FDA", kind: "ship", title: "FDA Certificate of Free Sale / export certificate (if the buyer or importing country asks for it)",
      why: "Many importers ask for a certificate showing the product is lawfully made and sold in the Philippines. It is requested from FDA-PH and normally presupposes the LTO (and CPR)." },
    sraLicense: { agency: "SRA", kind: "once", title: "SRA registration / licence as sugar or molasses trader-exporter",
      why: "Trade in sugar and molasses is regulated by the Sugar Regulatory Administration, which registers traders and classifies sugar for the domestic and export markets." },
    sraClearance: { agency: "SRA", kind: "ship", title: "SRA export clearance for the sugar / molasses lot",
      why: "Each export lot of sugar or molasses needs SRA clearance against the classification it is allowed to be exported under (check the current Sugar Order)." },
    pcaRegistration: { agency: "PCA", kind: "once", title: "PCA registration / licence as coconut product exporter",
      why: "The Philippine Coconut Authority registers and licenses exporters of coconut products." },
    pcaClearance: { agency: "PCA", kind: "ship", title: "PCA export clearance / quality certificate for the coconut product shipment",
      why: "Coconut product exports are cleared by PCA shipment by shipment, with quality inspection for products it grades. Check the current PCA document name and fees." },
    philfida: { agency: "PHILFIDA", kind: "ship", title: "PhilFIDA fiber grading and export certification",
      why: "Abaca and other natural fibers are graded and their export certified by PhilFIDA; exporters are also licensed by PhilFIDA." },
    cites: { agency: "DENR", kind: "ship", title: "CITES export permit (species listed under CITES)",
      why: "Wild species listed in the CITES appendices need an export permit under RA 9147 (Wildlife Resources Conservation and Protection Act): DENR-BMB for terrestrial plants and animals, DA-BFAR for aquatic and marine species." },
    ispm15: { agency: "BPI", kind: "ship", title: "ISPM 15 treated and marked wood packaging (pallets, crates)",
      why: "Solid wood packaging must be heat-treated or fumigated and carry the ISPM 15 mark. Use a treatment provider accredited by DA-BPI." },
    halal: { agency: null, kind: "ship", title: "Halal certificate from a halal certifying body accredited by the Philippine Accreditation Bureau",
      why: "Goods exported from the Philippines as halal must be certified by a halal certifying body accredited by the Philippine Accreditation Bureau (RA 10817, Philippine Halal Export Development and Promotion Act). The certifier must also be accepted by the importing country or your buyer, so check both before you pay one." }
  };

  /* ---------- commodities ----------
     reqs: always required for this commodity. woDefault: the product is usually
     "wholly obtained" in the Philippines (grown, harvested, caught by a PH vessel) — check. */
  var COMMODITIES = [
    { id: "fresh-fruit", label: "Fresh fruit (mango, banana, pineapple, papaya…)", group: "Plant products", reqs: ["bpiPhyto", "bpiProtocol"], woDefault: true },
    { id: "fresh-veg", label: "Fresh vegetables and root crops", group: "Plant products", reqs: ["bpiPhyto"], woDefault: true },
    { id: "plants", label: "Live plants, cut flowers, orchids, planting materials and seeds", group: "Plant products", reqs: ["bpiPhyto"], woDefault: true, hintCites: true },
    { id: "beans", label: "Green coffee beans, cacao beans, dried spices", group: "Plant products", reqs: ["bpiPhyto"], woDefault: true },
    { id: "grains", label: "Rice, corn and other grains", group: "Plant products", reqs: ["bpiPhyto"], woDefault: true },
    { id: "sugar", label: "Raw or refined sugar", group: "Sugar", reqs: ["sraLicense", "sraClearance"], woDefault: false },
    { id: "muscovado", label: "Muscovado sugar (retail packs)", group: "Sugar", reqs: ["sraLicense", "sraClearance", "fdaLto"], woDefault: false },
    { id: "molasses", label: "Molasses", group: "Sugar", reqs: ["sraLicense", "sraClearance"], woDefault: false },
    { id: "copra", label: "Copra", group: "Coconut products", reqs: ["pcaRegistration", "pcaClearance"], woDefault: true },
    { id: "coconut-oil", label: "Crude or refined coconut oil", group: "Coconut products", reqs: ["pcaRegistration", "pcaClearance"], woDefault: false },
    { id: "desiccated", label: "Desiccated coconut, coconut milk/cream, coconut water", group: "Coconut products", reqs: ["pcaRegistration", "pcaClearance", "fdaLto"], woDefault: false },
    { id: "vco", label: "Virgin coconut oil (food grade)", group: "Coconut products", reqs: ["pcaRegistration", "pcaClearance", "fdaLto"], woDefault: false },
    { id: "coir", label: "Coco coir, coco peat, shell charcoal", group: "Coconut products", reqs: ["pcaRegistration", "pcaClearance"], woDefault: false, note: "Some importing countries treat coco peat as a growing medium and ask for a DA-BPI phytosanitary certificate — check the import conditions." },
    { id: "fish-fresh", label: "Fresh, chilled or frozen fish and seafood", group: "Fishery products", reqs: ["bfarRegistration", "bfarHealth", "bfarClearance"], woDefault: true, fishery: true },
    { id: "fish-live", label: "Live aquatic animals (crabs, groupers, ornamental fish)", group: "Fishery products", reqs: ["bfarRegistration", "bfarHealth", "bfarClearance"], woDefault: true, fishery: true, hintCites: true },
    { id: "fish-dried", label: "Dried, smoked or salted fish and squid", group: "Fishery products", reqs: ["bfarRegistration", "bfarHealth", "bfarClearance"], woDefault: false, fishery: true,
      note: "If the product is made in an FDA-licensed food plant (e.g. bottled or canned), FDA-PH rules may apply instead of or as well as BFAR — check which agency covers your product form." },
    { id: "seaweed", label: "Dried seaweed (raw)", group: "Fishery products", reqs: ["bfarRegistration", "bfarClearance"], woDefault: true, fishery: true },
    { id: "processed", label: "Processed food (dried mango, chips, sauces, canned/bottled goods)", group: "Processed food", reqs: ["fdaLto", "fdaCpr", "fdaCfs"], woDefault: false, food: true },
    { id: "meat", label: "Meat and meat products", group: "Animal products", reqs: ["nmisCert", "baiVet"], woDefault: false },
    { id: "abaca", label: "Abaca and other natural fibers", group: "Fibers", reqs: ["philfida"], woDefault: true }
  ];
  var COMMODITY_BY = {};
  COMMODITIES.forEach(function (c) { COMMODITY_BY[c.id] = c; });

  /* Which commodities are "food" for destination rules (US FDA, China GACC). */
  function isFood(c) {
    return c.group !== "Fibers" && c.id !== "plants" && c.id !== "coir" && c.id !== "copra" && c.id !== "molasses";
  }

  /* ---------- preferential origin regimes ----------
     doc: what proves origin. rvcPct: default regional value content threshold (editable). */
  var REGIMES = {
    ATIGA: { name: "ASEAN Trade in Goods Agreement (ATIGA)", doc: "ATIGA Form D (e-Form D exchanged through the ASEAN Single Window), or an origin declaration under ASEAN-wide self-certification if you are a registered/certified exporter", issuer: "BOC", rvcPct: 40 },
    ACFTA: { name: "ASEAN–China FTA (ACFTA)", doc: "ACFTA Form E", issuer: "BOC", rvcPct: 40 },
    RCEP: { name: "Regional Comprehensive Economic Partnership (RCEP)", doc: "RCEP Certificate of Origin, or a declaration of origin by an approved exporter", issuer: "BOC", rvcPct: 40 },
    AJCEP: { name: "ASEAN–Japan Comprehensive Economic Partnership (AJCEP)", doc: "AJCEP Form AJ", issuer: "BOC", rvcPct: 40 },
    PJEPA: { name: "Philippines–Japan Economic Partnership Agreement (PJEPA)", doc: "PJEPA Form JP", issuer: "BOC", rvcPct: 40 },
    AKFTA: { name: "ASEAN–Korea FTA (AKFTA)", doc: "AKFTA Form AK", issuer: "BOC", rvcPct: 40 },
    /* In force since 31 December 2024 (EO 80; BOC CMO 11-2024). Sources: portcalls.com BOC guidelines on PH-KR proof of
       origin; philippineftas.dti.gov.ph/discover-fta/case-model-fta/pkfta. Its general value-content rule could not be
       checked, so rvcPct is null: it never auto-passes on a value test. */
    PKFTA: { name: "Philippines–Korea Free Trade Agreement (PH-KR FTA), in force since 31 December 2024",
      doc: "Certificate of origin on Form PH-KR, applied for through the BOC portal after a Product Evaluation Report (BOC Export Coordination Division, or the export division of a port outside Metro Manila); or an origin declaration by an approved exporter",
      issuer: "BOC", rvcPct: null,
      psrText: "This tool has no checked general origin rule for the PH-KR FTA. Look up the product rule for your HS code, and compare the Korean duty under the PH-KR FTA, AKFTA and RCEP." },
    AANZFTA: { name: "ASEAN–Australia–New Zealand FTA (AANZFTA)", doc: "AANZFTA Certificate of Origin (Form AANZ)", issuer: "BOC", rvcPct: 40 },
    AIFTA: { name: "ASEAN–India Trade in Goods Agreement (AIFTA)", doc: "AIFTA Form AI", issuer: "BOC", rvcPct: 35, extra: "AIFTA's general rule pairs the value test with a change in tariff subheading (CTSH)." },
    EUGSP: { name: "EU Generalised Scheme of Preferences (GSP+)", doc: "Statement on origin on the invoice by an exporter registered in the REX (Registered Exporter) system", issuer: "self (REX registration through BOC)", rvcPct: null,
      // New EU GSP Regulation applies from 1 January 2027 (policy.trade.ec.europa.eu, generalised-scheme-preferences); PH status after that date not confirmed.
      psrText: "This scheme uses product-specific rules (often a tariff-heading change or sufficient processing); look up the rule for your HS code. A new EU GSP Regulation applies from 1 January 2027: for shipments from that date, confirm the Philippines still has GSP+ status before you claim it." },
    UKDCTS: { name: "UK Developing Countries Trading Scheme (DCTS)", doc: "Origin statement on the commercial document (check current UK DCTS rules of origin)", issuer: "self", rvcPct: null },
    EFTA: { name: "EFTA–Philippines Free Trade Agreement", doc: "Origin declaration on the invoice (check current EFTA–PH rules of origin)", issuer: "self", rvcPct: null }
  };

  var ASEAN = ["BN", "KH", "ID", "LA", "MY", "MM", "SG", "TH", "VN"];
  var EU_NAMES = { AT: "Austria", BE: "Belgium", BG: "Bulgaria", HR: "Croatia", CY: "Cyprus", CZ: "Czechia", DK: "Denmark",
    EE: "Estonia", FI: "Finland", FR: "France", DE: "Germany", GR: "Greece", HU: "Hungary", IE: "Ireland", IT: "Italy",
    LV: "Latvia", LT: "Lithuania", LU: "Luxembourg", MT: "Malta", NL: "Netherlands", PL: "Poland", PT: "Portugal",
    RO: "Romania", SK: "Slovakia", SI: "Slovenia", ES: "Spain", SE: "Sweden" };
  var EU = Object.keys(EU_NAMES);

  var DESTINATIONS = [
    ["BN", "Brunei"], ["KH", "Cambodia"], ["ID", "Indonesia"], ["LA", "Laos"], ["MY", "Malaysia"], ["MM", "Myanmar"],
    ["SG", "Singapore"], ["TH", "Thailand"], ["VN", "Vietnam"],
    ["CN", "China"], ["JP", "Japan"], ["KR", "South Korea"], ["AU", "Australia"], ["NZ", "New Zealand"], ["IN", "India"],
    ["HK", "Hong Kong"], ["TW", "Taiwan"], ["US", "United States"], ["CA", "Canada"], ["GB", "United Kingdom"],
    ["CH", "Switzerland"], ["NO", "Norway"], ["IS", "Iceland"], ["LI", "Liechtenstein"],
    ["AE", "United Arab Emirates"], ["SA", "Saudi Arabia"], ["QA", "Qatar"], ["KW", "Kuwait"]
  ].concat(EU.map(function (c) { return [c, EU_NAMES[c]]; })).map(function (p) { return { code: p[0], name: p[1] }; });

  function regimesFor(dest) {
    if (ASEAN.indexOf(dest) >= 0) return ["ATIGA", "RCEP"];
    if (EU.indexOf(dest) >= 0) return ["EUGSP"];
    switch (dest) {
      case "CN": return ["ACFTA", "RCEP"];
      case "JP": return ["PJEPA", "AJCEP", "RCEP"];
      case "KR": return ["PKFTA", "AKFTA", "RCEP"];
      case "AU": case "NZ": return ["AANZFTA", "RCEP"];
      case "IN": return ["AIFTA"];
      case "GB": return ["UKDCTS"];
      case "CH": case "NO": case "IS": case "LI": return ["EFTA"];
      default: return [];
    }
  }

  var DEST_BY = {};
  DESTINATIONS.forEach(function (d) { DEST_BY[d.code] = d; });

  /* GACC Decree No. 280, in force 1 June 2026, replaced Decree No. 248; the 17 categories are GACC Announcement 27 of 2026.
     Sources: cfs.gov.hk/english/export/export_fem/decree_no_280.html; sfa.gov.sg trade circular on Decree No. 280. */
  var GACC_TEXT = "Every overseas maker, processor and storage site of food exported to mainland China must be registered with the General Administration of Customs of China under GACC Decree No. 280 (in force since 1 June 2026; it replaced Decree No. 248). " +
    "Foods in 17 categories (GACC Announcement 27 of 2026) need an audit and recommendation from the Philippine competent authority first: meat and meat products; casings; bird's nest; bee products; eggs; edible fats and oils; stuffed wheaten food; edible grains; grain flour and malt; dehydrated vegetables; seasoning powder; nuts and seeds; dried fruits; special dietary foods; health foods or supplements; dairy products; aquatic products. " +
    "So fish and seafood, coconut and other edible oils, meat, grains and dried fruit such as dried mango need it. Other foods: the maker applies itself through CIFER (cifer.singlewindow.cn), with no fee. Registration lasts five years. Ask the agency that clears your product which Philippine office gives the recommendation; the registration number goes on the packaging.";

  /* ---------- requirements of the importing country that change what you file at home ---------- */
  function destinationRules(c, dest) {
    var out = [];
    if (c.fishery && EU.indexOf(dest) >= 0) {
      out.push({ title: "EU catch certificate validated by DA-BFAR",
        why: "Wild-caught fishery products entering the EU need a catch certificate under Council Regulation (EC) No 1005/2008 (IUU fishing), validated by the flag-state authority, and must come from an establishment on the EU's approved list for the Philippines. Since 10 January 2026 your EU buyer must enter the certificate in the EU's CATCH IT system." });
    }
    if (dest === "US" && isFood(c)) {
      out.push({ title: "US FDA food facility registration and prior notice",
        why: "Foreign facilities that make, pack or hold food for US consumption register with the US FDA, and each shipment needs prior notice before arrival (usually filed by the importer or broker — confirm who files)." });
      if (c.fishery) out.push({ title: "US seafood HACCP plan",
        why: "Fish and fishery products for the US must be processed under a HACCP plan meeting 21 CFR Part 123; the US importer verifies it." });
    }
    if (dest === "CN" && isFood(c)) {
      out.push({ title: "China GACC registration of the overseas food manufacturer",
        why: GACC_TEXT });
    }
    return out;
  }

  /* ---------- exact decimal parsing ---------- */
  /* "12,345.6" -> 1234560 with places=2. Returns null for anything that is not a plain non-negative decimal. */
  function parseFixed(str, places) {
    var s = String(str == null ? "" : str).replace(/[\s₱]/g, "");
    var m = /^([\d,]+)(?:\.(\d*))?$/.exec(s);
    if (!m) return null;
    // A comma is accepted only as a thousands separator: 100,000 or Indian 1,00,000. "1,5" or "150,00" is refused, not read as 15 or 15000.
    if (m[1].indexOf(",") >= 0 && !/^\d{1,3}(,\d{3})+$/.test(m[1]) && !/^\d{1,2}(,\d{2})*,\d{3}$/.test(m[1])) return null;
    var frac = (m[2] || "");
    if (frac.length > places) return null;
    while (frac.length < places) frac += "0";
    var n = Number(m[1].replace(/,/g, "") + frac);
    return Number.isSafeInteger(n) ? n : null;
  }
  function parseCentavos(str) { return parseFixed(str, 2); }

  function pesos(centavos) {
    var neg = centavos < 0, v = Math.abs(centavos);
    var whole = String(Math.floor(v / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    var cents = String(v % 100);
    return (neg ? "−" : "") + "₱" + whole + "." + (cents.length < 2 ? "0" + cents : cents);
  }

  /* ---------- origin test ----------
     Build-down regional value content: RVC = (FOB − VNM) ÷ FOB × 100, the formula used across
     ASEAN agreements. thresholdBp is the required RVC in basis points (40 % = 4000). */
  function rvc(fobCentavos, vnmCentavos, thresholdBp) {
    if (!(fobCentavos > 0)) return { ok: false, error: "FOB value must be more than zero." };
    if (!(vnmCentavos >= 0)) return { ok: false, error: "Non-originating material value cannot be negative." };
    if (vnmCentavos > fobCentavos) return { ok: false, error: "Non-originating materials cannot exceed the FOB value." };
    var num = BigInt(fobCentavos - vnmCentavos);
    var fob = BigInt(fobCentavos);
    var bp = Number(num * 10000n / fob); // floored, display only
    var pass = num * 10000n >= BigInt(thresholdBp) * fob; // exact comparison, no rounding
    return { ok: true, rvcBp: bp, pass: pass };
  }

  function originFor(regimeCode, origin) {
    var r = REGIMES[regimeCode];
    if (origin.wo) return { method: "WO", pass: true, text: "Wholly obtained in the Philippines — qualifies under the WO criterion (keep farm/catch records)." };
    if (r.rvcPct == null) {
      return { method: "PSR", pass: null, text: r.psrText || "This scheme uses product-specific rules (often a tariff-heading change or sufficient processing); look up the rule for your HS code." };
    }
    var bp = origin.thresholdBp && origin.thresholdBp[regimeCode] != null ? origin.thresholdBp[regimeCode] : r.rvcPct * 100;
    if (origin.fob == null) return { method: "RVC", pass: null, thresholdBp: bp, text: "Enter FOB and non-originating material values to test the " + fmtPct(bp) + " RVC rule." };
    var t = rvc(origin.fob, origin.vnm || 0, bp);
    if (!t.ok) return { method: "RVC", pass: null, thresholdBp: bp, text: t.error };
    return { method: "RVC", pass: t.pass, rvcBp: t.rvcBp, thresholdBp: bp,
      text: "RVC " + fmtPct(t.rvcBp) + (t.pass ? " meets " : " is below ") + "the " + fmtPct(bp) + " threshold" + (r.extra ? ". " + r.extra : ".") +
        " Your HS code may have a product-specific rule instead — check it." };
  }

  function fmtPct(bp) {
    var whole = Math.floor(bp / 100), frac = bp % 100;
    return whole + (frac ? "." + (frac < 10 ? "0" + frac : String(frac)).replace(/0$/, "") : "") + " %";
  }

  /* ---------- the navigator ----------
     input: { commodity, dest, cites, woodPack, halal, wo, fob, vnm, thresholdBp:{REGIME:bp} } */
  function navigate(input) {
    var c = COMMODITY_BY[input.commodity];
    if (!c) throw new Error("Unknown commodity: " + input.commodity);
    var d = DEST_BY[input.dest];
    if (!d) throw new Error("Unknown destination: " + input.dest);

    var keys = c.reqs.slice();
    if (input.cites) keys.push("cites");
    if (input.woodPack) keys.push("ispm15");
    if (input.halal) keys.push("halal");
    var items = keys.map(function (k) { var r = REQ[k]; return { key: k, agency: r.agency, kind: r.kind, title: r.title, why: r.why }; });
    if (input.halal && d.code === "ID") items.forEach(function (i) {
      // Indonesia: Government Regulation 40 of 2026 moved compulsory import halal certification to October 2028 (rule f-halal-export-ra10817).
      if (i.key === "halal") i.why += " Indonesia: halal certification of imported food, drinks and cosmetics becomes compulsory in October 2028 (Government Regulation 40 of 2026; check again). The certificate must then be from BPJPH or a halal body BPJPH recognises.";
    });
    var once = items.filter(function (i) { return i.kind === "once"; });
    var ship = items.filter(function (i) { return i.kind === "ship"; });

    var agencies = [];
    items.forEach(function (i) { if (i.agency && agencies.indexOf(i.agency) < 0) agencies.push(i.agency); });

    var wo = input.wo == null ? c.woDefault : !!input.wo;
    var origin = { wo: wo, fob: input.fob, vnm: input.vnm, thresholdBp: input.thresholdBp };
    var regimes = regimesFor(d.code).map(function (code) {
      var r = REGIMES[code];
      return { code: code, name: r.name, doc: r.doc, issuer: r.issuer, origin: originFor(code, origin) };
    });
    var qualifying = regimes.filter(function (r) { return r.origin.pass === true; });
    var failing = regimes.length > 0 && regimes.every(function (r) { return r.origin.pass === false; });

    var nonPref;
    if (!regimes.length) {
      nonPref = { primary: true, text: "The Philippines has no preferential trade agreement with " + d.name + " covered by this tool, so there is no preferential form to claim. If your buyer, letter of credit or the importing customs asks for proof of origin, get a non-preferential Certificate of Origin from PCCI." };
    } else if (failing) {
      nonPref = { primary: true, text: "On the figures entered the goods do not meet any preferential origin rule. Ship without a preferential claim; if proof of origin is still asked for, get a non-preferential Certificate of Origin from PCCI." };
    } else {
      nonPref = { primary: false, text: "Only needed if the buyer asks for a plain proof of origin instead of a preferential claim — then get a non-preferential Certificate of Origin from PCCI." };
    }

    return {
      commodity: c, dest: d, once: once, ship: ship, agencies: agencies,
      destination: destinationRules(c, d.code),
      coo: { regimes: regimes, qualifying: qualifying.map(function (r) { return r.code; }), nonPref: nonPref, wo: wo,
        unchecked: regimes.filter(function (r) { return r.origin.pass == null; }).map(function (r) { return r.code; }) },
      steps: tradenetSteps(once, ship, regimes, nonPref),
      notes: [c.note, c.hintCites && !input.cites ? "If the species is listed under CITES (all orchids are, as are some corals, giant clams and seahorses), tick the CITES box — a separate permit is needed." : null].filter(Boolean)
    };
  }

  function agencyShort(code) { return code ? AGENCIES[code].short : "Buyer-driven"; }

  function tradenetSteps(once, ship, regimes, nonPref) {
    var s = [];
    s.push({ phase: "Before your first shipment", title: "Business and tax registration ready",
      text: "Have your DTI (sole proprietor), SEC (corporation/partnership) or CDA (cooperative) registration and your BIR registration. Every later registration asks for them." });
    s.push({ phase: "Before your first shipment", title: "Register as an exporter with the Bureau of Customs",
      text: "Complete BOC client registration/accreditation as an exporter (Client Profile Registration System) — check the current BOC procedure. A customs broker can do this with you." });
    s.push({ phase: "Before your first shipment", title: "Create your company and user accounts on TradeNet",
      text: "TradeNet (tradenet.gov.ph) is the Philippine National Single Window. Regulating agencies issue licences, permits, clearances and certificates (LPCOs) through it." });
    once.forEach(function (i) {
      s.push({ phase: "Before your first shipment", title: agencyShort(i.agency) + ": " + i.title, text: i.why });
    });
    ship.forEach(function (i) {
      var via = i.agency ? "Apply in TradeNet if " + agencyShort(i.agency) + " has this LPCO on TradeNet; otherwise apply through the agency's own office or system (check current coverage). " : "";
      s.push({ phase: "Each shipment", title: agencyShort(i.agency) + ": " + i.title, text: via + i.why });
    });
    s.push({ phase: "Each shipment", title: "Track approvals and keep the LPCO reference numbers",
      text: "Agencies may inspect, sample or ask for lab results before approving. Approved electronic LPCOs are linked to your export declaration, so note each reference number." });
    s.push({ phase: "Each shipment", title: "Lodge the export declaration with the Bureau of Customs",
      text: "Your customs broker lodges the export declaration electronically with BOC, quoting the LPCO references, commercial invoice, packing list and booking. BOC clears the cargo for loading." });
    if (regimes.length && !nonPref.primary) {
      s.push({ phase: "Each shipment", title: "Apply for the preferential proof of origin",
        text: "Use the form for the agreement your buyer will claim (see the certificate-of-origin panel). Certificates are applied for with BOC; self-declared schemes need your exporter registration in place first." });
    } else {
      s.push({ phase: "Each shipment", title: "Non-preferential Certificate of Origin from PCCI (if asked for)",
        text: nonPref.text });
    }
    s.push({ phase: "Each shipment", title: "Send the document set to your buyer",
      text: "Commercial invoice, packing list, bill of lading or air waybill, the agency certificates and the proof of origin — in the form the buyer's letter of credit or contract demands." });
    return s.map(function (x, i) { x.n = i + 1; return x; });
  }

  /* Plain-text checklist for e-mailing to a broker or buyer. */
  function toText(res) {
    var L = [];
    L.push("Export clearance checklist — " + res.commodity.label + " → " + res.dest.name);
    L.push("Agencies: " + (res.agencies.length ? res.agencies.map(agencyShort).join(", ") : "none beyond BOC"));
    L.push("");
    var phase = "";
    res.steps.forEach(function (s) {
      if (s.phase !== phase) { phase = s.phase; L.push(phase.toUpperCase()); }
      L.push("[ ] " + s.n + ". " + s.title);
    });
    if (res.destination.length) {
      L.push("");
      L.push("IMPORTING-COUNTRY REQUIREMENTS");
      res.destination.forEach(function (x) { L.push("[ ] " + x.title); });
    }
    L.push("");
    L.push("CERTIFICATE OF ORIGIN");
    res.coo.regimes.forEach(function (r) {
      var mark = r.origin.pass === true ? "qualifies" : r.origin.pass === false ? "does not qualify" : "check rule";
      L.push("- " + r.doc + " (" + r.code + "): " + mark);
    });
    L.push("- PCCI non-preferential CoO: " + (res.coo.nonPref.primary ? "use this if proof of origin is asked for" : "only if the buyer asks for it"));
    L.push("");
    L.push("Generated with the Open MSME PH export clearance navigator. Confirm every item with the agency — rules change.");
    return L.join("\n");
  }

  return { AGENCIES: AGENCIES, REQ: REQ, COMMODITIES: COMMODITIES, COMMODITY_BY: COMMODITY_BY, REGIMES: REGIMES,
    ASEAN: ASEAN, EU: EU, DESTINATIONS: DESTINATIONS, regimesFor: regimesFor, isFood: isFood,
    parseFixed: parseFixed, parseCentavos: parseCentavos, pesos: pesos, rvc: rvc, fmtPct: fmtPct,
    navigate: navigate, agencyShort: agencyShort, toText: toText };
});
