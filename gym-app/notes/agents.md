# Working on this app: read this first

You are one of several agents building a gym-log web app at the same time, each in its own folders. The person it's for asked for high quality ("make no mistake"). It will be used every day on a real iPhone, opened from the Home Screen, with no server.

The project is `/home/user/Summerhw/gym-app`. Read these before writing anything:
1. `ARCHITECTURE.md`: folders and rules. Follow every rule in it, including the ones about wording.
2. `src/domain/types.ts`: the data model, and the domain modules your part needs. Most calculations already exist in `src/domain`, with tests: reuse them, don't rewrite them.
3. `src/data/stores.ts` (reading), and the write functions in `src/data/*.ts` your part needs.
4. `src/ui/index.ts` and the components behind it. Build from these. `src/ui/tokens.css` has the colours, spacing and type sizes.
5. `src/charts/types.ts` and `index.ts` for charts and the body map (another agent is building these; code against the types even while they're placeholders).
6. The parts of the product spec named in your task: `/home/user/Summerhw/GYM_APP_SPEC.md`.
Research notes, when relevant: `notes/` has `ios-facts.md`, `evidence.md`, `import-formats.md`.

## Boundaries
- Only create or edit files in the folders your task names. Other agents are editing the rest right now. If something shared is missing or wrong (`src/ui`, `src/domain`, `src/data`, `src/app`), work around it in your own folder if you sensibly can, and list the change you'd like in your report. A new pure domain module or data module named in your task is fine.
- Don't install packages, don't change package.json, and don't run git commands that change anything (no add, commit, stash, checkout, reset). Reading with git is fine.
- Don't build into `../docs`. If you need a production build, use `npx vite build --outDir <a folder in the scratchpad>`.
- The repository is public. Never write anything personal about the user into code, comments or sample text.
- Don't ask the user anything. Pick the simplest option that satisfies the task, and mention the choice in your report.
- Don't start other agents.

## Look and feel
Calm, precise, quick to use with one hand between sets. Chalk and graphite, colour only where it means something. Big numbers in the condensed display face (`className="display"`). Generous touch targets, few words, no decoration for its own sake. The most important thing on a screen is obvious at a glance and everything else is one tap away. Don't invent new visual styles: reuse the kit, so all screens feel like one app. Avoid cards inside cards, walls of small grey text, and all-caps labels.

## Checking your work
- Types: `npx tsc --noEmit` (errors in other agents' folders are theirs, ignore them; yours must be zero). Lint: `npx oxlint --deny-warnings <your folders>`. Tests: `npx vitest run <your folders>`. Write tests for logic, not for markup.
- Look at every screen you build. Start `npx vite --port <your port> --strictPort` in the background (your port is in the task), then use Playwright, which is already installed (`const { chromium } = require('playwright')` from any .cjs file; never install it or its browsers). Use a 390 x 844 viewport, `hasTouch: true`, `isMobile: true`. Fill the app with made-up data first: `await page.evaluate(() => window.dev.seed({ months: 14, rehab: true }))`, then reload. Navigate with `page.goto('http://127.0.0.1:<port>/#/your/path')`.
- Check: light and dark (`colorScheme`), 320 px wide, large text (set `document.documentElement.style.fontSize = '23px'`), an empty app (after `window.dev.clear()` set `onboardedAt` in the settings row so you get past the welcome screen), long names, and lots of data (24 months). View the screenshots yourself and fix what looks off: overlaps, clipped text, weak hierarchy, awkward gaps.
- Click through the real flows with Playwright and check what ends up in the database (`window.dev.db`). Watch the browser console: no errors or warnings.
- Keep temporary scripts and screenshots in `your session scratchpad`, never in the project. Keep each check script under about a minute.
- Stop the dev server you started when you're done, by its own process or task id. Don't kill processes by name: others are running the same programs.

## Report
End with a short report in plain language: what you built (screens and files), choices you made, what you checked and the results (real numbers, including anything that fails), what you didn't do or couldn't check, and changes you'd like in shared files. Be honest about gaps: an unreported problem is worse than a reported one.
