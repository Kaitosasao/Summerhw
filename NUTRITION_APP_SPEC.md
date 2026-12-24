# Nutrition App: Build Specification

Version 1.0. Written to be handed to an AI coding model or a developer. It describes what to build, the numbers it must use, and how to check it is done. Read the whole document before writing code. Where something is ambiguous, pick the simplest option that meets the acceptance tests and record the choice in `DECISIONS.md`.

---

## 0. Instructions for the building AI

Build a **personal nutrition and bulk-tracking web app** that runs as a Progressive Web App (PWA) on the user's iPhone home screen. It is for one user. It must work offline for logging, and it must never require a server the developer runs.

Hard constraints:

1. **No developer server.** No backend that the developer must host. The only network calls allowed are: (a) the photo-analysis AI API, called from the user's own browser or a serverless function using the user's own key, and (b) the USDA FoodData Central lookup. Both are optional when offline.
2. **Local-first data.** All data lives in the browser's IndexedDB (via Dexie). Provide an export and import as a JSON file so the user can back up or move data.
3. **Privacy by default.** No analytics SDKs, no advertising IDs, no tracking pixels, no third-party fonts or scripts loaded from CDNs at runtime. Photos stay on the device; only the single photo sent for analysis leaves it.
4. **Not medical advice.** The app estimates and suggests. It never diagnoses, prescribes, or treats. Include this line in Settings and in the README.
5. **Metric internally.** Store weight in grams and energy in kcal. Convert only for display.
6. **Keep the math in pure functions** with unit tests. The UI must not contain nutrition or weight-trend logic.

---

## 1. Product summary

A fast food logger for someone eating mostly home-cooked meals who wants to gain weight slowly and keep most of it as muscle.

The app does four things:

1. **Turns a meal photo into an editable, accurate nutrition entry** in under 30 seconds.
2. **Lets the user correct it quickly**, by changing grams, swapping ingredients, adding items (like oil), or typing a plain-English correction.
3. **Tracks daily and weekly intake** against bulk targets.
4. **Tracks weight trend** and suggests calorie adjustments when the trend is too fast or too slow.

Target user (v1): one adult male, 20 years old, 188 cm, 77.2 kg at the start of the bulk. Goal: lean bulk to about 82–83 kg by June, then a decision point (cut or keep bulking). Trains six days a week and walks a lot. Uses a Fitbit for burn and steps.

The app must also work for other users later, so keep the profile values in data, not hard-coded.

---

## 2. Technology

| Area | Choice |
|---|---|
| Language | TypeScript (strict mode) |
| UI | React 19 + Vite |
| Styling | CSS modules or plain CSS with CSS variables. Mobile-first, works at 390 px width. |
| Persistence | Dexie (IndexedDB wrapper) |
| Charts | A small chart library or hand-written SVG. No heavy dependencies. |
| Photos | `<input type="file" accept="image/*" capture="environment">`. Resize to a maximum of 1280 px on the long side before sending. |
| Food database | USDA FoodData Central (free API key the user supplies) |
| Photo analysis | A vision-capable model via API, returning JSON only (see section 6) |
| PWA | Web app manifest + service worker so it installs to the home screen and loads offline |
| Testing | Vitest for logic. Playwright for one smoke test of the add-meal flow. |
| Lint and format | oxlint or ESLint, Prettier |

Use `npm run check` to run typecheck, lint, and tests together.

Do not use a server framework, an ORM that needs a database server, or any analytics SDK.

---

## 3. Users, profile, and targets

### 3.1 Profile (stored in `profile` table)

| Field | Type | Default for the first user |
|---|---|---|
| `sex` | "male" \| "female" | male |
| `age` | integer years | 20 |
| `heightCm` | number | 188 |
| `startWeightKg` | number | 77.2 |
| `unitsWeight` | "kg" \| "lb" | kg |
| `phase` | "lean_bulk" \| "bulk" \| "cut" \| "maintain" | lean_bulk |
| `goalWeightKg` | number | 82.5 |
| `goalDate` | date | 2027-06-30 |
| `surplusKcal` | number | 250 |
| `proteinPerKg` | number | 2.0 |
| `fatPerKg` | number | 0.9 |
| `activityLevel` | "sedentary" \| "light" \| "moderate" \| "high" \| "very_high" | high |
| `timezone` | IANA string | "Asia/Tokyo" or the device timezone |

### 3.2 Maintenance estimate (pure function `estimateMaintenance`)

Use this order and report which source was used:

