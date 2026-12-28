# Felicity Intelligence — Working Rules

## DATA INTEGRITY — THE STANDING RULE

**Never invent, estimate, or infer Dubai real-estate numbers. Ever.**

All Dubai market figures — prices, PSF, rents, yields, transaction counts,
market direction, signals — MUST come from the **PropertyIndex tools**, which
serve official **Dubai Land Department** registered-transaction evidence.
The account has the Pro plan, so prices, sizes, PSF, rents, yields, tiers,
and signal magnitudes are all unlocked.

**Naming — standing instruction from the owner (Sep 2026):** the product
name for this evidence is the **Felicity Price Index**. "PIX" and
"PropertyIndex" must never appear in the UI, in a prompt, in an email or
in anything the AI says — `tests/brand.test.mjs` scans every file a
browser or the model can see and both AI evidence blocks. The `pix` prefix
in file and variable names (`js/pix-data.js`, `pixAreas`, `PIX_AS_OF`) is
internal and stays. The per-area `url` fields in `js/pix-data.js` are
provenance for the refresh procedure and are **never rendered** — the
owner had the "evidence ↗" links removed because they opened the vendor's
site. This document names the tools because it has to; it is the only
place the vendor name belongs.

When asked for Dubai market data:

1. **Query PropertyIndex first.** Tools: `mcp__PropertyIndex__search`,
   `fetch`, `get_market_index`, `get_projects`, `propertyindex_query`,
   `propertyindex_catalog`. Never answer from memory or reasoning.
2. **If PropertyIndex is unreachable, say so.** Do not fall back on a
   plausible-sounding number. An honest "the connector is down" beats a
   fabricated figure every time.
3. **Label every figure** with its source, as-of date, and window.
   Registry values carry a `reg` marker in the UI; anything else carries
   `est` and must be visibly distinguishable.
4. **Never present an estimate as evidence.** If the registry has no
   coverage (e.g. too few registered rentals to compute a yield), show
   "unavailable" — do not fill the gap.
5. **Match cohorts.** Never divide apartment rents by villa sale prices.
   Compute yields within the same property type and same community over
   the same window.
6. **Preserve units and precision** (AED, AED/sqft, AED/year, %) and cite
   the absolute PropertyIndex URLs the tools return.

### Where the data lives

| File | Contents | Refresh |
|---|---|---|
| `js/pix-data.js` | Felicity Price Index levels, 13-month series, per-area registry medians (PSF, price, rent, gross yield), villa cohorts | Monthly — DLD closes by calendar month |
| `js/pix-signals.js` | Real detected market signals (top sales, record PSF, yield leaders, discount trades) with detection dates | Weekly or on request |

Both files carry `*_AS_OF` constants. **Update them whenever you refresh**,
and re-run the verification below.

`buildDeskContext()` (pix-data.js) and `buildSignalContext()` (pix-signals.js)
are the single source of truth injected into the system prompts of **both**
`api/desk/ask.js` (Ask Felicity) and `api/brief.js` (Mon/Thu newsletter).
Refreshing the data files automatically updates what the AI says — never
hardcode market numbers into a prompt.

### Refresh procedure

When the user says "refresh the price index data" (or the old "refresh the PIX data"):

1. `get_market_index` for residential / apartment / villa (13+ months).
2. `propertyindex_query` on `sales` grouped by `community` (+ `property_type`)
   for median `sale_psf`, `sale_price`, `size_sqft` over the last 12 complete months.
3. Same on `rentals` for median `annual_rent`, `annual_rent_psf`.
4. Compute yield = rent PSF ÷ sale PSF, **cohort-matched**.
5. `propertyindex_query` on `signals` ordered by `score` for the live signal feed,
   then **check the registrations behind every price signal** (the market-
   evidence rules in the 26 Oct lessons below) before a row goes in.
6. Rewrite `js/pix-data.js` and `js/pix-signals.js`, bump the AS_OF constants
   (and `PIX_BELOW_TREND_SINCE`, the window the below-trend trade counts use).
7. Verify, commit, push to `main` (Vercel auto-deploys).

Things the Sep 2026 refresh learned, so the next one does not relearn them:

- **Sales are windowed on `sale_date`; rentals on `registration_date`.**
  Using one for the other is rejected by the catalog.
- **Re-pull the whole 13-month series.** PropertyIndex restates history
  as late registrations land (Dec 2025 went from 223.2 to 219.2 between
  refreshes). Never append the new month to the old series.
- **Master-community boundaries move.** Expo City, Dubai Islands, MBR
  City and Meydan were once sub-scopes of other communities; they are
  now their own DLD communities. Confirm every `scope` label against the
  `projects` entity (`location_kind eq community`) and use the canonical
  `/dubai/<slug>` URLs it returns.
- **DIFC has no DLD coverage** (it runs its own register). It is left
  out of `pixAreas` on purpose so the card shows an `est` desk figure
  instead of a registry number that does not exist.
- **Jumeirah's apartment yield is not a yield.** Its apartment sales are
  brand-new ultra-prime stock and its apartment tenancies are old
  low-rise units, so the cohort-matched division yields ~1.6% and means
  nothing. The villa cohort is shown instead, with a note saying why.
- **The signal engine has more types than the four we started with.**
  `momentum` (3-month sales velocity), `psf_move` and `below_trend` now
  dominate the feed; `community_spotlight`, `daily_digest` and
  `pix_print` are summaries, not events, and are not shown. Each type
  has its own `value`/`baseline`/`magnitude` semantics — the header of
  `pix-signals.js` spells them out; read it before adding a type.
  Magnitudes arrive as fractions (0.3012) and are stored as percent.
- **Momentum flags parent projects and their buildings separately.**
  Keep the parent only, or the same registrations count twice.

Things the Oct 2026 refresh (September data) learned:

- **Filter rent PSF on `has_valid_rent_psf eq true`.** Without it the
  `annual_rent_psf` median counts rows with no valid size as zero —
  Jumeirah villas' 25th percentile came back 0 and the median dropped
  from 69.3 to 58.4 AED/sqft, which would have cut its yield by a sixth.
  Headline rent medians and rental counts come from the unfiltered query.
- **History moved again:** August residential 206.99 → 206.93, villas
  266.38 → 266.23. Re-pull, never append.
- **Momentum lists phases beside parents** (Trussardi Residences and
  Trussardi Residences Phase II) — keep one, as with buildings.
- **Tests compute rankings from the data file**; never pin a ranking or a
  yield literal in a test, or every refresh breaks it.
- **Desk calls that cite a signal must read it from the feed.** The
  September feed dropped The Fields' discount trade and JVC's record-PSF
  prints, and two Overview calls kept asserting them in words. The JVC and
  MBR calls now filter `pixSignals` by area and the MBR rank is computed;
  `tests/desk-view.test.mjs` checks the call names exactly what the feed
  holds. Re-read the calls after every signal refresh.
- **A mid-month refresh still restates the closed month** (6 Oct:
  September residential 205.98 → 205.95, Dubai South's apartment median
  price 759K → 755K, most rental counts down by one or two). Re-pull
  everything even when the index month has not changed.
- **The signal feed carries more than one detection per project.** For
  `psf_move` (a running measurement) keep the NEWEST row per entity_id
  and rank by that row's score — query the candidates' full history
  ordered by `detected_on`, because the newest row is often not the
  highest-scoring one (13 Oct: La Mer, JLT Cluster W and The Crescent all
  had newer rows that reversed the move the file was showing).
- **A discount trade's `baseline_value` is not always the median.** On a
  repeat detection it holds the *previous trade*, so the 6 Oct refresh
  dropped The Spirit's 1 Oct trade as "14% above baseline — not a
  discount" when its evidence put it 45.8% below its median, and The
  Grand printed a "median" of 1,611 against an evidence median of 2,583.
  The evidence's `project_median_psf` is not a resale median either — it
  covers every ready-property registration of the unit type, first sales
  and non-market rows included (The Spirit's studio "median" was 2,324;
  its studio resales median 1,192). **Superseded on 26 Oct: the baseline
  is re-derived from like-for-like resales** — see the 26 Oct lessons.
  Two trades in one project both count; one trade in two threads counts
  once (Dune Residency, 16 Oct).
