# WORKLOG

Chronological, lightly edited. Written as I went, not cleaned up afterwards.

---

## 1. Repository inspection

Directory `c:\Users\Administrator\Documents\home task` is **completely empty**. No git repo either
(`git` isn't even on PATH on this Windows Server box). So: greenfield, and I'll use the workspace
layout given in the brief verbatim since there's no existing convention to defer to.

Node v26.5.0, npm 11.17.0.

Consequence of no git: I can't commit incrementally. I'll still write a `.gitignore` so the repo is
ready to `git init`, and I'll keep the app runnable after each phase instead of relying on commits as
checkpoints.

## 2. Initial interpretation

Four activities, seven days, one city. The interesting engineering is _not_ the API plumbing — it's:

- deciding what "suitable" means per activity, transparently,
- being honest when the data can't answer the question (surfing inland, skiing without a snow base),
- making the ranking legible to a human rather than emitting bare numbers.

So I'm treating **explainability as a first-class feature**, not a nice-to-have. Every score carries
its factors, their weights, and their point contributions, and the UI exposes them.

The other thing I want to avoid is the classic take-home failure mode of a scoring "model" that is
really just vibes in a trench coat. Mitigation: all scoring lives in pure functions over a plain
`DayMetrics` struct, with named constants in one config module, and the tests assert on _behaviour_
(warm + rainy must beat cold + snowy for indoors, etc.) rather than on magic numbers.

## 3. API research — I probed the live endpoints before designing anything

I didn't want to design a scoring model around fields that don't exist or don't behave as documented,
so I hit all three endpoints with curl-equivalents first. Three findings changed the design:

**Finding 1 — the Marine API does not error for inland locations.** I called it with Chamonix's
coordinates (45.92, 6.87 — 1060 m up in the Alps, about as inland as it gets):

```
GET marine-api.open-meteo.com/v1/marine?latitude=45.92&longitude=6.87&daily=wave_height_max,...
→ HTTP 200
  "wave_height_max": [null, null, null, null, null, null, null]
```

It returns 200 OK with a full-length array of `null`s. So "is there marine data here?" is a
**null-check on the values**, not a try/catch on the request. If I'd assumed an error path I'd have
shipped a bug where inland cities silently got surfing scores. Coastal control (Biarritz, 43.48,
-1.56) returns real values: `wave_height_max: [0.64, 0.64, 0.52, ...]`, `wave_period_max: [6.35, ...]`.

**Finding 2 — the granularity split.** `sunshine_duration` (seconds) and `daylight_duration` are
daily; `visibility` (m), `cloud_cover` (%) and `relative_humidity_2m` are **hourly only**. So I need
an hourly→daily aggregation step. Decision: aggregate over the **local 09:00–18:00 window** rather
than the full 24 h, because a midnight fog bank is irrelevant to whether you can sightsee at 2pm.
Sunshine goes in as a _fraction_ of `daylight_duration`, which self-normalises across latitude and
season — 5 h of sun is a great December day in Oslo and a mediocre June day.

**Finding 3 — `past_days` exists.** This matters a lot for skiing (see §6).

Units confirmed from `daily_units`: temps °C, `precipitation_sum`/`rain_sum` mm, `snowfall_sum` **cm**,
`sunshine_duration` **seconds**, wind km/h (with `wind_speed_unit=kmh`), `visibility` **metres**.
I pass explicit unit params rather than trusting defaults.

## 4. Open questions, and what I assumed instead of asking

Per the brief I did not block on any of these — question, assumption, kept moving.

| #   | Question                                                  | Assumption I shipped                                                                                                                                                                                                                                        |
| --- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q1  | Ambiguous place names — auto-pick or let the user choose? | **Let the user choose.** Up to 5 matches. If exactly 1 comes back I select it automatically, because a disambiguation UI with one option is just an extra click.                                                                                            |
| Q2  | Whose skiing/surfing? Beginner, intermediate, expert?     | **Intermediate recreational** for both, stated in the UI's assumptions panel. This is the single most load-bearing assumption in the model — "good surf" for a longboarding beginner and for a shortboarding expert are nearly disjoint sets of conditions. |
| Q3  | Does "next seven days" include today?                     | **Yes**, today + 6. Matches what a user means by "this week" and what Open-Meteo's `forecast_days=7` returns natively.                                                                                                                                      |
| Q4  | Which timezone are "days" in?                             | The **location's** local timezone (`timezone=auto`), not the server's or the browser's. A day boundary in Tokyo is a Tokyo midnight.                                                                                                                        |
| Q5  | Southern-hemisphere / off-season skiing — suppress it?    | **No, score it anyway.** July in Chamonix legitimately scores near-zero for skiing, and that's a _correct and informative_ answer, not a bug. Suppressing it would hide the model's reasoning.                                                              |
| Q6  | Surfing: which beach? The user typed a city, not a break. | See §7 — this is the big one.                                                                                                                                                                                                                               |
| Q7  | Rank days within an activity, or activities within a day? | **Both.** Per-day rows for browsing, plus a "best day per activity" summary strip at the top, which is what actually answers "when should I go?".                                                                                                           |
| Q8  | Is "indoor sightseeing" a weather question at all?        | Interpreted per the brief as _relative attractiveness of going indoors_ — see §8.                                                                                                                                                                           |

## 5. Architecture decisions

- **npm workspaces**, three packages, exactly as the brief laid out. No monorepo tooling (nx/turbo)
  — three packages don't need a build graph.
- **`packages/shared` holds the domain contract**: activity types, score-label thresholds, WMO
  weather-code descriptions, and the DTO shapes. Both sides import it, so the label boundaries
  (85 = Excellent, …) are defined exactly once and the frontend can't drift from the backend.
- **Scoring is pure and infra-free.** Every scorer has the signature
  `(metrics: DayMetrics, config) => ActivityScore`. No fetch, no clock, no GraphQL types. That's what
  makes the test suite cheap and what makes the model reviewable in isolation.
- **Clients are injected interfaces**, so `forecastService` is tested against fakes with zero network.
- **GraphQL Yoga** over Apollo Server: lighter, one dependency, and I don't need Apollo's federation
  or plugin ecosystem here.
- **Frontend uses `graphql-request` + a small `useQuery` hook I wrote** rather than Apollo Client.
  There's no normalised cache to justify Apollo's weight for two queries; a ~40-line hook makes the
  loading/error/empty state machine explicit and readable, which is a thing this brief actually grades.
- **Zod validates every external response at the boundary.** Open-Meteo is a third party that can
  return nulls in arrays and change shape; I want that failure to surface as a clean error at the
  client edge with a useful message, not as `undefined` deep in a scorer.
- `Promise.all` for forecast + marine, since they're independent.
- 10 s `AbortSignal.timeout` on every outbound call.

## 6. Scoring — skiing

Weights per the brief's direction: **snowfall 40 / temperature 30 / low rain 15 / wind 15**, then a
multiplicative severe-weather penalty.

The design problem: `snowfall_sum` for a single forecast day tells you what falls _that day_, which is
a bad proxy for whether there's anything to ski on. A bluebird day after a metre of snow is superb and
would score zero on same-day snowfall alone.

**This is where finding 3 paid off.** I request `past_days=3` and score each day on a **trailing
3-day snowfall window** (day−2 … day). For 1 August that means real observed snowfall from 29–31 July,
not a guess. It's still not a snow base, but it's a materially better signal than same-day-only, and
it costs nothing — same request, one extra query param.

Temperature uses a trapezoid on daily max: rises from 0 at −25 °C to full credit across −8…−1 °C, then
falls to 0 by +6 °C. Slightly below freezing scores best (snow retention without brutal cold); deep
cold is penalised for being miserable, not for the snow's sake. Rain ramps 0 mm → 10 mm. Wind uses
**gusts**, not mean speed, because gusts are what shuts lifts.

**What I refuse to imply:** snow base depth, resort elevation (the city is in the valley — Chamonix
town is 1060 m, the Aiguille du Midi is 3842 m), lift status, piste grooming, avalanche risk, and
historical accumulation are all unavailable. The score is labelled a _valley-level weather suitability
estimate_ everywhere it appears, including the GraphQL `explanation` field, so it can't be stripped by
the UI.

## 7. Scoring — surfing, and the location-modelling problem

The user types "Lisbon". Lisbon is a city; surfing happens at Carcavelos or Guincho, 15–30 km away and
facing a different direction. I have no break database, so I cannot resolve this properly.

**Assumption, stated plainly in the UI:** marine conditions are sampled at the _city_ coordinates,
which the Marine API snaps to its nearest ocean grid cell. This is a coarse regional proxy for
"surf conditions near this city", not a forecast for any particular break.

**What I deliberately do not model: wind direction.** Offshore wind is the single biggest quality
factor in real surf forecasting, and it's entirely relative to which way the beach faces — which I
don't know. Scoring wind _direction_ without beach orientation would be fabrication dressed as
precision. So I score wind **speed** only (light = clean, strong = blown out) and say so.

Weights: **wave height 40 / period 30 / wind 20 / weather comfort 10**.

Height is a trapezoid, not a ramp — this is the "bigger is not better" requirement. Full credit
1.0–2.0 m; below 0.4 m scores zero (flat, not worth paddling out); above 3.5 m scores zero
(intermediate surfer, out of their depth). Period likewise favours 8–15 s groundswell over 4 s
wind-slop.

There's also a hard **safety cap**: if waves exceed 3.5 m, gusts exceed 60 km/h, or there's a
thunderstorm code, the score is capped at 25 and the explanation leads with the hazard. Without the
cap, a big-wave day could still crawl to "Fair" on period and comfort points, which would be an
irresponsible number to show someone.

**Unavailability** is a first-class result. If every day's wave data is null, all seven days return
`available: false`, `score: null`, and an explanation naming the reason (inland / no marine grid
coverage). Missing data never becomes a zero — a zero means "flat ocean", which is a different and
false claim.

## 8. Scoring — outdoor and indoor sightseeing

**Outdoor: dry 35 / temperature comfort 30 / wind 20 / sunshine 15.**

Dryness blends `precipitation_sum` (60 %) with `precipitation_hours` (40 %) — 6 mm in one afternoon
burst is a very different day out from 6 mm drizzling continuously, and the hours field is what
separates them. Comfort runs on _apparent_ temperature (max), not raw, since wind chill and humidity
are exactly what you feel walking around.

The sunshine factor is deliberately soft, per the brief's "don't treat sun as universally required":
it's a ramp that reaches full credit at only a **35 % sunshine fraction**, and — because I offset the
ramp's origin below zero — a completely overcast day still retains ~36 % of that factor rather than
zeroing it. Net effect: a dry, mild, fully overcast day still lands around 90. That's correct. That's
a good day to walk around a city.

**Indoor: explicitly not `100 − outdoor`.** I built it as a base-plus-push model:

```
indoor = clamp( 62  +  38 × push  −  10 × glorious )
```

- **62 base** — museums and galleries are a reasonable plan on any day; the floor should never be
  near zero.
- **push** (0–1) is a weighted sum of four _drivers into buildings_: precipitation 35 %,
  snow/storm 20 %, thermal discomfort 25 %, wind 20 %. Note thermal discomfort is symmetric — 38 °C
  drives you indoors just as hard as −10 °C does.
- **glorious** is a small opportunity-cost term, the product of comfort × dryness × sunshine fraction.
  Capped at 10 points.

The two models therefore share _inputs_ but not _outputs_, and they overlap sensibly: a mild dry
overcast day scores ~90 outdoor and ~57 indoor — both genuinely fine, which is the honest answer. A
storm scores ~15 outdoor and ~97 indoor. A perfect summer day still leaves indoor at ~52 ("Fair"),
not "Very poor", because the Uffizi is still the Uffizi.

The severe-weather multiplier applies to skiing, surfing and outdoor — but **not** to indoor, where
severe weather is a _positive_. That asymmetry is the point of modelling them separately.

## 9. AI-assisted decisions worth flagging

Working with Claude on this, the judgement calls I made against the path of least resistance:

1. **Probing the live APIs before designing.** The default move is to write clients from the docs and
   discover the inland-null behaviour later. Ten minutes of curl found the single most important
   behaviour in the brief.
2. **Rejecting the wind-direction factor** even though the marine API offers `wave_direction_dominant`
   and it would have looked more sophisticated. Unusable without beach orientation. Fetched and
   displayed as raw information, excluded from scoring.
3. **`past_days=3`** — not in the brief, one query param, materially better skiing signal.
4. **Trapezoids over linear ramps** as the default normaliser. Almost every factor here is
   "good within a band", not monotonic, and linear ramps quietly encode "more is always better".
5. **Making unavailability structural** (`available: false` + null score) rather than a UI concern.

## 10. Considered and rejected

- **Apollo Client** — normalised cache buys nothing for two queries; the hand-rolled hook is more
  legible and the state machine is the graded artifact.
- **Elevation-adjusted skiing** (lapse-rate extrapolation from city elevation up to a guessed resort
  altitude). Tempting — ~6.5 °C/km would make Chamonix's numbers look much more plausible. Rejected:
  I'd be inventing a resort elevation I don't have. Honest low score beats a fabricated good one.
- **Nearest-coastline search** for surfing (walk outward until the marine grid returns data). Real
  improvement, but it's an unbounded search against a rate-limited third party, and it would silently
  score Madrid on Valencia's waves. Noted as a next step with an explicit distance disclosure.
- **A UI component framework.** Plain CSS with custom properties is ~200 lines here and ships nothing
  unused.
- **Caching / persistence.** Explicitly not required; Open-Meteo per request is fine at this scale.
- **Wave-direction and swell-vs-wind-wave decomposition** — see §7.

## 11. Problems encountered

Roughly in the order they bit me.

**1. npm ≥ 11 blocks install scripts.** `npm install` completed but quietly skipped `esbuild`'s
postinstall, so Vitest and Vite had no platform binary. Fixed with `npm approve-scripts esbuild`;
npm recorded the approvals in the root `package.json` so a fresh clone is fine. Worth a README note
because a reviewer on npm 11 will hit it and the failure mode is confusing.

**2. Two copies of Vite.** Vitest pulled Vite 5 to the root while `apps/web` wanted Vite 6, so
`@vitejs/plugin-react` and `defineConfig` resolved against _different_ Vite installs and `tsc`
produced a 30-line structural mismatch on the plugins array. Fixed by pinning `vite@^6` at the root
so a single copy hoists.

**3. Dual-realm `graphql` under Vitest.** My first integration test called `graphql()` directly and
got _"Cannot use GraphQLSchema from another module or realm"_ — Vitest handed graphql-yoga one copy
of `graphql` and the test file another, and graphql's dev-mode `instanceof` guard rejected the
schema. Two fixes, and I did both:

- `resolve.dedupe: ['graphql']` + inlining in `vitest.config.ts`;
- **rewrote the test to drive `yoga.fetch()`** instead of calling `graphql()` myself.

The second is the better fix on its own merits. The tests now go through a real HTTP request/response
cycle, which means error masking, status handling and JSON serialisation are all exercised the way
production runs them — I was previously testing the schema, not the server.

**4. `override` on `Error.cause`.** Trivial: strict TS with `noImplicitOverride` rejected a parameter
property shadowing `Error.cause`. Added `override`.

**5. Two scoring bugs found by running against reality, not by reasoning.** These are the ones I care
about, because both are the _same underlying modelling error_ and neither showed up in design:

- A failing test caught surfing scoring **60 ("Fair") at 0.15 m wave height** — a clean 11 s period
  and light wind earned 60 points that had nothing to do with whether there was a wave.
- Then, querying the live API for **Chamonix in August**, skiing scored **30 ("Poor")** with zero snow
  at 24 °C, having collected all 30 of its points from "no rain" and "manageable wind". Which are
  perfectly good skiing conditions — for a mountain that has snow on it.

The lesson generalises: **a weighted average cannot express a precondition.** Wave height gates
surfing and snow gates skiing; when the gating factor is absent, the other factors are not merely
outweighed, they are _irrelevant_. Both now have explicit caps (surfing ≤ 20 below 0.4 m, skiing ≤ 15
with no recent snow above 5 °C), which is the same structural device I had already used for the
surfing _safety_ cap at the top end. I'd built the mechanism and then failed to notice it was needed
at the other end of the range, and in a second activity.

Post-fix sanity check against live data — Ericeira, Portugal, in August: surfing 86–92, outdoor
87–100, skiing 15, indoor 53–62. That reads correctly for a Portuguese surf town in summer, and the
indoor/outdoor pair overlapping rather than summing to 100 is exactly the behaviour I wanted.

**6. Calibration nudge.** Biarritz at 0.64 m / 6.35 s initially scored 70 ("Good"). That is small
summer mush, not a good day. Tightened the wave-height band's lower shoulder (full credit now starts
at 1.2 m rather than 1.0 m), which moves that day to "Fair" without disturbing the cases the tests pin.

