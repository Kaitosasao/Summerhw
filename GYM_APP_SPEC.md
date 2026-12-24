# Gym App: Full Build Specification

Version 1.0. This document is written to be handed to an AI coding model or a developer. It describes what to build, why, and how to check it's done. Everything here runs on the user's iPhone and Apple Watch. There is no server, no account system, and no backend that the developer runs.

---

## 0. Instructions for the building AI

You are building a native iOS app called **[APP NAME — see section 13]** for iPhone, with a companion Apple Watch app. It is distributed through the Apple App Store.

Hard constraints:

1. **No server.** The app must work fully offline on the device. Do not add a backend, a hosted database, or any service the developer must run. Do not send user data to any third party.
2. **Local-first data.** All data is stored on the device with SwiftData. Optional backup and sync uses the user's own iCloud account through CloudKit (Apple-hosted, no developer server).
3. **Apple-native.** Use Swift and SwiftUI. Use HealthKit for health data, Swift Charts for charts, PhotosUI for photos, and StoreKit 2 for purchases.
4. **Privacy by default.** Health, body and photo data stay on the device unless the user explicitly turns on iCloud sync. No analytics SDKs, no advertising IDs, no tracking.
5. **Not medical advice.** The app records, reminds and flags. It never makes clinical decisions. Rehab limits come from the user's clinician.

If a requirement is ambiguous, pick the simplest option that meets the stated acceptance criteria and list the choice in a file called `DECISIONS.md`.

---

## 1. Product summary

A simple, fast gym logger that goes further than the competition in three ways:

1. **Per-muscle volume and goals.** Each muscle group can have its own goal. For example, upper body for hypertrophy and legs for strength.
2. **Recovery and effort context.** Heart rate, HRV, resting heart rate and sleep (from HealthKit) sit next to training data. The user rates effort per set (RPE/RIR).
3. **Rehab mode.** A clinician-approved plan with restrictions, phases, pain and swelling check-ins, and safety flags. Used for things like ACL recovery.

Also includes body measurements and private progress photos.

Target user: a serious lifter who wants fast logging, good charts, and control over their own data. The first user is the owner, who is recovering from ACL surgery and wants leg strength work under a physical therapist's plan and upper-body hypertrophy work.

---

## 2. Technology

| Area | Choice |
|---|---|
| Language | Swift 5.10 or newer |
| UI | SwiftUI |
| Minimum iOS | iOS 17 (required for SwiftData and Swift Charts) |
| Persistence | SwiftData, stored locally in the app sandbox |
| Sync and backup | CloudKit private database (optional, off by default) |
| Health data | HealthKit (read: heart rate, resting heart rate, HRV, sleep, workouts, body mass; write: workouts) |
| Charts | Swift Charts |
| Photos | PhotosUI (PhotosPicker) and an encrypted app-sandbox folder |
| Apple Watch | watchOS 10 or newer, with WatchConnectivity for phone-to-watch sync and HealthKit workout sessions |
| Purchases | StoreKit 2 |
| Notifications | UserNotifications (local only) |
| Testing | XCTest for logic, XCUITest for key flows |

Do not use third-party analytics, crash-reporting SDKs that send data off-device, or any networking except Apple's own frameworks and optional iCloud.

---

## 3. Core features and acceptance criteria

### 3.1 Workout logging

**Must have**

- Start a workout empty or from a routine.
- Add an exercise from the library. Add a set with weight, reps, and optional RPE (6–10, in 0.5 steps) or RIR (0–5).
- "Repeat last set" in one tap, filling in the previous set's values.
- Rest timer that starts automatically when a set is logged. Default rest 90 seconds, adjustable per exercise. Notifies in the background. Auto-stops after 10 minutes of no logged sets and asks whether to end the workout.
- Edit or delete any set, exercise, or workout.
- Notes per set and per workout.
- Bodyweight exercises supported (weight optional, reps only).
- Units: kg or lb per user. Conversion on change must not alter stored values. Store weight in kg internally.
- Works fully offline.

**Acceptance criteria**

- Logging a set takes no more than 2 taps from the workout screen when the exercise is already added.
- Timer continues when the app is backgrounded or the phone is locked.
- Finishing a workout with no sets prompts to delete it, not save it.

