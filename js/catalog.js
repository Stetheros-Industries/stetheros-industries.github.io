// Catalog page.
(function () {
  "use strict";
  const { C, esc, fmt, fmtDate, parseNumber, saleNow, loadConstants, loadCatalog, imageSrc, imageVariant, imgAttrs, copyText } = SI;
  const ROOT = window.SITE_ROOT || "";
  const $ = s => document.querySelector(s);
  const SALE_CHIP = "On sale";
  const NEW_CHIP = "New";
  const BRAND_BG = "#050810";
  const DISCORD = window.DISCORD_URL || "https://discord.gg/qZYwghHq5J";
  const ORDERS_CHANNEL = window.ORDERS_CHANNEL || "#orders";
  let brands = {};

  // ---------- branded divisions (§3.8) ----------
  function hexes(s) { return (String(s || "").match(/#[0-9a-f]{3}(?:[0-9a-f]{3})?\b/gi) || []); }
  function buildBrands() {
    brands = {};
    items.filter(i => i.type === "brand").forEach(b => {
      const key = (b.id || b.name).toUpperCase();
      const c = hexes(b.category);
      brands[key] = { key, name: b.name, image: b.image, description: b.description, example: b.example,
        accent: c[0] || "#2563ff", highlight: c[1] || c[0] || "#2563ff", bg: c[2] || BRAND_BG };
    });
  }
  function brandOf(it) { return it.brand && brands[it.brand] ? brands[it.brand] : null; }
  function slug(k) { return "brand-" + k.toLowerCase().replace(/[^a-z0-9]+/g, "-"); }
  function brandVars(b) { return `--b-acc:${b.accent};--b-hi:${b.highlight};--b-bg:${b.bg}`; }
  function badge(it) {
    const b = brandOf(it);
    return b ? `<a class="brand-badge" href="#${slug(b.key)}" style="${brandVars(b)}"><span class="chev" aria-hidden="true"></span>${esc(b.name)}</a>` : "";
  }

  function catsOf(it) {
    const list = String(it.category || "").split(/[,;]/).map(s => s.trim()).filter(Boolean);
    return list.length ? list : [it.type === "service" ? "Service" : "Other"];
  }
  function catLine(it) { return esc(catsOf(it).join(" · ")); }

  let items = [], category = "All", query = "", discount = 0, discChoice = "none", listsReady = false;
  try { discChoice = localStorage.getItem("si-disc") || "none"; } catch (e) { /* storage blocked */ }

  // ---------- discount ----------
  function presets() {
    const d = C.citizen_discount;
    return [
      { id: "none", label: "No discount", short: "No discount", value: 0 },
      { id: "home", label: `Prunian citizen or government (${fmt(d, "pct")})`, short: `Prunian (${fmt(d, "pct")})`, value: d },
      { id: "plan", label: `Stetheros Compact nation (${fmt(d, "pct")})`, short: `Compact nation (${fmt(d, "pct")})`, value: d },
      { id: "custom", label: "Other discount", short: "Other", value: null }
    ];
  }
  function renderDiscount() {
    const seg = $("#disc-seg");
    seg.innerHTML = presets().map(p => `<button type="button" data-d="${p.id}" aria-pressed="${p.id === discChoice}"${p.short !== p.label ? ` title="${esc(p.label)}"` : ""}>${esc(p.short)}</button>`).join("");
    seg.querySelectorAll("button").forEach(b => b.addEventListener("click", () => { discChoice = b.dataset.d; applyDiscount(); }));
    $("#disc-custom").addEventListener("input", applyDiscount);
    applyDiscount();
  }
  function applyDiscount() {
    const before = discount;
    try { localStorage.setItem("si-disc", discChoice); } catch (e) { /* ignore */ }
    const p = presets().find(x => x.id === discChoice) || presets()[0];
    $("#disc-seg").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.d === p.id)));
    const custom = $(".disc-custom");
    custom.hidden = p.id !== "custom";
    $("#disc-note").hidden = p.id === "none";
    if (p.id === "custom") {
      const inp = $("#disc-custom");
      const n = parseNumber(inp.value);
      const ok = !isNaN(n) && n >= 0 && n <= 100;
      inp.classList.toggle("bad", !ok);
      discount = ok ? n / 100 : 0;
    } else discount = p.value;
    renderCompactList();
    renderGoods(); renderServices();
    const mode = !listsReady || before === discount ? "" : before === 0 ? "anim-strike" : discount === 0 ? "anim-unstrike" : "anim-change";
    if (mode) document.querySelectorAll(".item .price").forEach(p => p.classList.add(mode));
    const od = $("#order-dialog");
    if (od && od.open) renderOrder();
  }
  function renderCompactList() {
    const box = $("#compact-list");
    if (!box) return;
    const nations = items.filter(i => i.type === "nation");
    const show = discChoice === "plan" && nations.length > 0;
    box.hidden = !show;
    if (!show) return;
    box.innerHTML = `<p class="compact-h">Stetheros Compact nations</p>
      <ul class="compact-nations">${nations.map(n => `<li>${esc(n.name)}${n.example ? ' <span class="ex">Example</span>' : ""}${n.description ? ` <span class="compact-note">${esc(n.description)}</span>` : ""}</li>`).join("")}</ul>
      <p class="fine">Citizens and governments of these nations receive the discount, and may resell discounted goods only to each other and to Prunians (<a href="policy/index.html#s11-6">§11.6</a>).</p>`;
  }

  // ---------- catalog ----------
  function perUnit(it) { return !it.unit ? "" : /^each$/i.test(it.unit) ? "each" : `per ${it.unit}`; }
  function tags(it) {
    return (SI.isNew(it) ? ' <span class="new-tag">New</span>' : "") + (saleNow(it) > 0 ? ' <span class="sale-tag">Sale</span>' : "") + (it.example ? ' <span class="ex">Example</span>' : "");
  }
  const STOCK = { in: "In stock", low: "Low stock", out: "Out of stock" };
  const STOCK_MTO = { in: "Available", low: "Limited availability", out: "Unavailable" };
  function stockLabel(it) { return (it.mto ? STOCK_MTO : STOCK)[it.stock] || ""; }
  function stockTag(it, all) {
    const mto = it.mto ? '<span class="stock stock-order">Made to order</span>' : "";
    if (!it.stock || (it.stock === "in" && !all)) return mto;
    return mto + `<span class="stock stock-${it.stock}">${stockLabel(it)}</span>`;
  }
  // ---------- items sold only at some stores ----------
  const lc = s => String(s).trim().toLowerCase();
  function storesFor(it) {
    if (!it.locations || !it.locations.length) return null;
    const all = items.filter(i => i.type === "store");
    const out = [];
    it.locations.forEach(t => {
      const byName = all.filter(st => lc(st.name) === lc(t));
      const byNation = byName.length ? [] : all.filter(st => lc(st.category) === lc(t));
      const hits = byName.length ? byName : byNation;
      if (hits.length) hits.forEach(st => out.push({ name: st.name, nation: st.category }));
      else out.push({ name: t, nation: "" });
    });
    const seen = new Set();
    return out.filter(x => !seen.has(lc(x.name)) && seen.add(lc(x.name)));
  }
  function soldAt(it, store) {
    const list = storesFor(it);
    return !store || !list || list.some(x => lc(x.name) === lc(store));
  }
  function locTag(it) {
    const list = storesFor(it);
    if (!list) return "";
    return `<span class="loc-tag">${list.length === 1 ? `Only at ${esc(list[0].name)}` : "Select locations"}</span>`;
  }
  function tagRow(it) {
    const t = stockTag(it) + locTag(it);
    return t ? `<div class="tag-row">${t}</div>` : "";
  }
  function locationsHTML(it) {
    const list = storesFor(it);
    if (!list) return "";
    const names = list.map(x => `<strong>${esc(x.name)}</strong>${x.nation ? ` (${esc(x.nation)})` : ""}`);
    const joined = names.length < 3 ? names.join(" and ") : names.slice(0, -1).join(", ") + ", and " + names[names.length - 1];
    return `<div class="dlg-locations"><p><strong>Limited availability.</strong> Sold only at ${joined}. Other shops do not stock it (<a href="#stores" data-close>store locations</a>).</p></div>`;
  }
  function priceHTML(it, card) {
    if (it.price === null) {
      const label = it.id.toUpperCase() === "DELIVERY" ? "Quoted by a board member" : it.type === "service" ? "Quoted" : "Price on request";
      return `<div class="price"><span class="list">${label}</span>${it.unit ? `<span class="unit">${esc(it.unit)}</span>` : ""}</div>`;
    }
    const s = saleNow(it);
    const d = it.type === "good" ? discount : 0;
    const now = it.price * (1 - s) * (1 - d);
    const parts = [];
    if (s > 0) parts.push(`the ${fmt(s, "pct")} sale`);
    if (d > 0) parts.push(`your ${fmt(d, "pct")} discount`);
    const disc = parts.length ? `<span class="disc">${fmt(now, "cr")} <small>with ${parts.join(" and ")}</small></span>` : "";
    const ends = s > 0 && it.saleUntil ? `<span class="sale-ends">Sale ends ${esc(fmtDate(it.saleUntil))}</span>` : "";
    const b = C.bulk_discount;
    const bulk = !(it.type === "good" && it.bulk && b > 0) ? ""
      : card ? `<span class="bulk">${esc(fmt(it.bulk))} or more: <b>${fmt(now * (1 - b), "cr")}</b> <span class="per">${esc(perUnit(it))}</span></span>`
      : `<span class="bulk">Order ${esc(fmt(it.bulk))} or more: <b>${fmt(now * (1 - b), "cr")}</b> <span class="per">${esc(perUnit(it))}</span> <small>(${fmt(b, "pct")} bulk discount${parts.length ? `, combined with ${parts.join(" and ")}` : ""})</small></span>`;
    return `<div class="price"><span class="list${parts.length ? " struck" : ""}">${fmt(it.price, "cr")}</span>${it.unit ? `<span class="unit">${esc(it.unit)}</span>` : ""}${disc}${ends}${bulk}</div>`;
  }
  function thumbHTML(it, cls) {
    cls = cls || "thumb";
    if (!it.image) return `<div class="${cls} empty" aria-hidden="true"><img src="${ROOT}assets/icon-192.png" alt=""></div>`;
    return `<div class="${cls}"><img ${imgAttrs(it.image, "thumb")} alt="${esc(it.name)}" loading="lazy" onerror="if(!SI.imgRetry(this)){this.onerror=null;this.parentNode.classList.add('empty');this.src='${ROOT}assets/icon-192.png';this.alt='';}"></div>`;
  }
  // ---------- filters and search (goods and services each have their own) ----------
  function anySale(type) { return items.some(i => i.type === type && saleNow(i) > 0); }
  function anyNew(type) { return items.some(i => i.type === type && SI.isNew(i)); }
  function matches(i, cat, q) {
    const inCat = cat === "All" || (cat === SALE_CHIP ? saleNow(i) > 0 : cat === NEW_CHIP ? SI.isNew(i) : catsOf(i).includes(cat));
    return inCat && (!q || (i.name + " " + i.description + " " + i.category + " " + (i.details || "")).toLowerCase().includes(q));
  }
  function chipsFor(type, host, current, onPick) {
    const cats = ["All", ...(anyNew(type) ? [NEW_CHIP] : []), ...(anySale(type) ? [SALE_CHIP] : []), ...new Set(items.filter(i => i.type === type).flatMap(catsOf))];
    if (!cats.includes(current)) current = "All";
    host.innerHTML = cats.map(c => `<button type="button" class="chip-btn${c === SALE_CHIP ? " chip-sale" : c === NEW_CHIP ? " chip-new" : ""}" aria-pressed="${c === current}" data-c="${esc(c)}">${esc(c)}</button>`).join("");
    host.querySelectorAll("button").forEach(b => b.addEventListener("click", () => onPick(b.dataset.c)));
    return current;
  }
  let svcCategory = "All", svcQuery = "", goodsSort = "featured", svcSort = "featured", hideOut = false, atStore = "";
  function nowPrice(it) { return it.price === null ? null : it.price * (1 - saleNow(it)); }
  function sorted(list, how) {
    const by = {
      featured: () => 0,
      new: (a, b) => (b.listed ? b.listed.getTime() : -Infinity) - (a.listed ? a.listed.getTime() : -Infinity),
      "price-asc": (a, b) => (nowPrice(a) ?? Infinity) - (nowPrice(b) ?? Infinity),
      "price-desc": (a, b) => (nowPrice(b) ?? -Infinity) - (nowPrice(a) ?? -Infinity),
      name: (a, b) => a.name.localeCompare(b.name)
    }[how] || (() => 0);
    return list.map((it, i) => [it, i]).sort((x, y) => by(x[0], y[0]) || x[1] - y[1]).map(x => x[0]);
  }
  function renderStorePick() {
    const storeList = items.filter(i => i.type === "store");
    const show = storeList.length > 1 && items.some(i => (i.type === "good" || i.type === "service") && storesFor(i));
    if (!storeList.some(st => st.name === atStore)) atStore = "";
    document.querySelectorAll(".store-pick").forEach(lab => {
      lab.hidden = !show;
      const sel = lab.querySelector("select");
      sel.innerHTML = `<option value="">All stores</option>` + storeList.map(st => `<option value="${esc(st.name)}"${st.name === atStore ? " selected" : ""}>${esc(st.name)}${st.category ? `, ${esc(st.category)}` : ""}</option>`).join("");
    });
  }
  function renderTools() {
    renderStorePick();
    [["#hide-out-wrap", "good"], ["#hide-out-svc-wrap", "service"]].forEach(([sel, type]) => {
      const w = $(sel);
      if (w) w.hidden = !items.some(i => i.type === type && i.stock === "out");
    });
    const anyListed = type => items.some(i => i.type === type && i.listed instanceof Date);
    [["#sort-goods", "good"], ["#sort-svc", "service"]].forEach(([sel, type]) => {
      const el = $(sel);
      if (!el) return;
      const opt = el.querySelector('option[value="new"]');
      if (opt) opt.hidden = opt.disabled = !anyListed(type);
    });
  }
  function renderChips() {
    category = chipsFor("good", $("#chips"), category, c => { category = c; renderChips(); renderGoods(); });
    const sc = $("#chips-svc");
    if (sc) svcCategory = chipsFor("service", sc, svcCategory, c => { svcCategory = c; renderChips(); renderServices(); });
  }
  function renderGoods() {
    const prev = SI.keysOf($("#goods-grid"));
    const q = query.trim().toLowerCase();
    const list = sorted(items.filter(i => i.type === "good").filter(i => matches(i, category, q)).filter(i => !(hideOut && i.stock === "out")).filter(i => soldAt(i, atStore)), goodsSort);
    $("#goods-grid").innerHTML = list.length ? list.map(it => goodHTML(it, true)).join("")
      : `<p class="empty-msg">No goods match${q ? ` "${esc(query)}"` : ""}.</p>`;
    if (listsReady) SI.fadeNew($("#goods-grid"), prev);
    renderBrands();
  }
  function goodHTML(it, withBadge) {
    return `<article class="item${saleNow(it) > 0 ? " on-sale" : ""}${it.stock === "out" ? " is-out" : ""}"><div class="thumb-open" data-item="${esc(itemKey(it))}" aria-hidden="true">${thumbHTML(it)}</div><div class="item-body">
        <p class="cat">${catLine(it)}${tags(it)}</p>
        ${withBadge ? badge(it) : ""}
        <h3>${titleBtn(it)}</h3>
        ${priceHTML(it, true)}
        ${it.description ? `<p class="desc">${esc(it.description)}</p>` : ""}
        ${tagRow(it)}
      </div></article>`;
  }
  function svcHTML(it, withBadge) {
    return `<article class="svc${it.stock === "out" ? " is-out" : ""}"><div class="thumb-open svc-thumb" data-item="${esc(itemKey(it))}" aria-hidden="true">${thumbHTML(it)}</div>
        <div class="svc-main"><p class="cat">${catLine(it)}${tags(it)}</p>${withBadge ? badge(it) : ""}<h3>${titleBtn(it)}</h3>${it.description ? `<p class="desc">${esc(it.description)}</p>` : ""}${tagRow(it)}</div>
        ${priceHTML(it, true)}
      </article>`;
  }
  function renderBrands() {
    const host = $("#brand-zones");
    if (!host) return;
    host.innerHTML = Object.values(brands).map(b => {
      const goods = items.filter(i => i.type === "good" && i.brand === b.key);
      const svcs = items.filter(i => i.type === "service" && i.brand === b.key);
      const logo = b.image ? `<img class="brand-logo" ${imgAttrs(b.image, "opt")} onerror="SI.imgRetry(this)" alt="${esc(b.name)} logo" loading="lazy">` : "";
      return `<section class="brand-zone" id="${slug(b.key)}" style="${brandVars(b)}" aria-labelledby="${slug(b.key)}-h">
        <div class="wrap brand-inner">
          <header class="brand-head">${logo}<div>
            <p class="brand-kicker">A branded division of Stetheros Industries${b.example ? ' <span class="ex">Example</span>' : ""}</p>
            <h2 id="${slug(b.key)}-h">${esc(b.name)}</h2>
            ${b.description ? `<p class="brand-desc">${esc(b.description)}</p>` : ""}
            <p class="brand-note">Sold through Stetheros Industries shops, at the same prices, discounts, and terms as every other company good (<a href="policy/index.html#s3-8">§3.8</a>).</p>
          </div></header>
          ${goods.length ? `<h3 class="brand-sub">Goods</h3><div class="grid">${goods.map(it => goodHTML(it, false)).join("")}</div>` : ""}
          ${svcs.length ? `<h3 class="brand-sub">Services</h3><div class="services">${svcs.map(it => svcHTML(it, false)).join("")}</div>` : ""}
          ${!goods.length && !svcs.length ? `<p class="empty-msg">Goods from ${esc(b.name)} will be listed here.</p>` : ""}
        </div>
      </section>`;
    }).join("");
  }
  function renderServices() {
    const prev = SI.keysOf($("#services-list"));
    const all = items.filter(i => i.type === "service");
    const q = svcQuery.trim().toLowerCase();
    const list = sorted(all.filter(i => matches(i, svcCategory, q)).filter(i => !(hideOut && i.stock === "out")).filter(i => soldAt(i, atStore)), svcSort);
    $("#services-list").innerHTML = list.length ? list.map(it => svcHTML(it, true)).join("")
      : all.length ? `<p class="empty-msg">No services match${q ? ` "${esc(svcQuery)}"` : ""}.</p>`
      : `<p class="empty-msg">No services are listed at the moment.</p>`;
    if (listsReady) SI.fadeNew($("#services-list"), prev);
  }
  let storeNation = "";
  function renderStoreFilter() {
    const sel = $("#store-nation");
    if (!sel) return;
    const nations = [...new Set(items.filter(i => i.type === "store").map(i => i.category.trim()).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b));
    sel.closest("label").hidden = nations.length < 2;
    if (!nations.includes(storeNation)) storeNation = "";
    sel.innerHTML = `<option value="">All nations</option>` + nations.map(n => `<option value="${esc(n)}"${n === storeNation ? " selected" : ""}>${esc(n)}</option>`).join("");
  }
  function coordNums(s) { return (String(s || "").match(/-?\d+(?:\.\d+)?/g) || []); }
  function coordsHTML(it) {
    const n = coordNums(it.coords);
    const map = /^https?:\/\//i.test(it.map) ? `<a class="store-map" href="${esc(it.map)}" target="_blank" rel="noopener">Open map</a>` : "";
    if (n.length < 2 && !map) return "";
    const axes = n.length === 2 ? ["X", "Z"] : ["X", "Y", "Z"];
    const shown = n.length >= 2 ? n.slice(0, 3).map((v, i) => `<span><i>${axes[i]}</i> ${esc(v)}</span>`).join("") : "";
    return `<span class="store-coords">${shown}${shown ? `<button type="button" class="copy-coords" data-coords="${esc(n.slice(0, 3).join(" "))}" aria-label="Copy the coordinates of ${esc(it.name)}">Copy</button>` : ""}${map}</span>`;
  }
  function renderStores() {
    const prev = SI.keysOf($("#stores-list"));
    const list = items.filter(i => i.type === "store" && (!storeNation || i.category.trim() === storeNation));
    $("#stores-list").innerHTML = list.length ? list.map(it => `<li class="store">
        ${thumbHTML(it, "store-img")}
        <div class="store-text">
          <span class="store-city">${esc(it.name)}${it.example ? ' <span class="ex">Example</span>' : ""}</span>
          <span class="store-nation">${esc(it.category)}</span>
          ${it.description ? `<span class="store-note">${esc(it.description)}</span>` : ""}
          ${coordsHTML(it)}
        </div>
      </li>`).join("") : `<li class="empty-msg">Store locations will be listed here.</li>`;
    if (listsReady) SI.fadeNew($("#stores-list"), prev);
    $("#delivery-fee").textContent = "Delivery is charged at a rate quoted by a board member when you place the order.";
  }

  $("#q").addEventListener("input", e => { query = e.target.value; renderGoods(); });
  if ($("#store-nation")) $("#store-nation").addEventListener("change", e => { storeNation = e.target.value; renderStores(); });
  if ($("#q-svc")) $("#q-svc").addEventListener("input", e => { svcQuery = e.target.value; renderServices(); });
  if ($("#sort-goods")) $("#sort-goods").addEventListener("change", e => { goodsSort = e.target.value; renderGoods(); renderToggles(); });
  if ($("#sort-svc")) $("#sort-svc").addEventListener("change", e => { svcSort = e.target.value; renderServices(); renderToggles(); });
  document.querySelectorAll("#hide-out, #hide-out-svc").forEach(box => box.addEventListener("change", e => {
    hideOut = e.target.checked;
    document.querySelectorAll("#hide-out, #hide-out-svc").forEach(o => { o.checked = hideOut; });
    renderGoods(); renderServices(); renderToggles();
  }));
  document.querySelectorAll(".store-pick select").forEach(sel => sel.addEventListener("change", e => {
    atStore = e.target.value;
    document.querySelectorAll(".store-pick select").forEach(o => { o.value = atStore; });
    renderGoods(); renderServices(); renderToggles();
  }));
  function renderToggles() {
    const n = { "tools-goods": (goodsSort !== "featured") + !!atStore + hideOut, "tools-svc": (svcSort !== "featured") + !!atStore + hideOut };
    document.querySelectorAll(".tools-toggle").forEach(b => {
      const k = n[b.getAttribute("aria-controls")] || 0;
      b.textContent = k ? `Sort and filter (${k})` : "Sort and filter";
    });
  }
  document.querySelectorAll(".tools-toggle").forEach(b => b.addEventListener("click", () => {
    const panel = document.getElementById(b.getAttribute("aria-controls"));
    const open = b.getAttribute("aria-expanded") !== "true";
    b.setAttribute("aria-expanded", String(open));
    panel.classList.toggle("open", open);
  }));
  document.addEventListener("click", e => {
    const b = e.target.closest(".copy-coords");
    if (!b) return;
    copyText(b.dataset.coords, () => SI.copied(b, "Copied", "Copy", 1600));
  });


  // ---------- order list ----------
  let order = [];
  let orderMeta = { name: "", where: "", note: "" };
  function saveOrder() {
    try { localStorage.setItem("si-order", JSON.stringify(order)); localStorage.setItem("si-order-meta", JSON.stringify(orderMeta)); } catch (e) { /* ignore */ }
  }
  function loadOrder() {
    try {
      const o = JSON.parse(localStorage.getItem("si-order") || "[]");
      const m = JSON.parse(localStorage.getItem("si-order-meta") || "{}");
      order = Array.isArray(o) ? o.filter(l => l && byKey(l.k) && l.q > 0) : [];
      orderMeta = Object.assign(orderMeta, m && typeof m === "object" ? m : {});
    } catch (e) { order = []; }
  }
  function byKey(k) { return items.find(i => (i.type === "good" || i.type === "service") && itemKey(i) === k); }
  function qtyOf(k) { const l = order.find(x => x.k === k); return l ? l.q : 0; }
  function setQty(k, q) {
    const at = order.findIndex(l => l.k === k);
    order = order.filter(l => l.k !== k);
    if (q > 0) { if (at >= 0) order.splice(at, 0, { k, q }); else order.push({ k, q }); }
    if (order.length) cleared = null;
    saveOrder(); renderOrderFab();
    const od = $("#order-dialog");
    if (od && od.open) renderOrder();
  }
  const nav = performance.getEntriesByType && performance.getEntriesByType("navigation")[0];
  const freshTop = !!(nav && nav.type === "reload");
  if (freshTop) {
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    window.addEventListener("load", () => setTimeout(() => { if ("scrollRestoration" in history) history.scrollRestoration = "auto"; }, 500));
    if (location.hash) history.replaceState(null, "", location.pathname + location.search);
    window.scrollTo(0, 0);
    window.addEventListener("load", () => window.scrollTo(0, 0));
  }
  const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function removeRow(tr) {
    const k = tr.dataset.k, od = $("#order-dialog");
    if (calm() || !tr.animate) { setQty(k, 0); return; }
    const tops = new Map([...od.querySelectorAll("tr[data-k]")].map(r => [r.dataset.k, r.getBoundingClientRect().top]));
    tr.style.pointerEvents = "none";
    tr.animate([{ opacity: 1 }, { opacity: 0, transform: "translateX(-12px)" }], { duration: 160, easing: "ease-in" }).onfinish = () => {
      setQty(k, 0);
      od.querySelectorAll("tr[data-k]").forEach(r => {
        const dy = tops.get(r.dataset.k) - r.getBoundingClientRect().top;
        if (dy) r.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 220, easing: "cubic-bezier(0.2, 0, 0, 1)" });
      });
    };
  }
  function lineFor(it, q) {
    if (it.price === null) return { it, q, unit: null, total: null, full: null, bulk: false, discs: [], itemDiscs: [] };
    const d = it.type === "good" ? discount : 0;
    const sale = saleNow(it);
    let unit = it.price * (1 - sale) * (1 - d);
    const bulk = it.type === "good" && it.bulk && C.bulk_discount > 0 && q >= it.bulk;
    if (bulk) unit *= 1 - C.bulk_discount;
    const discs = [];
    if (sale > 0) discs.push(`${fmt(sale, "pct")} sale`);
    if (d > 0) discs.push(`${fmt(d, "pct")} ${customerDiscName()} discount`);
    if (bulk) discs.push(`${fmt(C.bulk_discount, "pct")} bulk discount`);
    const itemDiscs = discs.filter(x => !x.endsWith(`${customerDiscName()} discount`));
    return { it, q, unit, total: unit * q, full: it.price * q, bulk, discs, itemDiscs };
  }
  function unitWord(it) { return it.unit ? (/^each$/i.test(it.unit) ? "" : it.unit) : ""; }
  function orderControlsHTML(it, msg) {
    if (!it) return "";
    const have = qtyOf(itemKey(it));
    const unit = unitWord(it);
    const bulk = it.type === "good" && it.bulk && C.bulk_discount > 0 ? ` <span class="hint">Bulk price from ${esc(fmt(it.bulk))}.</span>` : "";
    return `<div class="dlg-order">
      <label for="dlg-qty"><span>Quantity${unit ? ` <small>(${esc(unit)})</small>` : ""}</span>
        <span class="stepper"><button type="button" class="step" data-step="-1" aria-label="One fewer">&minus;</button><input id="dlg-qty" type="text" inputmode="decimal" autocomplete="off" value="${have || 1}"><button type="button" class="step" data-step="1" aria-label="One more">+</button></span></label>
      <button type="button" class="btn" data-add>${have ? "Update order list" : "Add to order list"}</button>
      ${have ? `<button type="button" class="btn ghost" data-remove>Remove</button>` : ""}
      ${order.length ? `<button type="button" class="linkish" data-open-order>View order list (${order.length})</button>` : ""}
      ${bulk}${msg ? `<span class="dlg-order-msg" role="status">${esc(msg)}</span>` : ""}
    </div>`;
  }
  let fabCount = null, fabBumpDue = false;
  function bumpFab() {
    const b = $("#order-fab [data-count]");
    if (!b) return;
    b.classList.remove("bump"); void b.offsetWidth; b.classList.add("bump");
  }
  function renderOrderFab() {
    const fab = $("#order-fab");
    if (!fab) return;
    fab.hidden = !order.length;
    fab.querySelector("[data-count]").textContent = order.length;
    document.body.classList.toggle("has-order", order.length > 0);
    if (fabCount !== null && order.length > fabCount) {
      const dlg = $("#item-dialog");
      if (dlg && dlg.open) fabBumpDue = true; else bumpFab();
    }
    fabCount = order.length;
  }
  if ($("#item-dialog")) $("#item-dialog").addEventListener("close", () => { if (fabBumpDue) { fabBumpDue = false; setTimeout(bumpFab, 120); } });
  function customerDiscName() {
    return { home: "Prunian citizen or government", plan: "Stetheros Compact", custom: "other" }[discChoice] || "customer";
  }
  function discountLabel() {
    const p = presets().find(x => x.id === discChoice);
    if (!discount || !p || p.id === "none") return "";
    return p.id === "custom" ? `Other discount (${fmt(discount, "pct")})` : p.label;
  }
  function stores() { return items.filter(i => i.type === "store"); }
  function pickupStore() { return orderMeta.where.startsWith("store:") ? orderMeta.where.slice(6) : ""; }
  function olWhere(it) {
    const list = storesFor(it);
    if (!list) return "";
    const pick = pickupStore();
    const warn = pick && !soldAt(it, pick);
    return `<small class="ol-where${warn ? " warn" : ""}">${warn ? `Not sold at ${esc(pick)}. ` : ""}Only at ${esc(list.map(x => x.name).join(", "))}.</small>`;
  }
  let cleared = null;
  function renderOrder() {
    const od = $("#order-dialog");
    const focusWas = focusMark(od);
    const lines = order.map(l => lineFor(byKey(l.k), l.q)).filter(l => l.it);
    const priced = lines.filter(l => l.total !== null);
    const sum = priced.reduce((a, l) => a + l.total, 0);
    const full = priced.reduce((a, l) => a + l.full, 0);
    const saved = full - sum;
    const quoted = lines.length - priced.length;
    const where = [["", "Choose…"], ...stores().map(s => [`store:${s.name}`, `Pick up at ${s.name}${s.category ? `, ${s.category}` : ""}`]), ["delivery", "Delivery (rate quoted by a board member)"]];
    const disc = discountLabel();
    const contact = lines.some(l => l.it.contact) ? ", or to the contact named on an item" : "";
    od.innerHTML = `<div class="dlg-head"><div><p class="cat">Kept in this browser only</p><h2 id="order-title">Your order list</h2></div>
        <button type="button" class="dlg-close" data-close aria-label="Close">&times;</button></div>
      ${lines.length ? `<section class="ol-step" aria-labelledby="ol-s1"><h3 id="ol-s1"><span class="ol-num" aria-hidden="true">1</span>Check your items</h3><div class="tablewrap"><table class="order-table"><thead><tr><th>Item</th><th class="numc">Quantity</th><th class="numc">Estimate</th><th><span class="visually-hidden">Remove</span></th></tr></thead><tbody>
        ${lines.map(l => `<tr data-k="${esc(itemKey(l.it))}"><td><button type="button" class="title-btn" data-item="${esc(itemKey(l.it))}">${esc(l.it.name)}</button>${unitWord(l.it) ? `<small>${esc(unitWord(l.it))}</small>` : ""}${l.discs.length ? `<small class="ol-discs">${esc(l.discs.join(" · "))}</small>` : ""}${l.it.stock === "out" ? ` <span class="stock stock-out">${stockLabel(l.it)}</span>` : ""}${olWhere(l.it)}</td>
          <td class="numc"><span class="stepper"><button type="button" class="step" data-ostep="-1" aria-label="One fewer ${esc(l.it.name)}"${l.q <= 1 ? " disabled" : ""}>&minus;</button><input class="ol-qty" type="text" inputmode="decimal" value="${esc(String(l.q))}" aria-label="Quantity of ${esc(l.it.name)}"><button type="button" class="step" data-ostep="1" aria-label="One more ${esc(l.it.name)}">+</button></span></td>
          <td class="numc">${l.total === null ? (l.it.type === "service" ? "Quoted" : "On request") : fmt(l.total, "cr")}</td>
          <td><button type="button" class="ol-x" aria-label="Remove ${esc(l.it.name)}">&times;</button></td></tr>`).join("")}
        </tbody><tfoot>${saved > 0.005 ? `<tr class="full"><th colspan="2">Without discounts</th><td class="numc"><s>${fmt(full, "cr")}</s></td><td></td></tr>` : ""}
          <tr><th colspan="2">Estimated total${quoted ? `, plus ${quoted} quoted item${quoted > 1 ? "s" : ""}` : ""}</th><td class="numc"><b>${fmt(sum, "cr")}</b></td><td></td></tr>
          ${saved > 0.005 ? `<tr class="full save"><th colspan="2">You save</th><td class="numc">${fmt(saved, "cr")}</td><td></td></tr>` : ""}</tfoot></table></div>
        <p class="fine">${disc ? `Includes your discount: ${esc(disc)}. ` : "No customer discount is included; choose one at the top of the catalog if it applies to you. "}Sales and bulk prices are applied where they apply. This is an estimate: the Sales role confirms the final price.</p></section>
        <section class="ol-step" aria-labelledby="ol-s2"><h3 id="ol-s2"><span class="ol-num" aria-hidden="true">2</span>Your details</h3>
        <div class="order-form">
          <label><span>Your in-game name</span><input id="ol-name" type="text" autocomplete="off" value="${esc(orderMeta.name)}"></label>
          <label><span>Preferred pickup or delivery</span><select id="ol-where" aria-describedby="ol-where-err ol-where-note">${where.map(([v, t]) => `<option value="${esc(v)}"${v === orderMeta.where ? " selected" : ""}>${esc(t)}</option>`).join("")}</select>
            <span class="field-err" id="ol-where-err"></span>
            <span class="where-note" id="ol-where-note">Pickup may not be possible for large orders or certain items. The member who fulfills your order will tell you how it will be delivered.</span></label>
          <label class="wide"><span>Note (optional)</span><textarea id="ol-note" rows="2">${esc(orderMeta.note)}</textarea></label>
        </div></section>
        <section class="ol-step" aria-labelledby="ol-s3"><h3 id="ol-s3"><span class="ol-num" aria-hidden="true">3</span>Send it on Discord</h3>
        <p class="ol-how">Copy the order, then in our Discord server either start a new post in the <strong>${esc(ORDERS_CHANNEL)}</strong> forum channel (the first line makes a good title) or, for privacy, send it in a direct message to someone with the <strong>@Sales</strong> role${contact}. Sales replies there, and you can change or cancel the order in the same conversation.</p>
        <p class="ol-preview-label" id="ol-preview-h">The message you will send</p>
        <pre class="ol-preview" id="ol-preview" aria-labelledby="ol-preview-h">${esc(orderText())}</pre>
        <p class="ol-copied" id="ol-copied" role="status"></p></section>
        <div class="ol-send"><p class="ol-sum">Estimated total <b>${fmt(sum, "cr")}</b>${quoted ? ` <small>plus ${quoted} quoted</small>` : ""}</p>
          <div class="dlg-actions"><button type="button" class="btn" data-copy-order>Copy order</button><a class="btn ghost" href="${esc(DISCORD)}" target="_blank" rel="noopener" data-discord>Open the Discord server</a><button type="button" class="linkish" data-clear>Clear the list</button></div></div>`
      : `${cleared ? `<p class="ol-cleared" role="status">The list was cleared. <button type="button" class="linkish" data-undo>Undo</button></p>` : ""}
        <p>Your order list is empty. Open any good or service and choose <em>Add to order list</em>.</p>
        <p class="fine">The list is saved in this browser only. It is not sent to the company until you copy it and send it on Discord, and it does not follow you to another device.</p>`}`;
    restoreFocus(od, focusWas);
  }
  function focusMark(od) {
    const a = document.activeElement;
    if (!a || !od.contains(a)) return null;
    const row = a.closest("tr[data-k]");
    const sel = a.matches("[data-ostep='1']") ? "[data-ostep='1']" : a.matches("[data-ostep='-1']") ? "[data-ostep='-1']"
      : a.classList.contains("ol-qty") ? ".ol-qty" : a.classList.contains("ol-x") ? ".ol-x" : a.id ? "#" + a.id : a.matches("[data-clear]") ? "[data-undo]" : null;
    const rows = [...od.querySelectorAll("tr[data-k]")];
    return { k: row && row.dataset.k, i: row ? rows.indexOf(row) : -1, sel };
  }
  function restoreFocus(od, m) {
    if (!m) return;
    let t = null;
    if (m.k) {
      const row = od.querySelector(`tr[data-k="${CSS.escape(m.k)}"]`);
      if (row) t = row.querySelector(m.sel || ".ol-qty");
      if (t && t.disabled) t = row.querySelector(".ol-qty");
      if (!row) { const rows = od.querySelectorAll("tr[data-k]"); const next = rows[Math.min(m.i, rows.length - 1)]; t = next && next.querySelector(".ol-x"); }
    } else if (m.sel) t = od.querySelector(m.sel);
    (t || od.querySelector("[data-close]")).focus();
  }
  function orderText() {
    const lines = order.map(l => lineFor(byKey(l.k), l.q)).filter(l => l.it);
    const sum = lines.filter(l => l.total !== null).reduce((a, l) => a + l.total, 0);
    const full = lines.filter(l => l.total !== null).reduce((a, l) => a + l.full, 0);
    const quoted = lines.filter(l => l.total === null).length;
    const first = lines[0], more = lines.length - 1;
    const out = [first ? `Order: ${fmt(first.q)} × ${first.it.name}${more ? ` and ${more} other item${more > 1 ? "s" : ""}` : ""}` : "Order"];
    if (orderMeta.name) out.push(`Name: ${orderMeta.name}`);
    if (orderMeta.where === "delivery") out.push("Delivery: please quote a delivery rate");
    else if (orderMeta.where.startsWith("store:")) out.push(`Preferred pickup: ${orderMeta.where.slice(6)}`);
    const disc = discountLabel();
    if (disc) out.push(`Customer discount claimed: ${disc}`);
    out.push("");
    lines.forEach(l => {
      const u = unitWord(l.it);
      const what = `${fmt(l.q)} × ${l.it.name}${u ? ` (${u})` : ""}`;
      const price = l.total === null ? "to be quoted" : `${fmt(l.total, "cr")}${l.itemDiscs.length ? ` (${l.itemDiscs.join(", ")})` : ""}`;
      const only = storesFor(l.it);
      out.push(`- ${what}: ${price}${only ? ` [only at ${only.map(x => x.name).join(", ")}]` : ""}${l.it.contact ? ` [contact ${l.it.contact}]` : ""}`);
    });
    out.push("", `Estimated total: ${fmt(sum, "cr")}${quoted ? `, plus ${quoted} item${quoted > 1 ? "s" : ""} to be quoted` : ""}${orderMeta.where === "delivery" ? ", plus delivery" : ""}`);
    if (full - sum > 0.005) out.push(`Without discounts: ${fmt(full, "cr")} (saving ${fmt(full - sum, "cr")})`);
    if (orderMeta.note.trim()) out.push(`Note: ${orderMeta.note.trim()}`);
    return out.join("\n");
  }
  function openOrder() {
    const od = $("#order-dialog");
    if (!od) return;
    renderOrder();
    if (!od.open) od.showModal();
    track("order-list", "Order list opened");
  }
  (function wireOrder() {
    const od = $("#order-dialog"), fab = $("#order-fab");
    if (!od || !fab) return;
    fab.addEventListener("click", openOrder);
    closeOnBackdrop(od);
    od.addEventListener("click", e => {
      if (e.target.closest("[data-close]")) { od.close(); return; }
      const x = e.target.closest(".ol-x");
      if (x) { removeRow(x.closest("tr")); return; }
      if (e.target.closest(".title-btn")) { od.close(); return; }
      if (e.target.closest("[data-clear]")) { cleared = order; order = []; saveOrder(); renderOrderFab(); renderOrder(); return; }
      if (e.target.closest("[data-undo]")) { order = cleared || []; cleared = null; saveOrder(); renderOrderFab(); renderOrder(); od.querySelectorAll(".order-table tbody tr").forEach(r => r.classList.add("entering")); const q = od.querySelector(".ol-qty"); if (q) q.focus(); return; }
      const st = e.target.closest("[data-ostep]");
      if (st) {
        const row = st.closest("tr"), k = row.dataset.k;
        setQty(k, Math.max(1, qtyOf(k) + Number(st.dataset.ostep)));
        return;
      }
      const c = e.target.closest("[data-copy-order]");
      if (c) {
        const missing = !orderMeta.where;
        copyText(orderText(), () => {
          SI.copied(c, "Copied");
          setTimeout(() => { if (c.isConnected && c.classList.contains("is-copied")) { c.textContent = "Copy again"; c.classList.add("ghost"); } }, 1200);
          od.querySelector("[data-discord]").classList.remove("ghost");
          $("#ol-copied").textContent = `Copied${missing ? ", without a pickup or delivery choice" : ""}. Now paste it in Discord: a new post in ${ORDERS_CHANNEL}, or a direct message to someone with the @Sales role.`;
        });
        track("order-copied", "Order copied");
        if (missing) {
          const w = od.querySelector("#ol-where");
          w.classList.add("bad");
          w.setAttribute("aria-invalid", "true");
          $("#ol-where-err").textContent = "Choose a pickup store or delivery so the Sales role knows where to send your order.";
        }
      }
    });
    od.addEventListener("change", e => {
      if (e.target.classList.contains("ol-qty")) {
        const q = parseNumber(e.target.value);
        if (q > 0) setQty(e.target.closest("tr").dataset.k, q); else e.target.classList.add("bad");
      }
    });
    od.addEventListener("input", e => {
      if (e.target.id === "ol-name") orderMeta.name = e.target.value;
      else if (e.target.id === "ol-where") {
        orderMeta.where = e.target.value; saveOrder();
        if (order.some(l => storesFor(byKey(l.k)))) { renderOrder(); const w = $("#ol-where"); if (w) w.focus(); return; }
        if (orderMeta.where) { e.target.classList.remove("bad"); e.target.removeAttribute("aria-invalid"); $("#ol-where-err").textContent = ""; }
      }
      else if (e.target.id === "ol-note") orderMeta.note = e.target.value;
      else if (e.target.id !== "ol-where") return;
      saveOrder();
      const pv = $("#ol-preview");
      if (pv) pv.textContent = orderText();
      const cp = od.querySelector("[data-copy-order]");
      if (cp && $("#ol-copied").textContent) {
        $("#ol-copied").textContent = "";
        cp.textContent = "Copy order"; cp.classList.remove("ghost", "is-copied");
        od.querySelector("[data-discord]").classList.add("ghost");
      }
    });
  })();

  // ---------- item details (a pop-up window, one at a time) ----------
  function itemKey(it) { return String(it.id || it.name).replace(/[^A-Za-z0-9_-]+/g, "-"); }
  const itemURL = key => ROOT + "item/" + encodeURIComponent(key) + "/";
  function titleBtn(it) {
    return `<a class="title-btn" href="${esc(itemURL(itemKey(it)))}" data-item="${esc(itemKey(it))}">${esc(it.name)}</a>`;
  }
  function detailsHTML(s) {
    const out = []; let para = [], list = [];
    const flushP = () => { if (para.length) out.push(`<p>${para.map(esc).join("<br>")}</p>`); para = []; };
    const flushL = () => { if (list.length) out.push(`<ul>${list.map(l => `<li>${esc(l)}</li>`).join("")}</ul>`); list = []; };
    String(s).split("\n").forEach(raw => {
      const l = raw.trim();
      if (!l) { flushP(); flushL(); return; }
      const m = l.match(/^[-*\u2022]\s+(.*)$/);
      if (m) { flushP(); list.push(m[1]); } else { flushL(); para.push(l); }
    });
    flushP(); flushL();
    return out.join("");
  }
  function isProtected(it) {
    const v = String(it.protect || "").trim();
    if (v) return SI.parseBool(v);
    return catsOf(it).some(c => /^(structures?|builds?)$/i.test(c));
  }
  function protectedHTML() {
    return `<div class="dlg-protected"><p><strong>Protected build.</strong> This design may not be copied, in whole or in substantial part, without a license. You can negotiate one with the board before or after you buy (<a href="policy/index.html#s8-5">§8.5</a>).</p></div>`;
  }
  function contactHTML(it) {
    const who = it.contact ? `<strong>${esc(it.contact)}</strong>` : `someone with the <strong>@Sales</strong> role`;
    const what = it.type === "service"
      ? `To book this service, join our Discord server and message ${who}. You pay when you book, and the payment is held in escrow until the job is done (<a href="policy/index.html#s8-4">§8.4</a>).`
      : `Buy it at any Stetheros Industries shop (<a href="#stores" data-close>store locations</a>). For a custom or bulk order, join our Discord server and message ${who}.`;
    return `<div class="dlg-contact"><p>${what}</p>
      <div class="dlg-actions"><a class="btn" href="${esc(DISCORD)}" target="_blank" rel="noopener" data-discord>Join the Discord server</a>
      <button type="button" class="btn ghost" data-copy>Copy link to this item</button></div></div>`;
  }
  function dialogHTML(it) {
    const seen = new Set();
    const pics = [it.image, ...it.gallery].filter(p => p && !seen.has(p.toLowerCase()) && seen.add(p.toLowerCase()));
    const media = pics.length ? `<div class="dlg-media">
        <div class="dlg-main"><img ${imgAttrs(pics[0], "opt")} alt="${esc(it.name)}" onerror="SI.imgRetry(this)"></div>
        ${pics.length > 1 ? `<div class="dlg-thumbs">${pics.map((p, i) => `<button type="button" data-pic="${esc(p)}" aria-pressed="${i === 0}" aria-label="Picture ${i + 1} of ${pics.length}"><img ${imgAttrs(p, "thumb")} alt="" onerror="if(!SI.imgRetry(this)){this.onerror=null;this.parentNode.hidden=true;}"></button>`).join("")}</div>` : ""}
      </div>` : "";
    return `<div class="dlg-head"><div>
        <p class="cat">${catLine(it)}${tags(it)}</p>
        ${badge(it)}
        <h2 id="dlg-title">${esc(it.name)}</h2></div>
        <button type="button" class="dlg-close" data-close aria-label="Close" autofocus>&times;</button></div>
      ${media}
      ${it.description ? `<p class="dlg-desc">${esc(it.description)}</p>` : ""}
      ${it.details ? `<div class="dlg-details">${detailsHTML(it.details)}</div>` : ""}
      ${stockTag(it, true) ? `<p class="dlg-stock">${stockTag(it, true)}</p>` : ""}
      ${locationsHTML(it)}
      ${isProtected(it) ? protectedHTML() : ""}
      ${priceHTML(it)}
      ${orderControlsHTML(it)}
      ${contactHTML(it)}`;
  }
  const track = (path, title) => window.siTrack && window.siTrack(path, title);
  function outsideBox(d, e) {
    const r = d.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  }
  function closeOnBackdrop(d) {
    let pressedOutside = false;
    d.addEventListener("pointerdown", e => { pressedOutside = e.target === d && outsideBox(d, e); });
    d.addEventListener("click", e => {
      if (pressedOutside && e.target === d && outsideBox(d, e)) d.close();
      pressedOutside = false;
    });
  }
  function currentItem() { return items.find(i => (i.type === "good" || i.type === "service") && itemKey(i) === dlg.dataset.item); }
  const dlg = $("#item-dialog");
  function openItem(key) {
    const it = items.find(i => (i.type === "good" || i.type === "service") && itemKey(i) === key);
    if (!it || !dlg) return false;
    const b = brandOf(it);
    dlg.className = "item-dialog" + (b ? " dlg-brand" : "");
    dlg.setAttribute("style", b ? brandVars(b) : "");
    dlg.innerHTML = dialogHTML(it);
    dlg.dataset.item = key;
    if (!dlg.open) dlg.showModal();
    track("item-" + key, it.name);
    dlg.scrollTop = 0;
    history.replaceState(null, "", "#item-" + key);
    return true;
  }
  if (dlg) {
    closeOnBackdrop(dlg);
    dlg.addEventListener("click", e => {
      if (e.target.closest("[data-close]") || e.target.closest(".brand-badge")) { dlg.close(); return; }
      const pic = e.target.closest("[data-pic]");
      if (pic) {
        const main = dlg.querySelector(".dlg-main img");
        main.removeAttribute("data-orig"); main.removeAttribute("data-tried");
        const small = imageVariant(pic.dataset.pic, "opt"), orig = imageSrc(pic.dataset.pic);
        if (small !== orig) main.setAttribute("data-fallback", orig); else main.removeAttribute("data-fallback");
        main.src = small;
        dlg.querySelectorAll("[data-pic]").forEach(x => x.setAttribute("aria-pressed", String(x === pic)));
      }
      const copy = e.target.closest("[data-copy]");
      if (copy) {
        const url = new URL(itemURL(dlg.dataset.item), location.href).href;
        copyText(url, () => SI.copied(copy, "Link copied", "Copy link to this item", 2000));
      }
      const step = e.target.closest("[data-step]");
      if (step) {
        const box = dlg.querySelector("#dlg-qty");
        const q = parseNumber(box.value);
        box.value = String(Math.max(1, (q > 0 ? Math.round(q) : 0) + Number(step.dataset.step)));
        box.classList.remove("bad");
        return;
      }
      const add = e.target.closest("[data-add]");
      if (add) {
        const q = parseNumber(dlg.querySelector("#dlg-qty").value);
        if (!(q > 0)) { dlg.querySelector("#dlg-qty").classList.add("bad"); return; }
        setQty(dlg.dataset.item, q);
        dlg.querySelector(".dlg-order").outerHTML = orderControlsHTML(currentItem(), "Added to your order list.");
        dlg.querySelector("[data-add]").focus();
      }
      const rem = e.target.closest("[data-remove]");
      if (rem) {
        setQty(dlg.dataset.item, 0);
        dlg.querySelector(".dlg-order").outerHTML = orderControlsHTML(currentItem(), "Removed from your order list.");
        dlg.querySelector("[data-add]").focus();
      }
      if (e.target.closest("[data-open-order]")) { dlg.close(); openOrder(); }
    });
    dlg.addEventListener("close", () => {
      if (location.hash.startsWith("#item-")) history.replaceState(null, "", location.pathname + location.search);
    });
  }
  function openHashItem() {
    if (openItem(decodeURIComponent(location.hash.slice(6)))) return;
    const s = $("#cat-status");
    s.hidden = false;
    s.textContent = (s.textContent ? s.textContent + " " : "") + "The item in that link is no longer in the catalog. It may have been renamed or removed.";
    history.replaceState(null, "", location.pathname + location.search);
  }
  window.addEventListener("hashchange", () => { if (location.hash.startsWith("#item-")) openHashItem(); });
  document.addEventListener("click", e => {
    const btn = e.target.closest(".title-btn, .thumb-open");
    if (!btn) return;
    if (btn.tagName === "A" && !SI.opensPlain(e)) return;
    e.preventDefault();
    openItem(btn.dataset.item);
  });
  SI.cardMenu(".item, .svc", card => {
    const link = card.querySelector("a.title-btn");
    const it = link && byKey(link.dataset.item);
    if (!it) return null;
    const key = itemKey(it), have = qtyOf(key), unit = unitWord(it);
    const price = it.price === null ? "Price on request" : fmt(it.price * (1 - saleNow(it)), "cr") + (unit ? " per " + unit : " each");
    return {
      title: it.name,
      sub: have ? `${price} · ${fmt(have)} in your order list` : price,
      qty: { value: have || 1, unit, action: have ? "Update" : "Add", run: q => { setQty(key, q); return have ? "Updated" : "Added"; } },
      entries: [
        { icon: "open", label: "Open item", run: () => { openItem(key); return { away: true }; } },
        ...(have ? [{ icon: "remove", label: "Remove from order list", run: () => { setQty(key, 0); return { done: "Removed" }; } }] : []),
        { icon: "link", label: "Copy link", run: () => { copyText(new URL(itemURL(key), location.href).href, () => {}); return { done: "Link copied", stay: true }; } },
        { icon: "tab", label: "Open in a new tab", run: () => { window.open(itemURL(key), "_blank", "noopener"); return { away: true }; } }
      ]
    };
  });

  loadConstants().then(() => {
    renderDiscount();
    return loadCatalog();
  }).then(r => {
    items = r.items;
    buildBrands();
    const divTab = document.querySelector("[data-divisions]");
    if (divTab) divTab.hidden = !Object.keys(brands).length;
    renderCompactList();
    if (r.updated) $("#cat-updated").textContent = `Last updated ${r.updated}.`;
    if (r.example) {
      const s = $("#cat-status");
      s.hidden = false;
      s.textContent = "These are example items. Connect the Catalog tab of the company sheet in js/config.js to show the real catalog.";
    }
    if (SI.showNotices) SI.showNotices(items, "goods");
    renderTools(); renderToggles();
    renderChips(); renderGoods(); renderServices(); renderStoreFilter(); renderStores();
    listsReady = true;
    if (freshTop) window.scrollTo(0, 0);
    if (SI.markSections) SI.markSections();
    loadOrder(); renderOrderFab();
    if (location.hash.startsWith("#item-")) openHashItem();
    else if (location.hash.length > 1) {
      const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (target) requestAnimationFrame(() => { target.scrollIntoView(); SI.flash(target, "jumped"); });
    }
  }).catch(e => {
    $("#goods-grid").innerHTML = `<p class="empty-msg">The catalog could not be loaded (${esc(e.message)}). Please try again later.</p>`;
    $("#services-list").innerHTML = "";
    $("#stores-list").innerHTML = "";
  });

  // ---------- section bar (Goods, Services, Divisions, Stores) ----------
  (function sectionBar() {
    const bar = $(".jumpbar");
    if (!bar) return;
    const root = document.documentElement;
    const size = () => root.style.setProperty("--jump-h", getComputedStyle(bar).position === "sticky" ? bar.offsetHeight + "px" : "0px");
    size();
    if (window.ResizeObserver) new ResizeObserver(size).observe(bar);
    window.addEventListener("resize", size);
    const links = () => [...bar.querySelectorAll('a[href^="#"]:not([hidden])')];
    const box = bar.querySelector(".jump-links");
    const ind = document.createElement("span");
    ind.className = "jump-ind"; ind.setAttribute("aria-hidden", "true");
    box.appendChild(ind);
    let lockTo = null, lockTimer = 0, settling = false;
    const place = a => {
      if (!a) { ind.style.opacity = "0"; return; }
      ind.style.opacity = "1";
      ind.style.width = a.offsetWidth + "px";
      ind.style.transform = `translate(${a.offsetLeft}px, ${a.offsetTop + a.offsetHeight - 2}px)`;
    };
    const mark = () => {
      const line = (parseFloat(getComputedStyle(root).scrollPaddingTop) || 0) + 1;
      let current = null;
      const all = links();
      for (const a of all) {
        const sec = document.getElementById(a.hash.slice(1));
        if (sec && sec.getBoundingClientRect().top - (parseFloat(getComputedStyle(sec).scrollMarginTop) || 0) <= line) current = a;
      }
      if (all.length && root.scrollHeight - innerHeight - scrollY < 4 && scrollY > 0) current = all[all.length - 1];
      if (lockTo) current = lockTo;
      bar.querySelectorAll('a[href^="#"]').forEach(a => { if (a === current) a.setAttribute("aria-current", "location"); else a.removeAttribute("aria-current"); });
      place(current);
    };
    const unlock = () => { if (!lockTo) return; lockTo = null; settling = false; clearTimeout(lockTimer); mark(); };
    const settled = () => { settling = false; clearTimeout(lockTimer); };
    bar.addEventListener("click", e => {
      const a = e.target.closest('a[href^="#"]');
      if (!a) return;
      const sec = document.getElementById(a.hash.slice(1));
      if (!sec || !SI.opensPlain(e)) return;
      e.preventDefault();
      lockTo = a; settling = true; mark();
      clearTimeout(lockTimer); lockTimer = setTimeout(settled, 3000);
      sec.scrollIntoView({ behavior: calm() ? "auto" : "smooth" });
    });
    SI.markSections = mark;
    window.addEventListener("scrollend", () => { if (settling) settled(); });
    window.addEventListener("wheel", unlock, { passive: true });
    window.addEventListener("touchstart", unlock, { passive: true });
    window.addEventListener("keydown", e => { if (/^(Arrow|Page|Home|End| )/.test(e.key)) unlock(); });
    window.addEventListener("scroll", () => { if (lockTo && !settling) unlock(); else mark(); }, { passive: true });
    window.addEventListener("resize", mark);
    mark();
    requestAnimationFrame(() => ind.classList.add("ready"));
  })();
})();