1. **Measured (preferred):** if at least 14 days of Fitbit total burn exist in the last 28 days, use the mean of those days' total burn. Mark `source: "measured"`.
2. **Formula fallback:** Mifflin-St Jeor resting burn, then multiply by an activity factor.

Mifflin-St Jeor:
- Male: `BMR = 10 × weightKg + 6.25 × heightCm − 5 × age + 5`
- Female: `BMR = 10 × weightKg + 6.25 × heightCm − 5 × age − 161`

Activity factors: sedentary 1.2, light 1.375, moderate 1.55, high 1.725, very_high 1.9.

Example for the first user at 77.2 kg: BMR = 1,852 kcal. With the "high" factor, maintenance ≈ 3,195 kcal. The measured Fitbit burn for Dec 2–24 was about 2,840 kcal/day, so the measured value is used once 14 days exist.

### 3.3 Daily targets (pure function `dailyTargets`)

- **Calories** = round_to_10(maintenance + surplusKcal). Default surplus is +250.
- **Protein (g)** = round(proteinPerKg × current weight kg). At 77.2 kg and 2.0 g/kg: 154 g. Clamp to at least 1.6 g/kg.
- **Fat (g)** = round(fatPerKg × weight kg). At 77.2 kg and 0.9 g/kg: 69 g. Clamp to at least 0.8 g/kg.
- **Carbs (g)** = (calories − protein × 4 − fat × 9) / 4, rounded. Never negative; if negative, lower fat to the 0.8 g/kg floor and recompute.

Energy factors: protein 4 kcal/g, carbs 4 kcal/g, fat 9 kcal/g.

Show the target breakdown on the Home screen so the user can see where it came from.

---

## 4. Core features (priority order)

### 4.1 Meal capture and estimate

**Must have**
- Add a meal from the Home screen with one tap on a "+" button.
- Take a photo or choose one from the library. Also allow a text-only meal.
- The app sends the photo to the analysis step (section 6) and shows a list of ingredients with estimated grams, calories, protein, carbs, and fat.
- Each ingredient has a confidence label (high / medium / low). Low-confidence items are highlighted.
- The user can save the meal at any point. Saving with no edits is allowed.
- Store the photo locally (compressed) so the user can see it later. Show it on the meal card.
- Works offline: if the analysis call fails or the device is offline, the user can add ingredients manually from the food database or by name. Queue the photo and retry analysis when online, if the user chooses.

**Acceptance criteria**
- From the Home screen to a saved meal takes no more than 3 taps plus the photo capture, when the analysis succeeds.
- Totals on the meal card equal the sum of its ingredient rows, to the nearest 1 kcal and 0.1 g.

### 4.2 Editing and corrections

Every edit recalculates from the stored food record for that ingredient. **The app must not re-run photo analysis to apply a correction.**

Supported operations:

| Operation | Example | Result |
|---|---|---|
| Set grams | "chicken 220 g" | That ingredient's grams are set to 220; macros = per-100g × grams / 100 |
| Scale grams | "double the rice" | grams × 2 |
| Swap food | "chicken thighs, not breasts" | Replace the food record with the database entry for "chicken thigh, meat only, cooked" (or the closest match the user chooses), keep the grams |
| Add item | "add 1 tbsp oil" | New row: olive or vegetable oil, 14 g (1 tbsp) |
| Remove item | "remove the sauce" | Row deleted |
| Note | "this was homemade, less oil" | Saved as a note, no nutrition change |

Typed corrections go through the parser in section 6.2. The app shows the parsed change as a sentence ("Swap chicken breast → chicken thigh, 180 g kept") with **Apply** and **Cancel**. Nothing changes until the user taps Apply.

**Learning from corrections:** when the user changes an ingredient in a meal, store that correction keyed to the meal's dish name. The next time a meal with the same dish name is analysed, show the saved correction as the default. Keep at most the 20 most recent corrections per dish.

**Acceptance criteria**
- Changing 180 g to 220 g for a food with 165 kcal per 100 g changes the row from 297 kcal to 363 kcal (ROUND to 1 kcal). The meal total changes by the same amount.
- Swapping a food keeps the grams and changes the macros to the new food's per-100g values.
- A typed correction never changes a value before the user taps Apply.

### 4.3 Food database and lookup

- Each `food` record stores per-100g values for kcal, protein, carbs, fat, and optionally fiber. Include `source` (`usda`, `user`, `ai_estimate`) and `verified` (boolean).
- Search: type a name, get matches from the local cache first, then USDA FoodData Central if online. Cache results locally.
- USDA lookup uses the user's own API key, stored in local settings, never in the code.
- `ai_estimate` entries are shown with a "not verified" badge. The user can confirm or edit them. Confirmed entries become `user` entries.
- Provide a "Create food" form: name, serving size in grams, and per-100g values.