- **Below-trend gaps include launch pricing.** The trailing 12-month
  average holds developer first sales, so a project moving from launch
  price to resale (Binghatti Royale: 93 of 141 sales were first sales)
  prints far below it without owners losing that much. Say "where resale
  is clearing", never "a 28% fall".
- **Momentum's parent rule is about ancestry, not node level.** Drop a
  node only when an ANCESTOR in its `location_path` (projects entity) is
  also flagged. Filtering to sub-communities dropped standalone tower
  projects (Azizi Milan 30, Regalia) that have no flagged parent.
  Siblings (Mudon Al Ranim 5 and 6) are not parent and child.

- **"The feed holds no X" is a claim about the whole feed; the file holds
  the top N.** Desk calls say "on our list" when they can only see the
  file. MAG Eye (MBR City) was a real discount trade just below the cut
  while the MBR call said the feed held none. `buildSignalContext()` now
  tells the model the block is an extract and forbids "the feed shows
  no …". Cite cohorts precisely too: an off-plan apartment trade is not
  evidence for a villa call (Orla by Omniyat, 13 Oct).
- **No market number in a prompt template, ever — including the rules
  section.** A hand-written "MBR City (6.5%), Meydan (6.3%) … villas 2.8%
  to 5.2%" survived two refreshes beside the computed YIELD RANKINGS,
  handing the model two conflicting yield sets. `tests/desk-view.test.mjs`
  now fails if `buildDeskContext()` carries a percentage that is not
  computable from the data files.
- **Run the adversarial verification before merging a refresh.** The
  13 Oct refresh was audited by a workflow that re-queried the registry
  independently per slice (index, areas, each signal family, exclusions,
  prose) and had two skeptics try to refute every finding. Every figure
  matched; every error was in a rule's application or in prose.
- **Prose in the data files ages too.** "First villa gain after three
  declines" became four once May was restated below April. Re-read the
  `buildDeskContext()` narrative against the re-pulled series.
- **The compare panel never differences across cohorts.** Jumeirah's
  headline is its villa cohort; against an area with a villa cohort it
  compares villa with villa (sales included), otherwise each cell is
  labelled with its cohort and no delta is drawn.

Things the 26 Oct refresh learned (September data, restated; signals 12–24 Oct).
It took three workflow rounds — an audit, a rebuild, a finalisation, each
re-querying the register and each checked by two skeptics — and the second
and third were needed because the first found that the signal engine's
largest numbers were mostly not market evidence:

- **The signal engine counts every registration, market or not.** The
  sales entity's `prior_sale_relation` says what a registration is:
  `prior_buyer_sold` a genuine resale; `prior_buyer_retained` a completion
  or title registration of the same purchase, or a co-owner buyout
  (`buyer_count` 2 → 1 at about half `prev_price`) — never a resale;
  `no_party_link` a related-party or nominee transfer; empty, the
  property's first served sale. Central Park Tower (JVC) produced a PSF
  move, a below-trend run and a discount trade from one batch of three
  title registrations; Mayfair Residency and The Hamilton printed "below
  trend" on co-owner buyouts; W Residences' AED 53.7M "top sale" was a
  related-party transfer at its own previous price. **Before a price
  signal goes in, find the registrations behind it** (sales by
  `location_id` + date + price) **and read their relation.**
- **A market print** is `prior_buyer_sold` or a first served sale, inside
  0.5×–2× of the project's market median PSF for the same property type
  and bedrooms over the 12 complete months (fewer than 3 reference prints:
  unverified). Off-plan first sales are the developer's price and exempt
  from the band. The band catches market-labelled nonsense: a studio
  resale at 9,617 AED/sqft (Chic Tower, +149.8%), a hotel-apartment 1-Bed
  at 11,713 (Aykon City Tower B), a 3-Bed villa "resale" at AED 450,000
  (Springs 9's baseline), a villa at 19.53 AED/sqft (Al Twar 4).
- **Per family:** top_sale — market registration only, and no engine
  baseline (its "prior top" is its own earlier detection in the window,
  often a different villa; the two rows it marked as falling were not
  price falls and are left out). record_psf — a record for ONE unit type
  in one building; the row carries `beds` and the copy says so, and the
  record print needs at least 3 same-type reference prints (Rokane G22,
  Al Khushkar, Massakin Al Furjan Block E and Norton Court 4 set records
  for unit types with 0–2). **psf_move is not published:** the engine's
  project PSF is a running blend of whatever registered last across unit
  types and sizes. Even with both ends required to be market prints (a
  rise from a buyout-depressed print is not a rise: Madinat Badr), every
  surviving candidate moved on unit mix — Onda by Kasco a studio after
  1-Bed prints, Farm Grove "+33.8%" on a 4-Bed villa that resold at its own
  previous price. Re-admit it only with a like-for-like test (same unit
  type, size within ±15%) and a test that pins it. below_trend — the
  prints that pulled it down must be market prints, and each row carries a
  `cause`: `launch` (the trailing average holds developer first sales) or
  `resale` (like-for-like resales cleared lower, with `trades` saying how
  many — four of five rested on one, and the copy says "a single trade");
  a gap that is only unit mix is not listed, and a node and its ancestor
  are never both listed (District 18 holds Binghatti Royale). **Every
  price family is residential only**: The Binary Tower (offices) printed
  32.9% below trend and is not a home.
  discount_trade — a `prior_buyer_sold` trade inside the band, against the
  median of the project's EARLIER resales of the same unit type and a size
  within ±15% (at least 10 of them, count stored as `resaleCount`), and at
  least 15% below it; most of the engine's 24 rows failed (The Spirit's
  "45.8%" sat 3.6% below its like-for-like resales; Binghatti Aurora's
  "32%" was two layouts mixed and shrank to 9.3%).
  yield_leader — the engine divides AVERAGE rent by AVERAGE price, so unit
  mix inflates it and office/shop buildings rank; each leader is
  recomputed like an area yield, median rent PSF (valid size) ÷ median
  market sale PSF, same property type, residential only, with
  `salesCount`/`rentalCount`, at least 5 market sales and 10 sized
  tenancies. Seven passed; a list shorter than eight is the rules talking,
  not a gap to fill.
- **`tests/desk-view.test.mjs` pins what the file can show of these rules**
  (no psf_move; top sales rising with no engine baseline; records name
  their unit; below-trend rows carry a cause and, for resales, a trade
  count; discounts rest on ≥10 like-for-like resales and are ≥15% deep;
  yields rest on ≥5 sales and ≥10 tenancies). The registry checks behind
  them can only be re-run against the register — run the three-round
  workflow again on the next refresh rather than trusting the engine.
- **Pin the snapshot to one detection run.** The engine re-detected on
  26 Oct while the refresh ran (streaks +1, values unchanged); the file is
  the 24 Oct run and says so. Never mix two runs' dates and streaks.
- **The index's `txCount` is the reading's sample, not the month.** It is
  `sales_count`, "registered sales supporting the observation": 1,177
  villa sales behind September's reading while the register holds 1,317.
  The prompt once called it "transactions per month emirate-wide"; it is
  labelled as the sample now, in the prompt and on the strip.
- **No typed number in the narrative, integers included.** "+12% YoY run
  through 2025" sat in the template for three refreshes because the test
  matched only `\d+\.\d%`. `pixSeries` now carries each month's YoY and
  the apartment and villa levels, the whole narrative is arithmetic over
  it, and the test matches integer percentages.
- **A row named for a sub-node must use the sub-node.** "Emaar Beachfront"
  carried all of Dubai Harbour's sales (817, including 403 off-plan
  launches in towers with no tenancies) against Emaar Beachfront's rents:
  4.2% instead of the node's 4.8% (location 1760). The other rows are
  master communities and say so by their names.

### The AI is only allowed numbers it was handed

The first August test brief was audited line by line against the evidence.
Every registry figure was right. Three things were not, and all three were
the prompt's fault, not the model's:

