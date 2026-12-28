# PH export clearance navigator (TradeNet)

Pick a commodity and a destination and get the list of Philippine agency licences, permits,
clearances and certificates you need, the agency responsible for each, the TradeNet steps in
order, and which certificate of origin to use: ATIGA Form D, ACFTA Form E, an RCEP certificate,
another FTA form, or a PCCI non-preferential Certificate of Origin.

Part of **Open MSME**, a set of free, open-source tools for micro and small businesses in India and
the Philippines: <https://sreenivas-sadhu-prabhakara.github.io/openmsme/>

**Live tool:** <https://sreenivas-sadhu-prabhakara.github.io/ph-export-clearance-navigator-tradenet/>

## What it does

1. **Agency clearances.** Each of 20 commodities maps to the agency that clears it. Items are split into
   *one-time* registrations (FDA License to Operate, PCA, SRA or BFAR registration) and *per-shipment*
   permits (phytosanitary certificate, BFAR clearance, SRA or PCA export clearance, and others). Three
   shipment facts add a CITES permit, ISPM 15 wood packaging or a halal certificate.
2. **Importing-country items that change what you file at home.** These are the EU catch certificate
   for fishery products, US FDA food facility registration and prior notice (plus seafood HACCP), and
   China GACC manufacturer registration.
3. **TradeNet route.** A numbered checklist covering business and BIR registration, BOC exporter
   registration, the TradeNet account, each agency LPCO, the export declaration, proof of origin and
   the document set for the buyer.
4. **Certificate of origin.** The destination decides the candidate agreements. Goods wholly obtained in
   the Philippines qualify outright. For other goods the tool runs the regional value content test
   `RVC = (FOB − non-originating materials) ÷ FOB × 100` in exact integer centavos (BigInt comparison,
   no rounding) against each agreement's editable threshold. With no agreement, or a failed test, the
   route is a PCCI non-preferential CoO.
5. **Copy checklist** gives you plain text for an e-mail to your customs broker. **Print** saves a PDF.

### Worked example

Processed food (dried mango) to China. FOB ₱250,000.00, imported materials ₱140,000.00.
RVC = 110,000 ÷ 250,000 = **44 %**, which meets the 40 % threshold for ACFTA and RCEP. The tool
returns *ACFTA Form E or RCEP CoO*, plus FDA-PH LTO, CPR and Certificate of Free Sale, and GACC
registration. The same product to India with ₱165,000 of imported materials gives **34 %**, below
AIFTA's 35 %. The tool then routes you to a PCCI non-preferential CoO.

## Who it's for

First-time and small Philippine exporters of agricultural, food, fishery and processed goods who need
to know which agencies to deal with before their first shipment.

## Named rules it implements

