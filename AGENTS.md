# Rep Reactor contributor guide

Rep Reactor is a local-first Android strength-training tracker with a Wear OS companion. Version 1.5.0 is the handoff baseline. Read the project README and the relevant build script before changing code. Use the checked-out source as the reference for exact interfaces, paths, and dependency versions.
See [README.md](README.md) for the source-recovery baseline and signing limits.

## Where to work

| Area | Starting point |
| --- | --- |
| Phone UI and navigation | `web/index.html`, `web/app.js`, `web/style.css` |
| Workout screen, logging and rest | `web/workout.js` |
| Live workout outside the screen | `web/wear-bridge.js` (`livePayload`, `applyCommand`), `wear/shared/.../LiveSession.java`, `LiveWorkout.java`, `LiveNotification.java`, `LiveActions.java` |
| Workout timers and post-exercise heart-rate analysis | `web/recovery.js` and its call sites in `web/app.js` |
| Plates, lighter weeks, photos, gym tag, backup | `web/extras.js`, `ProgressPhotos.java`, `GymTag.java`, `AutoBackup.java`, `BackupVault.java` (file format) |
| Counting on the wrist | `RepCounter.java`, `SetWatcher.java` (when a set starts and ends), `WatchHub.java` (what happens then) |
| Goals, forecasts, records, weekly recap | `web/goals.js` |
| Body measurements, CSV import, tape screens | `web/body.js`, `TapeReader.java` (Bluetooth), `TapeFrame.java` (message format) |
| Calories, heart-rate zones | `web/wellness.js`, `wear/src/.../TrainingSensors.java`. Both must agree |
| Phone localization | `web/i18n.js` and `res/values*/` for native strings |
| Exercise library | Find the catalog scripts loaded by `web/index.html`. Images are in `web/exercises/` and source credits in `EXERCISE-CREDITS.md` |
| Phone WebView, native bridges and Health Connect | `android/com/repreactor/app/MainActivity.java`, `HealthReader.java` in the same directory, and the root `AndroidManifest.xml` |
| Watch UI, sensors and workout actions | `WatchActivity.java` (screen) and `WatchHub.java` (state, sensors, queue) in `wear/src/com/repreactor/app/`, `wear/res/`, and the watch manifest |
| Phone-to-watch sync | Search for Data Layer paths and payload fields in `wear/shared/`, `wear/src/`, `android/` and `web/` |
| Watch installer | `wear/installer/` (`WatchFinder.java` discovers the watch, `WatchTransfer.java` talks to it, `InstallerActivity.java`), its manifest and build script |

The phone bundles the HTML, CSS, JavaScript, and exercise illustrations in a native Java WebView wrapper. Follow the script loading order in `web/index.html`. For a web-only change, serve `web/` over HTTP and open a clean mobile viewport. Native services require the Android build or a test double at their existing bridge boundary.

## Product behavior to preserve

- Use kilograms by default. Keep double progression consistent across the default ABC routine, custom routines and custom exercises. Preserve exercise IDs, historical sets, warm-up exclusions, and backup compatibility when touching the data model.
- The default schedule is ABCABC with Sunday rest. Users can create their own routines, assign days in the calendar, and pick exercises by category or make their own. Preserve category, muscle and slot metadata when editing the catalog. Keep exercise images and credits paired.
- Keep English and Brazilian Portuguese in sync and test light, dark, and system appearance. Retain accessible labels, readable contrast and touch targets. The bottom navigation sits outside the scrolling main content. Test tab visibility with a long Recovery or Progress page after an import.
- Workout time starts at session start. Effort time starts at the set action. Allow one active timed set. Logging a set records a timestamp and starts rest unless the setting is off. Existing untimed entries still need to load and remain usable. Test reload/resume and corrections to reps or load.
- `applyCommand` in `web/wear-bridge.js` and `LiveSession.apply` must follow the same rules. Run `tests/live.py` after changing either. Add new web files to `index.html` and to `ASSETS` in `MainActivity.java`.
- Watch auto-count applies to supported exercises and has manual correction. Sync changes must tolerate retries, stale messages, and action acknowledgements. Check session, entry, set, and command IDs before accepting an action. Test delayed reconnects and avoid double-logging replayed commands.
- Recovery charts summarize daily steps and sleep and show gaps where data is unavailable. Preserve data-source deduplication and limit heart-rate import to windows around known efforts. Label the 1-minute, 2-minute and first 20 bpm drop as observed values and keep exercise duration visible. Avoid claiming recovery readiness or inventing values when readings are sparse.