**7. A runtime bug that reached the browser — my verification had a hole in it.**

Reported after I'd declared the work done: every search failed with _"Failed to construct 'URL':
Invalid URL"_. Cause: I constructed the client as `new GraphQLClient('/graphql')`, and
graphql-request v7 calls `new URL(params.url)` internally
(`build/legacy/helpers/runRequest.js:132`). `new URL()` with no base throws on a bare path, so the
relative URL that works fine with `fetch` is invalid here.

The interesting part is **why every check I ran went green**. My end-to-end smoke test called the
proxy with raw `fetch`, which happily accepts relative paths. So I verified the API, the proxy, the
scoring and the schema — the whole stack _except_ the one module the browser actually executes. Type
checking couldn't catch it either, since `'/graphql'` is a perfectly good `string`. I had confused
"I tested the system end-to-end" with "I tested the code the user runs", and the gap between those
two was exactly one module wide.

Fix: `resolveGraphqlEndpoint(origin)` resolves the path against `window.location.origin`, preserving
the original same-origin intent while producing an absolute URL. The client is now built lazily so
the module can be imported without `window`.

Re-verified two ways, deliberately not repeating the mistake:

- a unit test asserting the endpoint is always absolute and parseable by bare `new URL()`;
- a script that imports the **real `client.ts`** with only `window` stubbed and runs the user's exact
  query through the real proxy to the real API. `searchLocations("Tallinn")` → 5 matches, full
  forecast returned. (Tallinn is on the Baltic, so surfing is available and scores 48 — small,
  short-period chop, which is the right answer.)