| Rule / body | What the tool uses it for |
|---|---|
| TradeNet (Philippine National Single Window) | Account set-up and per-shipment LPCO applications, with the caveat that not every agency LPCO is onboarded yet |
| Bureau of Customs (BOC) | Exporter registration, export declaration, issuing preferential certificates of origin |
| DA-BPI | Phytosanitary certificate. Market protocols (registered farms/packing houses). ISPM 15 treatment providers |
| DA-BFAR | Fishery health certificate, export commodity clearance, establishment registration |
| FDA Philippines: FDA Act of 2009 (RA 9711), Food Safety Act of 2013 (RA 10611) | License to Operate, product registration (CPR), Certificate of Free Sale |
| Sugar Regulatory Administration (SRA) | Trader registration and export clearance for sugar and molasses |
| Philippine Coconut Authority (PCA) | Exporter registration and export clearance for coconut products |
| PhilFIDA | Abaca and natural fiber grading and export certification |
| DA-NMIS / DA-BAI | Meat and animal-product export certification |
| RA 9147 Wildlife Resources Conservation and Protection Act; CITES | CITES export permit (DENR-BMB terrestrial, DA-BFAR aquatic) |
| ISPM 15 | Wood packaging treatment and marking |
| ATIGA (Form D), ACFTA (Form E), RCEP, AJCEP (Form AJ), PJEPA (Form JP), AKFTA (Form AK), AANZFTA, AIFTA (Form AI) | Preferential proof of origin by destination. RVC test with default 40 % (AIFTA 35 % + CTSH), editable |
| Philippines–Korea FTA, in force 31 December 2024 (EO 80; BOC CMO 11-2024): Form PH-KR from BOC after a Product Evaluation Report, or an approved-exporter origin declaration. Sources, read 22 December 2026: <https://portcalls.com/boc-releases-guidelines-on-proof-of-origin-preferential-tariffs-under-ph-korea-fta>, <https://philippineftas.dti.gov.ph/discover-fta/case-model-fta/pkfta> | Offered for South Korea beside AKFTA and RCEP. Its general origin rule could not be checked, so it is never auto-passed on a value test: look up your HS code's rule |
| RA 10817 Philippine Halal Export Development and Promotion Act | Halal exports certified by a body accredited by the Philippine Accreditation Bureau. Indonesia: compulsory import halal certification moved to October 2028 by Government Regulation 40 of 2026 (BPJPH), check again |
| EU GSP+ (REX), UK DCTS, EFTA–Philippines FTA | Self-declared origin statements. Product-specific rules only, so these are never auto-passed. A new EU GSP Regulation applies from 1 January 2027 (<https://policy.trade.ec.europa.eu/development-and-sustainability/generalised-scheme-preferences_en>): confirm the Philippines keeps GSP+ for shipments from that date |
| PCCI | Non-preferential Certificate of Origin |
| EU Council Regulation (EC) No 1005/2008 (IUU) | EU catch certificate for fishery exports; since 10 January 2026 the EU buyer enters it in CATCH (<https://oceans-and-fisheries.ec.europa.eu/fisheries/rules/illegal-fishing_en>) |
| US FDA food facility registration and prior notice; 21 CFR Part 123 | US food and seafood shipments |
| GACC Decree No. 280, in force 1 June 2026 (replaced Decree No. 248); GACC Announcement 27 of 2026 (17 categories). Sources, read 22 December 2026: <https://www.cfs.gov.hk/english/export/export_fem/decree_no_280.html>, Singapore Food Agency trade circular on Decree No. 280 | Registration of overseas food manufacturers exporting to China; the 17 categories that need a home-authority recommendation, others self-apply through CIFER |

## Install and run

It's a static page with no build step, no dependencies and no network calls. Serve the folder:

```sh
python3 -m http.server 8137    # then open http://localhost:8137/
```

Run the tests (Node 18+):

```sh
node --test
```

The logic is in `assets/navigator.js` (pure functions, also loadable from Node). The DOM wiring is
in `assets/app.js`.

## Scope and accuracy

- This is a **navigator for planning a shipment, not a legal ruling**. Agency document names, fees,
  processing times and TradeNet coverage change. Confirm every item with the agency and your customs
  broker. Items whose exact name or applicability we could not state with confidence are labelled
  "check current rules".
- RVC thresholds are **defaults you can edit**. Many HS codes have a product-specific rule (a
  tariff-heading change, or a different percentage) that replaces the general rule. The tool does not
  look up HS-code-specific rules or duty rates, and it does not pick the agreement with the lowest duty.
- "Wholly obtained" is a per-commodity default you can override. Fish is wholly obtained only if
  caught by a Philippine-flagged vessel.
- Not covered: tariff classification, export taxes, fees, lead times, dangerous goods, strategic
  trade (dual-use) controls, non-food manufactured goods, or bilateral agreements this tool doesn't
  list (for example markets outside the destination list). Meat and processed fishery products can
  fall between agencies (NMIS/BAI, BFAR/FDA), so the tool flags these for you to confirm.
- Judgement calls made for this build: muscovado retail packs are treated as SRA + FDA, and desiccated
  coconut and virgin coconut oil as PCA + FDA. Coco peat flags a possible phytosanitary requirement. The
  US, Canada, Hong Kong, Taiwan and Gulf states are treated as having no preferential route, so they
  go to PCCI.
- All input stays in your browser. Nothing is sent anywhere.

MIT licensed. See `LICENSE`.
