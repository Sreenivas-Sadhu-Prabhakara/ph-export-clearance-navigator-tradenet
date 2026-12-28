/* PH export clearance navigator — DOM wiring. All logic lives in navigator.js. No network. */
(function () {
  "use strict";
  var N = window.ExportNav;
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  /* ---- selects ---- */
  var groups = {};
  N.COMMODITIES.forEach(function (c) {
    if (!groups[c.group]) { groups[c.group] = el("optgroup"); groups[c.group].label = c.group; $("commodity").appendChild(groups[c.group]); }
    var o = el("option", null, c.label); o.value = c.id; groups[c.group].appendChild(o);
  });
  var destGroups = [["ASEAN", function (d) { return N.ASEAN.indexOf(d.code) >= 0; }],
    ["European Union", function (d) { return N.EU.indexOf(d.code) >= 0; }],
    ["Other markets", function () { return true; }]];
  var placed = {};
  destGroups.forEach(function (g) {
    var og = el("optgroup"); og.label = g[0];
    N.DESTINATIONS.filter(function (d) { return !placed[d.code] && g[1](d); })
      .sort(function (a, b) { return a.name.localeCompare(b.name); })
      .forEach(function (d) { placed[d.code] = true; var o = el("option", null, d.name); o.value = d.code; og.appendChild(o); });
    $("dest").appendChild(og);
  });
  $("commodity").value = "fresh-fruit";
  $("dest").value = "JP";

  /* ---- editable RVC thresholds (kept across destination changes) ---- */
  var thresholdBp = {};
  function renderThresholds(codes) {
    var box = $("thresholds");
    box.textContent = "";
    codes.filter(function (c) { return N.REGIMES[c].rvcPct != null; }).forEach(function (code) {
      var f = el("div", "field thr");
      var id = "thr-" + code;
      var lab = el("label", null, code + " RVC threshold ");
      lab.htmlFor = id;
      lab.appendChild(el("span", "hint", "default " + N.REGIMES[code].rvcPct + " % — check current rules"));
      var wrap = el("div", "inp has-suf");
      var inp = el("input"); inp.type = "text"; inp.id = id; inp.inputMode = "decimal"; inp.autocomplete = "off";
      inp.value = thresholdBp[code] != null ? N.fmtPct(thresholdBp[code]).replace(" %", "") : String(N.REGIMES[code].rvcPct);
      inp.addEventListener("input", function () {
        var v = N.parseFixed(inp.value, 2);
        var bad = v == null || v > 10000;
        inp.setAttribute("aria-invalid", bad ? "true" : "false");
        if (bad) delete thresholdBp[code]; else thresholdBp[code] = v;
        render(false);
      });
      wrap.appendChild(inp); wrap.appendChild(el("span", "suf", "%"));
      f.appendChild(lab); f.appendChild(wrap);
      box.appendChild(f);
    });
  }

  function money(id) {
    var raw = $(id).value.trim();
    if (!raw) { $(id).setAttribute("aria-invalid", "false"); return { v: null }; }
    var v = N.parseCentavos(raw);
    $(id).setAttribute("aria-invalid", v == null ? "true" : "false");
    return v == null ? { v: null, err: true } : { v: v };
  }

  var last = null;

  function render(rebuildThresholds) {
    var commodity = $("commodity").value, dest = $("dest").value;
    var woSel = $("wo").value;
    var fob = money("fob"), vnm = money("vnm");
    var bad = fob.err ? $("fob").value.trim() : vnm.err ? $("vnm").value.trim() : null;
    $("money-err").textContent = bad != null ? "Could not read “" + bad + "”. Enter amounts as plain numbers, e.g. 250000 or 250,000.50 (at most two decimals; commas only between thousands)." : "";

    var res = N.navigate({
      commodity: commodity, dest: dest,
      cites: $("cites").checked, woodPack: $("woodPack").checked, halal: $("halal").checked,
      wo: woSel === "auto" ? null : woSel === "yes",
      // An unreadable amount must not be tested as 0 (that reads as 100 % RVC, a false "Qualifies").
      fob: (fob.err || vnm.err) ? null : fob.v, vnm: vnm.v == null ? 0 : vnm.v, thresholdBp: thresholdBp
    });
    last = res;

    $("wo-hint").textContent = woSel === "auto"
      ? "Usual answer for this commodity: " + (res.commodity.woDefault ? "wholly obtained." : "not wholly obtained — the value test applies.")
      : "";
    $("rvc-box").hidden = res.coo.wo || !res.coo.regimes.length;
    if (rebuildThresholds) renderThresholds(res.coo.regimes.map(function (r) { return r.code; }));

    /* summary */
    var ag = $("agencies"); ag.textContent = "";
    res.agencies.forEach(function (a) {
      var p = el("span", "pill reg", N.AGENCIES[a].short); p.title = N.AGENCIES[a].name + " (" + N.AGENCIES[a].dept + ")"; ag.appendChild(p);
    });
    if (!res.agencies.length) ag.appendChild(el("span", "pill", "Buyer-driven items only"));
    $("counts").textContent = res.once.length + " one-time registration" + (res.once.length === 1 ? "" : "s") + " · " +
      res.ship.length + " per-shipment permit" + (res.ship.length === 1 ? "" : "s") +
      (res.destination.length ? " · " + res.destination.length + " importing-country item" + (res.destination.length === 1 ? "" : "s") : "");

    var q = res.coo.qualifying;
    if (res.coo.nonPref.primary) {
      $("coo-main").textContent = "PCCI non-preferential CoO (if asked for)";
      $("coo-sub").textContent = res.coo.regimes.length ? "Goods do not meet the preferential origin rules on these figures." : "No preferential agreement with " + res.dest.name + ".";
    } else if (q.length) {
      $("coo-main").textContent = q.map(function (c) { return shortDoc(c); }).join(" or ");
      $("coo-sub").textContent = (q.length > 1 ? "Ask your buyer which one gives the lower duty for your HS code." : "Preferential proof of origin your buyer can claim.") +
        // A route whose rule this tool cannot check (PH-KR FTA) may still give the lower duty: name it here too.
        (res.coo.unchecked.length ? " Also compare " + res.coo.unchecked.map(shortDoc).join(" and ") + ": this tool cannot check its origin rule (see table below)." : "");
    } else {
      // Unknown results only: a regime that already failed on the figures is not offered.
      $("coo-main").textContent = res.coo.regimes.filter(function (r) { return r.origin.pass !== false; }).map(function (r) { return shortDoc(r.code); }).join(" or ");
      $("coo-sub").textContent = "Check the origin rule for your HS code (see table below).";
    }

    /* steps */
    var sw = $("steps"); sw.textContent = "";
    var phase = null, ol = null;
    res.steps.forEach(function (s) {
      if (s.phase !== phase) {
        phase = s.phase;
        sw.appendChild(el("h3", "phase", phase));
        ol = el("ol", "steps"); ol.start = s.n; ol.style.counterReset = "s " + (s.n - 1);
        sw.appendChild(ol);
      }
      var li = el("li");
      li.appendChild(el("strong", null, s.title));
      li.appendChild(el("p", null, s.text));
      ol.appendChild(li);
    });
    res.notes.forEach(function (n) { sw.appendChild(el("p", "note", n)); });

    /* destination */
    $("dest-card").hidden = !res.destination.length;
    var dr = $("dest-reqs"); dr.textContent = "";
    res.destination.forEach(function (d) {
      var li = el("li"); li.appendChild(el("strong", null, d.title)); li.appendChild(el("p", null, d.why)); dr.appendChild(li);
    });

    /* CoO table */
    var tb = $("coo-rows"); tb.textContent = "";
    var heads = tb.parentNode.tHead.rows[0].cells;
    if (!res.coo.regimes.length) {
      var tr0 = el("tr"); var td0 = el("td", null, "No preferential agreement with " + res.dest.name + " in this tool."); td0.colSpan = 4; tr0.appendChild(td0); tb.appendChild(tr0);
    }
    res.coo.regimes.forEach(function (r) {
      var tr = el("tr");
      tr.appendChild(el("td", null, r.name));
      tr.appendChild(el("td", null, r.doc));
      tr.appendChild(el("td", null, r.issuer));
      var td = el("td");
      var badge = r.origin.pass === true ? ["ok", "Qualifies"] : r.origin.pass === false ? ["bad", "Does not qualify"] : ["warn", "Check rule"];
      td.appendChild(el("span", "badge " + badge[0], badge[1]));
      td.appendChild(el("div", "small", r.origin.text));
      tr.appendChild(td);
      // Labels for the stacked phone layout (tool.css), taken from the table head.
      Array.prototype.forEach.call(tr.cells, function (c, i) { c.setAttribute("data-label", heads[i].textContent); });
      tb.appendChild(tr);
    });
    $("nonpref").textContent = "Non-preferential CoO: " + res.coo.nonPref.text;
  }

  function shortDoc(code) {
    return { ATIGA: "ATIGA Form D", ACFTA: "ACFTA Form E", RCEP: "RCEP CoO", AJCEP: "Form AJ", PJEPA: "Form JP", PKFTA: "Form PH-KR", AKFTA: "Form AK",
      AANZFTA: "Form AANZ", AIFTA: "Form AI", EUGSP: "REX statement on origin", UKDCTS: "UK DCTS origin statement", EFTA: "EFTA origin declaration" }[code] || code;
  }

  ["commodity", "dest", "wo"].forEach(function (id) { $(id).addEventListener("change", function () { render(true); }); });
  ["cites", "woodPack", "halal"].forEach(function (id) { $(id).addEventListener("change", function () { render(false); }); });
  ["fob", "vnm"].forEach(function (id) { $(id).addEventListener("input", function () { render(false); }); });

  $("print").addEventListener("click", function () { window.print(); });
  $("copy").addEventListener("click", function () {
    var txt = N.toText(last);
    var done = function (ok) { $("copy-msg").textContent = ok ? "Checklist copied — paste it into an e-mail to your broker." : "Copy failed — use Print / Save PDF instead."; };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function () { done(true); }, function () { done(false); });
    else done(false);
  });

  render(true);
})();