### 3.2 Exercise library

- Pre-loaded library of about 150 common exercises, each with:
  - name
  - equipment type (barbell, dumbbell, machine, cable, bodyweight, kettlebell, other)
  - primary and secondary muscles with weights (see section 6)
  - unilateral flag (for example, single-leg press)
- Custom exercises with the same fields.
- Search by name, muscle, or equipment.
- Per-exercise settings: rest time, default increment (kg), notes.

### 3.3 Routines and programs

- Create, edit, duplicate, and delete routines. Each routine has an ordered list of exercises with target sets, target rep range (min–max), and target RPE.
- Unlimited routines on every tier. Do not cap routines on the free tier.
- Schedule: assign routines to weekdays. Show today's routine on the home screen.
- Built-in starter programs (for example, a 3-day full body and a 4-day upper/lower split). Users can copy and edit them.
- Import and export routines as JSON.

### 3.4 Progression (auto-progression)

The app suggests the next weight and reps for each exercise. The rules are editable.

**Default rules**

- **Hypertrophy (rep-range method):** If every working set reached the top of the target rep range, and the average RPE for the last session was 9 or lower, suggest increasing weight by the exercise's increment (default 2.5 kg for upper-body, 5 kg for lower-body). Otherwise, keep the same weight and aim for more reps.
- **Strength (linear method):** If all target reps were completed at the target RPE or lower, add the increment next session. If a set was missed twice in a row, suggest a 5–10% reduction.
- **Deload suggestion:** If a lift has stalled for 3 sessions, or RPE has risen for 3 sessions at the same weight, suggest a deload (about 10% less weight for one week).
- Every suggestion must show its reason, for example "All sets hit 12 reps at RPE 8. Suggest +2.5 kg."
- The user can accept, change, or dismiss a suggestion. Dismissals are recorded.

**Rule for rehab**

- Progression for any exercise in an active rehab plan is capped by the rehab restrictions (section 3.10). The app may not suggest a load above a clinician-set cap, and may not suggest an exercise that is restricted.

### 3.5 Effort tracking (proximity to failure)

- RPE (6–10) or RIR (0–5) per set. The user chooses one in Settings. Both are stored as RPE internally. RIR converts as RPE = 10 − RIR.
- Show planned vs. actual reps for each set.
- Charts: average effort per exercise over time, and percentage of sets at RPE 9 or 10.
- Plain-language note: the app does not measure proximity to failure. RPE is the user's rating.

### 3.6 Heart rate and wearable context (HealthKit)

- Request HealthKit read access for: heart rate, resting heart rate, heart rate variability (SDNN), sleep analysis, body mass, and workouts. Write workouts back to Health.
- Show, per day: resting heart rate, HRV, sleep duration, and sleep score (if available from Health data). Show 7-day and 28-day averages.
- During an Apple Watch workout session, record heart rate and show it on the phone and watch. Show peak heart rate during each set and recovery heart rate 60 seconds after the set ends.
- Import workouts from Health that were not logged in the app, and offer to merge them with a logged session.
- **Fitbit Air note:** The Fitbit Air syncs through the Google Health app. Whether its data reaches Apple Health depends on the Google Health app's settings. The builder must confirm this on a real device. If it does not reach HealthKit, the app should not depend on it. Do not build a direct Fitbit web integration unless the user requests it, since it requires OAuth and token handling. If built later, it must be device-only (ASWebAuthenticationSession with PKCE) and must not use a developer server.
- Warn in the UI that wrist heart rate can be inaccurate during gym sets, especially between sets and at the start of cardio.

### 3.7 Weekly muscle volume

- Each completed set adds weighted volume to each muscle group the exercise targets. Example: bench press counts 1.0 for chest, 0.5 for triceps, and 0.5 for front delts.
- Only sets with a RPE of 6 or higher count toward volume (default setting, editable).
- Weekly view: sets per muscle group, compared against the goal's target range (see section 5).
- Color states: under target, in range, and over target.

### 3.8 Goals per body part

- Each muscle group has its own goal: hypertrophy, strength, general, or rehab-focused.
- The goal sets default rep ranges, weekly volume targets, progression method, and rest times.
- Goal changes are dated, so charts can show what changed.
- Full defaults are in section 5.

