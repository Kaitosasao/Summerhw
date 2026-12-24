# Strong and Hevy CSV exports (research, Dec 2026)
Find columns by header NAME, never by position. Read UTF-8, strip BOM, allow CRLF, line breaks inside quotes, a "sep=" first line. Pick the delimiter from the header line (comma, semicolon, tab).

## Strong, four layouts
A (classic iPhone, comma, NO unit anywhere: must ask kg or lb):
Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE
  row: 2020-12-30 18:51:52,"Evening Workout",2h 38m,"Snatch (Barbell)",1,40.0,3,0,0,"","",
  Duration "2h 38m", "1h", "46m". Reps/seconds may be "8.0". Distance unit unknown: ask/assume from the unit choice (km or mi). An older variant ends "...RPE,Workout Duration".
B (Android, semicolon, unit columns per row):
Date;Workout Name;Exercise Name;Set Order;Weight;Weight Unit;Reps;RPE;Distance;Distance Unit;Seconds;Notes;Workout Notes;Workout Duration
  Weight Unit "lbs", "kg" or empty; Distance Unit "mi.", "km" or empty (strip punctuation).
C (6.x, semicolon, all quoted): "Workout #";"Date";"Workout Name";"Duration (sec)";"Exercise Name";"Set Order";"Weight (kg)";"Reps";"RPE";"Distance (meters)";"Seconds";"Notes";"Workout Notes"
  Unit is in the header (kg or lbs). Decimal commas such as 45,36 occur. "Workout #" gets renumbered: never use it as an id or as the name.
D (newest, Dec 2026, comma): Date,Timezone,Workout,Workout Duration (s),Group,Exercise,Set,Weight (kg),Reps,RPE,Distance (m),Duration (s),Rest Timer (s),Workout Notes,Exercise Notes   (or "Weight (lb)", "Distance (ft)")
  "Duration (s)" is the SET's time, "Workout Duration (s)" the session's. Timezone like "Europe/Warsaw (+01:00)".
Dates: "YYYY-MM-DD HH:MM:SS" local time, the workout start repeated on every row. Phones on a 12-hour clock may write "h:mm:ss am/pm" with U+202F before am/pm: turn U+202F and U+00A0 into plain spaces first.
Set Order / Set: 1,2,3...; W = warm-up, D = drop set, F = failure (a working set taken to failure: RPE 10 if no RPE given). "Rest Timer" rows: skip. "Note" rows: attach the text to the exercise.
Bodyweight: weight 0 or blank with reps. Assisted exercises ("(Assisted)" in the name): positive number = help, store as negative load. Weighted: added load only. Timed: Seconds filled, rest 0 or blank. Cardio: Distance and Seconds.
RPE 6 to 10, blank when not logged; parse as decimal. Silly durations exist (83h): cap.
Headers may be translated (German "Datum", "Gewicht"): say "switch Strong to English and export again".
Body measurements are a separate file (Date, Measurement Type, Value, Unit, Source): reject with a clear message (or import weight if easy).
Export on iPhone: Profile tab, gear, Data Management (or directly in Settings), Export Workouts. File strong_workouts.csv. Free.

## Hevy, one layout (14 columns, comma, quoted)
"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"
  or weight_lbs / distance_miles; each switches separately.
  row: "Morning workout","22 Dec 2025, 08:00","22 Dec 2025, 08:37","","Pull Up (Assisted)",,"",0,"normal",21,10,,0,8.5
Dates, no seconds, no zone: app "22 Dec 2025, 08:00" (24 h; day with or without leading zero; month word in the app's language), website "Oct 13, 2026, 9:50 PM" (maybe U+202F), German "26.01.2024, 18:03", Japanese "2024/01/26 18:03". If the month word isn't English say "switch Hevy to English and export again".
set_type: normal, warmup, dropset, failure. Do not rely on set_index; use row order. Blank = not recorded, 0 also occurs.
Assisted: positive = help, store negative. Built-in names are exported in the app's language.
Export: Profile, Settings, Export & Import Data, Export Data, Export Workouts. Free.

## Rules
Group rows by start time + workout name; use the same key (plus source) as importKey to skip duplicates on re-import. Match names ignoring case through library/search.ts matchExerciseName. Unmatched names become custom exercises unless the user maps them. Never drop rows silently: show counts. Strong's own size guide: 3,000 workouts.
Name lists: names-strong.txt and names-hevy.txt in this folder
Write your own made-up fixtures from these headers.
