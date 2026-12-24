# Changelog

All notable changes to Rep Reactor are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [2.4.0]

### Added
- **One tap logs and rates a set.** Tap the number of reps you had left (0, 1, 2, 3, 4+ or Fail). The notification has the same buttons, and the watch offers them during the rest after a set. Settings can ask on every set, on the last set of each exercise, or never.
- **Earned weight increases are filled in**, with one tap to keep the old weight.
- **The watch counts and logs sets by itself.** It starts listening ten seconds before rest ends, notices the set, counts it, and shows a seven-second countdown before logging. A count more than two reps from the plan waits for a tap. It is on by default, can be turned off on the watch, and is not offered for leg machines, ab exercises or single-side work, where the wrist does not show the reps.
- **Substitutes on the exercise.** "Taken?" lists three alternatives, starting with what you used in that place before. One tap swaps and one tap undoes.
- **Supersets.** Pair an exercise with the next one from its menu. Sets alternate, rest comes after each round, and the routine remembers the pair.
- **Rest time per exercise.** Set it in the exercise menu, or accept the offer after adding time to a rest.
- **Volume up logs the set** on the workout screen, if turned on in Settings. Holding it still raises the volume.
- **Gym tag.** Write a blank NFC tag from Settings. Touching it starts today's workout.
- **Plates per side** for barbell exercises, with your own bar weights and plates.
- **Lighter weeks.** Today suggests one when at least half of four or more regular lifts have stalled for three sessions. The weights stay, the sets are halved, and the week does not affect later suggestions.
- **Progress photos** with a side-by-side comparison and the measurements of those days. They stay in the app's private storage.
- A project page in `docs/`, with a tour, a set logger to try and the test results.
- **Automatic encrypted backup**, weekly, to a folder you choose. The four latest copies are kept.

### Changed
- An increase needs a rating of at least one rep in reserve on the last set. Earlier sets may be unrated. Before, every set had to be rated.
- The last set logged shows the energy scale at once, and tapping it finishes the workout.
- The log buttons stay in view and in the same place from set to set. Suggestions and substitutes moved below them.
- The app keeps a single window. Opening it from a shared file or a tag no longer starts a second copy with its own data.

### Fixed
- The second half of a double tap could open the set that had just been logged.
- Changing a weight and changing it back on the notification or watch lost its "set by hand" mark.
- The old wrist counter missed or doubled most sets. On 231 recorded sets it was within one rep for 21%, even with the start and end given.

## [2.3.0]

### Added
- **Goals with forecasts.** Set a target for a lift, your weight, a body measurement or workouts per week. Each goal shows the trend, the date range it points to, the pace your own date needs and the next step. A forecast appears once there is enough data (for example four weigh-ins over ten days) and says so until then. Milestones at 25, 50, 75 and 100% are celebrated.
- **Safer weight goals.** A target below a BMI of 18.5 is refused. A date that needs more than 1% of body weight a week offers a gentler one.
- **Body page.** Twelve body measurements with charts, history and goals.
- **Renpho tape over Bluetooth.** Choose the parts, press the button on the tape, and each reading goes to the next part. No Renpho account is used and nothing leaves the phone. The Renpho app must be closed, because the tape accepts one connection.
- **Import measurements from a CSV**, from the Body page or by sharing the file to Rep Reactor. Centimetres, inches, English and Portuguese headings and both date orders are read. Readings already on file are kept.
- **Short on time.** Starts the first four exercises of the routine with two sets each.
- Records are announced as you log, and the workout screen shows how many reps would set one. Today shows the week's progress, what is ready to go up and a recap of last week.
- Settings has sex and measured maximum heart rate, and can hide the workout on the lock screen.

### Changed
- **The notification and watch always follow the exercise you open.** Before, a set left running in another exercise held them there.
- **Calories were rebuilt.** The estimate covers the whole session, rests included, at 3.5 METs (5 for squats and deadlifts) above resting, and shows a range. The old one counted only the seconds under load and fell when heart rate was known. Phone and watch now show the same figure.
- **Heart-rate zones** can use your measured maximum in place of 208 − 0.7 × age. Without either, no zone is shown. Before, a missing age was taken as 30.
- **Estimated 1RM** is limited to sets of up to ten reps to failure, reps in reserve included.
- The strength projection is fitted to your last sessions. Before, it always promised at least 2.5% more, even when the lift was falling.

### Fixed
- "Lowest HR" of the day was used as resting pulse.
- Rep Reactor's own workouts, written to Health Connect, could be linked back to themselves.
- Buttons and the rest clock broke in the middle of a word on 320-pixel screens.