### 3.9 Body measurements and photos

**Measurements**

- Log body weight, waist, chest, upper arm (left/right), thigh (left/right), calf, and shoulder width. Add custom measurements.
- Units follow the user's setting. Store in metric.
- Trend chart with a 7-day rolling average. Show raw points too.
- Optional sync of body mass to HealthKit.

**Progress photos**

- Capture or pick front, side, and back photos. Date-stamped.
- Stored in the app's private sandbox folder, with iOS file protection set to "complete until first user authentication." Never written to the shared Photos library unless the user chooses to export.
- Timeline view. Side-by-side comparison of any two dates, with an opacity slider overlay.
- Private by default. Photos are excluded from any export unless the user selects them.
- Delete any photo, with confirmation. Deleting removes the file.
- No automatic analysis of muscle growth from photos. Do not claim to measure growth from photos.

### 3.10 Rehab mode

Rehab mode is off by default. Turn it on per plan, for example for an ACL recovery.

**Plan setup**

- Create a rehab plan: injury description, surgery date, clinician name and contact (optional, local only), and next review date.
- Create phases (for example, "Phase 1: range and swelling control"). Each phase has a start date, an end date (optional), and a checkbox that the user confirms: "My clinician approved this phase."
- Add restrictions to a phase:
  - exercise blocked (for example, deep squats)
  - range limit (degrees)
  - load cap (kg)
  - rep and set caps
  - pain stop threshold (0–10)
  - note (free text)
- Add prescriptions to a phase: exercise, sets, reps, rest, load, frequency per week, and source (clinician, user, or app suggestion). App suggestions are shown as "not approved" until the user marks them approved.

**Daily check-in** (one prompt per day, can be skipped)

- Pain (0–10)
- Swelling: none, mild, moderate, severe
- Stiffness: none, mild, moderate, severe
- Giving way (yes/no)
- Locking (yes/no)
- Sleep quality (optional)

**Enforcement rules**

1. Only clinician-approved restrictions apply. App suggestions cannot raise a load cap or unlock an exercise.
2. If a logged set exceeds a load cap or rep cap, show a warning and do not count the set toward progression.
3. If a pain score during or after a session reaches the pain stop threshold, show a stop message: "Stop this exercise. Contact your clinician if pain persists."
4. Red flags: show a prominent message to contact the care team right away if any of these happen: giving way is yes, locking is yes, swelling is severe, pain rises on 3 or more days in a row, or the user reports a new injury. Do not auto-dismiss these.
5. Moving to a new phase requires the user to confirm clinician approval, and the date is recorded.
6. Remind the user about next review date 7 days before it.
7. Audit log: every change to a restriction or prescription records the date, who made it (clinician, user, or app), and the reason if given. Overrides of warnings record the reason.
8. Export a rehab summary (PDF or CSV) that the user can bring to appointments. It includes phases, restrictions, check-in trends, milestones, and the audit log.

**Milestones**

- Record range of motion, strength tests, hop tests, balance tests, and custom measures, with date, value, unit, and source (clinician or self).
- Chart milestones over time.

**Medical disclaimer** (must appear in onboarding and in the rehab section): "This app does not give medical advice. Your clinician sets your rehab limits. Follow their instructions. If you have severe pain, swelling, a sudden change, or feel your knee give way, contact your care team."

### 3.11 Data export, import, and backup

- Export all data as JSON (full backup) and workouts as CSV.
- Import a JSON backup from this app. Import from Strong and Hevy CSV exports, if the formats are available. Verify these formats on real exports before building.
- Optional iCloud sync via CloudKit private database, off by default. The user can turn it on or off. Turning it off keeps a local copy.
- Delete all data option with two confirmations.

### 3.12 Home screen

- Today's planned routine with a Start button.
- Today's readiness card: resting heart rate, HRV, and sleep vs. 28-day average, shown as a simple status (normal, somewhat low, low). Hide this card if no HealthKit data.
- If rehab mode is on: today's check-in status and any red flags.
- Weekly muscle volume summary: a short list of under-target muscles.
- Next workout and last workout.

### 3.13 Charts and reports