Lesson worth keeping: an end-to-end test that bypasses the client layer is not end-to-end. When a
transport library is involved, exercise the module the product actually imports.

**8. Layout change — single scrolling column → two fixed panes.** Requested after review: search on
the left, the ranking on the right, and the window should never scroll when content overflows.

Straightforward, with one non-obvious trap. The forecast grid previously switched to its four-column
comparison table at a `@media (min-width: 900px)` viewport breakpoint. Once the table lives in a pane
that is ~380px narrower than the viewport, a viewport media query asks the wrong question — at a
1000px window the pane is only ~600px wide, but the media query would still have flipped it to five
columns and crushed it. Replaced with a **container query** (`@container results (min-width: 720px)`)
on the results pane, which asks the only question that matters: is there room _here_. Same fix
applied to the best-day strip and the loading skeleton, so the skeleton no longer shows five columns
while the real table underneath it is stacked.

Other details worth noting: the full `html → body → #root → .layout` height chain is required (miss
any link and the panes collapse to content height and the window scrolls again); below 900px the
split collapses to one normally-scrolling column, because two fixed panes on a phone leave neither
usable; and the column header is sticky within the pane so it survives scrolling a long list.

I also added `App.test.tsx`, which server-renders the real component and asserts the markup shape the
CSS depends on. The layout silently breaks if `.sidebar` and `.content` are renamed or reordered, and
nothing else in the build would have caught that.