**Acceptance criteria**
- A cached USDA food loads with no network.
- An `ai_estimate` food always shows the "not verified" badge until confirmed.

### 4.4 Recipes

- A recipe is a named list of ingredients with grams, plus total cooked weight (grams) and number of servings.
- Logging a recipe: the user enters either grams eaten or a fraction (e.g., "1/4 of the pot"). The app computes macros from the recipe's totals.
- Recipes can be created from a meal the user saved (the "Save as recipe" action).
- A recipe can be edited. Editing a recipe does not change past meals (the meal keeps its own copy of the values).

**Acceptance criteria**
- A recipe with 1,600 kcal total and 4 servings logged as 1/4 gives 400 kcal.
- Editing a recipe after logging leaves the logged meal unchanged.

### 4.5 Daily and weekly views

**Home screen**
- Today's calories eaten vs target (with a progress ring), protein, carbs, and fat vs targets.
- A small "burned today" figure from the Fitbit import, if available. Show it, but do not use it for the target (the target already uses measured burn).
- Today's meals as cards, newest first.
- A "+" button to add a meal.

**Week view**
- Daily calories for the last 7 days as bars with the target as a line.
- Average calories, average protein, and count of days where protein reached the target.

**Acceptance criteria**
- A day is assigned by the local time of the meal, not UTC. A meal logged at 23:50 in Tokyo appears on that Tokyo day.
- Averages ignore days with zero entries logged, and show how many days were included.

### 4.6 Weight tracking and trend

**Inputs**
- Manual entry: weight in kg (or lb, converted and stored as grams).
- Fitbit / Google Health import (section 7).
- Cal AI import is not required. Ignore any weight source named "Cal AI" if it duplicates a reading from the same timestamp.

**Trend**
- Compute an exponentially weighted moving average (EWMA) of daily weight with α = 0.1. Use the last reading of each local day. If a day has no reading, carry the previous trend value forward.
- Show the raw points and the trend line.
- Weekly rate = (trend today − trend 7 days ago). Express as kg/week and as % of bodyweight per week.

**Target-adjustment rule (pure function `suggestAdjustment`)**

Only run this when at least 14 days of data exist.

- Target gain rate for a lean bulk: 0.25% of bodyweight per week (≈ 0.19 kg/week at 77 kg).
- If the rate has been above 0.40% of bodyweight per week for 2 consecutive weeks: suggest **−100 kcal** (or −150 if above 0.6%).
- If the rate has been below 0.10% per week for 2 consecutive weeks: suggest **+100 kcal** (or +150 if below 0.0%).
- Otherwise: suggest no change.
- Never suggest a change more often than once every 14 days.
- **Suggestions only.** Show the suggestion with the reason and a button to apply it. Never change targets automatically.

**Acceptance criteria**
- With the sample readings in section 11, the trend line is computed by the EWMA formula and matches the unit-test values exactly.
- A test with a steady gain of 0.5% per week for 3 weeks produces a "reduce by 100" suggestion, and no suggestion before 14 days.
- The trend values are not hand-checked in this spec. The unit tests in section 11 define the exact expected numbers.

### 4.7 Training log (light)

- Log a workout: date, type (lift, run, climb, futsal, walk, other), duration in minutes, optional notes.
- Show workouts on the Home screen next to meals.
- Do not track sets, reps, or loads. That belongs in a separate lifting app.
- Workouts do not change targets in v1.

### 4.8 Settings

- Profile fields (section 3.1).
- Targets preview.
- USDA API key (stored locally, masked).
- Photo analysis API key (stored locally, masked). Explain that the photo is sent to the provider when analysing.
- Import data (section 7).
- Export all data as JSON. Import from that JSON.
- Delete all local data (with confirmation).
- Disclaimer: not medical advice.

---

## 5. Data model (Dexie schema)

Use these tables. Every row has `id` (UUID), `createdAt`, `updatedAt` (ISO 8601 UTC strings).

```
profile          (single row, key "me")
food             id, name, source, verified, updatedAt
meal             id, localDate, loggedAt(UTC), timezone, dishName, photoId?, notes, totals{kcal,protein,carbs,fat}, status("draft"|"saved")
mealItem         id, mealId, foodId, grams, source("ai"|"user"|"recipe"|"manual"), confidence("high"|"medium"|"low"|null), kcal, protein, carbs, fat
recipe           id, name, totalGrams, servings
recipeItem       id, recipeId, foodId, grams
correction       id, dishKey, mealItemIndex, operation, payload(JSON), createdAt   (max 20 per dishKey)
photo            id, blob (compressed JPEG), width, height
weightEntry      id, measuredAtUtc, localDate, grams, source("manual"|"google_health"|"fitbit"), dedupeKey
activityDay      localDate (primary key), caloriesBurned, steps, source
workout          id, localDate, type, durationMin, notes
settings         key, value (USDA key, AI key, misc)
```

