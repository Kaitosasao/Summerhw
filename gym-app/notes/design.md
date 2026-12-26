# Design decisions made before the screens were built

Follow these when building; change them on purpose, not by accident.

## Whole app
- Build goes to `/docs` (GitHub Pages: deploy from branch, folder /docs). Hash routing, relative addresses, one bundle, no analytics.
- No React providers: live stores in `src/data/stores.ts`. After a write the active workout store is set directly, so the screen never flashes.
- Name "Knurl" is a working name in `src/config.ts`; not checked for trademarks. Name and icon are fixed on a phone at install time, so settle them before real use.
- Look: chalk and graphite, colour only for meaning, plus real plate colours. Archivo condensed for numbers and titles. Today's hero is `WeekBarbell`: one plate per session this week.
- Skipped on purpose: app lock, supersets, Apple Watch, payments, notifications while locked.

## Routes
`/`, `/workout`, `/workout/summary/:id`, `/routines(/new, /:id)`, `/programs(/:id)`, `/exercises(/new, /:id, /:id/edit)`, `/history(/:id, /:id/edit)`, `/progress`, `/progress/muscles/:muscle`, `/progress/goals`, `/progress/report`, `/progress/recovery`, `/body`, `/body/measurements/:kind`, `/body/photos...`, `/rehab...`, `/health`, `/settings`, `/settings/backup`, `/settings/import`. The welcome steps show until `settings.onboardedAt` is set.

## Workout screen
- Set row: number or type, previous, weight, reps, effort, tick. One tap on the tick logs the greyed-out numbers (`ghostValues`, `resolveValues`, `missingField`).
- Own number pad docked at the bottom: cells are buttons, hardware keys work, every key is saved straight away. ± one increment, plate strip for barbell lifts, effort chips, Next then Done.
- Rest dock: countdown, −15, +15, skip, and optional effort for the set just done (pain too on rehab exercises).
- Exercise menu: note, replace, move, warm-ups, split sides, rest, remove. Suggestion line always shows its reason and can be dismissed.
- After `idleMinutes` without a set: "Still training?" with finish at the time of the last set.
- Finishing with no sets offers to delete. Unticked sets are dropped after a confirm.
- Summary: records, muscles trained, pain afterwards for rehab, "Update routine?" when `differsFromRoutine`.
- Editing a past workout works on a draft copy.
- New record: "three white lights" toast on the dark panel.

## Rehab
- `plan.muscles` are the covered muscles. While `phase.selfProgress` is false or the phase isn't approved, the app only repeats loads.
- Limits apply right away, prescriptions only once approved. Loosening anything (also pausing or completing a plan, or turning rehab off with an active plan) needs "my clinician agreed" plus a reason, and goes in the history.
- `rehabEnabled` only shows or hides the section; the rules follow `plan.status`.
- Pain at or above `painStop`: stop dialog; carrying on needs a reason, which is logged. Red flags stay until acknowledged. Phases never move on by themselves.
- Left/right symmetry is shown without pass or fail: "your clinician decides".

## Backup
- JSON without photos by default, ZIP (fflate) with photos if chosen. Restore, CSV out, Strong and Hevy in (ask the unit, match names, preview, importing twice adds nothing). Delete all asks twice.

## Must-haves from the spec that are easy to forget
Notes per set and workout; routines in and out as JSON; 7 and 28 day health averages; recovery chart with "correlation isn't cause"; monthly report showing its source data; photos side by side and with an opacity slider; review reminder 7 days ahead; rehab summary to print or CSV including the history; the medical disclaimer (spec section 17) in the welcome steps and rehab.

## Body map (`notes/body-map`, react-native-body-highlighter 3.2.0, MIT)
Shapes are `{slug, path: {left, right, common}}`. View boxes: front `0 0 724 1448`, back `724 0 724 1448`. Ship the licence text with it.
- Front: chest; deltoids split with a clip path into outer sideDelts and inner frontDelts; biceps; triceps; forearm; abs; obliques; adductors; quadriceps → quads; calves; trapezius → upperBack; neck. Tibialis, knees, hands, feet, head, hair stay plain.
- Back: trapezius and upper-back[0],[2] → upperBack; upper-back[1] → lats; lower-back[1] → lowerBack; lower-back[0] → obliques; gluteal[0] → abductors; gluteal[1] → glutes; hamstring[0] → quads; hamstring[1..3] → hamstrings; adductors; calves; triceps; forearm; deltoids → rearDelts; neck.