1. **The macro section was written from memory.** "Fed on hold, dollar
   funding sticky, oil range-bound" — no level, date or headline had been
   supplied, so the model narrated the world it remembered. Now
   `lib/market-evidence.js` fetches nine benchmarks (DXY, VIX, US 10Y and
   3M, S&P 500, Brent, WTI, gold, BTC) from Yahoo plus Finnhub general
   headlines, and the block is injected into **both** `api/brief.js` (fresh
   per run) and `api/desk/ask.js` (5-minute cache). A benchmark that fails
   is listed as *unavailable* with an instruction to say nothing about it;
   the brief's test response reports `macroEvidence: "9/9 benchmarks live"`
   so an outage is visible, not papered over.
2. **The prompts demanded invented history.** "Every thesis cites a
   historical analog: 'Last time X happened, Y moved Z%'" produced "fell
   another 12-18% before basing" and "repriced +30-40%" — numbers from
   nowhere, in an email to paying subscribers. That line is gone from
   `brief.js`, `desk/ask.js`, `intel.js` and `stocks/[action].js`. Analogs
   are allowed in words; a percentage, AED figure or date may only be
   attached if it appears in the evidence. `api/intel.js` was worse — it
   told the model to "use exact numbers: GDP growth %, inflation rate,
   debt-to-GDP" with no data feed at all, and to "cite actual DLD
   transaction volumes" with no DLD evidence injected. It now says plainly
   that no country feed exists, and carries the price-index blocks for the Dubai
   side.
3. **It ranked by eye.** It called Dubai South's 4.8% "the highest villa
   yield in our entire register"; JVC's 5.2% was two lines up. Ranking is a
   computation, so `buildDeskContext()` now computes and prints the
   apartment and villa yield rankings, and the prompts say to use them
   before writing "highest" or "lowest".

Two more lessons from the second and third test briefs:

- **Fetch shape is part of correctness.** The first macro block fired nine
  per-symbol Yahoo requests at once and got one back ("1/9 benchmarks
  live"). `api/markets.js` had already learned this: one batch quote
  request, then a throttled per-symbol fallback only for misses, one retry
  on a 429. `lib/market-evidence.js` now does the same, and the test
  response lists `macroMissing` with each failure's reason so the next
  outage is diagnosed from the response, not inferred.
- **Units travel with the number.** With the full block in hand the model
  wrote "Brent AED 109.61/bbl" (the prompt talks AED everywhere else) and
  "10Y +3.52% on the day" (a percentage of a percentage). Each level is now
  rendered as `USD 109.61 per barrel`, and yield moves in basis points.

The pattern to keep: **fetch the evidence first, hand the model only that,
and tell it a number that is not in the block does not exist.** When a
prompt says "quantify everything", the evidence must contain everything it
could quantify — otherwise "quantify" means "invent".

To audit a test brief: trigger `/api/brief?test=1`, read the email that
lands (Gmail is connected), and check every number against
`buildDeskContext()`, `buildSignalContext()` and the macro block.
`tests/brief.test.mjs` (`npm test`) covers the code path with stubbed
upstreams; only a real send covers the model.

### What is still a desk opinion (and must stay labeled)

`dubaiAreas` in `js/data.js` carries `sentiment`, `priceDirection`,
`demandStrength`, `investorOutlook`, `opportunityScore` and the prose
descriptions. These are **Felicity desk assessments, not registry data**.
They are fine to keep — an intelligence product is allowed a view — but they
must never be presented as measured evidence, and any numeric field the
register can source should be migrated to the Felicity Price Index files.

**A desk opinion may not contain a number the register does not hold.**
`js/prompts.js` once rendered the Overview's Active Calls with "JVC yield
7.2% vs prime 4.8%" (register: 6.1% and 3.4%), "DIFC rents up 18% YoY"
(no DIFC rents exist), and a Historical Playbook of "Prime +42% in 18
months"-style figures nobody could source. Now every number in a call is
read from `pixAreas` / `pixIndex` / `pixSignals` at load time and carries
a `reg` marker, the section subtitle says which parts are opinion, and
the playbook carries **directions only** — "prime fell hard; recovery
took years" — because no registered series exists for those years.
`tests/desk-view.test.mjs` asserts every number in a call appears in the
registry files and that the playbook holds no percentage at all.

`server.js` (the local dev host) used to carry its own copies of the
intel and stock-brief prompts, which drifted from `api/`. It now mounts
every `api/**/*.js` at its Vercel route and owns no prompt.

### Strait of Hormuz — what the page may claim

The Hormuz tab (`js/hormuz.js`, `lib/hormuz.js`, `/api/invest/hormuz`)
shows the **IMF PortWatch "Daily Chokepoints Transit Calls"** series for
`portid='chokepoint6'`, pulled from the public ArcGIS layer on
`services9.arcgis.com`. It is the only free, keyless, machine-readable
daily Hormuz series that exists; the research that established this is
in the session that built the page, and the alternatives (aisstream.io,
AISHub, MarineTraffic, Kpler, EIA, UKMTO, WTO, IEA) were each rejected
for coverage, licence, or not being a feed.

What the number is, and the rules that follow from it:

- **AIS-visible transit calls per UTC day.** A ship with its transponder
  off is invisible to it; during the 2026 crisis UKMTO's weekly reports
  put most Hormuz movements outside AIS. So every figure is a **floor**,
  and the page and the AI blocks say so. Never write "ships in the
  Strait".
- **Not today.** The daily series is published **weekly** with a lag of
  days, and recent rows are revised. The headline carries the date of
  the last row and its age; the subtitle says "published weekly,
  revised". No live dot, no ticking clock, no Refresh button (the
  endpoint is edge-cached for an hour and the feed changes weekly). The
  whole window is re-pulled every time — never append.
- **There is no honest live layer.** No free, licensed real-time count
  exists for a serverless function. The page states this in words. Do
  not add an aisstream/AIS-sample counter: the open-source trackers on
  that feed saw zero vessels in the Strait, its licence is unpublished,
  and datacenter connections are dropped.
- **Capacity is deadweight tonnage**, never barrels. Do not convert.
- **Means are ours.** 7-day and 30-day means, the year-earlier window
  and the 365-day high/low are Felicity arithmetic over the rows
  served, carry a `felicity calc` marker, and leave missing days
  missing. The `integrity` block in the payload reports rows received,
  parsed, dropped, duplicates, gaps and rows where total ≠ tankers +
  cargo — upstream mismatches are kept as served and counted, never
  corrected.
- **Attribution is required by the IMF terms:** "Source: International
  Monetary Fund, PortWatch, https://portwatch.imf.org/pages/chokepoint6"
  travels in the payload and is printed on the page.
- **The date field has changed format** (epoch ms → YYYY-MM-DD string);
  `parseDate` accepts both and prefers the integer year/month/day
  columns. A schema change (missing `n_total` etc.) fails loudly with the
  fields seen rather than rendering nonsense.
- **Stale path:** the browser keeps the last successful pull; if the
  fetch fails it is shown under a `STALE` banner with the failure time
  and the pull time. With nothing stored the page says unavailable.

The same block is injected into the brief and the desk prompts as
"STRAIT OF HORMUZ — IMF PortWatch daily transit calls"; when the fetch
fails the block says so and forbids any Hormuz figure. The brief's test
response reports `hormuzEvidence`.

**Persistence and the daily cron.** Every successful pull is stored in
Postgres (`hormuz_snapshots`, created on demand, last 30 kept). When
PortWatch fails, `/api/invest/hormuz` serves the stored pull with
`stale: true`, `staleAt` and `staleReason`, **uncached** — the first
version edge-cached its own failures for an hour, which the adversarial
review caught. `vercel.json` runs `/api/invest/hormuz?refresh=1` daily at
05:00 UTC so the stored copy trails the layer by at most a day.

**The live wire.** `/api/invest/hormuz-wire` is the part of the page that
is genuinely live: front-month Brent and WTI (Yahoo, same `quoteYahoo`
as the cockpit) and the newest online headlines mentioning "Strait of
Hormuz" (GDELT DOC 2.0, refreshed by GDELT every 15 minutes, served with a
10-minute edge cache, polled every 10 minutes while the page is visible
through the `startPolling` pair). It carries a LIVE badge with its fetch
time because it *is* live. It is labelled as oil and press, never as a
ship count. Do not let "live" leak from the wire onto the transit series.