### Security
- A crafted backup file could place markup in a report. Restored files are now rebuilt from a list of known fields and types, and `tests/security.py` tries markup in every field on every page.
- Shared files are accepted only as `content:` addresses from other apps, up to 4 MB, and need confirmation.
- The page policy also blocks forms, frames and workers. The watch installer refuses clear-text web traffic.
- GitHub Actions are pinned to commit hashes. The build records library checksums on its first run and stops if one changes.

## [2.2.0]

### Added
- **Log sets from the notification.** The workout notification shows the exercise, the set, last time's result and the rest countdown. Change the weight and reps with − and +, tap **Log**, add 30 seconds, skip the rest, undo, move to the next exercise or type `55 x 8`. The app stays closed, and the buttons work on the lock screen.
- **Rest starts by itself** when a set is logged and the phone vibrates when it ends. Both can be turned off in Settings.
- **One-tap logging in the app.** One exercise and one set are open at a time, filled in with your last weight and reps. The app moves to the next exercise after the last set. Hold − or + to change faster, swipe to change exercise, and undo from the message at the bottom.
- **Start in one tap** from the home-screen widget, a long press on the app icon, the daily reminder or the routine list. The screen stays on during a workout.
- **Watch app rebuilt.** Reps start at the plan instead of 0, so most sets need one tap. The bezel or crown changes the reps or the weight. Sets are stored on the watch until the phone confirms them. Pulse, rep counting and the rest vibration continue with the screen off. The phone opens the watch app when a workout starts.
- **Watch Installer finds the watch.** Type the six-digit code once. The address and ports are found on the network, and later updates need no code.
- `build-all.sh` builds, checks and optionally installs all three APKs. A GitHub Actions workflow does the same with the key in repository secrets.

### Changed
- Typing a weight no longer logs the set. Log it with the button or Done on the keyboard.
- Energy ratings are one tap, and tapping the closing rating finishes the workout.
- Taps during a workout save only the workout. The full history is written when something else changes.
- Health records are indexed by type and date.
- Back on the first screen returns to the phone while a workout is running. The exit question remains at other times.

### Fixed
- **Start rest** and **Log set** in the old notification wrote to a field that nothing read, so rest never started.
- "vs last" compared a workout with whichever one came before it. It now uses the same routine.
- A workout left open overnight counted every hour until it was closed. It now ends at its last set.
- Respiratory rate, resting energy and skin temperature were added up over the day instead of averaged. Import again to correct saved days.
- A walk or ride that touched a workout could be linked to it and supply its heart rate.
- A plain-text Gemini reply appeared as "undefined".
- The watch could not reach the ninth exercise of a routine.
- The app closed when Android stopped its web view. It now reopens the page.
- Body Battery repeated its headline as the first bullet, and long weights were cut off.
- The privacy text said Health Connect access was read-only, although workout sync writes to it.

### Added
- **Share Card Studio with custom photo:** Reactor Reports now include a **Share card** generator rendering 4:5 or 1:1 PNG workout cards with your total load, animal comparison doodle, sets, duration, calories, PRs, and focus muscles—with support for adding your own gym photo and adjusting background dim.
- **Bigger animal doodles & PR celebration banner:** Enlarged the animal comparison illustrations inside Reactor Reports and added a highlighted Personal Best banner when new records are hit.
- **Upgraded Wear OS companion:** Added card-styled controls, set progress dots, live HR zone color pill (`Z1–Z5`), RIR/Fail cycling right on the wrist, exercise switching (`‹` / `›`), rest countdown arc with `+30s` / `Skip` and completion haptic, and haptic ticks on auto-counted reps.
- **Expanded Health Connect & workout write-back:** Added `TotalCaloriesBurned`, `BasalMetabolicRate` (used for calorie estimates when present), `RespiratoryRate`, `ElevationGained`, and `SkinTemperature` (API 35+), plus opt-in **Sync to Health Connect** (`WRITE_EXERCISE` + `WRITE_ACTIVE_CALORIES_BURNED`) on Reactor Reports.
- **Lifter Rank / XP, e1RM & Push/Pull/Legs balance:** Added XP level progression and next-to-unlock trophy progress on Today, Estimated 1RM (`e1rm`) in Progress lift trends and Report top lift, and weekly Push/Pull/Legs balance + volume delta on Progress.

### Changed
- **Performance optimizations:** Single-pass `O(N)` `countAllRecords` for lifetime PRs, single `recentDays()` computation per Today render, and averaged daily aggregation for `hrv`, `oxygen`, `vo2`, `bmr`, `respiratory`, and `skinTemp`.
- **Cross-platform `build.sh`:** Handled CRLF line endings, Windows path conversion, and `.bat` SDK tools when building on Windows Git Bash.

## [2.1.1] - 2026-12-17

### Added
- **Swipe between tabs:** Drag left or right on any main tab (`Today`, `Train`, `Calendar`, `Progress`, `Recovery`, `History`) to slide smoothly to the adjacent tab with a subtle haptic tick, while preserving Android's screen-edge back gesture and vertical scrolling.

