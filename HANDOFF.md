# Handoff: where the gym web app stands

Read this first when picking the work back up. Branch: `claude/intelligent-rubin-mprrq7`.

## State
- Every feature is built: workouts, routines, programs, 267 exercises, history, progress, goals, body measurements and photos, rehab, Fitbit data through Google Health, backup, import.
- `../docs` holds the built app (`npm run build` from `gym-app/`). GitHub Pages is not on yet; the user has to do that by hand.
- Tried in a browser: every main flow, with sample data, and the whole Google sign-in and sync against a pretend Google.
- Never tried: a real iPhone, a real Google account, a real Strong or Hevy export.

## Next steps
1. Fix whatever the user finds on the real phone. Things to check there: data kept after a restart, backup file reaches Files and restores, no gap after the keyboard closes, beep over music, photo the right way up, Google sign-in returns to the app.
2. After any change: `npm run check`, `npm run build`, commit `gym-app` and `docs` together.

## Commands
- Types: `npx tsc --noEmit` (from `gym-app/`)
- Lint: `npx oxlint --deny-warnings`
- Tests: `npx vitest run`
- Dev: `npx vite --host 127.0.0.1`; in the browser console `await dev.seed({ months: 14, rehab: true })`

## Things not to forget
- The public repo must hold nothing personal. No names, no health details in code, commits, or briefs.
- `../docs` is what GitHub Pages publishes: only commit a build that was tried.
- Old health wording from an early spec commit (e63351d) remains in git history. Erasing it needs a force-push, which needs the user's approval first.
- The user can't enable GitHub Pages from here; they do it by hand (Settings → Pages → branch, folder `/docs`).
- Google sign-in is untested: it needs the user's own Google Cloud client ID. Say so in the report.
- Don't install Playwright again; use the preinstalled one. Stop only processes you started.