**A note on my own verification in this round.** My first two attempts to check the CSS reported
false failures — once because Vite serves CSS as a JS module in dev with escaped newlines, and once
because the production minifier strips the space in `@media (max-width: 899px)`. Both times the code
was correct and my regex was wrong. Not harmful here, but it is the same class of mistake as §11.7:
verifying a _representation_ of the artifact rather than the artifact itself. The DOM test and the
live end-to-end run against the real client are the checks that actually earned confidence.

**9. Branded top bar.** Requested: the Collinson Group logo alongside the "Activity Forecast" title
in a top bar, on a non-white background.

Two decisions worth recording:

- **Vendored the SVG instead of hot-linking the Contentful CDN URL.** It now lives in
  `apps/web/src/assets/` and is imported through Vite, so it is content-hashed, cached, and the app
  keeps working with no third-party host reachable. A build-time asset is also one fewer thing that
  can change under us.
- **The bar keeps a fixed dark palette in _both_ colour schemes.** The supplied asset is the "on
  dark" variant with `fill="white"` baked into the SVG paths. If the bar followed the theme tokens it
  would go pale in light mode and the logo would vanish. So `--topbar-bg`/`--topbar-fg` are declared
  once in `:root` and deliberately _not_ overridden in the `prefers-color-scheme: dark` block — with
  a test asserting exactly that, since it is the kind of thing a later "tidy up the theme tokens"
  pass would break. White on `#14182b` measures 17.6:1, comfortably past WCAG AA.

