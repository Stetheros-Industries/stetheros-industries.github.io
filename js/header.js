// Sticky header, back-to-top button, and visit counting.
(function () {
  "use strict";
  const band = document.querySelector(".band");
  if (!band) return;
  const root = document.documentElement;
  function size() { root.style.setProperty("--head-h", Math.floor(band.getBoundingClientRect().height) + "px"); }
  function shade() { band.classList.toggle("scrolled", window.scrollY > 4); }
  size(); shade();
  if (window.ResizeObserver) new ResizeObserver(size).observe(band);
  else window.addEventListener("resize", size);
  window.addEventListener("scroll", shade, { passive: true });
  window.siTrack = function track(path, title, tries) {
    const gc = window.goatcounter;
    if (gc && gc.count) { try { gc.count({ path, title, event: true }); } catch (e) { /* ignore */ } return; }
    if ((tries || 0) < 20) setTimeout(() => track(path, title, (tries || 0) + 1), 500);
  };
  document.addEventListener("click", e => {
    if (e.target.closest("[data-discord]")) window.siTrack("discord-join", "Join the Discord server");
  });
  const top = document.createElement("button");
  top.type = "button"; top.className = "to-top"; top.setAttribute("aria-label", "Back to top");
  top.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 14l6-6 6 6"/></svg>';
  top.addEventListener("click", () => window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }));
  document.body.appendChild(top);
  const showTop = () => top.classList.toggle("show", window.scrollY > 900);
  window.addEventListener("scroll", showTop, { passive: true });
  showTop();
  document.addEventListener("DOMContentLoaded", () => {
    if (window.DISCORD_URL) document.querySelectorAll("[data-discord]").forEach(a => { a.href = window.DISCORD_URL; });
  });
})();