- Per exercise: estimated 1RM over time (Epley formula: weight × (1 + reps/30)), top set weight over time, and volume load over time.
- Per muscle: weekly weighted sets vs. target.
- Recovery overlay: weekly volume or average RPE vs. HRV or resting heart rate, with a note that correlation does not prove cause.
- Monthly report: what improved, what stalled, and suggestions based on the data. Each suggestion must show its source data.

### 3.14 Apple Watch app

- Start a workout from the watch using the routine's next exercise.
- Log a set with weight and reps using the Digital Crown.
- Show the rest timer with haptic cues.
- Show live heart rate during the session.
- Sync logged sets back to the phone with WatchConnectivity. Queue data locally on the watch if the phone is unreachable. Merge without duplicates.
- Acceptance criterion: a set logged on the watch appears on the phone within 5 seconds when both are connected.

### 3.15 Notifications

- Rest timer end (local).
- Daily check-in reminder (optional, user sets time).
- Rehab review reminder, 7 days before the review date.
- Workout reminder on scheduled days (optional).
- No marketing notifications, ever.

### 3.16 Settings

- Units (kg or lb).
- Effort scale (RPE or RIR).
- Default rest times.
- Default progression increments.
- Health data permissions, with a link to iOS Settings.
- iCloud sync on or off.
- Rehab mode on or off.
- Privacy: photo protection, app lock with Face ID or passcode (optional).
- Export, import, and delete-all.
- Restore purchases.
- Privacy policy and support links.

---

## 4. Data model (SwiftData)

Use SwiftData `@Model` classes. Use UUIDs for all IDs. Store all timestamps in UTC. Store weights in kg.

