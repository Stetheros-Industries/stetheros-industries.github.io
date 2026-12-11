// Announcements: rows of type "notice" on the Catalog tab, shown in a strip under the sticky
// header so they stay in view while scrolling. On phones (600px and narrower) the strip sits just
// below the header instead, so it scrolls away with the page rather than cover the screen.
//   name         the headline (bold)            description  the text
//   sale_from, sale_until   the first and last day it shows (both empty: always)
//   category     the colour: blue (also used when empty), orange, yellow, red, green, teal,
//                navy, or purple; the site's own colours only. "sale" means orange and
//                "warning" yellow, as before.
//   page         where it shows: goods (the catalog; also used when empty), contractors, or both
// Closing a notice folds it into a small tab at the side of the header; the tab shows how many
// notices are folded and opens them all again. Folded notices are remembered in the visitor's
// browser, by wording, so a reworded notice opens again for everyone.
(function () {
  "use strict";
  const { esc, fmtDate } = SI;
  const reduce = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>';

  // The colours a notice may use, all taken from the rest of the site (see assets/style.css).
  const COLOURS = {
    blue: /^(blue|steel|light blue|info)/, orange: /^(orange|sale|promo|accent)/, yellow: /^(yellow|amber|gold|warn|alert|caution)/,
    red: /^(red|urgent|danger|important)/, green: /^(green|good|success)/, teal: /^(teal|cyan|aqua|new)/,
    navy: /^(navy|dark blue|compact)/, purple: /^(purple|lavender|violet|lilac)/
  };
  function colourOf(n) {
    const v = String(n.category || "").trim().toLowerCase();
    return Object.keys(COLOURS).find(k => COLOURS[k].test(v)) || "blue";
  }
  SI.noticeColour = colourOf;
  function pagesOf(n) {
    const v = String(n.page || "").toLowerCase();
    if (!v.trim()) return ["goods"];
    if (/\b(all|both|every)/.test(v)) return ["goods", "contractors"];
    const out = [];
    if (/(good|catalog|shop|store|item|product)/.test(v)) out.push("goods");
    if (/(contract|job|work)/.test(v)) out.push("contractors");
    return out;
  }
  // The key changes whenever the wording changes, so an edited notice opens again.
  function noticeId(n) {
    let h = 0;
    for (const ch of n.name + "|" + n.description) h = (h * 31 + ch.charCodeAt(0)) | 0;
    return "si-notice-" + (n.id || n.name) + "-" + (h >>> 0).toString(36);
  }
  const folded = n => { try { return !!localStorage.getItem(noticeId(n)); } catch (e) { return false; } };
  function setFolded(n, yes) {
    try { if (yes) localStorage.setItem(noticeId(n), "1"); else localStorage.removeItem(noticeId(n)); } catch (e) { /* storage blocked */ }
  }

  SI.showNotices = function (items, page) {
    const band = document.querySelector(".band");
    if (!band) return;
    const now = new Date();
    const active = items.filter(n => n.type === "notice" && pagesOf(n).includes(page)
      && n.saleFrom !== undefined && n.saleUntil !== undefined
      && !(n.saleFrom && now < n.saleFrom) && !(n.saleUntil && now > n.saleUntil));
    let strip = band.querySelector(".notice-strip"), tab = band.querySelector(".notice-tab");
    if (!strip) {
      strip = document.querySelector(".notice-strip");
      if (!strip) {
        strip = document.createElement("div"); strip.className = "notice-strip"; strip.setAttribute("aria-label", "Notices"); strip.setAttribute("role", "region");
        // Inside the pinned header on wider screens; just after it on phones.
        const phone = window.matchMedia("(max-width: 600px)");
        const place = () => { if (phone.matches) band.after(strip); else band.appendChild(strip); };
        place();
        phone.addEventListener("change", place);
      }
    }
    if (!tab) {
      tab = document.createElement("button"); tab.type = "button"; tab.className = "notice-tab";
      band.appendChild(tab);
      tab.addEventListener("click", () => {
        const back = active.filter(folded);
        back.forEach(n => setFolded(n, false));
        draw(back.map(noticeId));
        const x = strip.querySelector(".notice-x"); if (x) x.focus();
      });
    }

    // grow: ids of notices that should unfold from the side as they appear.
    function draw(grow) {
      const open = active.filter(n => !folded(n)), shut = active.length - open.length;
      strip.hidden = !open.length;
      strip.innerHTML = open.map(n => {
        return `<div class="hnotice c-${colourOf(n)}" data-nid="${esc(noticeId(n))}"><div class="wrap">
          <p><strong>${esc(n.name)}</strong>${n.description ? ` ${esc(n.description)}` : ""}${n.saleUntil ? ` <span class="notice-until">Until ${esc(fmtDate(n.saleUntil))}.</span>` : ""}</p>
          <button type="button" class="notice-x" aria-label="Fold this notice away">&times;</button></div></div>`;
      }).join("");
      tab.hidden = !shut;
      tab.innerHTML = `${ICON}<b>${shut}</b><span class="visually-hidden"> folded notice${shut === 1 ? "" : "s"}; show</span>`;
      tab.title = `Show ${shut} folded notice${shut === 1 ? "" : "s"}`;
      strip.querySelectorAll(".notice-x").forEach(b => b.addEventListener("click", () => fold(b.closest(".hnotice"))));
      if (grow && grow.length && !reduce()) strip.querySelectorAll(".hnotice").forEach(el => {
        if (grow.includes(el.dataset.nid)) el.animate(
          [{ clipPath: "inset(0 0 0 100% round 3px)", opacity: 0.3 }, { clipPath: "inset(0 0 0 0 round 3px)", opacity: 1 }],
          { duration: 260, easing: "cubic-bezier(0.2, 0, 0, 1)" });
      });
    }

    // Closing: the notice wipes away toward the tab at the side, then the strip closes up.
    function fold(el) {
      const n = active.find(x => noticeId(x) === el.dataset.nid);
      setFolded(n, true);
      const done = () => {
        draw();
        tab.classList.remove("bump"); void tab.offsetWidth; tab.classList.add("bump");
        tab.focus();
      };
      if (reduce()) { done(); return; }
      const h = el.offsetHeight;
      const a = el.animate(
        [{ clipPath: "inset(0 0 0 0 round 3px)", opacity: 1, height: h + "px" },
         { clipPath: "inset(0 0 0 100% round 3px)", opacity: 0.3, height: h + "px", offset: 0.6 },
         { clipPath: "inset(0 0 0 100% round 3px)", opacity: 0, height: "0px", marginTop: "0px", marginBottom: "0px", paddingTop: "0px", paddingBottom: "0px" }],
        { duration: 340, easing: "cubic-bezier(0.4, 0, 1, 1)", fill: "forwards" });
      a.onfinish = done;
    }

    draw();
  };
})();