Rules:
- `meal.totals` is always recomputed from its `mealItem` rows on save. Never store totals that can drift.
- `dishKey` = lowercase, trimmed dish name with punctuation removed.
- Use `localDate` (YYYY-MM-DD in the user's timezone) for every daily aggregate.

---

## 6. Photo analysis

### 6.1 Request

Send the resized photo and this instruction (the builder may refine wording but must keep the JSON contract):

> You are estimating the nutrition of a home-cooked or restaurant meal from a photo. Identify the dish and each visible ingredient. Estimate the cooked weight in grams of each ingredient. Include cooking oil, butter, and sauces when they are likely present. Return JSON only, matching this schema. Use confidence "low" when an ingredient is hidden or unclear. Do not add commentary.

### 6.2 Response schema (required)

```json
{
  "dishName": "string",
  "servingsVisible": 1,
  "items": [
    {
      "name": "string, plain English, e.g. chicken thigh, cooked",
      "grams": 0,
      "confidence": "high | medium | low",
      "likelyHidden": false,
      "note": "optional string"
    }
  ],
  "assumptions": ["string"]
}
```

Validate the response with a schema check. If invalid, show an error and let the user add items manually. Do not guess.

Map each `name` to a food record: search the local cache, then USDA. If no match, create an `ai_estimate` food from the model's per-100g values (also requested in the schema if the builder prefers) and mark it unverified.

### 6.3 Correction parser

Typed corrections go to the model with the current meal's items and this response schema:

```json
{
  "operations": [
    { "op": "set_grams", "item": "string", "grams": 0 },
    { "op": "scale_grams", "item": "string", "factor": 1.0 },
    { "op": "swap", "item": "string", "to": "string", "keepGrams": true },
    { "op": "add", "name": "string", "grams": 0 },
    { "op": "remove", "item": "string" },
    { "op": "note", "text": "string" }
  ],
  "summary": "one sentence the user can read"
}
```

The app then applies the operations itself, deterministically, using the food database. The model never edits totals directly. Show `summary` and wait for Apply.

If the parser cannot match an item name, show the operation with an "item not found" warning and let the user pick.

### 6.4 Cost and failure

- Analysis runs once per photo. Corrections never re-analyse the photo.
- Show an error if the API fails, with a Retry button.
- Limit to one analysis request in flight at a time.

---

## 7. Data import (Google Health / Fitbit export)

The user will import a Google Takeout export. Relevant files live in a "Health Fitness Data" folder (and related folders). Support these formats:

| File pattern | Format | How to use |
|---|---|---|
| `calories_*.csv` | `timestamp,calories,data source`, one row per minute, kcal burned that minute | Sum per local day → `activityDay.caloriesBurned` |
| `steps_*.csv` | `timestamp,steps,data source`, sample rows; sources include "Fitbit Air" and "Phone Health Kit" | Sum per local day. When both sources exist for a day, prefer "Fitbit Air" and drop the phone rows for that day |
| `weight.csv` | `timestamp,weight grams,data source` | Convert grams to kg; store as `weightEntry`. Deduplicate rows with the same timestamp and grams |

Rules:
- Convert all UTC timestamps to the user's timezone before assigning `localDate`.
- Re-importing the same file must not create duplicates. Use `dedupeKey` = source + timestamp + value.
- Show a summary after import: date range, number of rows added, number skipped as duplicates.
- Ignore files that are empty or contain only metadata. Several Google Takeout folders (device settings, app content, location, marketing) are not needed. Do not read them.
- Also accept the JSON files from the Google Fit "All Data" export (`derived_com.google.*` names). Parse `fitValue` values: calories are in `fpVal` (kcal), steps in `intVal`, and weight in `fpVal` in kg (not grams).

**Acceptance criteria**
- Importing the sample weight file (section 11 test data) gives 11 weight entries: one Oct 4 entry and 10 December entries. The two same-timestamp pairs (Dec 16 00:44 and Dec 23 00:11, each logged by both Google Health and Cal AI) collapse to one entry each.
- Importing calories for Dec 2–23 yields daily totals between 1,500 and 3,700 kcal (the actual values depend on the file).

---

## 8. Screens and navigation

Bottom tab bar with four tabs: **Home**, **Add**, **Week**, **Progress**. Settings is opened from the top-right gear icon on Home.

1. **Home**
   - Target header: calories, protein, carbs, fat (progress bars).
   - Burn and steps line (from import, optional).
   - Meal cards (photo thumbnail, dish name, time, kcal, macros).
   - Workouts list for the day.
2. **Add meal (camera flow)**
   - Step 1: take or pick a photo, or "text only".
   - Step 2: loading state, then the ingredient list (name, grams editable, kcal, macros, confidence badge).
   - Step 3: correction bar: text input for corrections, quick buttons ("+1 tbsp oil", "+1 tsp oil", "remove sauce", "double rice").
   - Save button; "Save as recipe" option.
3. **Week**
   - 7-day bar chart with target line; average stats; protein-hit count.
4. **Progress**
   - Weight chart (raw points + trend line), rate in kg/week and %/week.
   - Target suggestion card (when the rule fires).
   - Phase card: current phase, goal weight, goal date, and estimated date to reach goal at the current rate.
5. **Recipes**
   - List, create, edit.
6. **Settings**
   - As section 4.8.

Design: clear, readable, large tap targets (44 px minimum), dark mode support, no animations longer than 300 ms.

---

## 9. Offline and PWA

- The app shell, all screens, and all logic run offline.
- Photo analysis and USDA search need network. Show a clear "offline" state and keep manual entry working.
- Installable from the browser's share menu ("Add to Home Screen" on iOS). Include `manifest.webmanifest` with name, icons (192 and 512 px), theme color, and `display: standalone`.
- Service worker caches the app shell. Bump the cache version on each release.

---

## 10. Units, time, and locale

- Store weight in grams and energy in kcal. Display kg or lb per profile.
- Time: store `loggedAt` in UTC; compute `localDate` with the user's timezone at log time and keep the timezone on the record, so travel does not move old meals.
- Date display: "Tue 16 Dec".
- Number display: one decimal for weight, whole numbers for kcal and grams.

---

## 11. Tests (required)

Unit tests (Vitest):

1. `estimateMaintenance`: with 14+ days of measured burn, returns their mean. With fewer, returns BMR × factor. Male 77.2 kg / 188 cm / 20 y / high → BMR 1,852.
2. `dailyTargets`: at 77.2 kg with maintenance 2,840 and surplus 250: calories 3,090 (rounded to nearest 10), protein 154 g, fat 69 g, carbs derived and non-negative.
3. `mealTotals`: sums of mealItem rows equal the meal totals.
4. `scaleGrams` and `setGrams`: 165 kcal/100 g at 220 g = 363 kcal.
5. `recipePortion`: 1,600 kcal, 4 servings, 1/4 → 400 kcal.
6. `ewmaTrend`: α = 0.1, carry-forward on missing days.
7. `suggestAdjustment`: no output before 14 days; −100 after two weeks above 0.4%/week; +100 after two weeks below 0.1%/week; no more than one suggestion per 14 days.
8. `localDate`: 23:50 Tokyo time → that Tokyo date, not the UTC date.
9. `importCalories`: per-minute rows sum to the correct daily total; re-import creates no duplicates.
10. `importSteps`: when both "Fitbit Air" and "Phone Health Kit" exist for a day, only Fitbit rows are used.
11. `parseCorrections`: schema validation rejects malformed output.

Playwright smoke test:
- Add a meal with a fake photo response, edit grams, save, and see the totals update on Home.

---

## 12. Deliverables

- Working PWA meeting the acceptance criteria above.
- `README.md`: setup, environment variables (USDA key and AI key are entered in Settings, not in code), how to run tests, how to import Google Takeout data, and the disclaimer.
- `DECISIONS.md`: every choice the builder made where the spec was open.
- `npm run check` passes (typecheck, lint, tests).

---

## 13. Non-goals (v1)

- Micronutrients (vitamins and minerals), meal planning, recipes from the web, barcode scanning, social features, coaching, account systems, cloud sync, native iOS or Android apps, and Apple Health integration.
- Lifting, sets, reps, and load tracking. A separate app handles that.

Add these later if wanted, without redesigning the data model.

---

## 14. Open items for the user (not for the builder to decide)

- The photo analysis provider and the API key.
- The USDA FoodData Central API key.
- Whether to keep the lean-bulk phase (82–83 kg by June) or switch to the 85 kg bulk and cut to 82 kg plan. Default is the lean bulk.
- Whether to show injury or recovery context. Default is no.
