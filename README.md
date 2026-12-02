# Stetheros Industries website

The company's public website, served free by GitHub Pages.

| Page | Address | What it is |
|---|---|---|
| Catalog (home) | `/` | The official catalog of goods (§3.2) and the service schedule (§8.4), with prices from the company sheet, a discount estimate, bulk prices, and store locations |
| About | `/about/` | The company's story, members, values, and the meaning of the logo |
| Policy | `/policy/` | The full policy document, with a link target for every clause (for example `policy/index.html#s6-5`) |
| Members & Government | `/calculator/` | The member, board, and government calculators |

The site has no server and stores nothing. Prices, stores, members, and constants come from one Google Sheet with two tabs, **Constants** and **Catalog**, which the CEO, the board, and the Sales role edit.

---

## 1. Set up the company sheet

You may already have the constants sheet from the calculator. Add the catalog to the same spreadsheet as a second tab.

1. Open the company spreadsheet (or create one, signed in with the company's Google account).
2. **Constants tab:** if you don't have it yet, **File → Import → Upload** `constants-template.csv`, choose **Insert new sheet(s)**, and name the tab `Constants`.
3. **Catalog tab:** **File → Import → Upload** `catalog-template.csv`, choose **Insert new sheet(s)**, and name the tab `Catalog`. Replace the example rows with the real catalog.
   **Contracts tab:** the same way, import `contracts-template.csv` as a new tab named `Contracts`. It holds the contract jobs for the Contractors page (columns below).
4. Share the spreadsheet as **Editor** only with the CEO, the board members who may change constants, and the Sales role. Because this tab is the official catalog, editing it changes what members may not sell elsewhere (§3.1).
5. **File → Share → Publish to web**. Publish **each tab separately** as **Comma-separated values (.csv)**: choose the tab under "Link", click **Publish**, copy the link, then repeat for the other tab. Keep **Automatically republish when changes are made** ticked.
6. Paste the two links into `js/config.js`:
   ```js
   window.SHEET_CSV_URL = "…the Constants tab link…";
   window.CATALOG_CSV_URL = "…the Catalog tab link…";
   window.CONTRACTS_CSV_URL = "…the Contracts tab link…";
   ```
   If you already set up the calculator, copy `SHEET_CSV_URL` from the old `config.js`.

### Catalog columns

| Column | What to enter |
|---|---|
| `id` | Any short code, such as G001 or S001. Not shown on the site. |
| `type` | `good`, `service`, `store`, `member`, `brand`, `nation`, or `notice`. Services are listed in their own section. A `store` row is a store location: put the city in `name`, the nation in `category`, any note in `description`, and a photo of the store or city in `image`. A `member` row is a company member shown on the About page: put the name in `name` and the role, if any, in `category` (for example `CEO & Board`). A `brand` row is a branded division (see below). A `nation` row is a nation that has signed the Stetheros Compact: put its name in `name` and, optionally, a short note in `description`. These are listed under the discount picker when a visitor chooses the Compact discount, and the list is hidden while there are none. A `notice` row is an announcement banner (see below). |
| `category` | A heading such as Metals or Logistics. Goods can be filtered by category. A good or service can have several, separated by commas, such as `Metals, Components`; it then appears under each of those filters. (For `store`, `member`, and `brand` rows this column holds the nation, the role, or the colors, as described below.) |
| `name` | The item name. |
| `price` | The reference price in Credits, as a number. Leave it empty to show "Price on request" (goods) or "Quoted" (services). |
| `unit` | What the price is for, such as `stack of 64`, `each`, or `per trip`. |
| `bulk_min` | The quantity, in the item's unit, from which the bulk discount applies (for example `10` for 10 stacks). Leave it empty for no bulk discount on that item. The discount itself is the `bulk_discount` constant (15% to start) on the Constants tab. |
| `sale` | A sale on this good or service, such as `20%`. Leave it empty for no sale. The sale price is shown with the full price struck through, the item is tagged "Sale", and an "On sale" filter appears. It combines with the customer's own discount and the bulk discount. |
| `sale_from` | Optional. The first day of the sale, as `2026-11-01` or `11/1/2026`. Before that day the sale is not shown. |
| `sale_until` | Optional. The last day of the sale, in the same format. After that day the sale disappears by itself, so you do not have to remember to remove it. A date the site cannot read hides the sale rather than risk advertising an old one. |
| `brand` | For a good or service sold by a branded division (policy §3.8), the division's key, such as `IHI`. The item gets the division's badge in the main catalog and also appears in the division's own section. Leave it empty for Stetheros items. |
| `description` | One or two sentences. |
| `details` | Optional. Longer information shown when a visitor clicks **More info**, such as what a service includes, what the buyer supplies, and lead times. Leave a blank line between paragraphs; start a line with `- ` to make it a bullet point. In Google Sheets, press Ctrl+Enter (Cmd+Enter on a Mac) for a new line inside a cell. |
| `gallery` | Optional. Extra pictures for the More info window: file names in the `images/` folder (or `https://` links), separated by commas, for example `rail-1.png, rail-2.png`. |
| `contact` | Optional. Who to message about this item, for example `@IsoKamakazi`. Leave it empty and the site says to message someone with the @Sales role. |
| `listed` | Optional. The date the item was added, as `2026-11-01` or `11/1/2026`. The item shows a teal **New** label for 8 days, counting that day, and the label then disappears by itself. |
| `image` | A file name in the `images/` folder (for example `iron-ingots.png` or `stetheros-store.png`), or a full `https://` link. Leave it empty for a plain tile. Goods use a 4:3 picture; stores use a wider one, about 16:9. |
| `stock` | Optional. Availability: `in stock`, `low`, `out of stock`, or `unavailable` (the last two mean the same). Add `made to order` for items built when ordered, alone or with an availability after a comma: `made to order, unavailable`. Made-to-order items show a **Made to order** label, and their availability reads Available, Limited availability, or Unavailable instead of In stock, Low stock, or Out of stock. Cards show everything except In stock and Available, which only the item window shows. Goods and services that are out of stock or unavailable are dimmed, and a **Hide unavailable** box appears above that list. Leave it empty to show nothing. |
| `coords` | Stores only, optional. The store's coordinates, as `1200 64 -340` (X Y Z) or `1200 -340` (X Z). Visitors get a **Copy** button that copies them. |
| `map` | Stores only, optional. A `https://` link to the store on a web map, shown as **Open map**. |
| `locations` | Optional, for goods and services sold only at some stores. List the stores by their `name`, or whole nations by the nation in a store row's `category` (meaning every store there), separated by commas, for example `Stetheros, Second Example City` or `Prunia`. Leave it empty for items sold everywhere. The card shows **Only at …** or **Select locations**, the item window lists the stores, and a **Sold at** menu appears above the goods and services for picking a store. In an order list, an item the chosen pickup store does not sell is flagged. |
| `protected` | Optional. Whether the item is a protected build under policy §8.5, which protects every build the company sells. Leave it empty and any item with `Structures` among its categories counts as one. Put `yes` to mark another item (for example a build service), or `no` for a build the board has chosen not to protect. A protected build's window shows a **Protected build** notice above the price, with a link to §8.5. |
| `visible` | `yes` or `no`. `no` hides the item without deleting the row. Empty counts as yes. |
| `sort` | A number that sets the order. Categories follow the order of their first item. |

Keep the row whose `id` is `last_updated`, and put the date of each change in its `name` column. The site shows it as "Last updated".

The service row whose `id` is `DELIVERY` lists delivery in the Services section. Its price always shows as "Quoted by a board member", because delivery rates are quoted per order.

**If you already imported the Catalog tab,** add three columns with the headings `sale`, `sale_from`, and `sale_until`. The site reads columns by their heading, so they can go anywhere. Then add the member rows: type `member`, the name in `name`, the role in `category`.

**More info windows.** An item gets a **More info** button only when its `details` or `gallery` cell has something in it. The window shows the pictures, the details, and how to buy or book: a link to the company Discord server and who to message. Each window has its own link (for example `…/index.html#item-S002`), which visitors can copy and share. The Discord invite is set in `js/catalog.js`; to change it, add `window.DISCORD_URL = "…";` to `js/config.js`. Make sure the invite is set to never expire, or the link will stop working.

**Branded divisions.** Add a column headed `brand` (anywhere; the site reads columns by their heading), then one row per division: type `brand`, its key in `id` (for example `IHI`), its name in `name`, its logo file in `image` (for example `ihi-logo.png`, uploaded to the `images` folder), and an optional short line in `description`. In `category`, put up to three colors: the accent, a highlight, and the background, for example `#2563FF #F42F66 #050810`. Each division gets its own dark section near the bottom of the catalog, labeled as a branded division of Stetheros Industries. A division exists only after a 66% vote of the whole board (§3.8). If it ends, set its row's `visible` to `no` and clear the `brand` cells of its items.

**Announcements.** Add a row with type `notice`. Put the headline in `name` (for example `Winter sale.`) and the text in `description`. `sale_from` and `sale_until` set the first and last day it shows; leave both empty to show it until you hide the row. Put its colour in `category`: `blue` (also used when empty), `orange`, `yellow`, `red`, `green`, `teal`, `navy`, or `purple`. These are the colours the site already uses; any other word shows blue, and the sheet check page flags it. (`sale` still means orange and `warning` yellow.) The `page` column says where it shows: `goods` (the catalog page; also used when `page` is empty), `contractors`, or `both`. Notices appear in a strip under the header and stay in view while scrolling. A visitor who closes a notice folds it into a small tab hanging at the right of the header, which shows how many notices are folded and opens them again. A notice you reword opens again for everyone.

**If you already imported the Catalog tab,** add the columns `stock`, `coords`, and `map` (anywhere; the site reads columns by their heading). Leave them empty where they don't apply.

**If you already have a Constants tab,** add one row to it: `bulk_discount` with the value `15%`. Until you do, the site uses 15% and the calculator shows a note that the row is missing.

### Contracts columns

Each row of the Contracts tab is one paid job for people outside the company, shown on the Contractors page. Each open job also gets its own link with a preview in Discord, rebuilt within the hour.

| Column | What it does |
|---|---|
| `id` | A short unique code such as `C001`. It forms the job's link, so keep it once posted. |
| `category` | The kind of job, such as `Mining`, `Hauling`, or `Building`. With two or more kinds, they become filters. |
| `name` | The job. |
| `pay` | The pay in Credits, such as `120`. Leave it empty for "agreed when you claim it". |
| `unit` | What the pay is for, such as `per 10 stacks delivered` or `for the whole job`. |
| `description` | A sentence or two. |
| `details` | Requirements. Blank lines start a new paragraph; lines starting with `- ` become bullets. Shown under "Requirements and details". |
| `location` | Where the work is, in any words. |
| `time_allowed` | How long the contractor has once they claim the job, such as `3 days` or `1 week` (§8.6). The board may agree a different time with a contractor. |
| `payment` | When the pay is due, such as `half up front, half after checking`. Empty means after the work is checked. |
| `paid_by` | Only for a job a member pays from their own funds (§8.6): that member, such as `@IsoKamakazi`. The job then says it is not paid by the company. |
| `deadline` | The last day the job is open to claim. It disappears from the page after that day. |
| `status` | Empty or `open`; `taken` to show it as taken (dimmed, listed after the open jobs); `closed` or `filled` to take it down. |
| `contact` | Who to message to claim it, such as `@FighterPilot O5`. Empty means the member in `paid_by`, or the @Sales role if the company pays. |
| `listed` | The date posted; shows a New label for 8 days. |
| `image` | Optional picture, as in the Catalog tab. |
| `visible` | `yes` or `no`. |
| `sort` | Order on the page; smaller numbers first. |

### Images

Upload image files to the repository's `images/` folder (**Add file → Upload files**, then open the `images` folder first, or drag the files in with the folder). Then enter the file name in the `image` column. Images stored in the repository are more reliable than links to Discord, Imgur, or Google Drive, which tend to expire or block embedding.

**Pictures are shrunk automatically.** Upload pictures at any size. A minute or two after each upload, GitHub makes small copies in `images/thumb/` (cards), `images/opt/` (the item window), and `images/og/` (link previews), and the site uses those, so a 6 MB screenshot reaches visitors as about 20 KB. The original is kept unchanged. Until the copies exist, the site shows the original, so nothing breaks in the meantime. You can follow progress under the repository's **Actions** tab ("Update site files"). Do not upload into the `opt`, `thumb`, or `og` folders yourself; they are rebuilt automatically.

The copies are named by the original's name in lower case, so `Iron.png` and `iron.png` in the sheet both work.

---

## 2. Put the site on GitHub Pages

The site needs its own repository named exactly **`stetheros-industries.github.io`**, so it is served at `https://stetheros-industries.github.io/` with nothing after the slash.

1. Sign in to the company GitHub account and create a new **Public** repository named `stetheros-industries.github.io`.
2. **Add file → Upload files**, drag in **everything inside this folder** (so `index.html` sits at the top level, next to the `assets`, `js`, `calculator`, `policy`, and `images` folders) and commit.
3. Check that the folders arrived. GitHub's web upload sometimes drops nested folders; if one is missing, open that folder name in the repository and upload its files there.
4. **Settings → Pages**: Source *Deploy from a branch*, Branch `main`, folder `/ (root)`. Save.
5. After a minute or two the site is live at `https://stetheros-industries.github.io/`.

### The old calculator address

The old `Company-Calculator` repository keeps working at its address until you change it. To send visitors to the new site, upload the two redirect files (`index.html` and `policy.html`) to the top level of the **Company-Calculator** repository, replacing the files there. Each page then forwards to its new location.

---

### Automatic updates (GitHub Actions)

The file `.github/workflows/site-files.yml` runs on GitHub's servers, at no cost for a public repository. It runs when pictures are uploaded, every hour, and on demand (**Actions → Update site files → Run workflow**). Each run:

- makes the small picture copies described above, and
- builds a page for every good and service at `item/<id>/` from the Catalog tab. When someone pastes an item's link into Discord, the preview shows the item's name, price (with any current sale), description, and picture. Opening the link takes the visitor to the item in the catalog. The **Copy link to this item** button gives these links. A link to an item added since the last run still works: it opens the catalog at that item, without the preview, until the next run.

- stamps every link to the stylesheet and scripts with a short code taken from that file (`style.css?v=3c488a0e`), so a changed file reaches visitors at once instead of an old copy kept by their browser. Editing a file on GitHub is enough; the stamps update themselves within a few minutes.

A second workflow, `.github/workflows/site-check.yml` (**Check the site**), runs after every change to the site's code. It opens every main page in a real browser, on a computer screen and a phone screen, using the example data, and fails if a page shows a script error, does not fill in, or is wider than a phone. GitHub emails the repository owner when a run fails; the run's log lists what broke.

If a run fails with a permissions error, open **Settings → Actions → General → Workflow permissions**, choose **Read and write permissions**, save, and run it again. GitHub pauses hourly runs after 60 days without any change to the repository; the Actions tab then shows a button to turn them back on.

### Features visitors use

- **Order list.** Visitors open a good or service, choose a quantity, and add it to an order list. The list shows an estimated total with their discount, any sale, and bulk prices; asks for their in-game name and a store to collect from (or delivery); and copies the whole order as a message for the @Sales role on Discord. The list is kept in the visitor's own browser; the site sends nothing.
- **Sort and filter.** Goods and services can be sorted by price, newest, or name. "Featured" follows the `sort` column. On phones the category buttons sit in one row that scrolls sideways, and sorting and the other filters fold behind a **Sort and filter** button, which shows how many settings differ from the default.
- **Saved copy of the sheet.** Each page saves the last copy of the sheet it loaded in the visitor's browser. If Google is slow (over 2.5 seconds) or down, the page shows the saved copy at once and says so in a bar under the header; if newer data then arrives, the bar offers a reload. Copies older than 30 days are not used.
- **Policy versions.** The policy page has three versions, chosen at the top of the side menu: the full document, **Members** (the Member Quick Reference), and **Governments** (Relations with Nations and Governments). A link can open a version directly: `policy/?doc=members` or `policy/?doc=nations`, and a clause link copied from a version opens that version. A **Go to §** box jumps to any clause; a reference to a clause that a shorter version leaves out opens it in the full document. The page prints cleanly, without the menus.
- **Links.** Every policy clause has a **Copy link** button. It gives a link such as `/policy/8.5/`, which shows that clause's number, title, and opening words when pasted into Discord, then opens the clause. These pages are rebuilt automatically whenever `policy/policy.md` changes; do not edit the numbered folders in `policy/`. Each calculator has **Copy a link to these values**, which opens the calculator with the same numbers filled in. Unknown addresses show a "page not found" page with links back into the site.

## 3. Routine updates

- **Prices and catalog items:** edit the Catalog tab and update `last_updated`. The website changes on the next reload.
- **Sales:** a sale is a promotional discount under §3.7 of the policy. Before entering one, get approval from the CEO or the board and the consent of every member who supplies the item from production they own. Then put the percentage in the item's `sale` column, and optionally a `sale_until` date so it ends by itself. Clear the cell to end a sale early.
- **Members:** add, edit, or hide `member` rows on the Catalog tab. The About page changes on the next reload.
- **Constants:** edit the Constants tab and update `last_updated` there.
- **Policy document:** in Claude, click the document's name → **Export → Markdown**, rename the file `policy.md`, and upload it into the repository's **`policy` folder**, replacing the old one. Do the same for the Member Quick Reference (`policy/members.md`) and Relations with Nations and Governments (`policy/nations.md`) whenever they change, so the three versions on the site stay in step.
- **Checking the sheet:** open `https://stetheros-industries.github.io/check/` (it is not linked from the site; bookmark it). It reads all three tabs the way the site does and lists, by row number, anything the site cannot use: a price or pay that is not a number, a date it cannot read, a picture missing from `images/` (names must match exactly, including capital letters), a store name in `locations` that matches no store, a `brand` that matches no division, a repeated id, an unknown `type`, `stock`, or `status`, and a misspelled column heading. Run it after a large edit.

**Preventing typos in the sheet.** Google Sheets can limit a column to a fixed list, which stops most of the mistakes the check page finds. Select the column (for example `type` on the Catalog tab), choose **Data → Data validation → Add rule → Dropdown**, and enter the allowed values. Suggested lists:

| Tab | Column | Allowed values |
|---|---|---|
| Catalog | `type` | good, service, store, member, brand, nation, notice |
| Catalog | `stock` | in stock, low, out of stock, unavailable, made to order (turn on **Allow multiple selections** so made to order can be combined with one of the others) |
| Catalog | `visible`, `protected` | yes, no |
| Contracts | `status` | open, taken, closed |
| Contracts | `visible` | yes, no |

For date columns (`listed`, `sale_from`, `sale_until`, `deadline`), use **Data validation → Is valid date**; for `price`, `pay`, `bulk_min`, and `sort`, use **Is a number**. Choose **Reject the input** so a wrong value cannot be entered.

The Markdown export leaves out images. The policy page puts the formulas back from `js/doc-formulas.js`, keyed by clause number. If a revision changes a formula itself, `js/doc-formulas.js`, `js/formulas.js` and `js/calculators.js` need updating too.

---

## Files

| Path | What it is |
|---|---|
| `index.html`, `js/catalog.js` | Catalog home page |
| `about/index.html`, `js/about.js`, `assets/diamonds.png`, `assets/logo-full.png` | About page, its member list, and logo art |
| `js/header.js` | Keeps the header pinned at the top while scrolling, and adds the back-to-top button on phones |
| `assets/share-card.png` | The image shown when a link is shared on Discord and similar apps |
| `calculator/index.html`, `js/app.js`, `js/calculators.js`, `js/formulas.js` | Calculator |
| `policy/index.html`, `policy/policy.md`, `policy/members.md`, `policy/nations.md`, `js/policy.js`, `js/doc-formulas.js` | Policy page and the text of its three versions |
| `check/index.html`, `js/check.js` | Sheet check page (not linked from the site) |
| `sitemap.xml`, `robots.txt` | Tell search engines which pages exist |
| `js/config.js` | Sheet links, starting values, and allowed ranges for constants |
| `js/common.js` | Shared loading of both sheet tabs, and formatting |
| `assets/` | Stylesheet, logo, and icons |
| `images/` | Catalog images |
| `404.html` | The "page not found" page, which also forwards item links that have no page yet |
| `item/` | Link-preview pages for each item, built automatically. Do not edit. |
| `images/opt/`, `images/thumb/`, `images/og/` | Small copies of the pictures, built automatically. Do not edit. |
| `.github/workflows/site-files.yml`, `.github/scripts/` | The automatic picture, link-page, and version-stamp updates |
| `.github/workflows/site-check.yml`, `.github/scripts/smoke_test.js` | The automatic page check after each change |
| `contracts-template.csv` | Starting Contracts tab. The site shows it as example jobs until a sheet is connected. |
| `contractors/` | The Contractors page, and link-preview pages for each open job (built automatically; do not edit the folders inside it). |
| `catalog-template.csv`, `constants-template.csv` | Starting tabs for the sheet. The site shows `catalog-template.csv` as example items until the Catalog link is set. |

To test on your own computer, run `python -m http.server` in this folder and open `http://localhost:8000`. Pages that read files fail when opened by double-clicking.
