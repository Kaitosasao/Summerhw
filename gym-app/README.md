# Gym app

A gym log for your own iPhone. No server, no account, no App Store, no cost. Everything you log stays on your phone.

## Put it on your iPhone

1. **Publish it (once).** On GitHub, open this repository, then **Settings → Pages**. At **Source** choose **Deploy from a branch**. Pick the branch that has the `docs` folder and the folder **/docs**, then press **Save**. After a minute or two the page shows your address.
2. **Open that address in Safari** on your iPhone.
3. Tap **Share → Add to Home Screen → Add**. Do this before you log anything: Safari and the Home Screen app keep separate data.
4. Open it from your Home Screen.

It works without internet after the first time you open it. The page itself is public, but it's an empty app: your workouts, photos and health data are never uploaded.

## Get your old workouts in

**Settings → Import from another app.** Export a CSV from Strong or Hevy, save it to Files, and choose it there. Nothing is saved until you've seen what's in it.

## Fitbit data

**Body → Health → Connect Fitbit data** shows every step, with copy buttons. It takes about 15 minutes, once, and is easiest on a computer. Google asks you to sign in again now and then, because without a server the app only gets access for an hour at a time.

## Make backups

There's no copy anywhere else. If you delete the app or lose the phone, the data is gone. **Settings → Backup** saves one file with everything; keep it in iCloud Drive. The app reminds you.

## What it can't do

- Alert you when the phone is locked or you're in another app. The rest timer beeps and keeps the screen on while the app is open.
- Beep when the phone is on silent.
- Update by itself in the background. Open it with internet now and then.
- Tell from your heart rate how close to failure you were. No watch can; you type in how many reps you had left.

It doesn't replace a doctor or physiotherapist. The rehab part only keeps to the limits you type in.

## For developers

```
npm install
npm run dev      # then, in the console: await dev.seed({ months: 6, rehab: true })
npm run check    # types, lint, tests
npm run build    # writes ../docs, which GitHub Pages publishes
```

`ARCHITECTURE.md` explains how the code is laid out, `DECISIONS.md` why things are the way they are.