The accent rule under the bar is a magenta→pink gradient using `#990062` and `#d92661`, both sampled
from the logo's own artwork rather than invented.

Structural note: adding the bar meant the shell became `.app-shell` (a column flex owning `100dvh`)
with `.layout` as `flex: 1; min-height: 0`. That `min-height: 0` is load-bearing — a flex child will
not shrink below its content height by default, so without it the grid grows past the viewport and
the window starts scrolling again, undoing §11.8.

## 12. Scope cuts

Taken deliberately, not run out of time on:

- **No interaction tests for the React UI.** There are structural tests (`App.test.tsx` renders the
  component and asserts markup shape) but nothing clicks through a search. Testing effort went where
  the complexity is — 44 scoring tests and 14 GraphQL integration tests. First gap I'd close.
- **No screenshots.** No browser available in this environment for automated capture; README has a
  placeholder section as the brief allows.
- **No nearest-coastline search**, no elevation-adjusted skiing, no wind-direction modelling — all
  rejected on honesty grounds (§10) rather than time.
- **No caching, no rate limiting, no structured logging.** Out of scope for a half-day exercise;
  listed in the README's "with more time".
- **No codegen for GraphQL types.** The shared DTO package gives compile-time safety on both sides
  already; codegen would be the right call once the schema grows.
- **Sea-surface temperature is fetched and displayed but only lightly scored** (it feeds the surfing
  comfort factor's explanation text, not its value). Wetsuit modelling would need a wetsuit
  assumption I did not want to invent.

## 13. Final state

- 72 tests passing; `npm run typecheck`, `npm run lint` and `npm run build` all clean across three
  workspaces.
- Verified end-to-end against the live Open-Meteo API through the Vite dev proxy: ambiguous search
  ("Springfield" → 5 matches), unknown place (0 results, no error), inland location (surfing
  correctly unavailable), coastal location (surfing scored), and factor contributions summing back
  to the displayed score for all four activities.

## 14. Possible next steps

1. Component tests for loading / empty / error / unavailable states and keyboard navigation.
2. Nearest-surf-spot resolution that **discloses distance and bearing** rather than hiding it.
3. Forecast-confidence indicators — day 7 is far less certain than day 1 and the UI currently
   presents them identically.
4. A beginner/intermediate/expert toggle. The config is already shaped for it: it would swap the
   surfing wave-height band and the skiing temperature tolerance.
5. Short-lived cache keyed on rounded coordinates, to be a better Open-Meteo citizen.
6. Codegen'd operation types once the schema stops moving.
