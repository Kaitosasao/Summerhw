# Handoff: where the gym web app stands

Read this first when picking the work back up. Branch: `claude/intelligent-rubin-mprrq7`.

## State
- Pushed: data layer, app frame (tabs, install screen, updates, sound, wake lock), build config with offline service worker, made-up sample data (`tools/`), shared wording helpers (`src/domain/describe.ts` with tests), file save/pick and muscle picker (`src/ui/files.tsx`, `MusclePicker.tsx`).
- Not written yet: the exercise library. `src/library/` is empty. The library agent was stopped before it wrote anything, so it has to be written again. Until it exists, `tsc` and the data tests fail on the missing module. A stand-in is at `/tmp/claude-0/s/612666983395/scratchpad/stublib/exercises.ts` (scratch only, not in the repo).
- Not yet run: a build, a browser test, any real-device check.

## Next steps, in order
1. Write `src/library/exercises.ts` (exports `LIBRARY`, `LIBRARY_BY_ID`; 150–190 exercises of the `LibraryExercise` type in `src/domain/types.ts`; use the name lists in the scratchpad `names/strong_names.txt` and `names/hevy_names.txt` for aliases), `src/library/programs.ts` (`PROGRAMS`, five starter programs), and `src/library/search.ts` (`searchExercises`, `matchExerciseName`). Add a small test file. Commit as soon as `npm run check` passes.
2. Write the remaining app shell: `routes.tsx` for each feature already has stubs; replace them as the screens get built.
3. Build the workout screen, Today and welcome steps (task #7): number pad, rest dock, set rows, suggestions, rehab stops, summary, edit mode.
4. Write `DECISIONS.md`, `README.md` (simple set-up steps: turn on GitHub Pages from the branch, open in Safari, Add to Home Screen first), and third-party licences.
5. Feature screens (routines, history, progress, body, rehab, Google Health sync, backup and import). Briefs are in the scratchpad `briefs/`: `common.md` (rules for any agent), `google-health.md`, `import-formats.md`, `ios-facts.md`, `evidence.md`. Give each agent exclusive folders.
6. Verify: `npm run check`, `npm run build` into `../docs`, Playwright run in Chromium and WebKit, independent review, fixes.

## Commands
- Types: `npx tsc --noEmit` (from `gym-app/`)
- Lint: `npx oxlint --deny-warnings`
- Tests: `npx vitest run`
- Dev: `npx vite --host 127.0.0.1`; in the browser console `await dev.seed({ months: 14, rehab: true })`

## Things not to forget
- The public repo must hold nothing personal. No names, no health details in code, commits, or briefs.
- Don't touch `../docs` until the build is verified; it's what GitHub Pages publishes.
- Old health wording from an early spec commit (e63351d) remains in git history. Erasing it needs a force-push, which needs the user's approval first.
- The user can't enable GitHub Pages from here; they do it by hand (Settings → Pages → branch, folder `/docs`).
- Google sign-in is untested: it needs the user's own Google Cloud client ID. Say so in the report.
- Don't install Playwright again; use the preinstalled one. Stop only processes you started.