```
User
  id: UUID
  unitSystem: enum {metric, imperial}
  effortScale: enum {rpe, rir}
  createdAt: Date
  settings: fields such as default rest, default increment, volume threshold (RPE 6)

Exercise
  id: UUID
  name: String
  equipment: enum {barbell, dumbbell, machine, cable, bodyweight, kettlebell, band, other}
  isCustom: Bool
  isUnilateral: Bool
  defaultRestSeconds: Int
  incrementKg: Double
  notes: String?
  muscleWeights: [MuscleWeight]   // see below

MuscleWeight
  muscle: enum Muscle (see section 6)
  weight: Double                  // 0.0 to 1.0
  exercise: Exercise

Routine
  id: UUID
  name: String
  notes: String?
  scheduledWeekdays: [Int]        // 1 = Sunday ... 7 = Saturday
  createdAt: Date
  items: [RoutineItem]

RoutineItem
  id: UUID
  order: Int
  exercise: Exercise
  targetSets: Int
  repRangeMin: Int
  repRangeMax: Int
  targetRPE: Double?
  restSeconds: Int?

Workout
  id: UUID
  startedAt: Date
  endedAt: Date?
  routine: Routine?
  source: enum {manual, watch, healthImport}
  notes: String?
  sets: [WorkoutSet]
  healthWorkoutUUID: UUID?        // link to HealthKit sample if imported or written

WorkoutSet
  id: UUID
  order: Int
  workout: Workout
  exercise: Exercise
  weightKg: Double?               // nil for bodyweight without load
  reps: Int
  rpe: Double?                    // 6.0 to 10.0 in 0.5 steps
  plannedReps: Int?
  plannedWeightKg: Double?
  restSecondsBefore: Int?
  heartRatePeak: Double?
  heartRateRecovery60: Double?
  completedAt: Date
  isWarmup: Bool
  rehabPrescription: RehabPrescription?
  rehabWarningReason: String?     // e.g., "exceeded load cap"
  countsTowardProgression: Bool
  countsTowardVolume: Bool
  notes: String?

ProgressionSuggestion
  id: UUID
  exercise: Exercise
  createdAt: Date
  suggestedWeightKg: Double?
  suggestedReps: Int?
  reason: String
  status: enum {pending, accepted, changed, dismissed}

Goal
  id: UUID
  muscle: Muscle
  type: enum {hypertrophy, strength, general, rehabFocused}
  weeklySetsMin: Int
  weeklySetsMax: Int
  repRangeMin: Int
  repRangeMax: Int
  progressionMethod: enum {repRange, linear, manual}
  startDate: Date
  endDate: Date?                  // nil means current

BodyMeasurement
  id: UUID
  date: Date
  kind: enum {bodyWeight, waist, chest, upperArmLeft, upperArmRight, thighLeft, thighRight, calfLeft, calfRight, shoulders, custom}
  customName: String?
  valueMetric: Double             // kg for weight, cm for lengths
  notes: String?

ProgressPhoto
  id: UUID
  date: Date
  angle: enum {front, side, back, other}
  fileName: String                // file in private sandbox folder
  notes: String?
  sizeBytes: Int

HealthDaySnapshot
  id: UUID
  date: Date                      // day only, local calendar
  restingHeartRate: Double?
  hrvSDNN: Double?
  sleepMinutes: Double?
  sleepScore: Double?             // only if a source provides it
  readinessStatus: enum {normal, somewhatLow, low, unknown}

RehabPlan
  id: UUID
  injury: String
  surgeryDate: Date?
  clinicianName: String?          // local only
  clinicianContact: String?       // local only
  status: enum {active, paused, completed}
  nextReviewDate: Date?
  createdAt: Date
  updatedAt: Date

RehabPhase
  id: UUID
  plan: RehabPlan
  name: String
  order: Int
  startDate: Date
  endDate: Date?
  clinicianApproved: Bool
  approvedAt: Date?
  notes: String?
  restrictions: [RehabRestriction]
  prescriptions: [RehabPrescription]

RehabRestriction
  id: UUID
  phase: RehabPhase
  type: enum {exerciseBlocked, rangeLimit, loadCap, repCap, setCap, painStop, weightBearing, note}
  exercise: Exercise?
  muscle: Muscle?
  maxLoadKg: Double?
  maxRangeDegrees: Double?
  maxReps: Int?
  maxSets: Int?
  painStopThreshold: Int?         // 0 to 10
  note: String?
  source: enum {clinician, user, app}
  approved: Bool                  // app-sourced restrictions cannot be approved silently
  createdAt: Date

RehabPrescription
  id: UUID
  phase: RehabPhase
  exercise: Exercise
  sets: Int
  repsMin: Int
  repsMax: Int
  restSeconds: Int?
  loadKg: Double?
  frequencyPerWeek: Int?
  source: enum {clinician, user, app}
  approved: Bool

RehabCheckIn
  id: UUID
  plan: RehabPlan
  date: Date                      // day only
  pain: Int?                      // 0 to 10
  swelling: enum {none, mild, moderate, severe}?
  stiffness: enum {none, mild, moderate, severe}?
  givingWay: Bool?
  locking: Bool?
  sleepQuality: Int?              // 1 to 5
  redFlagTriggered: Bool
  notes: String?

RehabMilestone
  id: UUID
  plan: RehabPlan
  date: Date
  kind: enum {rangeOfMotion, strengthTest, hopTest, balanceTest, custom}
  customName: String?
  value: Double
  unit: String
  source: enum {clinician, selfReported}

ClinicianReview
  id: UUID
  plan: RehabPlan
  date: Date
  summary: String
  changes: String
  nextReviewDate: Date?

AuditEntry
  id: UUID
  timestamp: Date
  entityType: String              // e.g., "RehabRestriction"
  entityID: UUID
  changeSummary: String
  actor: enum {user, clinician, app}
  reason: String?
```

Notes for the builder:

- Use SwiftData relationships with cascade delete where a child cannot exist without its parent (for example, sets belong to workouts).
- Deleting an exercise that has logged sets must not delete those sets. Mark the exercise archived instead.
- Add a schema version and a migration plan from version 1.

---

## 5. Goal defaults (editable)

These are starting values, not fixed rules. Show them as "defaults" in the UI, and let the user edit them.

| Goal | Rep range | Weekly working sets per muscle (starting range) | Progression | Rest |
|---|---|---|---|---|
| Hypertrophy | 6–15 (compound: 6–10, isolation: 10–15) | 10–20 | Rep range | 90–150 s |
| Strength | 1–5 | 6–12 | Linear | 180–300 s |
| General | 8–12 | 8–12 | Rep range | 60–90 s |
| Rehab-focused | Set by clinician | Set by clinician | Capped by rehab limits | Set by clinician |

The weekly set ranges are starting points. Make it easy to change them and make clear they're not personal medical or training advice.

Default progression increments: upper body 2.5 kg, lower body 5 kg, dumbbells 2 kg per hand, user-editable.