## [2.1.0] - 2026-12-17

### Added
- **Per-exercise effort trend graphs & PB trophies:** Inside the Workout Log on Reactor Reports, each exercise now displays an XY trend chart comparing total lifted load (or reps) across recent sessions with a dashed projected next-session trend and a **🏆 PB** badge whenever that exercise hit a personal best.
- **Load + body-condition calorie fallback:** `estimateSessionCalories()` now estimates active calories for every set using lifted weight, reps, exercise type, and your body profile (Mifflin-St Jeor) whenever heart-rate readings aren't available.
- **Haptic feedback across the app:** Added native Android haptic feedback (`VIBRATE`, `VibrationEffect`) for tab switches, set logging, buttons, and a celebratory multi-pulse haptic when finishing a workout.

### Changed
- **Collapsible Reactor Report sections:** Both **Estimated active calories** (showing total kcal in the header) and **Workout log** (showing exercise & set count) are now collapsible and start collapsed by default.
- **Richer Workout Overview:** Added a 4-stat overview grid (Est. calories, Pace kg/min, Avg effort /5, Top lift), focus muscles, linked Samsung Health stats, and comparison vs the previous session.
- **Double-back exit gesture:** On the root screen (`Today`), the first back gesture now shows a toast ("Swipe back again to exit") with a light haptic tap; a second back gesture within 2.5 s prompts "Close Rep Reactor?".

## [2.0.0] - 2026-12-17

### Added
- **In-depth Sleep Architecture & AI Sleep Evaluation:** `HealthReader` now captures full sleep stages (Deep, REM, Light, Awake minutes), sleep start/end times, and overnight sleep HRV (`sleepHrv`); Recovery displays a stacked sleep-stage bar, efficiency, sleep RHR/HRV badges, and a dedicated AI sleep evaluation.
- **Interactive Live Workout Notification:** Ongoing workout notifications now show the active exercise & set progress with **`+ Log set`** and **`Start rest`** shortcut buttons.
- **Goals, Streaks & Trophies:** New **Goals & Trophies** card on Today tracking weekly workout goals, active streaks, and milestone/PR trophy badges.
- **Funny Minimal Animal Doodles:** Custom SVG doodles for comparison animals on Reactor Reports, seeded deterministically by day (removing the "Try another comparison" button).
- **Overall Workout Summary & Linked History Badges:** History tiles now show linked Samsung Health HR/calories/activity name, and Reactor Reports display an Overall Workout Summary comparing volume vs the previous session of the same routine.
- **Per-Set Samsung Health HR & Inferred Effort:** Tightened lift HR window resolution to 10 s to correlate Samsung Health heart-rate samples to individual set timestamps, and added an HR + weight baseline effort estimator when RIR or failures aren't logged.
- **Train Tab Feedback Card:** Shows recent exercise feedback (weights, RIR/failures or HR-estimated effort, comparison vs previous workout, and linked Samsung Health average HR).
- **Tab Slide Transitions:** Smooth left/right slide animations when switching between bottom navigation tabs.
- **Back-Gesture History & Exit Confirmation:** Full navigation stack for Android back gestures (including API 33+ `OnBackInvokedCallback`) with a native "Close Rep Reactor?" confirmation dialog on the root screen.

### Changed
- **Time-Aware AI Coaching:** Included `localTime` and per-workout `hoursAgo` in Gemini datasets so AI never gives immediate post-workout advice hours after lifting; added `todayMeals` macro data for food feedback.
- **Sleep-Derived RHR & Daily Snapshot RHR:** Derived resting heart rate from overnight sleep HR (10th percentile) when explicit resting HR records are absent, and ensured RHR & Sleep HRV appear in the Daily Snapshot.
- **Clearer Recovery Windows:** Replaced "Reassess / Easy movement" + dual timestamps with clear **Ready / Light OK / Recovering** badges and a simple **"Rest ~Xh more before next heavy session"** countdown.
- **Broader Samsung Health Auto-Linking:** Automatically merges overlapping Samsung Health workouts (including "Weight machines", "Circuit training", and "Other workout") with Rep Reactor lifting sessions.
- **Phone Day/Night Mode & Crisp Daylight Palette:** Defaulted appearance to `system` (follows phone Day/Night mode) with a crisp white/slate Day Mode palette and matching system bars.
- **Nutrition & Macros:** Added default meal type labels in `HealthReader` and a today's macro strip (kcal, protein, carbs, fat) in Daily Snapshot + Gemini context.

## [1.8.0] - 2026-12-17