Lessons from the review of the first version: the 7-day mean on the
chart must look back through the full series (not just the drawn range,
or the first week of every range is a 1-to-6-day mean); age is computed
at render time from the row date, never copied from a stored payload;
the year-earlier window is calendar-based (`oneYearBefore`, leap-safe)
and only compared when both windows have ≥20 days present; a lone data
day between gaps gets a dot; the unit is "transits", never "ships"; and
only a fixed reason category — never raw upstream text — reaches the AI
prompt.

`tests/hormuz.test.mjs` pins the parsing (both date formats, y/m/d
precedence), the integrity accounting, every summary number by hand, the
route's failure paths and the evidence text. The sandbox cannot reach
ArcGIS, so the first real check after any change to `lib/hormuz.js` is
to load the tab on the deployed site and read the integrity line.

### Global markets (the Investing Cockpit)

The same integrity rule applies outside Dubai. Every price and headline in
the Invest tab is fetched live, server-side, from a real provider — nothing
is simulated:

| Asset class | Live source | Route |
|---|---|---|
| US equities | Finnhub `/quote`, `/company-news` | `api/invest/[action].js` |
| Indices, FX, futures | Yahoo Finance chart API | same |
| Crypto | CoinGecko `/simple/price` | same |

`js/invest-data.js` defines the 145-instrument universe; each entry declares
its `source` so the server routes the quote correctly. The `drivers` field is
domain knowledge about what moves an instrument — never a price or forecast.

**Felicity Bot (`/api/invest/advise`)** fetches the live quote and real news
FIRST, then passes only that evidence to Claude. Its system prompt forbids
inventing any price, level or news event, and requires it to cite the supplied
figures. If the live price cannot be fetched, it returns an error instead of
analysing — never a guess. Output is framed as research with an explicit
"not personalised financial advice" line, and position size is expressed as a
percentage of a stated risk budget, never an absolute cash amount.

### No simulated movement, anywhere

An earlier build nudged macro values and ticker prices with `Math.random()`
on a timer so the dashboard "looked live" between real refreshes. That is
fabrication and has been removed. The rule generalises beyond Dubai:

- **A number either comes from a live feed or it is a labelled assessment.**
  Never interpolate, drift, or animate a value to imply movement.
- `js/macro.js` fetches USD Strength (DXY) and Market Volatility (VIX) live
  and marks them `live`. The other four cards are Felicity desk composites,
  are not measurable market prices, and carry a `desk` marker.
- If a live fetch fails, the previous real value stands and the marker shows
  it is stale. Nothing is invented to fill the gap.
- **Seeds are not values.** `js/data.js` once shipped twenty market prices
  (gold at $3,234 while the tape said $4,300) and twelve authored headlines
  with fake ages ("11m"); the topbar ticker scrolled them under a pulsing
  LIVE badge until the first fetch landed — and forever if it never did —
  and the hero banner rotated the fake headlines. Rendering the site
  against a stubbed, failing `/api/markets` is what exposed it. Now
  `markets` carries symbol metadata with `price: null`, `news` starts
  empty, `loadFromAPI()` no longer copies the static `/api/data` fixtures
  over them, the ticker and sidebar list only instruments with a fetched
  price (`live: true`), the topbar badge is driven by the fetch result
  (LIVE / `STALE · HH:MM` / NO FEED — the last two without a dot), and
  `tests/seed.test.mjs` fails the build if a seeded number returns.
- `Math.random()` in display code is a red flag. The only legitimate use in
  this repo is the cache-buster in `js/news-live.js`.
- **Randomness is not the only way to fabricate.** `animateTrackers()` in
  `js/map.js` drifted every flight and ship marker across the globe on a
  1.2s timer (`f.lat += cos(hdg) * 0.025`) over a hardcoded corridor set in
  `js/data.js`. It survived the `Math.random()` purge purely because it used
  arithmetic instead. Deterministic drift is the same lie. Removed.
