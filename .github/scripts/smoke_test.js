// Smoke test.
const { chromium } = require("playwright");
const path = require("path");

const BASE = process.env.SITE_BASE || "http://localhost:8080/";
const ROOT = path.resolve(__dirname, "..", "..");
const SHEET = { "1616221061": "catalog-template.csv", "1963827872": "contracts-template.csv" };

const PAGES = [
  { path: "index.html", wait: "#goods-grid .item", min: { "#goods-grid .item": 1, ".jumpbar a": 3 } },
  { path: "contractors/index.html", wait: "#job-list .job", min: { "#job-list .job": 1 } },
  { path: "about/index.html", wait: "#membership", min: { "#membership": 1 } },
  { path: "calculator/index.html", wait: ".calc", min: { ".calc": 3 } },
  { path: "policy/index.html", wait: ".doc p[id]", min: { ".doc p[id]": 50, ".doc .math": 5, "#toc li": 10 } },
  { path: "policy/index.html?doc=members", wait: ".doc p[id]", min: { ".doc p[id]": 40 } },
  { path: "policy/index.html?doc=nations", wait: ".doc p[id]", min: { ".doc p[id]": 15 } },
  { path: "check/index.html", wait: ".check-sec", min: { ".check-sec": 3 } },
  { path: "no-such-page/", wait: "body", min: {} }
];
const SCREENS = { computer: { width: 1280, height: 900 }, phone: { width: 375, height: 760 } };

(async () => {
  const browser = await chromium.launch();
  const failures = [];
  for (const [screen, viewport] of Object.entries(SCREENS)) {
    for (const pg of PAGES) {
      const page = await browser.newPage({ viewport });
      const errors = [];
      page.on("pageerror", e => errors.push(e.message));
      await page.route(/docs\.google\.com/, route => {
        const url = route.request().url();
        const gid = Object.keys(SHEET).find(g => url.includes(g));
        route.fulfill({ path: path.join(ROOT, gid ? SHEET[gid] : "constants-template.csv"), contentType: "text/csv" });
      });
      await page.route(/goatcounter|gc\.zgo\.at/, route => route.abort());
      if (process.env.CDN_DIR) await page.route(/cdn\.jsdelivr\.net/, route => route.fulfill({
        path: path.join(process.env.CDN_DIR, route.request().url().includes("katex") ? "katex/dist/katex.min.js" : "marked/marked.min.js"),
        contentType: "application/javascript" }));
      const label = `${pg.path} (${screen})`;
      try {
        await page.goto(BASE + pg.path, { waitUntil: "load" });
        await page.waitForSelector(pg.wait, { timeout: 15000 });
        await page.waitForTimeout(400);
        for (const [sel, n] of Object.entries(pg.min)) {
          const count = await page.locator(sel).count();
          if (count < n) failures.push(`${label}: expected at least ${n} of ${sel}, found ${count}`);
        }
        if (screen === "phone") {
          const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
          if (wide > 1) failures.push(`${label}: the page is ${wide}px wider than the screen`);
        }
      } catch (e) {
        failures.push(`${label}: ${e.message.split("\n")[0]}`);
      }
      errors.forEach(m => failures.push(`${label}: script error: ${m}`));
      console.log((failures.some(f => f.startsWith(label)) ? "FAIL " : "ok   ") + label);
      await page.close();
    }
  }
  await browser.close();
  if (failures.length) {
    console.error("\n" + failures.join("\n"));
    process.exit(1);
  }
  console.log("\nAll pages passed.");
})();
