# Activity Forecast

Search any city or town and see which of the next seven days suit **skiing**, **surfing**,
**outdoor sightseeing** and **indoor sightseeing** — with the reasoning behind every score.

Built with Node.js, TypeScript, GraphQL Yoga, React, Vite and Vitest. Data from
[Open-Meteo](https://open-meteo.com/) (geocoding, forecast and marine APIs). No API key, no database,
no configuration required.

> **Scores are heuristic decision-support estimates, not safety advice.** They compare days against
> each other using transparent rules. They do not know about snow base, open lifts, avalanche risk,
> rip currents, local hazards or beach orientation. Always check official forecasts and warnings
> before heading out.

---

## What was built

- **Location search** against Open-Meteo geocoding, returning up to **five matches** so the user
  resolves ambiguity themselves ("Springfield" has no defensible single answer). Handles empty input,
  unknown places, multiple matches, network errors and loading states.
- **A GraphQL API** exposing `searchLocations` and `activityForecast`, with runtime-validated
  upstream responses, request timeouts and typed error mapping.
- **Four independent scoring models** as pure functions — explicit weights, thresholds, normalised
  sub-scores, a 0–100 result, a human-readable explanation and per-factor point contributions.
- **Honest unavailability**: inland locations get `available: false` and `score: null` for surfing,
  never a misleading zero.
- **A two-pane React UI** under a branded top bar — search and context on the left, the seven-day
  ranking on the right. Each pane scrolls independently and the window itself never scrolls, so the
  search box stays put while you read down the list. Includes a best-day summary, a comparison grid,
  expandable per-score breakdowns and a per-result assumptions panel.
- **76 tests**, concentrated on the scoring model, plus integration tests that drive the real
  GraphQL server over HTTP with mocked Open-Meteo clients.

## Screenshots

_Screenshots were not generated — this environment has no browser available for automated capture.
Run `npm run dev` and open <http://localhost:5173> to see the interface._

| View                      | Placeholder                                    |
| ------------------------- | ---------------------------------------------- |
| Search + best-day summary | `docs/screenshot-summary.png` _(not captured)_ |
| Seven-day comparison grid | `docs/screenshot-grid.png` _(not captured)_    |
| Expanded score breakdown  | `docs/screenshot-details.png` _(not captured)_ |

## Architecture

```text
/
├── apps/
│   ├── api/                       GraphQL API (port 4000)
│   │   └── src/
│   │       ├── clients/           Open-Meteo geocoding / forecast / marine, Zod-validated
│   │       ├── scoring/           PURE scoring functions — no HTTP, no GraphQL, no clock
│   │       ├── graphql/           schema + resolvers (error mapping lives here)
│   │       ├── services/          forecastService: API responses -> DayMetrics -> scores
│   │       ├── config/            scoringConfig.ts (every weight + threshold), env.ts
│   │       └── server.ts          composition root
│   └── web/                       React + Vite SPA (port 5173)
│       └── src/
│           ├── api/               graphql-request client + a small useRequest hook
│           ├── assets/            vendored Collinson Group logo (not hot-linked from a CDN)
│           ├── components/        search, picker, summary, grid, states, assumptions
│           └── lib/               formatting helpers
├── packages/
│   └── shared/                    activity types, score-label thresholds, WMO codes, DTOs
├── README.md
└── WORKLOG.md                     the actual working record — decisions, dead ends, cuts
```

The central design rule: **scoring logic never touches infrastructure.** Every scorer has the
signature `(metrics: DayMetrics, context: ScoringContext) => ActivityScore`, where `DayMetrics` is a
plain object of nullable numbers. That is what makes the model testable without a network and
reviewable without reading a client.

Data flow: `geocoding → user picks a location → forecast + marine fetched concurrently (Promise.all)
→ mapped to DayMetrics → scored → GraphQL response`.

`packages/shared` holds the score-label boundaries, so the API and the UI cannot disagree about where
"Good" starts.

## Install and run

Requires **Node.js ≥ 20.11** (uses `AbortSignal.timeout` and native `fetch`).

```bash
npm install     # also builds packages/shared via its prepare script
npm run dev     # API on :4000, web on :5173
```

Open <http://localhost:5173>.

> **Note for npm ≥ 11:** npm blocks dependency install scripts by default, which prevents `esbuild`
> from installing its platform binary. If `npm install` warns about `allow-scripts`, run
> `npm approve-scripts esbuild` once and re-run `npm install`. The approvals are already recorded in
> the root `package.json`, so this should not be needed on a fresh clone.

| Command              | Does                                              |
| -------------------- | ------------------------------------------------- |
| `npm run dev`        | Starts API and web together (via `concurrently`)  |
| `npm test`           | Runs the full Vitest suite once                   |
| `npm run test:watch` | Vitest in watch mode                              |
| `npm run build`      | Builds shared, API (`tsc`) and web (`vite build`) |
| `npm start`          | Runs the built API from `dist/`                   |
| `npm run typecheck`  | `tsc --noEmit` across all three workspaces        |
| `npm run lint`       | ESLint across the repo                            |
| `npm run format`     | Prettier write                                    |

### Ports and endpoints

| Service           | URL                                            |
| ----------------- | ---------------------------------------------- |
| GraphQL API       | <http://localhost:4000/graphql>                |
| GraphiQL explorer | <http://localhost:4000/graphql> (in a browser) |
| Health check      | <http://localhost:4000/health>                 |
| Web app           | <http://localhost:5173>                        |

The Vite dev server proxies `/graphql` to the API, so the browser stays on one origin and the client
uses a relative URL in every environment.

## Environment variables

**None are required.** Open-Meteo's free tier needs no API key. See [.env.example](.env.example) for
the optional overrides: `API_PORT`, `OPEN_METEO_TIMEOUT_MS`, and the three Open-Meteo base URLs.

## Example GraphQL query

```graphql
query Forecast($location: LocationInput!) {
  activityForecast(location: $location) {
    generatedAt
    assumptions
    bestDays {
      activity
      date
      score
      label
      available
    }
    days {
      date
      weatherSummary {
        weatherDescription
        maximumTemperatureC
        waveHeightM
        wavePeriodSeconds
      }
      activities {
        activity
        score
        label
        available
        explanation
        factors {
          name
          value
          contribution
          explanation
        }
      }
    }
  }
}
```

```json
{
  "location": {
    "name": "Ericeira",
    "latitude": 38.96275,
    "longitude": -9.41563,
    "country": "Portugal",
    "admin1": "Lisbon District",
    "timezone": "Europe/Lisbon",
    "elevation": 45
  }
}
```

Find a location first with:

```graphql
{
  searchLocations(query: "Ericeira") {
    id
    name
    admin1
    country
    latitude
    longitude
    elevation
    timezone
  }
}
```

## Scoring overview

Every threshold and weight lives in one file:
[`apps/api/src/config/scoringConfig.ts`](apps/api/src/config/scoringConfig.ts). Most factors are
normalised with a **trapezoid** ("good within a band") rather than a linear ramp, because almost
nothing here is monotonic — a linear ramp quietly encodes "more is always better".

| Activity                | Weights                                              | Notes                                                                                                                                                  |
| ----------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Skiing**              | snowfall 40 · temperature 30 · low rain 15 · wind 15 | Snowfall is a **trailing 3-day total** (we request `past_days=3`, so it includes real observed snow). Gusts, not mean wind. Severe-weather multiplier. |
| **Surfing**             | wave height 40 · period 30 · wind 20 · comfort 10    | Intermediate recreational surfer. Height band 1.2–2.2 m; both too-small and too-big score zero.                                                        |
| **Outdoor sightseeing** | dryness 35 · temperature 30 · wind 20 · sunshine 15  | Dryness blends rainfall _amount_ and _duration_. Sunshine is a bonus, not a requirement.                                                               |
| **Indoor sightseeing**  | base 62 + 38 × push − 10 × glorious                  | Independent model, **not** `100 − outdoor`.                                                                                                            |

**Two gates that a weighted average cannot express.** Some factors are preconditions rather than
contributors, and both of these were found by testing against real data rather than by design:

- **Surfing, too flat** — at 0.15 m the model returned 60 ("Fair") because a clean 11 s period and
  light wind earned 60 non-height points. Glassy conditions are irrelevant with nothing to ride, so
  below 0.4 m the score is capped at 20.
- **Skiing, no snow** — real Chamonix data for August scored 30 ("Poor") purely for being dry and
  calm. Those _are_ good skiing conditions, for a mountain that has snow on it. With no recent
  snowfall and temperatures above 5 °C, the score is capped at 15.

Surfing also has a **hard safety cap** (score ≤ 25) for waves over 3.5 m, gusts over 60 km/h, or
thunderstorms — so a dangerous day can never read as merely "Fair".

**Indoor sightseeing** deserves its own note, since the brief specifically warns against inverting
the outdoor score:

```text
indoor = clamp( 62 + 38 × push − 10 × glorious )
```

`push` (0–1) weighs four drivers _into_ buildings — precipitation 35 %, snow/storm 20 %, thermal
discomfort 25 %, wind 20 %. Thermal discomfort is symmetric: 38 °C drives you into an air-conditioned
gallery as hard as −10 °C does. `glorious` is a small opportunity-cost term built from its own
inputs. The two models share inputs but not outputs, so they overlap sensibly — a mild, dry, overcast
day scores ~90 outdoor and ~57 indoor, because both are genuinely good options. Severe weather is a
_penalty_ for the other three activities and a _positive_ here; that asymmetry is the whole reason
for modelling it separately.

### Labels

| Score  | Label       |
| ------ | ----------- |
| 85–100 | Excellent   |
| 70–84  | Good        |
| 50–69  | Fair        |
| 30–49  | Poor        |
| 0–29   | Very poor   |
| `null` | Unavailable |

Defined once in [`packages/shared/src/labels.ts`](packages/shared/src/labels.ts) and used by both
the API and the UI.

## Tests

```bash
npm test
```

76 tests, no network access. Coverage is concentrated where the risk is:

- **Scoring (44)** — excellent skiing, warm/rainy skiing, the no-snow gate, good surf, dangerous
  surf, flat surf, missing marine data, pleasant and rainy outdoor conditions, storm-driven indoor
  scores, symmetry of thermal discomfort, 0–100 clamping across a 384-combination sweep, and label
  boundaries at both ends of every band.
- **GraphQL integration (14)** — the real schema and resolvers behind a real Yoga HTTP handler, with
  fake Open-Meteo clients: inland all-nulls behaviour, marine outage degrading only surfing, the
  `past_days` trailing-snowfall window, hourly→daily aggregation, best-day selection, error mapping,
  and that internal error text never leaks to clients.
- **Formatting (4)** — guards a timezone off-by-one that would be invisible when developing in UTC.
- **Client endpoint (3)** — guards a shipped bug: `graphql-request` v7 calls `new URL()` internally
  and throws on a relative path, so the endpoint must always be absolute.
- **Layout structure (11)** — server-renders the real `App` and asserts the top-bar and two-pane
  markup shape the CSS depends on, that the logo is a bundled asset rather than a CDN URL, plus the
  search label, live region and single `h1`.

Tests assert on _behaviour and ordering_ wherever possible (a rainy day must score lower than a dry
one) rather than on exact magic numbers, so re-tuning the config does not invalidate the suite.

## Assumptions and limitations

The API returns a per-result `assumptions` array — the UI shows exactly those, so limitations are
always specific to the location you searched.

1. **Skiing is a valley-level weather estimate, not a ski report.** Snow base depth, resort
   elevation, lift status, piste grooming, avalanche risk and historical accumulation are all
   unavailable. Chamonix town is 1060 m; the Aiguille du Midi is 3842 m. These are different places
   with different weather, and we only have the first one.
2. **Surfing is sampled at city coordinates**, snapped to the nearest ocean grid cell. It is a coarse
   regional proxy, not a forecast for any specific break — "Lisbon" is not Carcavelos or Guincho.
3. **Wind direction is deliberately not scored.** Offshore vs onshore is the biggest quality factor
   in real surf forecasting and is entirely relative to beach orientation, which we do not know.
   Scoring it would be fabrication dressed as precision. We score wind _speed_ and say so.
4. **Skiing and surfing assume an intermediate recreational participant.** "Excellent" here may still
   be unsuitable for a beginner.
5. **Days are local to the location**, midnight to midnight, covering today plus the next six.
6. **Missing data is never converted to zero.** Zero means "conditions are bad"; `null` means "we
   cannot answer". Surfing inland returns `available: false`.
7. Off-season results are shown rather than suppressed — July in Chamonix scoring 15 for skiing is a
   correct and informative answer, not a bug.

## Trade-offs and scope cuts

- **No caching or persistence.** Explicitly not required; Open-Meteo is called per request.
- **No nearest-coastline search for surfing.** It would be a genuine improvement, but it is an
  unbounded search against a rate-limited third party and would silently score Madrid on Valencia's
  waves. Documented rather than guessed at.
- **No elevation-adjusted skiing.** Extrapolating a lapse rate up to a _guessed_ resort altitude
  would make the numbers look more plausible while being less honest.
- **`graphql-request` + a ~50-line `useRequest` hook instead of Apollo Client.** Two queries do not
  justify a normalised cache, and an explicit four-state machine is easier to review.
- **Only structural tests for the React UI**, not interaction tests. `App.test.tsx` server-renders
  the component and asserts markup shape; nothing exercises clicking through a search. Adding React
  Testing Library is the first thing I would do next.
- **No screenshots** — no browser available in this environment for automated capture.
- **Plain CSS, no UI framework.** ~600 lines covers the whole surface.

## What I would improve with more time

1. **Component tests** for the loading / empty / error / unavailable states and keyboard navigation.
2. **A nearest-surf-spot resolver** that walks outward from the city to the nearest marine grid cell
   and _discloses the distance and bearing_ ("waves sampled 22 km west").
3. **Confidence indicators.** Day 7 of a forecast is much less certain than day 1, and the UI
   currently presents them identically.
4. **Persisted/typed GraphQL operations** via GraphQL Code Generator, replacing the hand-written
   response types with generated ones.
5. **User-adjustable skill level** — a beginner/intermediate/expert toggle would change the surfing
   wave-height band and the skiing temperature tolerance, and the config is already shaped for it.
6. **A short cache** (5–10 minutes, keyed on rounded coordinates) to be a better Open-Meteo citizen.
7. **Structured logging and a rate limiter** before this went anywhere near production.

---

Weather data by [Open-Meteo.com](https://open-meteo.com/), used under CC BY 4.0.
