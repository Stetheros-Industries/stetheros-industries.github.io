// About page.
(function () {
  "use strict";
  const { esc, loadCatalog, imageSrc } = SI;
  const ul = document.querySelector("#member-list");
  const divSec = document.querySelector("#divisions");
  const divList = document.querySelector("#division-list");
  const hexes = s => String(s || "").match(/#[0-9a-f]{3}(?:[0-9a-f]{3})?\b/gi) || [];
  const slug = k => "brand-" + k.toLowerCase().replace(/[^a-z0-9]+/g, "-");

  function renderDivisions(items) {
    if (!divSec || !divList) return;
    const brands = items.filter(i => i.type === "brand");
    divSec.hidden = !brands.length;
    divList.innerHTML = brands.map(b => {
      const c = hexes(b.category);
      const key = (b.id || b.name).toUpperCase();
      const vars = `--b-acc:${c[0] || "#2563ff"};--b-bg:${c[2] || "#050810"}`;
      const logo = b.image ? `<img src="${esc(imageSrc(b.image))}" alt="${esc(b.name)} logo" loading="lazy">` : "";
      return `<article class="division" style="${vars}">${logo}<div>
          <p class="kicker">A branded division of Stetheros Industries</p>
          <h3>${esc(b.name)}</h3>
          ${b.description ? `<p>${esc(b.description)}</p>` : ""}
          <p>It sells under its own name and logo but is part of the company in every respect: its goods are sold through Stetheros shops at company prices, and its members are paid and share in profit like every other member (<a href="../policy/index.html#s3-8">§3.8</a>).</p>
          <p><a href="../index.html#${slug(key)}">See its goods and services →</a></p>
        </div></article>`;
    }).join("");
  }

  function face(m) {
    const img = m.image || "";
    const src = !img ? "" : /[./]/.test(img) ? imageSrc(img) : `https://mc-heads.net/avatar/${encodeURIComponent(img)}/64`;
    const initials = m.name.split(/\s+/).map(w => w[0]).join("").slice(0, 2).toUpperCase();
    return src ? `<img class="m-face" src="${esc(src)}" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'m-face m-init',textContent:${esc(JSON.stringify(initials))}}))">`
      : `<span class="m-face m-init" aria-hidden="true">${esc(initials)}</span>`;
  }
  function renderFacts(items) {
    const host = document.querySelector("#facts");
    if (!host) return;
    const n = t => items.filter(i => i.type === t).length;
    const nations = new Set(items.filter(i => i.type === "store" && i.category).map(i => i.category.trim().toLowerCase())).size;
    const facts = [["Founded", "2024"], ["Headquarters", "Stetheros, Prunia"], ["Members", n("member")], ["Shops", n("store")],
      ["Nations with our shops", nations], ["Compact nations", n("nation")]].filter(f => f[1]);
    host.innerHTML = facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(String(v))}</dd></div>`).join("");
  }

  loadCatalog().then(r => {
    const list = r.items.filter(i => i.type === "member");
    if (ul) ul.innerHTML = list.length
      ? list.map(m => `<li>${face(m)}<span><b class="m-name">${esc(m.name)}</b>${m.category ? `<span class="m-role">${esc(m.category)}</span>` : ""}</span></li>`).join("")
      : `<li class="muted">The member list will appear here.</li>`;
    renderFacts(r.items);
    renderDivisions(r.items);
  }).catch(() => {
    if (ul) ul.innerHTML = `<li class="muted">The member list could not be loaded. Please try again later.</li>`;
  });
})();