- **Aircraft are live now; ships are not.** `lib/live-layers.js` pulls
  OpenSky Network ADS-B state vectors (`/api/data?layer=flights`, edge-
  cached 5 minutes, relayed every 20 — anonymous OpenSky allows 400 credits/day and a global
  pull costs 4; set `OPENSKY_CLIENT_ID`/`OPENSKY_CLIENT_SECRET` for a
  free account's 4,000) and GDELT GEO conflict-news locations for the last
  24 hours (`?layer=events`, 15 minutes). `js/live-layers.js` fills the
  `flights`/`events` arrays (both start empty — the old authored corridor
  set is retired) and the sidebar header says LIVE with the fetch time,
  STALE when a refresh failed and earlier positions stand, or NO FEED.
  Aircraft outside OpenSky's sensor coverage (oceans, parts of Africa and
  Asia) are not in the feed; the sidebar says so. **The "15 aircraft" the
  owner saw on the deployed map were not OpenSky at all**: `loadFromAPI()`
  still copied `data.flights` from `/api/data`, whose Neon `flights` table
  and fallback block carried the retired authored corridor set (EK201,
  AF1, an MQ-9), so fifteen fictional aircraft sat under the LIVE header
  until the real fetch replaced them — or forever when it failed. The copy
  is gone, `api/data.js` no longer reads or ships `markets`, `news`,
  `flights` or `dubaiSignals` at all, and `tests/seed.test.mjs` calls the
  handler without a database and asserts those keys are absent. The
  first real outage then read **"NO FEED — fetch failed"** and nothing
  else: that is Node's wording for a connection that never completed,
  with the reason (ENOTFOUND, ECONNRESET, connect timeout, certificate)
  hidden in `error.cause`. `lib/fetch-reason.js` now appends the cause to
  every `timedFetch` error in `lib/`, and **`GET /api/data?layer=diag`**
  tries OpenSky, GDELT GEO, GDELT DOC and a Yahoo control from the
  function itself and reports status or reason per target — run it first
  whenever the map says no feed. Its first run (2026-09-27, region iad1,
  Node runtime) settled it: `UND_ERR_CONNECT_TIMEOUT` on OpenSky and on
  **both** GDELT endpoints, Yahoo in 62 ms. Both hosts are IPv4-only, so
  it is not an IPv6 route: they drop Vercel's AWS egress. That also means
  the Hormuz wire's headlines (GDELT DOC) never worked from production.
  `api/data.js` was moved to the **Edge runtime** (`config.runtime =
  'edge'`, a Request in and a Response out; `server.js` adapts it) and
  the diag was re-run from bom1: **same result** — both hosts drop every
  Vercel network. So the feeds are fetched from where they are accepted:
  **`.github/workflows/live-layers.yml`** runs
  `scripts/live-layers-push.mjs` on a GitHub runner every 20 minutes; it
  probes the three upstreams (the run log is the diagnostic), fetches
  aircraft, event locations and Hormuz headlines through the same `lib/`
  code, and pushes each successful payload to `POST
  /api/data?layer=ingest&kind=…` with `LIVE_LAYERS_TOKEN` (a GitHub
  secret and a Vercel env var, same value). `lib/live-store.js` keeps one
  row per kind in Postgres. `/api/data?layer=flights|events` serves the
  relayed copy when it is under 45 minutes old, marked `servedFrom:
  'relay'` and dated by the runner's fetch time (the sidebar says
  "relayed"), edge-cached only for the minutes it has left in that window
  (`relayCacheHeader`, no stale-while-revalidate); older, it serves the
  copy flagged `stale: true`, uncached, so the page says STALE. The
  direct upstream fetch is tried only when nothing is stored — trying it
  in front of a stale copy made every map load wait out OpenSky's
  timeouts (up to 18 s) for a connection Vercel never gets. The Hormuz
  wire does the same for headlines (`headlinesFrom: 'relay'`). Nothing
  is invented between pushes. `tests/live-layers.test.mjs` covers the
  ingest gates (no token → 503, wrong → 401, bad kind → 400, failed
  fetch as payload → 400, no database → 503). A `return` of a promise
  inside a `try` bypasses its `catch` — the wrapper is `return await`ed;
  the test caught the 500 that would otherwise have shipped.
  **GitHub's scheduler is not a clock.** The `*/20` schedule fired only
  every 3–7 hours (runs 14–21, Sep 29 – Oct 1), so the relayed copy was
  older than the 45-minute window most of the day and the map said STALE.
  Each run now loops for 340 minutes (`LOOP_MINUTES`, a cycle every 20 —
  inside OpenSky's anonymous 400 credits/day at 4 per global pull) and
  then dispatches its own successor with `GITHUB_TOKEN` (workflow_dispatch
  is the one event that token may trigger); the two-hourly schedule is a
  watchdog for a broken chain. The successor starts only after a
  successful loop, so a run that fails fast cannot chain into a tight
  loop. The repo is public, so the minutes are free. Relayed Hormuz
  headlines older than six hours are not served.
  **What the relay's own probes established (run logs, 2026-09-27):**
  OpenSky answers a GitHub runner in under a second with a full global
  pull (11,000+ aircraft); Google News RSS answers in 0.7 s; GDELT's DOC
  API rate-limits the shared runner address (429, dropped connects) and
  the **GEO 2.0 API answers 404 everywhere — it is gone**. So the Strait
  headlines come from the Google News search feed (`fetchHormuzHeadlines`,
  GDELT DOC as the fallback, the page names whichever answered) and the
  event layer reads the **GDELT 2.0 Event export files** on
  `data.gdeltproject.org` (plain zipped TSVs every 15 minutes): the
  newest eight (2 hours), material-conflict CAMEO roots 18/19/20 with an
  action location, aggregated by place with mention counts and the
  most-mentioned source article. The zip is read with Web APIs only
  (`DecompressionStream`) so the same code runs on the Edge runtime. The
  payload carries `filesFetched`, `filesMissing`, `rowsMalformed` — a
  slot GDELT skipped is counted, not invented. Events are places the
  press is writing about, sized by article count — not verified incidents.
  Ships remain a **fixed reference set** with a `REFERENCE` badge, no live
  dot, no clock, no Refresh: there is no free, licensed AIS feed. The
  sidebar's RE Signals tab follows the same rule: it is a dated snapshot of
  `pix-signals.js`, so it carries a plain `DLD` badge with the detection
  date — no pulse, no Refresh.
- **TradingView's ticker tape does drop US feeds after all.** `TVC:DXY`
  and `NASDAQ:NDX` rendered a red "!" (user screenshots, Sep 2026), and
  `TVC:US10Y`/`TVC:VIX` are the same class of feed. The tape now uses the
  CFD mirrors TradingView's own demo uses (`FOREXCOM:SPXUSD`,
  `FOREXCOM:NSXUSD`, `CAPITALCOM:DXY`, `CAPITALCOM:VIX`, `CAPITALCOM:UK100`,
  `CAPITALCOM:J225`) and the exchange-listed T-note future `CBOT:ZN1!` for
  the 10-year. Treat any tape symbol showing "!" the same way — switch
  provider, do not remove the instrument. Oil on the tape is
  `TVC:UKOIL`/`TVC:USOIL` (TradingView's CFDs): the exchange contracts
  (`NYMEX:CL1!`, `NYMEX:BB1!`) render the red "!" in embeds, and when the
  owner compared the tape with Bloomberg during the contract mix-up below,
  the tape was right and our Yahoo quote was wrong. Oil was briefly taken
  off the tape on the wrong diagnosis; the owner asked for it back.
  **Then the futures price itself was wrong, and it was Yahoo's roll.**
  Bloomberg TV showed Brent 108.47 (+3.98%) while the card showed 100.69
  (−3.5%) with the same Friday close, 104.32. The diag (`yahoo-bz-*`
  probes, 2026-09-28) settled it: Yahoo's continuous `BZ=F` was already
  identical to the December contract (100.96) while November — the front
  month until its last trade on 30 Sep, and what Bloomberg and TradingView
  quote — stood at 108.49. Seven and a half dollars of backwardation, and
  the site was on the wrong side of it. WTI was fine only because its
  front month was not in expiry week. **Oil is now quoted as the
  exchange's front-month contract resolved from the calendar**
  (`lib/futures.js`: Brent last trades on the last business day of M−2,
  WTI three business days before the 25th of M−1; weekends only, holidays
  not modelled), asked for as `BZX26.NYM`-style symbols in all three
  Yahoo readers with the continuous symbol as the fallback, and every
  card prints the contract month. `tests/futures.test.mjs` pins the
  roll dates. Never quote a continuous futures symbol as "the price" —
  the vendor decides when it rolls, the exchange decides the front month.
- **The World Map's basemap and geometry are ours to serve.** CARTO's
  basemap tiles began printing "API KEY REQUIRED" across every tile, which
  blanked the map; the choropleth also depended on jsDelivr, unpkg and a
  dynamic CDN import, any of which failing left no countries at all. Now:
  Esri's keyless World Dark Gray Canvas (attribution control on — Esri
  requires it) with an automatic fall-through to OpenStreetMap tiles
  darkened by CSS after a burst of tile errors; Natural Earth 110m
  geometry, the country-name table, topojson-client and Leaflet 1.9.4 are
  vendored under `assets/geo/` and `js/vendor/` with their licences. Do
  not reintroduce a CDN for anything the map needs to draw at all.
- **Heatmap datasets: embeds get a shorter menu than tradingview.com, and
  anything outside it is drawn as the S&P 500 with no error.** Three
  deploys of guessed codes (and of real codes such as `CAC40` and `NI225`
  that only the site menu holds) all drew the S&P. The facts were read out
  of TradingView's own widget bundle by `GET /api/invest/tv-datasets`
  (`lib/tv-datasets.js`: embed page → webpack runtime chunk map → every
  lazy chunk → the `DataSets` enum, the code→index label table, both
  dataset menus, and the s3 loader script; the sandbox cannot reach any of
  it, the deployed function can). What it established, Sep 2026:
  `_getWidgetDatasetsMenuItems()` is the embed list (Germany, Spain,
  Italy, Switzerland, Nordics, Poland, Greece, Israel, Australia, Hang
  Seng Tech/CEI, Sensex, Indonesia, Pakistan, Gulf via ADX only, Egypt,
  Morocco, Nigeria, the Americas); **withheld from embeds**: UK, France,
  Euro Stoxx, Netherlands, Belgium, Japan, Hang Seng main, Nifty, Korea,
  Singapore, Taiwan, Thailand, Turkey, Saudi, DFM, China. The embed entry
  point also rewrites every Korean dataset and `UK100` to `SPX500`. The
  loader's `_validateSettings` only checks width/height, so a bad
  dataset is never reported. `TV_EMBED_DATASETS` in `js/tv-widgets.js`
  is that embed list verbatim; every chip in `HEATMAP_MARKETS` must be in
  it (`tests/heatmap.test.mjs`), `TV_EMBED_WITHHELD` is printed on the
  page so nobody hunts for a chip that cannot exist, and the widget's own
  menu stays enabled. Re-run the discovery endpoint before touching the
  table — TradingView changes the list.
