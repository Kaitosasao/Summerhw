# How this app is put together

A gym log that runs as a web app from the iPhone Home Screen. There is no server and no account: everything the user logs lives in the phone's own database. The only outside service it ever talks to is Google Health, and only if the user connects it.

The product spec is `../GYM_APP_SPEC.md` (written for a native app; Apple Watch, HealthKit, App Store and payments don't apply here). Choices the spec leaves open are in `DECISIONS.md`.

## Commands

```
npm run dev         start it locally
npm run check       types, lint and tests: all three must pass
npm run build       writes the finished app to ../docs, which GitHub Pages publishes
```

While developing, `window.dev` in the browser console has helpers: `await dev.seed({ months: 24, rehab: true })` fills the app with made-up data and `await dev.clear()` wipes it. Reload afterwards.

## Folders

| Folder | What's in it | May import |
|---|---|---|
| `src/domain` | The rules: progression, volume, records, rehab limits, dates, units. Pure functions, no React, no database. | nothing else |
| `src/library` | Built-in exercises and starter programs. | domain |
| `src/data` | The database. `stores.ts` for reading, the other files for writing. | domain, library |
| `src/ui` | Buttons, fields, lists, sheets, notices. Import from `@/ui`. | domain, app/router |
| `src/charts` | Line and bar charts. Import from `@/charts`. | domain, ui |
| `src/features/*` | The screens. One folder per part of the app, each with a `routes.tsx`. | all of the above |
| `src/app` | Frame, tabs, router, start-up, updates, sound. | all |
| `tools` | Build plugin and made-up data. Never shipped. | |

## Rules that keep it working

**Data**
- Weights are kilograms, lengths centimetres, moments epoch milliseconds, days local `'YYYY-MM-DD'` strings. Convert only when showing or typing, with `domain/units.ts` and `domain/dates.ts`. Never use `toISOString()` for a day.
- "Not set" is `null`, never `undefined`.
- Read with the hooks in `data/stores.ts`. They're live: write to the database and every screen follows. Hooks for bigger lists return `undefined` for a moment the first time; show nothing or a quiet placeholder then, not an empty state.
- Write only with the functions in `data/*.ts`. A write that reads first belongs in one transaction, wrapped in `withDatabase`.
- Save right away. Never keep something the user logged only in memory.
- Deleting: show a toast with Undo if the data function returns one, otherwise `confirm()` first.
- Never add a unique secondary index, and never edit a shipped `version()` in `data/db.ts`: add a new one.
- Every change to a rehab plan goes through `data/rehab.ts` with a line for the history.

**Screens**
- Every screen is `<Screen title back>`. Main tabs leave out `back`.
- Build from `@/ui` first. Only write new CSS for something the kit doesn't have, in a CSS module next to the component, using the variables in `ui/tokens.css`. No hex colours, no inline pixel soup.
- Colour means something or it isn't used: green = done or on target, amber = careful, red = stop, blue = measured data. Always pair it with a word or an icon.
- Big numbers and titles use the `display` class, numbers in columns use `num`.
- Tap targets are at least 44 px high. Every icon-only button has a label.
- Handlers that write wrap the call in `attempt('Couldn’t save the note.', () => ...)`, so a failure is shown.
- Keep state that should survive going back (tabs, filters) in the address with `useQueryState`.
- Must work at 320 px wide, with large text, in light and dark, and by keyboard and VoiceOver.

**Words**
- Write for the person lifting: short, plain, sentence case, no jargon without a hint. A button says what it does ("Delete workout"), and the toast afterwards says the same ("Workout deleted").
- Errors say what happened and what to do. Empty screens say what goes there and offer the first step.
- Use ’ and “ ”. No exclamation marks, no emoji, no em dashes.
- Never claim the app knows how close to failure a set was: effort is the user's own rating. Never diagnose, never say something is safe, healed or cleared.

**iPhone**
- Newest features allowed: Safari 16.4. No `toSorted`, no `Object.groupBy`.
- The page never scrolls, only the middle of a `Screen`. Never use `100vh` or fixed bars.
- Text fields are at least 16 px. Numbers use `NumberField`, never `type="number"`: some keypads type a comma.
- Never `<a download>` in the installed app, it traps the user in a preview. Use `navigator.share({ files })`, built before the tap that shares it.
- Timers and countdowns are worked out from timestamps, because the phone freezes the app in the background.
- No vibration, no notifications while the phone is locked: a web app without a server can't do those.
- IndexedDB can lose its connection after a long sleep. `withDatabase` and `live.ts` handle that; don't call `db` outside them.

## Adding things

- **A screen:** add it to the `routes.tsx` of its feature. Put fixed paths before ones with `:params`. `bare: true` hides the tab bar.
- **A setting:** add the field to `Settings` in `domain/types.ts` and its default in `domain/settings.ts`. Older data gets the default by itself.
- **A table:** new `version()` in `data/db.ts`, add it to `TABLE_NAMES`, and it's part of the backup.
- **A new app version:** `npm run build`, commit `../docs`, push. Phones offer the update the next time the app is opened.