Volume threshold: count a set toward volume only at RPE 6 or higher (default, editable).

---

## 6. Exercise-to-muscle map

Muscle enum (use these names):

`chest, upperBack, lats, lowerBack, frontDelts, sideDelts, rearDelts, biceps, triceps, forearms, abs, obliques, quads, hamstrings, glutes, adductors, abductors, calves, neck`

Starter weights (shipped in the library, editable by the user):

| Exercise | Primary (1.0) | Secondary (0.5) |
|---|---|---|
| Barbell bench press | chest | triceps, frontDelts |
| Incline dumbbell press | chest | frontDelts, triceps |
| Lat pulldown | lats | biceps, rearDelts |
| Barbell row | upperBack | lats, biceps, rearDelts |
| Seated cable row | upperBack | lats, biceps |
| Overhead press | frontDelts | sideDelts, triceps |
| Lateral raise | sideDelts | — |
| Face pull | rearDelts | upperBack |
| Barbell curl | biceps | forearms |
| Triceps pushdown | triceps | — |
| Back squat | quads | glutes, adductors, lowerBack |
| Romanian deadlift | hamstrings | glutes, lowerBack |
| Leg press | quads | glutes |
| Leg curl | hamstrings | calves |
| Leg extension | quads | — |
| Hip thrust | glutes | hamstrings |
| Calf raise | calves | — |
| Hip abduction machine | abductors | glutes |
| Hip adduction machine | adductors | — |
| Plank | abs | obliques |

Treat all weights as starting estimates. The app should say so in the exercise detail screen.

---

## 7. Screens

1. **Onboarding:** welcome, units, effort scale (RPE or RIR), goal per muscle group (defaults pre-filled), HealthKit permission explained before the system prompt, optional rehab setup, medical disclaimer, and privacy summary.
2. **Home:** today's routine, readiness card, rehab status (if on), under-target muscles, last workout.
3. **Workout (active):** exercise list, set entry, rest timer, heart rate (if available), progression suggestions, finish button.
4. **Exercise library:** search, filters, exercise detail (muscle map, history, PRs, notes).
5. **Routines:** list, editor, weekday assignment, import and export.
6. **History:** calendar and list of workouts. Tap for detail. Edit or delete.
7. **Muscles:** weekly volume per muscle, colored against the goal range. Tap a muscle for its exercises and trend.
8. **Progress:** charts for exercises, measurements, and recovery overlay.
9. **Body:** measurements list and trend charts, and the photo timeline with comparison.
10. **Rehab:** plan overview, phases, restrictions, prescriptions, daily check-in, milestones, clinician review, audit log, and export.
11. **Reports:** monthly report.
12. **Settings:** as in section 3.16.
13. **Paywall:** shown only where a paid feature is used (see section 10).

Watch screens: workout start, active set entry (Digital Crown), rest timer, heart rate.

---

## 8. Wearable and HealthKit details

- Request permissions in context, when the user first opens the Health screen or starts a workout. Explain what is read and why.
- Read: heart rate, resting heart rate, HRV (SDNN), sleep analysis, body mass, workouts.
- Write: workouts, and body mass only if the user turns on that option.
- If the user denies permission, the app keeps working without health data and shows a "connect Health" prompt.
- Daily snapshot calculation: take the 28-day average, then compare today's value. Status is "normal" within 1 standard deviation, "somewhat low" for 1–2 SD, and "low" for more than 2 SD in the unhelpful direction. For HRV, low is bad. For resting heart rate, high is bad. Label these as trends, not diagnoses.
- Store only the daily snapshot values the app needs, not the full HealthKit history, unless the user asks for it.
- Apple Watch workout sessions use HKWorkoutSession so heart rate continues in the background.

---

## 9. Privacy, security, and App Store compliance

