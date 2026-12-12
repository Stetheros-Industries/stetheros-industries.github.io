// Shared helpers.
(function () {
  "use strict";

  // ---------- CSV ----------
  function parseCSV(text) {
    const rows = [];
    let row = [], field = "", i = 0, q = false;
    text = String(text).replace(/\r\n?/g, "\n");
    while (i < text.length) {
      const c = text[i];
      if (q) {
        if (c === '"') {
          if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
          q = false; i++; continue;
        }
        field += c; i++; continue;
      }
      if (c === '"') { q = true; i++; continue; }
      if (c === "," || c === "\t") { row.push(field); field = ""; i++; continue; }
      if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; i++; continue; }
      field += c; i++;
    }
    if (field !== "" || row.length) { row.push(field); rows.push(row); }
    return rows.map(r => r.map(s => s.trim())).filter(r => r.some(s => s !== ""));
  }

  function parseNumber(raw) {
    if (raw === null || raw === undefined) return NaN;
    let s = String(raw).trim().replace(/[,\s]/g, "").replace(/^cr/i, "");
    if (s === "") return NaN;
    let pct = false;
    if (s.endsWith("%")) { pct = true; s = s.slice(0, -1); }
    const n = Number(s);
    if (!isFinite(n)) return NaN;
    return pct ? n / 100 : n;
  }

  function parseBool(raw) {
    const s = String(raw || "").trim().toLowerCase();
    return ["y", "yes", "true", "1", "active", "x"].includes(s);
  }

  // ---------- Loading the company sheet ----------
  const CACHE_MAX = 30 * 86400000, WAIT = 2500;
  function cacheGet(key) {
    try { const v = JSON.parse(localStorage.getItem("si-cache:" + key) || "null"); return v && Date.now() - v.at < CACHE_MAX ? v : null; }
    catch (e) { return null; }
  }
  function cacheSet(key, t) { try { localStorage.setItem("si-cache:" + key, JSON.stringify({ at: Date.now(), t })); } catch (e) { /* storage full or blocked */ } }
  let staleBar = null;
  function staleNote(at, fresh) {
    if (!staleBar) {
      staleBar = document.createElement("div");
      staleBar.className = "stale-bar"; staleBar.setAttribute("role", "status");
      const band = document.querySelector(".band");
      if (band) band.after(staleBar); else document.body.prepend(staleBar);
    }
    const when = new Date(at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    staleBar.innerHTML = fresh
      ? `<div class="wrap"><span>Newer information from the company sheet has arrived.</span> <button type="button" class="btn small" onclick="location.reload()">Reload the page</button></div>`
      : `<div class="wrap"><span>The company sheet is slow to respond, so this page shows the copy saved in your browser on ${esc(when)}.</span></div>`;
  }
  async function sheetText(url) {
    const key = url;
    const net = fetch(url + (url.includes("?") ? "&" : "?") + "nocache=" + Date.now(), { cache: "no-store" })
      .then(r => { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); })
      .then(t => { cacheSet(key, t); return t; });
    const saved = cacheGet(key);
    if (!saved) return net;
    try {
      const t = await Promise.race([net, new Promise(res => setTimeout(() => res(null), WAIT))]);
      if (t !== null) return t;
    } catch (e) { /* the sheet could not be reached: use the saved copy */ }
    staleNote(saved.at, false);
    net.then(t => { if (t !== saved.t) staleNote(saved.at, true); else if (staleBar) staleBar.remove(); }, () => {});
    return saved.t;
  }

  // ---------- Constants ----------
  const C = {};
  const meta = {};
  const status = { source: "defaults", lastUpdated: null, warnings: [], loaded: false };

  CONSTANT_SPEC.forEach(s => { C[s.key] = s.value; meta[s.key] = { spec: s, from: "default" }; });

  async function loadConstants() {
    const url = (window.SHEET_CSV_URL || "").trim();
    if (!url) {
      status.source = "defaults";
      status.warnings.push("No constants sheet is configured, so the built-in starting values are in use.");
      status.loaded = true;
      return status;
    }
    try {
      const rows = parseCSV(await sheetText(url));
      const seen = new Set();
      rows.forEach(r => {
        const key = (r[0] || "").trim();
        if (!key || key.toLowerCase() === "key") return;
        if (key === "last_updated") { status.lastUpdated = r[1] || null; return; }
        const m = meta[key];
        if (!m) return;
        seen.add(key);
        const n = parseNumber(r[1]);
        const s = m.spec;
        if (isNaN(n)) {
          status.warnings.push(`"${s.label}" in the sheet is not a number ("${r[1]}"). Using the starting value, ${fmtConst(s.key, s.value)}.`);
        } else if (n < s.min || n > s.max) {
          status.warnings.push(`"${s.label}" in the sheet (${r[1]}) is outside the allowed range of ${fmtConst(s.key, s.min)} to ${fmtConst(s.key, s.max)}. Using the starting value, ${fmtConst(s.key, s.value)}.`);
        } else {
          C[key] = n; m.from = "sheet";
        }
      });
      CONSTANT_SPEC.forEach(s => {
        if (!seen.has(s.key)) status.warnings.push(`"${s.label}" is missing from the sheet. Using the starting value, ${fmtConst(s.key, s.value)}.`);
      });
      if (C.decay_end <= C.decay_start) {
        status.warnings.push("Decay end is not later than decay start in the sheet. Using the starting values for both.");
        ["decay_start", "decay_end"].forEach(k => { C[k] = meta[k].spec.value; meta[k].from = "default"; });
      }
      status.source = "sheet";
    } catch (e) {
      status.source = "defaults";
      status.warnings.push("The constants sheet could not be loaded (" + e.message + "). The built-in starting values are in use, and they may be out of date.");
    }
    status.loaded = true;
    return status;
  }

  // ---------- Formatting ----------
  const nf2 = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const nfn = new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 });
  const nfp = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

  function fmt(v, kind) {
    if (v === null || v === undefined || (typeof v === "number" && !isFinite(v))) return "—";
    if (typeof v !== "number") return String(v);
    switch (kind) {
      case "cr": return nf2.format(v) + " Cr";
      case "pct": return nfp.format(v * 100) + "%";
      case "int": return Math.round(v).toLocaleString("en-US");
      case "wk": return nfn.format(v) + (Math.abs(v) === 1 ? " week" : " weeks");
      case "units": return nfn.format(v) + " units";
      default: return nfn.format(v);
    }
  }
  function fmtConst(key, v) {
    const s = meta[key] && meta[key].spec;
    return s && s.pct ? fmt(v, "pct") : fmt(v);
  }

  // ---------- Math ----------
  function tex(src, display) {
    if (window.katex) {
      try {
        return katex.renderToString(src, { displayMode: display !== false, output: "mathml", throwOnError: false });
      } catch (e) { /* fall through */ }
    }
    const pre = document.createElement("code");
    pre.textContent = src;
    return pre.outerHTML;
  }

  // ---------- Section links ----------
  function secId(sec) { return "s" + String(sec).replace(/\./g, "-"); }
  function secLink(sec) {
    if (!sec) return "";
    return `<a class="sec" href="${window.SITE_ROOT || ""}policy/index.html#${secId(sec)}" title="Open §${sec} in the policy document">§${sec}</a>`;
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  // ---------- Catalog tab ----------
  function parseDate(raw, endOfDay) {
    const s = String(raw || "").trim();
    if (!s) return null;
    let y, m, d, k;
    if ((k = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) { y = +k[1]; m = +k[2]; d = +k[3]; }
    else if ((k = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/))) { m = +k[1]; d = +k[2]; y = +k[3]; }
    else {
      const t = Date.parse(s);
      if (isNaN(t)) return undefined;
      const x = new Date(t); y = x.getFullYear(); m = x.getMonth() + 1; d = x.getDate();
    }
    const out = endOfDay ? new Date(y, m - 1, d, 23, 59, 59, 999) : new Date(y, m - 1, d);
    return isNaN(out) ? undefined : out;
  }
  function fmtDate(dt) {
    const opts = { month: "short", day: "numeric" };
    if (dt.getFullYear() !== new Date().getFullYear()) opts.year = "numeric";
    return dt.toLocaleDateString("en-US", opts);
  }
  function parseSale(raw) {
    const s = String(raw || "").trim();
    let n = parseNumber(s);
    if (isNaN(n) || n <= 0) return 0;
    if (!s.endsWith("%") && n >= 1) n = n / 100;
    return n < 1 ? n : 0;
  }
  function saleNow(it, now) {
    if (!it.sale) return 0;
    now = now || new Date();
    if (it.saleFrom === undefined || it.saleUntil === undefined) return 0;
    if (it.saleFrom && now < it.saleFrom) return 0;
    if (it.saleUntil && now > it.saleUntil) return 0;
    return it.sale;
  }

  const NEW_DAYS = 8;
  function isNew(it, now) {
    if (!(it.listed instanceof Date)) return false;
    now = now || new Date();
    const end = new Date(it.listed.getFullYear(), it.listed.getMonth(), it.listed.getDate() + NEW_DAYS);
    return now >= it.listed && now < end;
  }

  function stockWord(t) {
    if (/^(out|none|sold|0$|no$|unavail|not |n\/a|closed|paused|on hold)/.test(t)) return "out";
    if (/^(low|few|limited)/.test(t)) return "low";
    if (/(order|request|custom|pre)/.test(t)) return "mto";
    if (/^(in|yes|available|ok|plenty|high|open)/.test(t)) return "in";
    return "";
  }
  function parseStock(raw) {
    const words = String(raw || "").toLowerCase().split(/[,;/+&]|\band\b/).map(t => t.trim()).filter(Boolean).map(stockWord);
    return { stock: words.find(w => w && w !== "mto") || "", mto: words.includes("mto") };
  }

  function parseCatalog(text, example, opts) {
    opts = opts || {};
    const rows = parseCSV(text);
    if (!rows.length) return { items: [], updated: null };
    const head = rows[0].map(h => h.toLowerCase().trim()).map(h => (opts.aliases || {})[h] || h);
    const get = (r, name) => { const i = head.indexOf(name); return i >= 0 ? (r[i] || "").trim() : ""; };
    let updated = null;
    const out = [];
    rows.slice(1).forEach((r, idx) => {
      const id = get(r, "id");
      if (id.toLowerCase() === "last_updated") { updated = get(r, "name") || get(r, "price") || null; return; }
      const name = get(r, "name");
      if (!name) return;
      const vis = get(r, "visible");
      if (vis && !parseBool(vis)) return;
      const t = get(r, "type") || opts.type || "";
      const p = parseNumber(get(r, "price"));
      const sort = parseNumber(get(r, "sort"));
      const bulk = parseNumber(get(r, "bulk_min"));
      out.push({
        id, name, example,
        type: /^serv/i.test(t) ? "service" : /^(store|shop|location)/i.test(t) ? "store" : /^member/i.test(t) ? "member" : /^(brand|division)/i.test(t) ? "brand" : /^(nation|compact)/i.test(t) ? "nation" : /^(notice|announce|banner)/i.test(t) ? "notice" : /^(contract|job|bounty)/i.test(t) ? "contract" : "good",
        brand: get(r, "brand").toUpperCase(),
        category: get(r, "category"),
        price: isNaN(p) ? null : p,
        unit: get(r, "unit"),
        bulk: isNaN(bulk) || bulk <= 0 ? null : bulk,
        sale: parseSale(get(r, "sale")),
        saleFrom: parseDate(get(r, "sale_from"), false),
        saleUntil: parseDate(get(r, "sale_until"), true),
        description: get(r, "description"),
        image: get(r, "image"),
        details: get(r, "details"),
        gallery: get(r, "gallery").split(/[,\n]+/).map(s => s.trim()).filter(Boolean),
        contact: get(r, "contact"),
        listed: parseDate(get(r, "listed"), false),
        stock: parseStock(get(r, "stock")).stock,
        mto: parseStock(get(r, "stock")).mto,
        protect: get(r, "protected"),
        deadline: parseDate(get(r, "deadline"), true),
        timeAllowed: get(r, "time_allowed"),
        payment: get(r, "payment"),
        paidBy: get(r, "paid_by"),
        status: get(r, "status").trim().toLowerCase(),
        locations: get(r, "locations").split(/[,;\n]+/).map(s => s.trim()).filter(Boolean),
        coords: get(r, "coords"),
        map: get(r, "map"),
        page: get(r, "page"),
        sort: isNaN(sort) ? 1e9 + idx : sort
      });
    });
    const firstSort = {};
    out.forEach(i => { const k = i.type + "|" + i.category; firstSort[k] = Math.min(firstSort[k] ?? Infinity, i.sort); });
    out.sort((a, b) => (firstSort[a.type + "|" + a.category] - firstSort[b.type + "|" + b.category]) || (a.sort - b.sort) || a.name.localeCompare(b.name));
    return { items: out, updated };
  }

  async function loadCatalog() {
    const url = (window.CATALOG_CSV_URL || "").trim();
    const example = !url;
    let text;
    if (example) {
      const res = await fetch((window.SITE_ROOT || "") + "catalog-template.csv", { cache: "no-store" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      text = await res.text();
    } else text = await sheetText(url);
    return Object.assign(parseCatalog(text, example), { example });
  }

  const CONTRACT_ALIASES = { pay: "price", location: "locations", where: "locations", job: "name", kind: "category", time: "time_allowed", "time allowed": "time_allowed", "open until": "deadline", "paid by": "paid_by" };
  async function loadContracts() {
    const url = (window.CONTRACTS_CSV_URL || "").trim();
    const onlyJobs = r => Object.assign(r, { items: r.items.filter(i => i.type === "contract") });
    if (url) {
      return onlyJobs(Object.assign(parseCatalog(await sheetText(url), false, { type: "contract", aliases: CONTRACT_ALIASES }), { example: false }));
    }
    if (!(window.CATALOG_CSV_URL || "").trim()) {
      const res = await fetch((window.SITE_ROOT || "") + "contracts-template.csv", { cache: "no-store" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      return onlyJobs(Object.assign(parseCatalog(await res.text(), true, { type: "contract", aliases: CONTRACT_ALIASES }), { example: true }));
    }
    return onlyJobs(await loadCatalog());
  }

  function imageSrc(img) {
    const root = window.SITE_ROOT || "";
    return /^https?:\/\//i.test(img) ? img : `${root}images/${img}`;
  }
  function imgSlug(file) {
    return String(file).replace(/\.[^.\/]+$/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  }
  function imageVariant(img, size) {
    if (!img || /^https?:\/\//i.test(img) || !size) return imageSrc(img);
    return `${window.SITE_ROOT || ""}images/${size}/${imgSlug(img)}.webp`;
  }
  function imgAttrs(img, size) {
    const small = imageVariant(img, size), orig = imageSrc(img);
    return `src="${esc(small)}"${small !== orig ? ` data-fallback="${esc(orig)}"` : ""}`;
  }

  function imgAlternates(url) {
    if (/^https?:\/\//i.test(url) && !url.startsWith(location.origin)) return [];
    const m = String(url).match(/^(.*\/)?([^\/?#]+)$/);
    if (!m) return [];
    const dir = m[1] || "", f = m[2], lo = f.toLowerCase();
    return [...new Set([lo, lo.charAt(0).toUpperCase() + lo.slice(1), f.toUpperCase()].map(x => dir + x))].filter(x => x !== url);
  }
  function imgRetry(img) {
    const fb = img.getAttribute("data-fallback");
    if (fb) { img.removeAttribute("data-fallback"); img.dataset.orig = fb; img.dataset.tried = ""; img.src = fb; return true; }
    const orig = img.dataset.orig || img.getAttribute("src");
    img.dataset.orig = orig;
    const tried = (img.dataset.tried || "").split("|").filter(Boolean);
    const next = imgAlternates(orig).find(u => !tried.includes(u));
    if (!next) return false;
    tried.push(next); img.dataset.tried = tried.join("|");
    img.src = next;
    return true;
  }

  const CHECK = '<svg class="ck" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3L13 4.5"/></svg>';
  function copied(btn, label, reset, ms) {
    clearTimeout(btn._ck);
    btn.innerHTML = CHECK + esc(label);
    btn.classList.remove("is-copied"); void btn.offsetWidth; btn.classList.add("is-copied");
    if (reset != null) btn._ck = setTimeout(() => { btn.textContent = reset; btn.classList.remove("is-copied"); }, ms || 1800);
  }
  function flash(el, cls) {
    cls = cls || "flash";
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
  }

  const cardKey = el => el.id || (el.querySelector("[data-item]") || {dataset: {}}).dataset.item || (el.querySelector("h3") || el).textContent.trim();
  function keysOf(box) { return new Set([...box.children].map(cardKey)); }
  function fadeNew(box, prev) {
    [...box.children].forEach(el => { if (!prev.has(cardKey(el))) el.classList.add("entering"); });
  }

  // ---------- Card menu ----------
  const ICONS = {
    open: "M6.5 3H3v10h10V9.5M9 3h4v4M13 3 7.5 8.5",
    add: "M8 3.5v9M3.5 8h9",
    remove: "M4.5 4.5l7 7M11.5 4.5l-7 7",
    link: "M7 9l2-2M6.8 5.2l1.1-1.1a2.6 2.6 0 0 1 3.7 3.7L10.5 9M9.2 10.8l-1.1 1.1a2.6 2.6 0 0 1-3.7-3.7L5.5 7",
    tab: "M2.5 3.5h11v9h-11zM2.5 6.5h11",
    chat: "M2.5 3.5h11v7H7l-3 2.5v-2.5H2.5z"
  };
  const icon = n => `<svg class="ctx-ic" viewBox="0 0 16 16" aria-hidden="true"><path d="${ICONS[n] || ""}"/></svg>`;
  let menuEl = null, menuReturn = null, rightAt = 0, touchAt = 0;
  function closeMenu(refocus) {
    if (!menuEl) return;
    menuEl.remove(); menuEl = null;
    if (refocus && menuReturn) menuReturn.focus();
    menuReturn = null;
  }
  function cardMenu(selector, build) {
    document.addEventListener("pointerdown", e => {
      if (e.pointerType === "touch") touchAt = Date.now();
      else if (e.button === 2) rightAt = Date.now();
    }, true);
    document.addEventListener("contextmenu", e => {
      const byMouse = Date.now() - rightAt < 1000, byTouch = !byMouse && Date.now() - touchAt < 2000;
      if (e.shiftKey && byMouse) return;
      const card = e.target.closest(selector);
      if (!card || e.target.closest("input, textarea, select")) return;
      const spec = build(card);
      if (!spec) return;
      e.preventDefault();
      closeMenu();
      menuReturn = card.querySelector("a, button") || document.activeElement;
      const m = document.createElement("div");
      m.className = "ctx"; m.tabIndex = -1;
      m.setAttribute("role", "dialog"); m.setAttribute("aria-label", spec.title || "Options");
      m.innerHTML = (spec.title ? `<div class="ctx-head"><b>${esc(spec.title)}</b>${spec.sub ? `<span>${esc(spec.sub)}</span>` : ""}</div>` : "")
        + (spec.qty ? `<div class="ctx-qty"><label for="ctx-q">Quantity${spec.qty.unit ? ` <small>(${esc(spec.qty.unit)})</small>` : ""}</label>
          <div class="ctx-qty-row"><span class="stepper"><button type="button" class="step" data-d="-1" aria-label="One fewer">&minus;</button><input id="ctx-q" type="text" inputmode="decimal" autocomplete="off" value="${esc(spec.qty.value)}"><button type="button" class="step" data-d="1" aria-label="One more">+</button></span>
          <button type="button" class="btn small ctx-add">${esc(spec.qty.action)}</button></div></div>` : "")
        + `<div class="ctx-list"></div>` + (byMouse ? `<p class="ctx-hint">Shift + right-click for the browser menu</p>` : "");
      const list = m.querySelector(".ctx-list");
      spec.entries.forEach(en => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "ctx-item";
        b.innerHTML = icon(en.icon) + `<span>${esc(en.label)}</span>`;
        const html = b.innerHTML;
        b.addEventListener("click", () => {
          const r = en.run(b);
          if (r && r.copy) {
            copyText(r.copy, () => {
              copied(b, r.done);
              clearTimeout(b._back); b._back = setTimeout(() => { b.innerHTML = html; b.classList.remove("is-copied"); }, 1800);
            });
          }
          else if (r && r.done) { copied(b, r.done); setTimeout(() => closeMenu(true), 700); }
          else closeMenu(!r || !r.away);
        });
        list.appendChild(b);
      });
      if (spec.qty) {
        const box = m.querySelector("#ctx-q"), add = m.querySelector(".ctx-add");
        const val = () => { const q = parseNumber(box.value); return q > 0 ? q : 0; };
        const step = d => { box.value = String(Math.max(1, Math.round(val()) + d)); box.classList.remove("bad"); };
        m.querySelectorAll(".step").forEach(s => s.addEventListener("click", () => step(Number(s.dataset.d))));
        const go = () => {
          const q = val();
          if (!q) { box.classList.add("bad"); box.focus(); return; }
          copied(add, spec.qty.run(q)); setTimeout(() => closeMenu(true), 700);
        };
        add.addEventListener("click", go);
        box.addEventListener("keydown", k => {
          if (k.key === "Enter") { k.preventDefault(); go(); }
          else if (k.key === "ArrowUp" || k.key === "ArrowDown") { k.preventDefault(); k.stopPropagation(); step(k.key === "ArrowUp" ? 1 : -1); }
        });
      }
      document.body.appendChild(m);
      let x = e.clientX, y = e.clientY;
      if (!(byMouse || byTouch) || (!x && !y)) { const r = (menuReturn || card).getBoundingClientRect(); x = r.left; y = r.bottom + 6; }
      const w = m.offsetWidth, h = m.offsetHeight;
      m.style.left = Math.max(8, Math.min(x, innerWidth - w - 8)) + "px";
      m.style.top = Math.max(8, Math.min(y, innerHeight - h - 8)) + "px";
      menuEl = m;
      if (byMouse || byTouch) m.focus(); else (m.querySelector("#ctx-q") || m.querySelector(".ctx-item")).focus();
      m.addEventListener("keydown", k => {
        const its = [...m.querySelectorAll(".ctx-item")], i = its.indexOf(document.activeElement);
        const all = [...m.querySelectorAll("button, input")], j = all.indexOf(document.activeElement);
        if (k.key === "ArrowDown") { k.preventDefault(); its[(i + 1) % its.length].focus(); }
        else if (k.key === "ArrowUp") { k.preventDefault(); its[i <= 0 ? its.length - 1 : i - 1].focus(); }
        else if (k.key === "Tab") { k.preventDefault(); all[(j + (k.shiftKey ? -1 : 1) + all.length) % all.length].focus(); }
        else if (k.key === "Escape") { k.preventDefault(); closeMenu(true); }
      });
    });
    document.addEventListener("pointerdown", e => { if (menuEl && !menuEl.contains(e.target)) closeMenu(); }, true);
    window.addEventListener("scroll", () => closeMenu(), { passive: true });
    window.addEventListener("resize", () => closeMenu());
    window.addEventListener("blur", () => closeMenu());
  }
  function unhash(s) { try { return decodeURIComponent(s); } catch (e) { return s; } }
  function oldLink(box, text) {
    let n = box.querySelector(".old-link");
    if (!text) {
      if (n) { n.remove(); box.hidden = !box.textContent.trim(); }
      return;
    }
    if (!n) { n = document.createElement("span"); n.className = "old-link"; box.append(n); }
    n.textContent = (box.textContent.trim() && box.firstChild !== n ? " " : "") + text;
    box.hidden = false;
  }
  function opensPlain(e) { return e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey; }

  function copyText(text, done) {
    const fallback = () => window.prompt("Copy this:", text);
    if (navigator.clipboard && window.isSecureContext !== false) navigator.clipboard.writeText(text).then(() => done && done(), fallback);
    else fallback();
  }

  window.SI = { parseCSV, parseNumber, parseBool, C, meta, status, loadConstants, fmt, fmtConst, tex, secId, secLink, esc,
    parseDate, fmtDate, parseSale, saleNow, isNew, parseCatalog, loadCatalog, loadContracts, imageSrc, imageVariant, imgAttrs, imgSlug, imgRetry, copyText, copied, flash, keysOf, fadeNew, cardMenu, closeMenu, opensPlain, unhash, oldLink };
})();
