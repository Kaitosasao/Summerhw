# Decisions

**A web app on the Home Screen, not an App Store app.** An installed iPhone app needs a paid Apple account or a new install every 7 days. A web app needs neither. The price: no Apple Health, no alerts while the phone is locked.

**No server.** All data is in the browser's own database on the phone. So backups are up to the user, and the app reminds them.

**Fitbit data straight from Google Health.** The user registers their own free Google client ID, because an app without a server can't keep a shared secret. Google gives access for about an hour per sign-in and no way to renew it, so getting data is a button and not automatic. The key never goes into a backup.

**Estimated one-rep max: Epley, only up to 10 reps.** Above that the estimates drift too far apart to compare.

**Weekly sets: 10 to 20 per muscle as a starting point, editable.** Sets where a muscle only helps count as half. The sources are in `notes/evidence.md`.

**Suggestions never push.** The app suggests the next weight or reps, always says why, and never changes a plan by itself. A lighter week is suggested, not forced. Recovery numbers inform; they don't change workouts.

**Goals are per muscle.** Legs can be on strength while the upper body is on size. Suggestions, rep ranges and progress follow each muscle's own goal.

**Rehab limits come from the clinician only.** The app never invents one. Making a plan stricter is one tap. Allowing more, including pausing or finishing an active plan, needs "my clinician agreed" with a reason, and is kept in a history. Phases never move on by themselves. Left against right is shown without a pass or fail. Warnings stay until the user says they contacted their care team.

**Photos stay as they are.** They're made smaller, turned upright and stripped of hidden details such as location. The app doesn't judge bodies: the user picks what to bring up.

**One axis per chart, a table for every chart.** Colours aren't the only way to tell lines apart.