### Added
- **AI-Supercharged Body Battery (`Today` tab):** Circular radial Body Battery gauge (0–100) combining a live local readiness/drain model with Gemini AI calibration, trend indicator (`charging` / `steady` / `draining`), a punchy one-line headline, 3 concise actionable bullet points, a habit prompt, and one-tap **Refresh AI** right on Today.
- **Live daytime updates:** The Body Battery adjusts continuously throughout the day as steps, active calories, and workout sets accumulate, and automatically refreshes via Gemini every ~3 hours during daytime hours (`MorningJob`) when both 3-hour refresh and Gemini are enabled.
- **Sprinkled AI insights across the app:** Targeted, concise AI cues now appear in **Train** (lifting/rest cue), **Recovery** (sleep/HR/HRV recovery insight), **Progress** (fuel & habit cue), and the Android home screen **DailyWidget** (`⚡ XX%`).

### Changed
- Upgraded `GeminiCoach.java` to return structured JSON for daily coaching (with plain-text fallback), updated the default model to `gemini-3.5-flash-lite`, increased read timeout to 75 s, and persisted today's structured AI snapshot in `db.coach`.
- Bumped Android phone app to `1.8.0` (`versionCode` `607`), signed with the same `com.repreactor.app` certificate for in-place upgrades and seamless Wear OS pairing.

## [1.7.1] - 2026-12-17

### Fixed
- **Gemini API key validation:** Updated `GeminiCoach.java` to strip whitespace and invisible clipboard characters (`\u200B-\u200D`, `\uFEFF`) and accept printable non-whitespace ASCII API keys (`[!-~]{16,512}`), allowing Google AI Studio keys containing `.` or other valid header characters that were previously rejected with "Check API key".

### Changed
- Bumped Android phone app to `1.7.1` (`versionCode` `606`), signed with the same `com.repreactor.app` certificate as `1.7.0` for in-place upgrades and seamless Wear OS pairing.

## [1.7.0] - 2026-12-17

### Added
- **Health reports & trends:** Weekly, monthly, and yearly summaries across Body, Food, Activity, and Recovery with prior-period comparisons, manual body measurements (weight, waist, chest, hip), and stress check-ins (1–5).
- **Expanded Health Connect imports:** Historical backfill (`READ_HEALTH_DATA_HISTORY`), background refresh (`READ_HEALTH_DATA_IN_BACKGROUND`), and additional metrics (body fat, lean mass, bone mass, body water mass, HRV, SpO₂, VO₂ max, hydration, nutrition, floors climbed).
- **Daily dashboard, widget & morning updates:** Home-screen widget (`DailyWidget`), scheduled morning/daytime background sync (`MorningJob`), and local workout reminders (`WorkoutAlerts`).
- **Optional Gemini coaching:** Local-key-protected Gemini API integration (`GeminiCoach`) with explicit JSON review before sending and optional scheduled morning summary.
- **Google Drive & Excel export:** Multi-sheet XLSX workbook export with charts (`workbook.js`) and optional Google Drive upload via `drive.file` scope (`DriveReports`).
- **Wear OS 1.7 companion & Watch Installer:** Updated Wear OS app (`versionCode` `605`) with watch-side load selection, set timing, and per-set heart-rate metrics, plus the phone-side wireless ADB Watch Installer (`com.repreactor.watchinstaller`, `versionCode` `3`).
- **Signed final release APKs:** Published matched, identically signed `v1.7.0` APKs in `releases/v1.7.0/` (`rep-reactor-1.7.apk`, `rep-reactor-1.7-wear.apk`, and `rep-reactor-1.7-watch-installer.apk`) with `SHA256SUMS.txt`.

### Changed
- Promoted `1.7.0` to the final published production release (`com.repreactor.app`, `"Rep Reactor"`, phone `versionCode` `604`, watch `versionCode` `605`) and removed preview/prerelease instructions from `README.md`.
- Updated `targetSdkVersion` to `36` (Android 16) for phone and Wear OS runtimes.

### Fixed
- **APK installation failure:** Changed `<activity-alias>` `android:targetActivity` for `HealthPermissionUsageActivity` in `AndroidManifest.xml` from relative `.PrivacyActivity` to fully-qualified `com.repreactor.app.PrivacyActivity`. Previously, `aapt2 --rename-manifest-package` left `.PrivacyActivity` unresolved under `com.repreactor.preview`, causing Android's package parser to reject the APK before showing the install dialog.

## [1.5.0] - Baseline (Archived)

### Added
- Local-first Android strength tracker (`com.repreactor.app`, `versionCode` `7`) with English and Brazilian Portuguese localization, light/dark/system themes, double progression, custom routines, exercise library with illustrations, JSON backup/restore, and Health Connect recovery charts.
- Wear OS companion app with workout sync, auto-rep counting, and manual corrections.

## [1.0.1] - Initial Release (Archived)

### Added
- Initial Android release of Rep Reactor (`com.repreactor.app`).