- **The Nikkei 225 heatmap is drawn by us** (owner request, Oct 2026),
  because TradingView withholds Japan from embeds. `lib/nikkei.js` reads
  Nikkei Inc.'s own weight file
  (`indexes.nikkei.co.jp/en/nkave/archives/file/nikkei_stock_average_weight_en.csv`:
  code, name, Nikkei industry, sector, official weight, dated) and Yahoo's
  `v7/finance/spark` endpoint, 20 `CODE.T` symbols per request plus
  `^N225`. `/api/invest/nikkei-heatmap` lives in the `[action]` function;
  `js/nikkei-heatmap.js` + `js/treemap.js` (squarified) draw it as the
  `own: 'nikkei'` chip in the picker. Facts established before building
  (see the probe below): the component HTML page is a Cloudflare challenge
  (403) to datacenters, the CSV is not; Yahoo's v7 `quote` endpoint is 401
  without a crumb, `spark` and `chart` answer from Vercel; GitHub runners
  get 429 from every Yahoo endpoint. Tile size is the **official index
  weight** — the Nikkei is price-weighted, so it is not market cap, and the
  header says so. Rules the review fixed before ship: Yahoo's JSON `null`
  must never become 0 (`Number(null)` is 0 — a "Nikkei 225 0" or a 0.00%
  tile); a constituent whose last trade is from an earlier session is
  hatched and listed, never coloured as today; a failed weight refresh
  keeps the dated copy and says so; a 429 stops further batches instead
  of firing 48 calls; the whole pull has a 25 s budget; a complete pull is
  edge-cached 120 s, a partial one 30 s, a failure never; tiles are
  buttons so a phone or keyboard reaches each one's figures.
  **The weight file ends with Nikkei's copyright notice**: "a copyrightable
  work of Nikkei … prohibited to copy, reproduce, reprint, or circulate all
  or part of this material … without Nikkei's permission." The parser
  carries it as a notice and the map credits © Nikkei Inc. **Owner
  decision (16 Oct): keep the heatmap, hide the exact weights.** Exact
  weights never leave the server: each tile carries `size`, the weight
  rounded to 0.1 point (floor 0.05), the payload has no `weightPct` and no
  weight sum (only `weightsSumOk`), and no tile, sector label or footer
  prints a weight. `tests/nikkei.test.mjs` fails if an exact figure from
  the file reaches the JSON. Do not add exports, weight tables or weights
  in the AI prompt.
  **No CSS `:has()` for layout, and no percentage heights for the map.**
  The owner's browser rendered the map 0px tall: its container's height
  came from `:has()` rules his browser did not apply, and the map's
  `flex: 1 1 0` resolved against an indefinite height. The picker now sets
  `.tv-view--picker` / `.tv-view--own` classes and `.nkhm__map` carries an
  explicit `clamp()` height; `tests/heatmap.test.mjs` fails on any `:has(`
  in `css/`. Reproduce such reports by deleting `:has()` rules from the
  CSSOM in Playwright before blaming the data.
  First production pull (16 Oct): 225/225 quoted, weights sum 100.00%,
  the weight-implied move (+1.44%) within 0.05 pt of the index (+1.39%).
- **The other sixteen withheld markets are drawn by us too** (owner
  request, 17 Oct: "figure a way and add all these"): FTSE 100, CAC 40,
  Euro Stoxx 50, STOXX 600, AEX, BEL 20, BIST 100, Hang Seng, Shenzhen
  Component, Nifty 50, KOSPI, Taiwan 50, Straits Times, SET 50, Tadawul,
  DFM. `lib/index-heatmap.js` serves one market per request
  (`/api/invest/index-heatmap?market=<id>`, ids in `MARKETS`);
  `js/index-heatmap.js` describes it and `js/own-heatmap.js` draws it —
  the renderer the Nikkei map now shares. **`?diag=members` reads all
  sixteen constituent lists and index quotes without drawing — run it
  first when a map misbehaves.** Every source was fetched from Vercel
  before it was used (`/api/invest/heatmap-sources`, a fixed-list probe
  inside the function, 17 Oct, iad1):
  - **Quotes, size and sector: Yahoo's v7 quote behind the cookie+crumb
    handshake** (A3 cookie from `fc.yahoo.com`, crumb from
    `/v1/test/getcrumb`; it answers from Vercel, runners get 429). Fifty
    symbols a request with an explicit `fields=` list. **Tiles are sized
    by market cap in the index currency** (converted at Yahoo's spot FX),
    as TradingView sizes its own — never by index weight, which the
    providers license. `capOf` checks Yahoo's cap against price × shares:
    London quotes in pence with caps in pounds; a share class carrying the
    whole company's value (Samsung's preferred line, Hong Kong H-shares,
    VW's preference shares) is sized by its own price × shares; NSE lines
    carry no cap, so the BSE line's is used; Allianz, Publicis, KBC, Halma
    and a few others have no cap or share count in the batch at all (with
    or without `fields`) nor in quoteSummary, so those few are sized by
    price × the ordinary share count of their latest reported balance
    sheet (Yahoo's fundamentals series, dated, ignored if older than
    eighteen months). Still nothing → listed "not drawn", never a guessed
    size. A quote with no currency takes its reporting currency only when
    that is the index's own, and the page names it.
  - **Who is in the index — the most official list Vercel can reach**:
    NSE's Nifty CSV (dated by `Last-Modified`); CNI's SZSE Component
    sample list (500, dated); KAP's BIST lists (the React Server Component
    chunks of `kap.org.tr/en/Endeksler`, read across chunks); State
    Street's daily SPDR STI holdings xlsx (`lib/xlsx.js`, no dependency);
    Invesco's STOXX Europe 600 and EURO STOXX 50 index files (ISINs,
    dated — the EURO STOXX 50 one replaced Wikipedia's table, which gave
    Volkswagen's ordinary line where the index holds the preference
    shares), each ISIN matched once through Yahoo search to its home venue
    by ISIN country and kept in Postgres (`lib/kv-store.js`, merged on
    write, an entry withdrawn when its listing stops quoting); MoneyDJ's
    **all-holdings** page (`Basic0007B` — `Basic0007` is the top ten only)
    of the Tracker Fund of Hong Kong (2800) and the Yuanta Taiwan 50 ETF
    (0050); a dated Wikipedia revision (revisions API, permanent `oldid`
    link, CC BY-SA) for FTSE 100, CAC 40, AEX and BEL 20; Yahoo's undated
    SET50 component list. KOSPI, Tadawul and DFM are drawn as **Yahoo's
    exchange listing** (company shares only — REIT and fund units left out
    on all three; KOSPI common lines, codes ending in 0; Tadawul main
    market, no Nomu 9xxx codes; DFM keeps the Gulf cross-listings that
    trade there) and the page says so: it is the market, not the index
    provider's file. Its list date reads "exchange listing read <time>",
    never "live" — it is memoised for twelve hours.
  - **Say what each list is.** The chip subtitle, the header credit and
    the picker hint are built per market from its source kind (provider
    file, fund holdings, Wikipedia revision, Yahoo list, exchange
    listing). The first version told every map it came from "the index's
    dated constituent list" — false for ten of sixteen (review, 17 Oct).
  - **A share class is not a company.** Where a tile is sized by its own
    line's price × shares (Hong Kong H-shares, preference lines, or Yahoo
    giving no cap), the card says "listed-line value", not "market cap".
  - **Taiwan 50's level is TWSE's official close** (OpenAPI
    `indicesReport/TAI50I`, ROC dates — `1151016` is 2026-10-16); Yahoo
    carries no FTSE TWSE Taiwan 50 symbol. The toolbar dates it as a close
    and marks its move `calc` (close against the previous close — our
    arithmetic); the report holds only the current month, so on its first
    trading day there is no prior close and the toolbar says so.
  - **Dead ends, so nobody retries them**: Yahoo's `components` module is
    short for most indices (CAC 36/40, AEX 20/25, BEL 4/20, HSI 81,
    Nifty 49) — only SET 50 uses it; Wikipedia's Hang Seng table was three
    short of its own infobox and its STOXX 600 table holds 467 of 600; KRX's
    data portal answers "LOGOUT" (login required); set.or.th is behind
    Incapsula and saudiexchange.sa behind Akamai (403); Euronext's
    composition endpoint returns encrypted JSON; iShares' holdings links
    are built by script; hsi.com.hk's old constituents endpoint is gone;
    stoxx.com serves an incomplete TLS chain Node rejects; State Street's
    2800.HK file is from 2022. DFM's API needs the subscription key its
    page ships to browsers — a credential for its own front end, not used.
    TradingView's scanner is not used either: it would republish what
    TradingView withholds.
  - **No weight from any upstream reaches a payload** (Invesco, CNI, State
    Street, MoneyDJ and the Wikipedia AEX/BEL tables all carry them);
    `tests/index-heatmap.test.mjs` fails if one does. The same holds for
    the `heatmap-sources` diagnostic: it reports shape, counts and dates,
    never holdings rows (its first version echoed the funds' weight
    columns).
  - **Caching follows what another pull could fix.** A complete map, or
    one whose only gaps last all day (a suspended member, a share Yahoo
    gives no size, an ISIN it cannot place), is kept 120 s on the instance
    and at the edge; a map with a retryable gap (an upstream error, an
    unquoted member, no index level) 30–45 s. A memo-served map is
    edge-cached only for the time its memo has left, and the page computes
    "Pulled … ago" from `fetchedAt`. A failed pull is never memoised; a
    refusing list source with nothing stored is asked again only after two
    minutes; reported share counts are kept a day per symbol; a Yahoo 429
    on any call — the crumb handshake included — pauses every market and
    the ISIN searches for a minute, during which a map at most ten minutes
    old is served as partial and uncached.
  - **`/api/invest/heatmap-sources` (the raw-source probe) is off** unless
    `HEATMAP_PROBE=1` is set in Vercel: it makes a dozen third-party
    fetches and its own Yahoo handshake per call, and a public loop of it
    could spend the handshake budget the heatmaps share. Turn it on to vet
    a new upstream; `?diag=members` covers the sources in use.
  - Lessons from building it: a greedy character-class regex over the
    2.7 MB iShares page hung the whole function — scan multi-megabyte
    pages with literal `indexOf`, and time the body read, not just the
    headers. The commit status turns green on the **Preview** deployment
    before Production switches over: wait on
    `deployments?sha=<full sha>&environment=Production` and its statuses
    before probing the live site.
