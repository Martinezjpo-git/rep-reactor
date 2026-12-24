# Rep Reactor 2.4

Track strength sessions on Android and Wear OS, compare training with in-depth sleep stages and daily activity, get a time-aware AI-supercharged Body Battery, unlock trophies, and review weekly, monthly and yearly trends. Routines, logs and reports work locally. Health Connect, Gemini and Google Drive are optional. The interface supports English and Brazilian Portuguese.

<p>
<img src="docs/images/workout.jpg" width="24%" alt="Workout screen with one-tap rating">
<img src="docs/images/goals.jpg" width="24%" alt="Goal with a forecast">
<img src="docs/images/body.jpg" width="24%" alt="Body measurements and progress photos">
<img src="docs/images/today-light.jpg" width="24%" alt="Today screen in the light theme">
</p>

<small>Screens show sample data.</small>

[Project page](docs/index.html) with a tour, a set logger to try and the test results. To publish it, open **Settings → Pages** on GitHub and choose the `main` branch and the `/docs` folder.

[Download 2.1.1](https://github.com/Martinezjpo-git/rep-reactor/releases/tag/v2.1.1) · [Changelog](CHANGELOG.md) · [Signing instructions](release/README.txt) · [Play checklist](release/PLAY.md) · [Privacy policy draft](release/PRIVACY.md)

## Choose a build

Version 2.4.0 is in the source and has not been built yet. See [Build and test](#build-and-test). The latest signed release is **2.1.1**. Back up your workout history as JSON before installing. The signed APKs target Android 16 (API 36) and share the same `com.repreactor.app` signing identity across phone and Wear OS for pairing.

| Goal | Files | What to do |
| --- | --- | --- |
| Install on your phone | [`rep-reactor-2.1.1.apk`](releases/v2.1.1/rep-reactor-2.1.1.apk) | Final signed Android phone app (`com.repreactor.app`, v2.1.1). Updates `1.7.x` / `2.x` in place without losing data. |
| Install the watch companion | [`rep-reactor-1.7-watch-installer.apk`](releases/v1.7.0/rep-reactor-1.7-watch-installer.apk) | Install the helper on your phone and follow [watch pairing](#watch-installation-from-your-phone). The standalone [`rep-reactor-1.7-wear.apk`](releases/v1.7.0/rep-reactor-1.7-wear.apk) is for direct watch sideloading only. |
| Verify downloads | [`SHA256SUMS.txt`](releases/v2.1.1/SHA256SUMS.txt) | Compare file hashes and confirm the shared `com.repreactor.app` signing certificate across phone and watch APKs. |
| Prepare Play uploads | `release/` signing scripts | Follow [Play checklist](release/PLAY.md) with a dedicated RSA upload key. |

Check downloads against [`releases/v1.7.0/SHA256SUMS.txt`](releases/v1.7.0/SHA256SUMS.txt) using `sha256sum`, `shasum -a 256` or PowerShell `Get-FileHash`. The historical archive in `artifacts/original/` retains versions `1.0.1` and `1.5.0` for reference.

<details>
<summary>See a sample report with synthetic data</summary>

<img src="docs/rep-reactor-report.png" width="360" alt="Mobile health report populated with synthetic training and body measurements">

</details>

## Sign locally

Use JDK 17 or 21 and Android SDK Build Tools 35 or newer. Run the commands inside the extracted signing kit. The scripts in this repository also require the binary inputs from the kit. The signer runs offline. Keep keystores and passwords outside Git.

- **Personal use** — Run `Sign-Windows.cmd` or `java Sign.java`. The tool checks the input hashes and compares your certificate's SHA-256 fingerprint with the archived 1.0.1 and 1.5.0 releases. Stop on a mismatch if you need an in-place update. It signs the phone and watch, embeds the signed watch in the helper and verifies all three APKs. Install the phone and helper APKs from the signed output. A previously installed helper signed with a different key may need removal first.
- **Google Play** — Follow [key creation and enrolment](release/PLAY.md). Run `Play-Windows.cmd` or `java Sign.java play` with a dedicated RSA upload key. The tool signs both bundles with SHA256withRSA and produces a public upload certificate. Submit the signed phone (640) and Wear OS (641) bundles to their respective tracks under `com.repreactor.app`. Keep the helper off Play. Preserve the original app signing identity when enrolling if existing installs must update.
- **Google OAuth** — Android OAuth uses a public SHA-1 certificate fingerprint for identification. For installed APKs use the matching `certificate.txt`. For Play installs use Play's app signing certificate. See [Drive setup](#google-drive-and-spreadsheets). The Gemini key stays separate.

Both API 36 bundles passed bundletool validation, temporary-key signing and APK generation. Production signing, Play review, OAuth registration, physical phone and watch tests, public privacy hosting and store declarations remain with the publisher. Before sharing health information, review Google's data terms and the [privacy draft](release/PRIVACY.md). Fitness estimates are for planning and cannot diagnose a medical condition.

## Project history


The original recovery restored version 1.5.0 from the original phone APK and the project's recorded build history. The phone's HTML, JavaScript, CSS, fonts, and exercise illustrations were extracted directly. The Android sources, watch sources and build scripts were recovered from the build history, with the watch manifest, theme, and a few end-of-file helpers reconstructed. The original compiled watch APK and original signing key were unavailable during recovery.

The [original APK archive](artifacts/original/) contains the supplied phone APKs from versions 1.0.1 and 1.5.0. To build the watch companion and installer, follow the instructions below. A rebuild uses your signing key and may require a fresh installation if the existing app has a different certificate. Export your workout backup before replacing an existing installation.

## Build and test

Install JDK 21, Android SDK Platform 36, Android SDK Build Tools 35.0.0, Bash, curl, unzip, and zip. Set `ANDROID_SDK_ROOT`, `REACTOR_KEYSTORE`, and `REACTOR_KEY_PASSWORD_FILE`, then build everything:

```sh
bash build-all.sh            # dist/ gets the phone app, watch app and watch installer
bash build-all.sh install    # the same, then installs on the phone and watch that adb can see
```

The script warns if the key differs from the one that signed 1.7.0 to 2.1.1, because Android would then refuse the update. To build on GitHub instead, add the secrets `REACTOR_KEYSTORE_BASE64` and `REACTOR_KEY_PASSWORD`, then run **Actions → Build APKs**.

 The scripts default to the signing alias `rep-reactor`. Set `REACTOR_KEY_ALIAS` to override it. The phone and watch runtime APKs must use the same certificate and application ID for Wear OS Data Layer sync. Keep signing material outside this repository.

The first build writes `wear/dependencies.sha256` with the checksum of each downloaded library. Commit it. Later builds stop if a library has changed.

```sh
mkdir -p dist
bash build.sh "$PWD/dist/rep-reactor.apk"
bash build.sh "$PWD/dist/rep-reactor-wear.apk" wear
bash wear/installer/build.sh "$PWD/dist/rep-reactor-wear.apk" "$PWD/dist/rep-reactor-watch-installer.apk"
```

Install the phone APK on Android and the watch APK on Wear OS 3 or later. The optional Watch Installer has its own Android package ID and installs on the phone. Tap **Save watch APK** to export the embedded file, then sideload it onto the watch with your Wear OS installer or wireless ADB.

Serve `web/` over HTTP to inspect the phone UI in a browser. Health Connect and watch sensors require separate on-device checks. See [AGENTS.md](AGENTS.md) for the repository map and regression checks, and [EXERCISE-CREDITS.md](EXERCISE-CREDITS.md) for image sources.

### Tracking

- Tap the number of reps you had left to record the open set at the weight and reps shown, or **Log without rating**. Rest starts, and after the last set the next exercise opens. **Undo** is in the message at the bottom.
- Change a value with − and + (hold to repeat), by typing, or by tapping **kg ▾** for a list. Tap any set to edit it. The strip of pictures jumps to another exercise, and so does a sideways swipe.
- Pull down the notification shade during a workout to do the same without opening the app. **Type** accepts `55 x 8`, `55 kg` or `8`.
- The previous load is suggested for the next set. The machine label determines the load. Use the per-side hint when present. For saved workouts use **History → Reactor Report → Edit**.
- **Start set** opts into timing. End the timed set to save the effort and start rest. Ordinary weight entry needs no timer. The energy check-in suggests rest or a lighter session at levels 1–2, consistency at 3 and an extra clean rep at 4–5. At 5, a load increase is suggested only when progression history supports it. Warm-up and cooldown suggestions follow the muscle groups involved.
- Choose a local reminder time in Settings. Reminders follow the weekday plan with date overrides, skipping rest days and days already trained. Android may delay or suppress them.

### Health and interpretation

Enable sharing in Samsung Health. On Android 14 or later, open **Recovery → Health Connect**, allow desired types, then import after syncing the tracker. A standard refresh reads up to 29 days. See [history import](#first-use) for older data. It keeps pulse samples around effort ends and within recent recorded lifting sessions. For a lift open its report and use **Link an exercise session**. Automatic linking requires a single unambiguous overlapping strength or generic session. Manual selection can override the category. Rep Reactor writes to Health Connect only if you turn on workout sync.

Add your weight to see active calories, and age, height and sex for a closer resting figure. The estimate is the training time multiplied by (METs × weight − resting energy). It uses 3.5 METs, the [2024 Adult Compendium](https://pacompendium.com) value for weight training with 8–15 reps, and 5 METs for squats and deadlifts. Those values describe whole sessions, so rests count, up to five minutes each. Resting energy is Mifflin–St Jeor, or a measured value from Health Connect. The range shown is ±25%. Heart rate is left out because lifting raises it more than energy use. `tests/maths.py` compares the result with one lab study of heavy lifting in eight women ([Rustaden 2020](https://doi.org/10.3389/fphys.2020.00570)). That paper gives 289 kcal per session but 4.0 kcal a minute over 57.7 minutes, which is 231 kcal, and does not explain the gap. The test uses 289. Read the comparison as a sanity check.

Recovery bars compare elapsed time with planning windows of 12–48 hours for cardio based on duration and 24–72 hours for muscles based on direct sets and effort. These are heuristics. They cannot determine physiological readiness. Sleep efficiency is the estimated fraction of the recorded interval asleep when stages cover at least 95% of it. Peak hours use step records up to 60 minutes long grouped by start hour. Distance includes all imported activities. Avoid manually entering cardio already imported from a tracker.

The phone uses selected [Lucide](https://github.com/lucide-icons/lucide) icons from lucide-static 0.468.0, under the [bundled licence](web/lucide-LICENSE.txt).

### Mobile regression test

Serve the assets with `python -m http.server 3021 --directory web`. With Chrome at `/usr/bin/google-chrome` and Python Playwright installed, run `python tests/phone.py` in a second terminal. The test uses synthetic data and a test double for native calls. Verify Health Connect permissions, notification taps, alarm delivery and paired watch behaviour on physical devices separately.

## Daily dashboard and coaching

The session timer keeps counting past your goal. Use **Settings → Training preferences** to change the goal. Timed sets can also run longer than an hour.

### Samsung Health and daily reports

1. In Samsung Health, enable Health Connect sharing for the measurements you want to use. On your Android 14+ phone, choose **Recovery → Health Connect**, grant read permissions and import. The optional refresh checks when the app opens or returns to the foreground, at most once every four hours after a successful sync. Run a manual import after a workout to see new readings sooner.
2. Open **Today → View daily report**. Browse 28 days with the arrows. The report shows hourly step and pulse trends, sleep duration and estimated efficiency, lifts and individual exercise summaries. Exercise distances, active calories and steps require same-source records contained within the session. Pulse summaries use same-source samples. Missing and ambiguous measurements remain unassigned.
3. The app can also read resting pulse, heart rate variability, oxygen saturation, VO₂ max, floors, body fat, weight, height, hydration, food energy and protein. Availability depends on the data each source shares. A full import reads all granted types. Revoke access in Android Health Connect. Clear already imported copies in Recovery.
4. Long-press the phone home screen, select **Widgets** and add **Rep Reactor**. The widget shows the planned routine or current session, sleep, steps, resting pulse, sets and load. It uses the latest app snapshot. Enable [background refresh](#morning-and-daytime-updates) for scheduled updates while the app is closed. Anyone who can see that screen can read the widget.

### Optional coaching

Local suggestions compare recent sleep and resting pulse with at least four readings in the prior 14 days. They also consider activity patterns, recent training and muscle overlap. These prompts are training heuristics.

Go to **Settings → Gemini → Set up Gemini**. Enter a restricted Google Gemini API key and a model ID supported by your account. You can change the model or remove the key in the same dialog. The native app protects the key with Android Keystore and excludes it from workout backups. Never put it into a workout note, the repository or a chat.

**Today → Gemini → Review exact data** displays the summary. It covers up to 14 days, the latest 14 lifting sessions, 60 imported exercises, 30 manual cardio entries, recent measurements and today's activity by hour. Custom exercise names can contain personal information. Notes and raw pulse samples are omitted. Review before approving **Send once**. A request sends the summary to Google's Gemini API with a coaching prompt and uses your Gemini quota. Check the current [Gemini API terms](https://ai.google.dev/gemini-api/terms) for your account before sending sensitive information. The app keeps the latest response in memory. Foreground refresh does not request coaching. Recurring morning requests need separate permission.

### Watch installation from your phone

Install the Watch Installer on your phone. **Settings → Install or update the watch app** opens it, or the download page if it is missing.

1. On the watch open **Settings → Developer options** and turn on **Wireless debugging**. The watch and phone need the same Wi-Fi. If Developer options is missing, open **Settings → About watch → Software information** and tap **Software version** five times.
2. In **Wireless debugging** tap **Pair new device** and type the six digits into the installer. It finds the watch, installs the app, allows heart rate and notifications if you leave the box ticked, and opens it.
3. Turn Wireless debugging off.

For an update, turn Wireless debugging on and tap **Install on watch**. No code is needed unless the watch has forgotten the phone. If the watch is not found, some routers block devices from seeing each other: use **Enter the address by hand**, or save the watch APK and install it with `adb`.

The installer uses checksum-pinned dependencies listed in [dependencies.txt](wear/installer/dependencies.txt). See [notices](wear/installer/notices/credits.txt) for licences and sources. The installer is separate from the health tracker and does not receive your Gemini key or workout data.

## 1.7 health reports

### First use

1. If upgrading from an older version signed with a different key (such as 1.5.0), export a JSON backup first, uninstall the previous app, install `rep-reactor-1.7.apk`, and restore your backup. The spreadsheet is for analysis and cannot restore a workout database.
2. In Health Connect, let Samsung Health and Renpho write the record types you want to share. In **Recovery → Health Connect** allow Rep Reactor to read those types. For an initial backfill, choose **Allow history**, approve the Android permission and then **Import all history**. This requests records since the Unix epoch. Android availability, retention, granted permissions, rate limits and the source apps determine actual coverage. A standard foreground refresh requests the recent 29 days. An import can be partial. Retry later if Android reports unavailable types. Clear imported data before a fresh import to remove records deleted at their source.
3. Tap the weight card on **Today** to log or correct a dated weight, waist, chest, hip or stress check-in. Stress runs from 1 (calm) to 5 (very high). A manual weight takes precedence over the latest imported reading on the same date. Renpho weight, fat percentage, lean mass, bone mass and body water appear only if shared through Health Connect. Tape measurements do not go through Health Connect, which has no such record type. See [body measurements](#body-measurements-and-the-renpho-tape). Samsung's proprietary stress score is not read.
4. Open **Health reports** on Today or Progress. Switch between week, month and year. Use arrows for earlier periods. Body, Food, Activity and Recovery show recorded days and prior-period comparisons. The top weight curve follows recorded weigh-ins in sequence. Yearly charts use monthly points. Review macros and available meal names under Food. A logged day may be incomplete.
5. Use **Gemini review** for the selected period. Inspect the exact JSON first. The response is stored with that period and included in exports. A new request replaces the saved response for that period. Automatic morning coaching is separate. Gemini is optional and model availability depends on the account.

### Morning and daytime updates

**Today → Morning** defaults to 06:00 local time when enabled. Allow background Health Connect access to refresh while the app is closed. Android JobScheduler targets the chosen time and can delay execution due to battery or OS restrictions. The daytime option requests recent data roughly every three hours and refreshes the home widget. Reopen the app to merge the latest background snapshot into its history. The watch must sync its Samsung Health readings to the phone first.

The morning notification works without AI. After setting up a Gemini key, you can separately authorise a daily request. This sends recent sleep, pulse, HRV, weight, food and active energy, steps and the cached seven-day lifting and stress summary to Google. Turn it off in Morning. Charges and the Google Gemini terms apply. No Drive upload is automatic. Restoring a backup or clearing imported health records resets background scheduling.

### Google Drive and spreadsheets

**Health reports → Export** creates a workbook with the selected summary, charts and all retained dates for daily metrics, completed lifts, individual sets, meals, cardio, imported records, routines and saved reviews. It includes notes and other sensitive details. Health represents Rep Reactor's retained records. It does not reproduce the whole Health Connect store. For instance, steps and pulse are aggregated, and fine pulse windows are retained for about 30 days. The app uses [fflate 0.8.2](https://github.com/101arrowz/fflate) under its [MIT licence](web/fflate-LICENSE.txt).

- **Save workbook** opens Android's document picker. Choose Drive if available or save locally and open the XLSX with Google Sheets.
- **Sign in and create Google Sheet** uses Google Identity Services with the limited `drive.file` scope and imports the workbook to a new private spreadsheet in the selected account. It has no Gmail access. A Gemini API key does not authorise Drive. Google may alter charts during conversion. Keep the XLSX for the original chart definitions.
- For direct authorisation, the app owner must enable the Drive API, configure the Google OAuth consent screen and register an Android OAuth client for the signed package and SHA-1. Add the account as a test user if the project is in testing. No client secret belongs in the APK. The published `1.7.0` release uses `com.repreactor.app` and SHA-1 `99:5B:27:D7:B4:85:C2:B0:85:3F:26:F4:FC:BF:EE:D2:FE:33:B7:6E`. For custom builds run `apksigner verify --print-certs` on the actual phone APK. The registration is external to this repository.

### Lighter weeks, photos and automatic backup

The lighter-week prompt is a judgement call. Coaches commonly plan such weeks, but a [2024 trial](https://doi.org/10.7717/peerj.16777) of 39 trained adults found that a week without training in the middle of a nine-week programme gave smaller gains in leg strength and no difference in muscle size. The prompt therefore asks how you feel, and keeps you training at half the sets.

Progress photos are drawn again at up to 1600 pixels, which drops their location data, and stored where other apps cannot read them. Removing the app deletes them, and no backup contains them. Use **Save a copy** for the ones that matter.

**Settings → Automatic backup** encrypts with AES-256-GCM. The key comes from your passphrase through PBKDF2 (600,000 rounds). The passphrase is not stored, so a lost one cannot be recovered. Restore the `.rrbackup` file with **Restore backup**.

### Goals

Open **Goals** from Today or Progress. The forecast is a straight line fitted to recent readings: 42 days for weight, 84 for a lift and 120 for a measurement. The shaded band and the date range are the 80% interval of that line. It says nothing before there are enough readings, and nothing beyond about four months for lifts and six for weight and measurements. Progress rarely stays on a straight line, so treat the date as a direction.

### Body measurements and the Renpho tape

**Today → Body** keeps twelve measurements in centimetres. There are three ways in:

- **Measure with the Renpho tape** reads an RF-BMF01 (`ES-Tape`) over Bluetooth. Close the Renpho app first. Use the pin at the start of the tape so that it reports a circumference. The message format comes from [ha-renpho-smart-tape](https://github.com/lapelotanodobla/ha-renpho-smart-tape), which documents it from a real tape. Other Renpho models may differ.
- **Import a CSV**, or share one to Rep Reactor from another app.
- **Type them in.**

Android 12 and later ask for Nearby devices. Android 11 and earlier require location access for any Bluetooth scan. The app does not read the location.

### Watch sets

Start a workout on the phone and the watch app opens. Turn the bezel or crown to change the reps, or tap the weight first to change that. Tap **Log set**. During rest, the bezel adds or removes 15 seconds. During rest, the row 0 to 3+ and ✕ rates the set you just did. Scroll down for undo, other exercises, **Count and log for me** and **Keep screen on**.

With **Count and log for me** on, the watch starts listening ten seconds before rest ends. When the movement stops it vibrates twice and counts down seven seconds, then logs. Tap **Log** to log at once, **Not yet** if you are resting between reps, or change the number to log by hand. A count more than two reps from the plan is never logged without a tap.

How well it counts: the constants were fitted to 47 people from Microsoft's [RecoFit recordings](https://github.com/microsoft/Exercise-Recognition-from-Wearable-Sensors) and scored once on the other 47 (231 sets of 16 upper-body, dumbbell and dip exercises, with the start and end found automatically). 45% of counts were exact, 68% were within one rep and 6% of sets were missed. With the two-rep rule and a plan within one rep of the truth, 178 of the 231 sets would have logged themselves, 156 of them within one rep. Dumbbell shoulder presses were the weakest. That sensor sat on the forearm, so expect different results on a wrist, and nobody has tested it on a Galaxy Watch yet. Counting also marks the start of the set, which lets the watch send the mean and peak pulse for it. A number after ↑ is how many sets are waiting for the phone.

### Validation

Run `python tests/phone.py`, `python tests/workout.py`, `python tests/maths.py`, `python tests/security.py`, `python tests/flow.py`, `python tests/reports.py` and `python tests/live.py` against the local server described above. The tests expect Chrome at `/usr/bin/google-chrome`. `reports.py` also needs openpyxl, and `live.py` needs a JDK and the org.json JAR named in its header. It generates synthetic history, simulates a watch set and the Google/Gemini bridges, and reopens the exported workbook. Live Google account consent, Samsung and Renpho imports, scheduled execution and physical watch behaviour require device testing.

See [Google Play preparation](release/PLAY.md) for bundle builds, signing identities and release gates.