- **App Privacy labels:** declare health data, photos, and body measurements as data that is **not collected** by the developer, since nothing leaves the device unless the user enables iCloud sync. If iCloud sync is on, data is stored in the user's own iCloud account and the developer does not receive it. Confirm the wording against Apple's current rules before submission.
- **HealthKit rules:** do not use HealthKit data for advertising or data brokerage. Do not store health data in iCloud Drive or other places outside what the user expects. Include a privacy policy URL. The app must have a clear description of how health data is used.
- **Medical claims:** avoid words that imply diagnosis or treatment. Use "track," "log," and "trend," not "diagnose," "treat," or "heal." Include the medical disclaimer.
- **Photos:** request Photos access only when the user picks or saves a photo. Use PhotosPicker, which does not need full library access.
- **Camera:** request only when the user takes a progress photo.
- **Encryption:** use iOS Data Protection for the database and photo folder. Optional app lock with Face ID or passcode via LocalAuthentication.
- **No third-party SDKs** that collect data. No analytics. Crash reports only through Apple's own tools, if at all.
- **Account deletion:** not needed, since there are no accounts. Include a "delete all data" option.
- **Subscriptions:** follow Apple's rules for auto-renewing subscriptions, including a restore purchases button and clear pricing.
- **Export compliance:** the app uses only standard iOS encryption. Confirm the export compliance answers at submission.
- **Age rating:** likely 4+ or 12+ depending on content. Health and fitness content does not usually require a higher rating, but confirm during submission.

---

## 10. Monetization (suggested, adjustable)

- **Free:** unlimited routines, logging, the exercise library, basic charts, basic muscle volume, and CSV export. Routine count is never capped.
- **Pro (one-time purchase or yearly subscription, to be decided):** advanced charts (recovery overlays, monthly reports), auto-progression, Apple Watch app, rehab mode, progress photo comparison, and HealthKit readiness card.
- Recommended: keep rehab mode and data export free. Charging for safety features or for a user's own data would hurt trust, and it is a sensitive area.
- Use StoreKit 2 with a restore purchases button. Do not gate basic logging behind a paywall.
- Do not show ads.

---

## 11. Non-functional requirements

- **Offline:** every core feature works with no network connection.
- **Performance:** logging a set saves in under 100 ms. App launch to Home in under 2 seconds on a 3-year-old iPhone. Charts with 2 years of data render in under 1 second.
- **Reliability:** no data loss when the app is killed mid-workout. Save every set immediately.
- **Accessibility:** Dynamic Type, VoiceOver labels on all controls, sufficient color contrast, and no information conveyed by color alone (add icons or text to the under/in/over target states).
- **Localization:** English first. Use String Catalogs so other languages can be added. Units and dates are localized.
- **Dark mode:** supported throughout.
- **Large screens:** supported on iPad with a sidebar layout (optional for version 1).

---

## 12. Testing

- **Unit tests:** progression rules, volume calculation, RPE and RIR conversion, 1RM formula, rehab enforcement (load caps, pain stops, red flags), and unit conversion (no rounding drift on round trips).
- **Integration tests:** SwiftData migrations, HealthKit import with mock data, and WatchConnectivity queueing and merging.
- **UI tests:** log a full workout, create a routine, enter a rehab check-in with a red flag, and export a backup.
- **Manual device tests:** HealthKit on a real iPhone, Apple Watch workout session with heart rate, rest timer while locked, photo capture and deletion, and iCloud sync off and on.
- **Test data:** include a seed dataset (2 years of fake workouts) for charts. Never ship seed data in the production build.

---

## 13. Naming and branding

- Do not use the name "Strong" or "Hevy" or any other existing app's name, logo, or colors. Check App Store and trademark databases before finalizing a name.
- Suggested placeholder: **"[APP NAME]"** (the user chooses). Keep the name and icon generic and original.
- Icon: a simple, original mark. No stock fitness imagery that could be confused with an existing app.

---

## 14. App Store submission checklist

1. Apple Developer Program membership (paid annual fee).
2. Mac with Xcode (current version). The builder must provide an Xcode project that compiles without errors.
3. App ID with HealthKit capability enabled, plus iCloud/CloudKit capability if sync is used.
4. Privacy policy URL (a static page the developer hosts, or a Notes/Google Doc link). This is the one page the developer may host, and it must not collect user data.
5. App Privacy questionnaire in App Store Connect (see section 9).
6. HealthKit usage descriptions in Info.plist: NSHealthShareUsageDescription and NSHealthUpdateUsageDescription. Also NSCameraUsageDescription and NSPhotoLibraryAddUsageDescription if used.
7. Screenshots for iPhone (required sizes) and Apple Watch.
8. App description, keywords, and support URL.
9. Test on real devices, including an Apple Watch.
10. TestFlight beta before public release.
11. Review notes for Apple: explain that health data stays on device, and how to test rehab mode with sample data.
12. Pricing and subscription setup, if used.

