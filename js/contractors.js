// Contractors page.
(function () {
  "use strict";
  const { esc, fmt, fmtDate, loadContracts, imgAttrs } = SI;
  const $ = s => document.querySelector(s);
  const list = $("#job-list"), chipsHost = $("#chips-jobs"), status = $("#jobs-status");
  const DISCORD = window.DISCORD_URL || "https://discord.gg/qZYwghHq5J";
  const DAY = 86400000;
  let jobs = [], cat = "All", query = "", ready = false;

  const catsOf = j => String(j.category || "").split(/[,;]/).map(s => s.trim()).filter(Boolean);
  const keyOf = j => String(j.id || j.name).replace(/[^A-Za-z0-9_-]+/g, "-");
  function state(j) {
    const s = j.status || "";
    if (/^(closed|filled|done|complete|cancel)/.test(s)) return "closed";
    if (/^(taken|claimed|in progress|progress|assigned)/.test(s)) return "taken";
    return "open";
  }

  function detailsHTML(text) {
    return String(text).split(/\n\s*\n/).map(block => {
      const lines = block.split("\n").map(l => l.trim()).filter(Boolean);
      if (lines.length && lines.every(l => l.startsWith("- "))) return `<ul>${lines.map(l => `<li>${esc(l.slice(2))}</li>`).join("")}</ul>`;
      const out = []; let bullets = [];
      lines.forEach(l => {
        if (l.startsWith("- ")) bullets.push(`<li>${esc(l.slice(2))}</li>`);
        else { if (bullets.length) { out.push(`<ul>${bullets.join("")}</ul>`); bullets = []; } out.push(`<p>${esc(l)}</p>`); }
      });
      if (bullets.length) out.push(`<ul>${bullets.join("")}</ul>`);
      return out.join("");
    }).join("");
  }

  function deadlineHTML(j) {
    if (!(j.deadline instanceof Date)) return "";
    const left = Math.ceil((j.deadline - Date.now()) / DAY);
    const when = left <= 0 ? "closes today" : left === 1 ? "1 day left" : `${left} days left`;
    return `<li>Open until ${esc(fmtDate(j.deadline))} <span class="${left <= 3 ? "soon" : ""}">(${when})</span></li>`;
  }

  function jobHTML(j) {
    const key = keyOf(j), st = state(j);
    const pay = j.price === null
      ? `<span class="job-pay tbd">Pay agreed when you claim it</span>`
      : `<span class="job-pay"><b>${fmt(j.price, "cr")}</b>${j.unit ? ` <span class="per">${esc(j.unit)}</span>` : ""}</span>`;
    const meta = [
      j.timeAllowed ? `<li>${esc(j.timeAllowed)} to finish</li>` : "",
      j.locations && j.locations.length ? `<li>${esc(j.locations.join(", "))}</li>` : "",
      deadlineHTML(j)
    ].join("");
    const who = j.contact || j.paidBy;
    const contact = who ? `<strong>${esc(who)}</strong>` : `someone with the <strong>@Sales</strong> role`;
    return `<article class="job${st === "taken" ? " is-taken" : ""}" id="job-${esc(key)}">
      ${j.image ? `<div class="job-thumb"><img ${imgAttrs(j.image, "thumb")} alt="" loading="lazy" onerror="if(!SI.imgRetry(this)){this.onerror=null;this.parentNode.remove();}"></div>` : ""}
      <div class="job-main">
        ${catsOf(j).length ? `<p class="cat">${esc(catsOf(j).join(" · "))}</p>` : ""}
        <h3><a class="job-link" href="${esc(encodeURIComponent(key))}/" data-open-job="${esc(key)}">${esc(j.name)}</a>${SI.isNew(j) ? ' <span class="new-tag">New</span>' : ""}${st === "taken" ? ' <span class="taken-tag">Taken</span>' : ""}${j.example ? ' <span class="ex">Example</span>' : ""}</h3>
        ${pay}
        ${meta ? `<ul class="job-meta">${meta}</ul>` : ""}
        ${j.description ? `<p class="desc">${esc(j.description)}</p>` : ""}
        ${j.details ? `<details class="job-details"><summary>Requirements and details</summary>${detailsHTML(j.details)}</details>` : ""}
        <p class="job-claim">${st === "taken"
          ? `Someone is working on this job. Message ${contact} on Discord if you would like to be next.`
          : `To claim it, message ${contact} on Discord.`}
          ${j.payment ? `Paid ${esc(j.payment.replace(/^paid\s+/i, ""))}.` : "Paid after the work is checked."}${j.paidBy ? ` This job is paid by ${esc(j.paidBy)}, not by the company.` : ""}
          <a href="../policy/index.html#s8-6">Terms (§8.6)</a></p>
        <div class="job-actions">
          <a class="btn${st === "taken" ? " ghost" : ""}" href="${esc(DISCORD)}" target="_blank" rel="noopener" data-discord data-job="${esc(key)}">${st === "taken" ? "Open Discord" : "Claim on Discord"}</a>
          <button type="button" class="linkish" data-copy-job="${esc(key)}">Copy link to this job</button>
        </div>
      </div>
    </article>`;
  }

  function visible() {
    const now = Date.now();
    return jobs.filter(j => state(j) !== "closed" && !(j.deadline instanceof Date && j.deadline.getTime() < now));
  }
  const NEW = "__new__";
  function renderChips() {
    const cats = [...new Set(visible().flatMap(catsOf))];
    const anyNew = visible().some(j => SI.isNew(j));
    const chips = ["All", ...(anyNew ? [NEW] : []), ...cats];
    if (chips.length < 3 && !anyNew) { chipsHost.hidden = true; cat = "All"; return; }
    if (!chips.includes(cat)) cat = "All";
    chipsHost.hidden = false;
    chipsHost.innerHTML = chips.map(c => `<button type="button" class="chip-btn${c === NEW ? " chip-new" : ""}" aria-pressed="${c === cat}" data-c="${esc(c)}">${c === NEW ? "New" : esc(c)}</button>`).join("");
    chipsHost.querySelectorAll("button").forEach(b => b.addEventListener("click", () => { cat = b.dataset.c; renderChips(); render(); }));
  }
  function render() {
    const q = query.trim().toLowerCase();
    const shown = visible()
      .filter(j => cat === "All" || (cat === NEW ? SI.isNew(j) : catsOf(j).includes(cat)))
      .filter(j => !q || [j.name, j.description, j.category, j.details, (j.locations || []).join(" ")].join(" ").toLowerCase().includes(q))
      .sort((a, b) => (state(a) === "taken") - (state(b) === "taken"));
    if (shown.length) { const prev = SI.keysOf(list); list.innerHTML = shown.map(jobHTML).join(""); if (ready) SI.fadeNew(list, prev); return; }
    list.innerHTML = visible().length
      ? `<p class="muted">No jobs match your search.</p>`
      : `<div class="no-jobs"><p><strong>No contract jobs are open right now.</strong> Join our Discord server and take the @Contractor role to be pinged when a new job is posted.</p></div>`;
  }

  function focusHash() {
    const m = location.hash.match(/^#job-(.+)$/);
    const el = m && document.getElementById("job-" + decodeURIComponent(m[1]));
    document.querySelectorAll(".job.is-target").forEach(x => x.classList.remove("is-target"));
    if (el) { void el.offsetWidth; el.classList.add("is-target"); el.scrollIntoView({ block: "start" }); }
    else if (m) {
      status.hidden = false;
      status.textContent = (status.textContent ? status.textContent + " " : "") + "The job in that link has closed or been filled. The open jobs are listed below.";
      history.replaceState(null, "", location.pathname + location.search);
    }
  }
  const jobURL = key => new URL(encodeURIComponent(key) + "/", location.href.split("#")[0].replace(/[^/]*$/, "")).href;
  SI.cardMenu(".job:not(.skel)", card => {
    const key = card.id.replace(/^job-/, "");
    const claim = card.querySelector("[data-job]"), pay = card.querySelector(".job-pay");
    return {
      title: card.querySelector(".job-link").textContent,
      sub: pay ? pay.textContent.trim() : "",
      entries: [
        { icon: "chat", label: card.classList.contains("is-taken") ? "Open Discord" : "Claim on Discord", run: () => { claim.click(); return { away: true }; } },
        { icon: "link", label: "Copy link", run: () => { SI.copyText(jobURL(key), () => {}); return { done: "Link copied", stay: true }; } },
        { icon: "tab", label: "Open in a new tab", run: () => { window.open(jobURL(key), "_blank", "noopener"); return { away: true }; } }
      ]
    };
  });
  document.addEventListener("click", e => {
    const o = e.target.closest("[data-open-job]");
    if (o && SI.opensPlain(e)) {
      e.preventDefault();
      if (location.hash === "#job-" + o.dataset.openJob) focusHash(); else location.hash = "job-" + o.dataset.openJob;
      return;
    }
    const c = e.target.closest("[data-copy-job]");
    if (c) {
      const url = jobURL(c.dataset.copyJob);
      SI.copyText(url, () => SI.copied(c, "Link copied", "Copy link to this job"));
    }
    const d = e.target.closest("[data-job]");
    if (d && window.siTrack) window.siTrack("job-" + d.dataset.job, "Contract job: claim clicked");
  });
  $("#q-jobs").addEventListener("input", e => { query = e.target.value; render(); });

  loadContracts().then(r => {
    jobs = r.items;
    if (r.example) { status.hidden = false; status.textContent = "Showing example jobs: the company sheet is not connected yet."; }
    renderChips(); render(); focusHash(); ready = true;
    window.addEventListener("hashchange", focusHash);
    if (SI.showNotices) SI.loadCatalog().then(c => SI.showNotices(c.items, "contractors")).catch(() => {});
  }).catch(() => {
    list.innerHTML = `<p class="muted">The jobs could not be loaded. Please try again later.</p>`;
  });
})();
