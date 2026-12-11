// Policy page: renders one of three versions of the policy, each the Markdown export of a
// company document, puts the formulas back where the export left image placeholders, adds
// an anchor to every section and clause, and links every "§" reference.
//   full     policy.md    the full policy document (the default, and the one that governs)
//   members  members.md   the Member Quick Reference
//   nations  nations.md   Relations with Nations and Governments
// The version is chosen with the buttons above the document or with ?doc= in the link.
(function () {
  "use strict";
  const doc = document.getElementById("doc");
  const toc = document.getElementById("toc");
  const tocBox = document.getElementById("toc-box");
  const seg = document.getElementById("doc-seg");
  const jumpMsg = document.getElementById("clause-msg");
  const bandTitle = document.querySelector(".brand b");

  const VERSIONS = {
    full: { file: "policy.md", band: "Policy Document", title: "Stetheros Policy Document",
      desc: "The full policy document: every rule of the company. It is the authoritative version; the other two versions reproduce its clauses word for word." },
    members: { file: "members.md", band: "Member Quick Reference", title: "Member Quick Reference · Stetheros Industries",
      desc: "The clauses that apply to members, word for word, with the formulas left out. Section numbers match the full document, which governs if the two ever differ." },
    nations: { file: "nations.md", band: "Nations and Governments", title: "Relations with Nations and Governments · Stetheros Industries",
      desc: "The clauses that concern nations and their governments, word for word, with the formulas left out. Section numbers match the full document, which governs if the two ever differ." }
  };
  const ALIASES = { members: "members", member: "members", quick: "members", reference: "members",
    nations: "nations", nation: "nations", government: "nations", governments: "nations", gov: "nations" };
  const cache = {};
  let current = "full";

  function fromQuery() {
    const v = new URLSearchParams(location.search).get("doc");
    return (v && ALIASES[v.toLowerCase()]) || "full";
  }

  function placeholderToDiv(md) {
    // The export writes each image as a line like: &#91;image: Formula: …\]
    return md.replace(/^&#91;image:[ \t]*(.*?)\\?\][ \t]*$/gm, (m, alt) =>
      `\n<div class="fig-ph" data-alt="${alt.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"></div>\n`);
  }

  function mathBlock(tex) {
    const d = document.createElement("div");
    d.className = "math";
    d.innerHTML = SI.tex(tex, true);
    // A long formula scrolls sideways on a phone; make it reachable by keyboard too.
    d.tabIndex = 0; d.setAttribute("role", "group"); d.setAttribute("aria-label", "Formula");
    return d;
  }

  function slug(t) { return t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }

  function enhance() {
    let sec = null;
    const used = {};
    const tocItems = [];
    const full = current === "full";
    Array.from(doc.children).forEach(el => {
      const tag = el.tagName;
      if (tag === "H2") {
        const t = el.textContent.trim();
        const m = t.match(/^§(\d+)\b/);
        el.id = m ? "s" + m[1] : slug(t);
        if (m) sec = m[1];
        tocItems.push(`<li><a href="#${el.id}">${SI.esc(t)}</a></li>`);
      } else if (tag === "P") {
        const first = el.firstElementChild;
        const m = first && first.tagName === "STRONG" && el.firstChild === first && first.textContent.match(/^§(\d+(?:\.\d+)?)/);
        if (m) { sec = m[1]; el.id = SI.secId(sec); }
      } else if (tag === "DIV" && el.classList.contains("fig-ph")) {
        const alt = el.dataset.alt || "";
        if (/logo/i.test(alt)) {
          const img = document.createElement("img");
          img.src = (window.SITE_ROOT || "") + "assets/logo.png"; img.alt = alt; img.className = "logo";
          el.replaceWith(img);
        } else if (full && sec && DOC_FORMULAS[sec] && !used[sec]) {
          used[sec] = true; el.replaceWith(mathBlock(DOC_FORMULAS[sec]));
        } else {
          el.className = "fig-missing"; el.textContent = alt + " (shown in the PDF version)";
        }
      } else if (tag === "PRE") {
        if (full && sec && DOC_FORMULAS[sec] && !used[sec]) { used[sec] = true; el.replaceWith(mathBlock(DOC_FORMULAS[sec])); }
      } else if (tag === "TABLE") {
        // An empty corner cell (a table with row labels) gets a name for screen readers.
        el.querySelectorAll("thead th").forEach(th => { if (!th.textContent.trim()) th.innerHTML = '<span class="visually-hidden">Item</span>'; });
        const w = document.createElement("div"); w.className = "tablewrap";
        el.replaceWith(w); w.appendChild(el);
      }
    });
    toc.innerHTML = tocItems.join("");

    // A small button after each clause label and section heading copies a link to it.
    doc.querySelectorAll("p[id], h2[id]").forEach(el => {
      const label = el.tagName === "H2" ? el.textContent.trim().split(/\s+/)[0] : el.firstElementChild.textContent.trim().replace(/\s.*$/, "");
      const b = document.createElement("button");
      b.type = "button"; b.className = "clause-link"; b.textContent = "Copy link";
      b.setAttribute("aria-label", "Copy link to " + label); // starts with the visible words, for voice control
      b.addEventListener("click", () => {
        // §-numbered sections and clauses have their own page at policy/<number>/, which gives
        // the link a preview of that clause in Discord. Other headings link by "#". The version
        // travels with the link as ?doc=, so it opens the same version.
        const q = current === "full" ? "" : "?doc=" + current;
        const m = el.id.match(/^s(\d+(?:-\d+)?)$/);
        const url = m ? new URL(m[1].replace("-", ".") + "/" + q, location.href.split(/[?#]/)[0].replace(/[^/]*$/, "")).href
          : location.href.split(/[?#]/)[0] + q + "#" + el.id;
        history.replaceState(null, "", location.pathname + q + "#" + el.id);
        SI.copyText(url, () => { b.textContent = "Link copied"; b.classList.add("done"); setTimeout(() => { b.textContent = "Copy link"; b.classList.remove("done"); }, 1800); });
      });
      if (el.tagName === "H2") el.appendChild(b); else el.firstElementChild.after(b);
    });

    // Link "§4.3" style references (but not a clause's own label or headings). A reference to
    // a clause this version leaves out opens it in the full document.
    const walker = document.createTreeWalker(doc, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        if (!/§\d/.test(n.nodeValue)) return NodeFilter.FILTER_REJECT;
        const p = n.parentElement;
        if (p.closest("h1, h2, h3, a, .math, pre")) return NodeFilter.FILTER_REJECT;
        if (p.tagName === "STRONG" && p.parentElement.id && p.parentElement.firstChild === p) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(n => {
      const frag = document.createDocumentFragment();
      let last = 0;
      n.nodeValue.replace(/§(\d+)(?:\.(\d+))?/g, (m, a, b, idx) => {
        frag.appendChild(document.createTextNode(n.nodeValue.slice(last, idx)));
        const exact = b ? `s${a}-${b}` : `s${a}`;
        const link = document.createElement("a");
        link.className = "ref"; link.textContent = m;
        if (document.getElementById(exact)) link.href = "#" + exact;
        else if (!full) { link.href = "index.html#" + exact; link.classList.add("ext"); link.title = "Opens in the full document"; }
        else link.href = "#" + (document.getElementById(`s${a}`) ? `s${a}` : exact);
        frag.appendChild(link);
        last = idx + m.length;
      });
      frag.appendChild(document.createTextNode(n.nodeValue.slice(last)));
      n.replaceWith(frag);
    });
  }

  function scrollToHash() {
    if (!location.hash) return;
    const t = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (t) { mark(t); t.scrollIntoView(); }
  }
  // Marks the clause a link or the "Go to §" box led to; the mark fades after two seconds.
  // (The browser's own :target mark misses clauses added after the page opened.)
  function mark(el) {
    document.querySelectorAll(".doc .is-jump").forEach(x => x.classList.remove("is-jump"));
    void el.offsetWidth;
    el.classList.add("is-jump");
  }
  window.addEventListener("hashchange", scrollToHash);

  function load(md) {
    doc.innerHTML = marked.parse(placeholderToDiv(md), { gfm: true });
    enhance();
    // A line at the top says which version this is.
    const note = document.createElement("p");
    note.className = "doc-note doc-desc"; note.id = "doc-desc";
    note.textContent = VERSIONS[current].desc;
    doc.prepend(note);
    // A table wider than the screen scrolls sideways; make it reachable by keyboard too.
    requestAnimationFrame(() => doc.querySelectorAll(".tablewrap").forEach(w => {
      if (w.scrollWidth > w.clientWidth + 1) { w.tabIndex = 0; w.setAttribute("role", "region"); w.setAttribute("aria-label", "Table"); }
    }));
  }

  function show(v, opts) {
    current = v;
    const meta = VERSIONS[v];
    seg.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.doc === v)));
    document.title = meta.title;
    if (bandTitle) bandTitle.textContent = meta.band;
    jumpMsg.hidden = true;
    const text = cache[v] || fetch(meta.file, { cache: "no-store" })
      .then(r => { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); });
    cache[v] = text;
    return Promise.resolve(text).then(md => {
      if (current !== v) return;
      load(md);
      if (opts && opts.keepHash && location.hash && !document.getElementById(decodeURIComponent(location.hash.slice(1)))) {
        history.replaceState(null, "", location.pathname + location.search);
        window.scrollTo(0, 0);
      } else if (opts && opts.top) window.scrollTo(0, 0);
      else scrollToHash();
    }).catch(e => {
      delete cache[v];
      doc.innerHTML = `<p>The policy document could not be loaded (${SI.esc(e.message)}). If you opened this file directly from your computer, use the published site instead; browsers block this page from reading files on disk.</p>`;
    });
  }

  seg.addEventListener("click", e => {
    const b = e.target.closest("button[data-doc]");
    if (!b || b.dataset.doc === current) return;
    const v = b.dataset.doc;
    // Keep a clause in view if the new version has it too.
    const keep = location.hash;
    history.replaceState(null, "", location.pathname + (v === "full" ? "" : "?doc=" + v) + keep);
    show(v, keep ? { keepHash: true } : { top: true });
    if (window.siTrack) window.siTrack("policy-" + v, "Policy version: " + v);
  });

  // "Go to §": accepts 8.5, §8.5, 8, or "appendix".
  document.getElementById("clause-jump").addEventListener("submit", e => {
    e.preventDefault();
    const raw = document.getElementById("clause-in").value.trim().replace(/^§\s*/, "");
    let id = null;
    const m = raw.match(/^(\d+)(?:\.(\d+))?$/);
    if (m) id = m[2] ? `s${m[1]}-${m[2]}` : `s${m[1]}`;
    else if (/^app/i.test(raw)) id = (doc.querySelector('h2[id^="appendix"]') || {}).id;
    const el = id && document.getElementById(id);
    if (el) {
      jumpMsg.hidden = true;
      history.replaceState(null, "", location.pathname + location.search + "#" + id);
      el.scrollIntoView();
      mark(el);
      return;
    }
    jumpMsg.hidden = false;
    if (!raw) { jumpMsg.textContent = "Type a section or clause number, such as 8.5."; return; }
    jumpMsg.innerHTML = current === "full" || !id
      ? `There is no §${SI.esc(raw)} in this document.`
      : `§${SI.esc(raw)} is not in this version. <a href="index.html#${id}">Open it in the full document</a>.`;
  });

  // On a phone the section list folds away; it opens with one tap and closes after a choice.
  const narrow = window.matchMedia("(max-width: 860px)");
  function fold() { tocBox.open = !narrow.matches; }
  fold();
  if (narrow.addEventListener) narrow.addEventListener("change", fold);
  toc.addEventListener("click", e => { if (e.target.closest("a") && narrow.matches) tocBox.open = false; });

  show(fromQuery());
})();