---

## 15. Build order (milestones)

1. **Foundation:** SwiftData models, exercise library seed data, basic app shell with tabs, unit settings.
2. **Logging:** start and finish a workout, add sets, rest timer with background notifications, edit and delete, history list.
3. **Routines and muscle volume:** routine editor, weekday scheduling, muscle weights, weekly volume view, goal defaults.
4. **Progression and effort:** RPE and RIR entry, progression suggestions with reasons, accept or dismiss.
5. **Charts:** exercise charts, 1RM, volume load, muscle trends.
6. **Measurements and photos:** measurement log and trends, photo capture with private storage, timeline and comparison.
7. **HealthKit:** permissions, daily snapshot, readiness card, workout import and write.
8. **Rehab mode:** plan, phases, restrictions, prescriptions, check-ins, red flags, milestones, audit log, and export.
9. **Apple Watch:** workout logging, heart rate, WatchConnectivity sync.
10. **Backup, import, iCloud sync:** JSON backup and restore, CSV export, optional CloudKit sync.
11. **Monetization:** StoreKit 2 products, paywall, restore purchases.
12. **Polish and submission:** accessibility, localization, testing, privacy labels, TestFlight, App Store submission.

---

## 16. Open questions to verify before or during the build

1. **Fitbit Air to Apple Health:** does the Google Health app write Fitbit Air data (heart rate, HRV, sleep) to Apple Health on iPhone? Test with the real device. This decides whether a direct Fitbit integration is needed.
2. **Strong and Hevy CSV export formats:** confirm on real exports before building an importer.
3. **Volume and rep-range defaults:** the starting ranges in section 5 are estimates. Check them against current evidence or a coach before shipping, and make them clearly editable.
4. **Progression rules:** the defaults in section 3.4 are starting rules. Test them with real sessions and adjust.
5. **Fitbit Air specs:** reviews disagree on water resistance and other details. The app doesn't rely on these, but check before marketing claims.
6. **Heart rate accuracy in the gym:** reviews say wrist heart rate is weaker during lifting. Show the caveat in the app.
7. **Monetization and pricing:** decide the paid tier and price.
8. **App name:** check trademarks and App Store availability.
9. **Clinician-facing export:** confirm the format your PT would find useful (PDF or CSV).
10. **Age and sensitive content:** photos and body measurements are sensitive. Confirm the privacy wording and the rating with Apple's current guidelines.

---

## 17. Medical and safety disclaimer (required text)

Show this on first launch, in the rehab section, and in the App Store description:

> This app records and tracks your training, measurements, and recovery. It does not provide medical advice, diagnosis, or treatment. If you are recovering from an injury or surgery, follow the instructions of your surgeon, physical therapist, or other clinician. Rehab limits entered in this app should come from your clinician. Stop any exercise and contact your care team if you have severe pain, sudden swelling, a feeling that a joint is giving way or locking, or any new injury.

---

## 18. What the user should do next

1. Get an Apple Developer account and a Mac with Xcode, or find a developer who has them.
2. Give this document to the building AI, along with the instruction to start with milestone 1 and to list every choice in `DECISIONS.md`.
3. Test the Fitbit Air and Apple Health connection on a real phone before milestone 7.
4. Share the rehab plan requirements with your PT so the restriction model matches what they actually prescribe.
5. Use TestFlight for beta testing before any public release.

---

## Prompt to give the building AI (copy and paste)

> Build the iOS app described in the attached GYM_APP_SPEC.md. Follow the constraints in section 0. Use Swift, SwiftUI, SwiftData, HealthKit, Swift Charts, PhotosUI, WatchConnectivity, and StoreKit 2. Build in the milestone order in section 15. For each milestone, produce a compiling Xcode project, unit tests for the logic, and a short summary of what works and what doesn't yet. Record every decision you make that the spec does not settle in DECISIONS.md. Do not add a server, backend, analytics SDK, or any third-party service that collects user data. Start with milestone 1 and stop after it so I can review.
