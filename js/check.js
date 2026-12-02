// Sheet check page (check/index.html): reads the Constants, Catalog, and Contracts tabs the
// way the site does and lists every cell the site cannot use, or will use differently from
// what was probably meant. Nothing here changes the sheet. Row numbers are the sheet's own
// (the header is row 1).
(function () {
  "use strict";
  const { esc, parseCSV, parseNumber, parseBool, parseDate, parseSale } = SI;
  const out = document.getElementById("check-out");
  const sum = document.getElementById("check-sum");

  const CATALOG_COLS = ["id", "type", "category", "name", "price", "unit", "bulk_min", "sale", "sale_from", "sale_until", "brand",
    "description", "image", "visible", "sort", "details", "gallery", "contact", "listed", "stock", "coords", "map", "protected", "locations", "page"];
  const CONTRACT_COLS = ["id", "category", "name", "pay", "price", "unit", "description", "details", "location", "locations", "time_allowed",
    "payment", "paid_by", "deadline", "status", "contact", "listed", "image", "visible", "sort",
    "where", "job", "kind", "time", "time allowed", "open until", "paid by"];
  const TYPE_RE = /^(good|goods|item|serv|store|shop|location|member|brand|division|nation|compact|notice|announce|banner|contract|job|bounty)/i;
  const BOOL_WORDS = ["y", "yes", "true", "1", "active", "x", "n", "no", "false", "0", "hidden", "hide", "inactive"];
  // Each part of the stock cell (split at commas) must be a known word; see parseStock in common.js.
  const STOCK_WORD = /^(out|none|sold|0$|no$|unavail|not |n\/a|closed|paused|on hold|low|few|limited|in|yes|available|ok|plenty|high|open)|(order|request|custom|pre)/i;
  const STATUS_RE = /^(open|closed|filled|done|complete|cancel|taken|claimed|in progress|progress|assigned)/i;

  // One finding: level is "error" (the site shows it wrongly or not at all), "warn" (probably
  // not what was meant), or "info" (worth knowing, often deliberate).
  function finding(level, row, item, text) { return { level, row, item, text }; }

  async function sheet(url) {
    const res = await fetch(url + (url.includes("?") ? "&" : "?") + "nocache=" + Date.now(), { cache: "no-store" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    return res.text();
  }

  // A picture is checked by asking for the file itself; GitHub Pages names are case-sensitive.
  const imgSeen = {};
  function imageExists(file) {
    if (/^https?:\/\//i.test(file)) return Promise.resolve(true);
    if (!(file in imgSeen)) imgSeen[file] = fetch(SI.imageSrc(file), { method: "HEAD", cache: "no-store" }).then(r => r.ok, () => false);
    return imgSeen[file];
  }

  function headerOf(rows) { return rows[0].map(h => h.trim().toLowerCase()); }

  function unknownColumns(head, known, found) {
    head.forEach((h, i) => {
      if (h && !known.includes(h)) found.push(finding("warn", 1, `Column ${colName(i)}`, `The heading "${h}" is not a column the site reads, so this column is ignored. Check the spelling.`));
    });
  }
  function colName(i) { let s = ""; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }

  function checkDate(get, col, label, it, row, found) {
    const raw = get(col);
    // parseDate rolls an impossible date such as 2026-13-45 into a real one; catch those too.
    let bad = raw && parseDate(raw) === undefined;
    const k = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/) || raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (raw && k) {
      const [y, m, d] = k[1].length === 4 ? [+k[1], +k[2], +k[3]] : [+k[3], +k[1], +k[2]];
      const dt = new Date(y, m - 1, d);
      if (dt.getMonth() !== m - 1 || dt.getDate() !== d) bad = true;
    }
    if (bad) found.push(finding("error", row, it, `${label} "${raw}" is not a valid date. Write it as 2026-11-12 or 11/12/2026.`));
  }

  async function checkCatalog(text) {
    const found = [];
    const rows = parseCSV(text);
    if (!rows.length) return [finding("error", 1, "Catalog", "The tab is empty.")];
    const head = headerOf(rows);
    unknownColumns(head, CATALOG_COLS, found);
    ["id", "type", "name", "price"].forEach(c => { if (!head.includes(c)) found.push(finding("error", 1, "Header", `There is no "${c}" column.`)); });
    const parsed = rows.slice(1).map((r, i) => {
      const get = c => { const k = head.indexOf(c); return k >= 0 ? (r[k] || "").trim() : ""; };
      return { r, row: i + 2, get };
    });
    const stores = parsed.filter(p => /^(store|shop|location)/i.test(p.get("type")) && p.get("name"));
    const storeNames = new Set(stores.map(p => p.get("name").toLowerCase()));
    const storeNations = new Set(stores.map(p => p.get("category").toLowerCase()).filter(Boolean));
    const brandKeys = new Set(parsed.filter(p => /^(brand|division)/i.test(p.get("type"))).map(p => (p.get("id") || p.get("name")).toUpperCase()));
    const ids = {};
    const pics = [];
    parsed.forEach(({ r, row, get }) => {
      const id = get("id"), name = get("name"), type = get("type");
      if (id.toLowerCase() === "last_updated") {
        if (!name) found.push(finding("info", row, "last_updated", "The last-updated row has no date in the name column, so the catalog shows no update date."));
        return;
      }
      if (r.every(c => !String(c).trim())) return;
      const it = name || id || "(no name)";
      if (!name) { found.push(finding("warn", row, it, "This row has no name, so the site skips it.")); return; }
      const vis = get("visible");
      if (vis && !BOOL_WORDS.includes(vis.toLowerCase())) found.push(finding("warn", row, it, `visible is "${vis}", which the site reads as no, so the row is hidden. Use yes or no.`));
      if (type && !TYPE_RE.test(type)) found.push(finding("warn", row, it, `The type "${type}" is not one the site knows, so it is shown as a good.`));
      const kind = /^serv/i.test(type) ? "service" : /^(store|shop|location|member|brand|division|nation|compact|notice|announce|banner|contract|job|bounty)/i.test(type) ? "other" : "good";
      if (id) {
        if (ids[id.toLowerCase()]) found.push(finding("error", row, it, `The id "${id}" is also used on row ${ids[id.toLowerCase()]}. Each item needs its own id, or their link pages overwrite each other.`));
        else ids[id.toLowerCase()] = row;
      } else if (kind !== "other") found.push(finding("info", row, it, "This item has no id, so it has no link page of its own for Discord previews."));
      const price = get("price");
      if (kind !== "other") {
        if (price && isNaN(parseNumber(price))) found.push(finding("error", row, it, `price "${price}" is not a number, so the site shows "Price on request". Write only the number.`));
        else if (!price && kind === "good") found.push(finding("info", row, it, "There is no price, so the site shows \"Price on request\"."));
      }
      const bulk = get("bulk_min");
      if (bulk && (isNaN(parseNumber(bulk)) || parseNumber(bulk) <= 0)) found.push(finding("error", row, it, `bulk_min "${bulk}" is not a positive number, so no bulk price is shown.`));
      const sale = get("sale");
      if (sale && !parseSale(sale)) found.push(finding("error", row, it, `sale "${sale}" cannot be read, so no sale is shown. Write 20% or 0.2.`));
      checkDate(get, "sale_from", "sale_from", it, row, found);
      checkDate(get, "sale_until", "sale_until", it, row, found);
      checkDate(get, "listed", "listed", it, row, found);
      const until = parseDate(get("sale_until"), true);
      if (sale && until instanceof Date && until < new Date()) found.push(finding("info", row, it, `The sale ended on ${get("sale_until")}, so it is no longer shown.`));
      const stock = get("stock");
      const badStock = stock.split(/[,;/+&]|\band\b/i).map(t => t.trim()).filter(t => t && !STOCK_WORD.test(t));
      if (badStock.length) found.push(finding("warn", row, it, `stock "${stock}" contains "${badStock.join('", "')}", which the site does not know, so that part shows no label. Use in stock, low, out of stock, unavailable, or made to order (made to order can be combined with one of the others, e.g. "made to order, unavailable").`));
      const kinds = stock.split(/[,;/+&]|\band\b/i).map(t => t.trim().toLowerCase()).filter(t => t && !/(order|request|custom|pre)/.test(t));
      if (kinds.length > 1) found.push(finding("warn", row, it, `stock "${stock}" gives more than one availability; only "${kinds[0]}" is used.`));
      const sort = get("sort");
      if (sort && isNaN(parseNumber(sort))) found.push(finding("warn", row, it, `sort "${sort}" is not a number, so the item goes to the end of its category.`));
      const brand = get("brand");
      if (brand && !brandKeys.has(brand.toUpperCase())) found.push(finding("warn", row, it, `brand "${brand}" does not match the id of any brand row, so the item is not shown in a division's section.`));
      get("locations").split(/[,;\n]+/).map(s => s.trim()).filter(Boolean).forEach(loc => {
        if (!storeNames.has(loc.toLowerCase()) && !storeNations.has(loc.toLowerCase()))
          found.push(finding("warn", row, it, `locations names "${loc}", which is not the name of a store or the nation of a store. The item is not marked as sold there.`));
      });
      if (/^(notice|announce|banner)/i.test(type) && get("category") && !/^(blue|steel|light blue|info|orange|sale|promo|accent|yellow|amber|gold|warn|alert|caution|red|urgent|danger|important|green|good|success|teal|cyan|aqua|new|navy|dark blue|compact|purple|lavender|violet|lilac)/i.test(get("category").trim()))
        found.push(finding("warn", row, it, `The notice colour "${get("category")}" is not one the site offers, so it is shown in blue. Use blue, orange, yellow, red, green, teal, navy, or purple.`));
      const page = get("page");
      if (/^(notice|announce|banner)/i.test(type) && page && !/(all|both|every|good|catalog|shop|store|item|product|contract|job|work)/i.test(page))
        found.push(finding("warn", row, it, `page "${page}" is not one the site knows, so this notice shows nowhere. Use goods, contractors, or both.`));
      const map = get("map");
      if (map && !/^https?:\/\//i.test(map)) found.push(finding("warn", row, it, `map "${map}" is not a web link (it should start with https://), so the map button does not work.`));
      if (get("image")) pics.push({ file: get("image"), row, it, col: "image" });
      get("gallery").split(/[,\n]+/).map(s => s.trim()).filter(Boolean).forEach(f => pics.push({ file: f, row, it, col: "gallery" }));
    });
    await Promise.all(pics.map(async p => {
      if (!(await imageExists(p.file))) found.push(finding("error", p.row, p.it, `The picture "${p.file}" (${p.col}) is not in the images folder. Names must match exactly, including capital letters.`));
    }));
    return found;
  }

  async function checkContracts(text) {
    const found = [];
    const rows = parseCSV(text);
    if (!rows.length) return [finding("info", 1, "Contracts", "The tab is empty, so the Contractors page says no jobs are open.")];
    const head = headerOf(rows);
    unknownColumns(head, CONTRACT_COLS, found);
    if (!head.includes("name") && !head.includes("job")) found.push(finding("error", 1, "Header", 'There is no "name" column.'));
    const ids = {};
    const pics = [];
    rows.slice(1).forEach((r, i) => {
      const row = i + 2;
      const get = c => { const k = head.indexOf(c); return k >= 0 ? (r[k] || "").trim() : ""; };
      const pick = (...cs) => { for (const c of cs) { const v = get(c); if (v) return v; } return ""; };
      if (r.every(c => !String(c).trim())) return;
      const name = pick("name", "job"), id = get("id"), it = name || id || "(no name)";
      if (!name) { found.push(finding("warn", row, it, "This job has no name, so the site skips it.")); return; }
      const vis = get("visible");
      if (vis && !BOOL_WORDS.includes(vis.toLowerCase())) found.push(finding("warn", row, it, `visible is "${vis}", which the site reads as no, so the job is hidden. Use yes or no.`));
      if (id) {
        if (ids[id.toLowerCase()]) found.push(finding("error", row, it, `The id "${id}" is also used on row ${ids[id.toLowerCase()]}. Each job needs its own id.`));
        else ids[id.toLowerCase()] = row;
      } else found.push(finding("info", row, it, "This job has no id, so it has no link page of its own for Discord previews."));
      const pay = pick("pay", "price");
      if (pay && isNaN(parseNumber(pay))) found.push(finding("error", row, it, `pay "${pay}" is not a number, so the site shows "Agreed when you claim it". Write only the number and put the rest in unit.`));
      const status = get("status");
      if (status && !STATUS_RE.test(status)) found.push(finding("warn", row, it, `status "${status}" is not one the site knows, so the job is shown as open. Use open, taken, or closed.`));
      ["deadline", "open until"].forEach(c => checkDate(get, c, c, it, row, found));
      checkDate(get, "listed", "listed", it, row, found);
      const dl = parseDate(pick("deadline", "open until"), true);
      if (dl instanceof Date && dl < new Date() && !/^(closed|filled|done|complete|cancel)/i.test(status))
        found.push(finding("info", row, it, `The deadline (${pick("deadline", "open until")}) has passed, so the job is hidden. Set status to closed, or move the deadline.`));
      if (get("image")) pics.push({ file: get("image"), row, it });
    });
    await Promise.all(pics.map(async p => {
      if (!(await imageExists(p.file))) found.push(finding("error", p.row, p.it, `The picture "${p.file}" is not in the images folder. Names must match exactly, including capital letters.`));
    }));
    return found;
  }

  function table(title, found, note) {
    const order = { error: 0, warn: 1, info: 2 };
    found.sort((a, b) => order[a.level] - order[b.level] || a.row - b.row);
    const label = { error: "Problem", warn: "Check", info: "Note" };
    const counts = ["error", "warn", "info"].map(l => found.filter(f => f.level === l).length);
    return `<section class="check-sec"><h2>${esc(title)}</h2>${note ? `<p class="fine">${note}</p>` : ""}
      ${found.length ? `<p class="check-counts">${counts[0]} problem${counts[0] === 1 ? "" : "s"}, ${counts[1]} to check, ${counts[2]} note${counts[2] === 1 ? "" : "s"}.</p>
      <div class="tablewrap"><table class="check-table"><thead><tr><th>Row</th><th>Item</th><th>Finding</th></tr></thead><tbody>
      ${found.map(f => `<tr class="lvl-${f.level}"><td class="num">${f.row}</td><td>${esc(f.item)}</td><td><span class="lvl">${label[f.level]}</span> ${esc(f.text)}</td></tr>`).join("")}
      </tbody></table></div>` : `<p class="check-ok">No problems found.</p>`}</section>`;
  }

  async function run() {
    out.innerHTML = `<p class="loading">Reading the sheet…</p>`;
    const parts = [], totals = [0, 0];
    const add = (title, found, note) => { totals[0] += found.filter(f => f.level === "error").length; totals[1] += found.filter(f => f.level === "warn").length; parts.push(table(title, found, note)); };
    // Constants: the same checks the calculator makes.
    SI.status.warnings.length = 0;
    await SI.loadConstants();
    add("Constants tab", SI.status.warnings.map(w => finding(/could not be loaded/.test(w) ? "error" : "warn", "", "Constant", w)),
      window.SHEET_CSV_URL ? "" : "No Constants link is set in js/config.js.");
    const cat = (window.CATALOG_CSV_URL || "").trim();
    if (cat) {
      try { add("Catalog tab", await checkCatalog(await sheet(cat))); }
      catch (e) { add("Catalog tab", [finding("error", "", "Catalog", `The tab could not be loaded (${e.message}). Check that it is still published to the web.`)]); }
    } else add("Catalog tab", [], "No Catalog link is set in js/config.js, so the site shows the example items.");
    const jobs = (window.CONTRACTS_CSV_URL || "").trim();
    if (jobs) {
      try { add("Contracts tab", await checkContracts(await sheet(jobs))); }
      catch (e) { add("Contracts tab", [finding("error", "", "Contracts", `The tab could not be loaded (${e.message}). Check that it is still published to the web.`)]); }
    } else add("Contracts tab", [], "No Contracts link is set in js/config.js.");
    out.innerHTML = parts.join("");
    sum.textContent = totals[0] || totals[1]
      ? `${totals[0]} problem${totals[0] === 1 ? "" : "s"} and ${totals[1]} thing${totals[1] === 1 ? "" : "s"} to check. Fix them in the sheet; the site picks up changes within a few minutes.`
      : "Everything the site reads from the sheet is in order.";
    sum.className = "check-summary " + (totals[0] ? "bad" : totals[1] ? "warn" : "good");
  }

  document.getElementById("check-run").addEventListener("click", run);
  run();
})();