- **TradingView's loader writes its size inline onto your container.** It
  sets the configured `width`/`height` (`"100%"`) as an inline style on the
  `.tradingview-widget-container` the script sits in (read from
  `embed-widget-crypto-coins-heatmap.js` via the probe, 16 Oct). On the
  view panel's body that replaced our fixed height with "100% of a parent
  with none", so the crypto heatmap and the calendar collapsed to the
  iframe's 150px default — and on phones the stock heatmaps did too.
  `mountWidget` now mounts heatmap/panel widgets into an inner `.tv-fill`
  container that absorbs the inline style, clears sizes left from a
  previous mount, and the phone picker gives its container an explicit
  height, never just a `min-height`. Reproduce sizing bugs by serving a
  stand-in loader with the same sizing logic through `page.route`.
- **New upstream? Probe it from a runner and from Vercel before building.**
  `.github/workflows/probe.yml` (manual only) fetches URLs from a GitHub
  runner and prints status, type and the head of each body; pointing it at
  `https://felicity-world-map.vercel.app/api/data?layer=diag` shows what
  Vercel itself gets, since the diag runs inside the function. The sandbox
  can reach neither. Read the logs with the GitHub MCP `get_job_logs`
  (`gh api` log downloads redirect to blob storage the proxy blocks).
- **Broadcasts embed by channel**, via YouTube's own
  `/embed/live_stream?channel=<id>` resolver, with the broadcaster's live
  page and the YouTube channel linked under every frame. The old
  three-proxy video-id discovery is gone (slow, flaky, one proxy dead). Sky
  News's channel id was wrong and never resolved; Bloomberg's handle was
  stale; CNBC and TRT World were added.

### Owner analytics (`/analytics.html`)

First-party and private by construction: `js/analytics.js` sends a
beacon to `POST /api/data?layer=hit` on load, on each tab switch, on a tap
on a WhatsApp, phone or email link (which of the three, never a message),
and on leaving (visible seconds). `lib/analytics.js` stores tab, referrer
**host**, Vercel edge geo (country/region/city), coarse device/browser/OS,
and random first-party visitor and session ids in Postgres
(`analytics_events`, created on demand, 400 days kept). It never stores
the IP address, the raw user agent or the full referrer URL; bots,
crawlers, link previews and headless browsers are dropped; Do-Not-Track
and Global Privacy Control are honoured in the page; the beacon always
answers 204 so a tracker fault is invisible to visitors. The dashboard
reads `GET /api/data?layer=stats&range=24h|7d|30d|90d` with
`Authorization: Bearer $ANALYTICS_KEY` — no key configured is a 503,
wrong key a 401, no database a 503 with the reason, never an empty page.
Opening the dashboard sets `fi_owner` in that browser so the owner's own
visits are not counted. Every visitor-supplied value is escaped on the
dashboard. `tests/analytics.test.mjs` pins all of it. It lives in
`api/data.js` because Hobby caps functions at twelve.

`GET /api/data?layer=felicity-visits` (`&now=1` for the live count alone)
gives the counts, in Dubai days, with the taps on WhatsApp, phone and email
links, to the owner's own private site and to nobody else (visitors there are
the people with a page view that day, not with any event): `lib/felicity.js` checks the token Vercel signs for that
one project. Counts only; read-only; `tests/felicity.test.mjs` pins it.

### Phones and the installed app

On phones (≤767px, `css/app-mobile.css`, loaded last) the main nav is a
bottom tab bar — Overview · World Map · Invest · Dubai Intel · More — and
`js/app-shell.js` builds the More sheet (Signals, Broadcasts, Hormuz,
Install). The status strip is hidden, floating buttons sit above the tab
bar (and over the map, not its list, on the map tab, via
`body[data-tab]`), the map tab splits 55% map / 45% list, and nothing
renders under 11px. Desktop is untouched. The site is an installable app:
`manifest.webmanifest` (PNG icons 192/512 + maskable, shortcuts that
deep-link with `?tab=`), iPhone meta tags and a 180px touch icon, and
`sw.js` — **network-first for the app shell only; it never intercepts
`/api/`, third-party origins or the analytics page**, so an offline app
opens and says NO FEED rather than showing an old price. `sw.js` is
served no-cache so updates reach installed copies. `tests/app.test.mjs`
pins the manifest, icon sizes and those service-worker rules. App-store
listing is a wrapper on top of this (Play: Trusted Web Activity; App
Store: Capacitor), not a rewrite.

### Polling stops when nobody is looking

Markets (60s), news (3min) and the macro cards (60s) once polled forever,
including in a background tab — roughly 200 upstream calls an hour from a
tab nobody is watching, spending the free-tier quotas that serve real
visitors. `startPolling`/`stopPolling` in `js/app.js` are driven by
`visibilitychange`: hidden stops every loop, visible restarts them with an
immediate fetch so returning shows fresh data rather than a stale value and
a wait. `startPolling` calls `stopPolling` first, so a timer can never be
orphaned. Any new recurring fetch belongs in that pair, not in a bare
`setInterval`.

### Felicity Bot is reachable everywhere

`js/felicity-bot.js` mounts a floating launcher beside the WhatsApp button on
every tab, opening a conversation against `/api/desk/ask` — the same desk brain
as the Overview panel, which now sits directly under the hero.

The endpoint accepts a `history` array so the thread has memory. That history
comes from the client, so it is **untrusted**: roles are whitelisted to
user/assistant, content is coerced to a string and truncated, the turn count is
capped, and the sequence is repaired to alternate and end on the new question.
Never pass client turns to the Messages API unchecked.

The transcript lives in `sessionStorage` only and is never persisted server-side.

### The S&P 500 tab is gone — its data lives in the cockpit

It duplicated the cockpit's price, chart, news and AI analysis. What was
genuinely unique — Finnhub fundamentals, earnings against consensus, the
analyst range, and the printable brief — moved to `js/equity-fundamentals.js`
and renders inside the Invest detail pane for US-listed equities. Finnhub's
free tier does not cover Europe/Korea/Japan listings, so the section is not
offered there rather than being shown empty.

`css/sp500.css` is gone too — 84 of its 89 selectors were dead once the tab
went. The five live ones (the chart frame) moved into `css/invest.css` as
`.invest-chart*`. `js/sp500-data.js` stays: it supplies the S&P constituents
to the instrument universe.

### Forms must never claim success they did not achieve

`/api/subscribe` used to return `{success:true}` unconditionally — no API key,
a rejected send, an unresolvable audience, all produced "Subscribed! Check your
inbox" and no email. `/api/leads` did the same, promising a callback for a lead
that reached nobody. That is the same sin as printing a market number we never
fetched.

Both endpoints now check every Resend response and report what actually
happened. A subscription that stores but whose welcome email bounces returns
`success:true, welcomeSent:false` and says so. A lead whose owner notification
fails returns `success:false` and points the visitor at WhatsApp. The
front-end honours both — no more "silently continue, show success regardless".

**The subscriber list does not live in Resend.** It lives in Postgres
(`subscribers` table, created on demand by `lib/subscribers.js`) and is
mirrored into the Resend Audience when the key allows it. Either store alone
is enough. A Resend key created with **"Sending access"** cannot call the
Audiences or Broadcasts API at all — that is what silently lost every signup
— so `DATABASE_URL` is the reliable store, and `/api/brief` sends one message
per subscriber (permitted by a send-only key) whenever the list comes from
Postgres, falling back to a Resend broadcast only when the audience resolves.