## Build and signing

The baseline was built with Bash, JDK 21, Android SDK Platform 35 and SDK Build Tools. See each script for required tools and exact overrides. The Wear build also needs its pinned Google Play services dependencies. Check `wear/notices/` when changing bundled dependencies.

```sh
mkdir -p dist
bash build.sh "$PWD/dist/rep-reactor.apk"
bash build.sh "$PWD/dist/rep-reactor-wear.apk" wear
bash wear/installer/build.sh "$PWD/dist/rep-reactor-wear.apk" "$PWD/dist/rep-reactor-watch-installer.apk"
```

Check the installer script's usage before running it. Keep output paths absolute if running scripts from different directories. The build scripts support environment-based SDK configuration, including `ANDROID_SDK_ROOT`, `ANDROID_BUILD_TOOLS`, and `ANDROID_PLATFORM_JAR`. Keep the release keystore and password file outside Git. Use `REACTOR_KEYSTORE` and `REACTOR_KEY_PASSWORD_FILE` for release builds. Keep dependency caches and personal workout or Health Connect data out of commits and releases.

| Deliverable | Android package ID | Install target |
| --- | --- | --- |
| Rep Reactor | `com.repreactor.app` | Phone |
| Rep Reactor Watch | `com.repreactor.app` | Wear OS |
| Rep Reactor Watch Installer | `com.repreactor.watchinstaller` | Phone |

Wear OS Data Layer requires the phone and watch runtime APKs to share the application ID and signing certificate. Preserve the release signing identity for upgrades and increment the relevant manifest version codes for a release. The separately registered installer exports the embedded watch APK. Side-load the exported runtime on the watch. Installing it on the phone can conflict with the phone app. Rebuild the installer whenever its embedded APK changes. Keep APK artifacts in GitHub Releases when publishing a build.

## Verification

1. Run `bash -n` on changed scripts and `node --check` on changed JavaScript. Build the affected APKs and use `apksigner verify --print-certs` and `aapt dump badging` to check signatures, matching runtime certificates, package IDs, and versions.
2. On a mobile viewport, add and schedule a custom routine, log and finish a timed workout, confirm automatic rest, reload a draft, and check the report and progression. Exercise JSON backup and restore when changing persistence.
3. Test Health Connect with synthetic data for steps, sleep, known effort/pulse timestamps, and missing samples. Open Progress after import, scroll its content, and confirm the bottom tabs stay available. Use a compatible Android device for permission handling and Samsung Health import.
4. Install the phone APK and Watch Installer side by side. Export the embedded APK and compare it byte-for-byte with the signed watch runtime. On a paired Wear OS watch, test workout state, timed sets, auto-count, manual override, protected sensor access, rest and reconnect. An emulator or mocked bridge can verify behavior around the protocol. Real rep counts and heart-rate readings require hardware.
5. Run `tests/maths.py` after changing a formula and `tests/security.py` after adding a stored field. `cleanBackup` in `web/app.js` drops fields it does not know, so add new ones there. Compile `tests/java/NativeTest.java` with `TapeFrame.java`, `BackupVault.java`, `TrainingSensors.java`, `RepCounter.java` and `SetWatcher.java`, then run it with `tests/data/wrist-sets.gz`. Those recordings are for checking only, so do not tune the counter on them. Run `tests/flow.py` after changing the workout screen.
6. Report the checks you ran and any verification that requires a physical device.
7. Keep [CHANGELOG.md](CHANGELOG.md) up to date whenever adding features, fixing bugs, or cutting a release.