Individual sends carry a **signed unsubscribe link** (`unsubUrl`, HMAC-keyed)
handled by `GET /api/subscribe?unsubscribe=…&t=…`. A broadcast uses Resend's
own placeholder. Every message must carry one of the two — never neither.

`lib/` exists because anything under `api/` becomes a serverless function and
Hobby allows twelve. Shared server code goes in `lib/`, never `api/`.

**`GET /api/subscribe?diagnose=1`** answers "why is the newsletter not
working?" — it checks the keys, asks Resend which domains are verified,
resolves the audience and counts the stored subscribers. It never echoes a
secret. Run it first whenever email misbehaves.

The diagnostic must **measure**, never assume. It once checked that
`FROM_EMAIL` was set and reported "the newsletter is ready" while every send
was being rejected 403 for an unverified domain — the same sin as printing an
unfetched market number. A send-only key cannot read `/domains`, so in that
case it reports the sender as **unknown** and offers `&probe=1`, which sends
one real message to the owner and reports what Resend actually said.

The usual answer is `FROM_EMAIL`: without it, mail goes out from Resend's
`onboarding@resend.dev`, which **only delivers to the Resend account owner**.
Everyone else silently gets nothing.

### Rendering untrusted data

`js/safe.js` is the only correct escaper. Use it everywhere external data
reaches markup — news headlines and URLs from Finnhub or RSS, and anything
from `/api/data`.

- `escapeHtml()` escapes `& < > " '`. The old textContent→innerHTML trick
  left **quotes unescaped**, which is safe in a text node and unsafe inside
  `href="…"`. Never reintroduce it.
- `safeUrl()` must wrap every URL placed in an `href`, and `isSafeUrl()`
  every URL handed to `window.open()`. Both reject anything that is not
  http/https, so a `javascript:` link cannot execute.

### TradingView embeds — what they can and cannot show

TradingView's **advanced-chart and market-quotes embeds silently drop the
US index, commodity and Treasury-yield feeds** — `SP:SPX`, `DJ:DJI`,
`TVC:GOLD`, `TVC:USOIL`, `TVC:US02Y`, `TVC:US10Y` and friends. The iframe
renders, the symbol is dropped, and there is no error: an empty chart, or a
group header with nothing under it. This cost three separate bug reports
before the pattern was clear.

**The restriction is on the US market data, not on the `TVC:` prefix.** The
same widget renders `TVC:JP10Y`, `TVC:CN10Y`, `TVC:KR10Y`, `TVC:IN10Y`,
`TVC:SG10Y`, `TVC:ID10Y` and `TVC:AU10Y` perfectly — that was observed
directly: the Bond Desk's Japan group streamed while its US group sat
empty, in the same widget, in the same screenshot. Do not "fix" the Asian
rows by removing them; they work.

What this means in practice:

- **Embeds fine:** exchange-listed equities (`NASDAQ:TLT`, bare US
  tickers), COINBASE crypto pairs, FX pairs, and non-US sovereign yields.
- **Must be drawn by us:** US indices, US commodities, US Treasury yields.
  `usesOwnChart()` in `js/invest.js` is the gate, fed by the `candles`
  action on `api/invest/[action].js` (real Yahoo daily closes). The Bond
  Desk's US strip does the same through its own quote cards.
- The **ticker-tape** widget is unaffected and does show US TVC symbols.

Before adding any symbol to an advanced-chart or market-quotes embed, check
it against this list — and if it is a US index, commodity or yield, route it
through `usesOwnChart()` instead.

### Backtesting — the honesty rules

`/api/invest/backtest` is a historical simulation, and a simulation is
trivially easy to make lie. Three rules hold it straight:

1. **No lookahead.** A signal computed on the close of bar *i* is executed
   at the **open of bar i+1**. Never let a fill use the same bar's close, or
   any high/low the rule could not have known at decision time.
2. **Always report buy-and-hold on the same axis.** A strategy returning
   40% where holding returned 60% *lost*. `edgeVsBuyHoldPct` is the number
   that matters and it is never omitted, never buried, and never hidden when
   it is negative.
3. **Costs are charged.** Fees on entry and exit, default 0.1% per side.
   A zero-cost backtest is a marketing asset, not a result.

A rule that never triggers reports **0 trades** — it does not get its
parameters quietly loosened until it produces something. Every response
carries a `method` string stating it is a simulation, not a prediction,
and the UI states plainly that slippage, liquidity, taxes and the
discipline to actually follow the rule are not modelled.

The screener (`/api/invest/scan`) computes RSI, volume-versus-20-day,
moving averages and 52-week position from real Yahoo daily OHLCV at scan
time. Instruments whose history could not be fetched are returned in
`failed` and shown — never silently dropped, which would make a partial
scan look complete.

---

## Project

Vanilla HTML/CSS/JS SPA (no build step), ES modules, deployed on Vercel from
`main`. Live: https://felicity-world-map.vercel.app

- **Always merge finished work to `main`.** Standing instruction from the
  owner. Feature branches are a staging step, never the destination — work
  that stops on a branch is not deployed, because Vercel builds from `main`.
  Verify, merge, push `main`.
- **Vercel Hobby caps serverless functions at 12.** Currently 11 in `api/`.
  Consolidate with `[action].js` dynamic routes rather than adding files.
- Claude model: `claude-opus-4-8` for desk-grade output.
- Env vars are documented in `README.md` — `FROM_EMAIL` must be a
  domain-verified Resend sender or email only reaches the account owner.

## Verification before every push

```bash
for f in api/*.js api/*/*.js lib/*.js; do node --check "$f"; done
for f in js/*.js; do node --input-type=module --check < "$f"; done
node -e "Promise.all([import('./api/desk/ask.js'),import('./api/brief.js')])"
npm test
```

The import line matters: the API endpoints import `js/pix-data.js` and
`js/pix-signals.js`, so a break in a browser module breaks the serverless
functions too. `npm test` runs `tests/*.test.mjs` — the brief, desk and
intel endpoints against stubbed upstreams (including a Yahoo outage and
a 429), and the Overview desk view against the registry files. The tests
live in the repo, not a scratchpad, so they survive the session. No
external dependencies are needed to run them.

## Prompt system (how Muhannad briefs you)
Expect tasks in this formula. If a line is missing and you would have to guess, ask ONE question with options instead of guessing — guessing burns usage on rebuilds.
```
TASK: [one sentence, what to build/change]
PAGE/FILE: [exact page or "find it"]
LOOK: [reference link or description, colors, style]
MUST HAVE: [bullet list, max 5]
MUST NOT: [what to avoid]
DONE WHEN: [how we know it works, e.g. "button works on mobile, no layout break"]
CONSTRAINTS: [don't touch X, keep Y as is]
```
Example:
```
TASK: Add a distress deals section to the homepage
PAGE/FILE: app/page.tsx
LOOK: dark, clean, like offplandistress.com cards
MUST HAVE: 3 deal cards, price vs original price, DM DEAL button
MUST NOT: no emojis, no stock photos, don't change the header
DONE WHEN: section shows on mobile 390px, cards stack, button links to Instagram
CONSTRAINTS: reuse existing card component
```

## Usage-saving rules
1. Big task: plan first, don't code until Muhannad approves the plan. A plan costs almost nothing; a wrong build costs 10x.
2. One task per session. Finish, commit, start fresh.
3. Point at exact files; do not re-read or describe the whole site unless needed.
4. A screenshot + one sentence is a valid bug report — work from it, don't ask for essays.
5. Never "improve" things Muhannad didn't ask about. Respect MUST NOT / don't-touch lines exactly.
6. Batch small fixes from one numbered list in one pass.
7. Golden rule: if you would have to guess, the prompt is missing a line — ask for that line, save the rebuild.

## Review-agent step (before reporting done)
Review your own work like a separate QA agent:
1. Does it match every MUST HAVE? 2. Mobile 390px + fullscreen check. 3. Anything broken nearby?
4. List problems found and fix them before reporting done.
