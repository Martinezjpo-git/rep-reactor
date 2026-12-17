# Rep Reactor 1.7

Track strength sessions on Android and Wear OS, compare training with sleep and daily activity, and review weekly, monthly and yearly trends. Routines, logs and reports work locally. Health Connect, Gemini and Google Drive are optional. The interface supports English and Brazilian Portuguese.

[Download 1.7](releases/v1.7.0/) · [Changelog](CHANGELOG.md) · [Signing instructions](release/README.txt) · [Play checklist](release/PLAY.md) · [Privacy policy draft](release/PRIVACY.md)

## Choose a build

This is the **final 1.7.0 release**. Back up your workout history as JSON before installing. The signed APKs in `releases/v1.7.0/` target Android 16 (API 36) and share the same `com.repreactor.app` signing identity across phone and Wear OS for pairing.

| Goal | Files in the GitHub release | What to do |
| --- | --- | --- |
| Try it on your phone | `rep-reactor-1.7-preview.apk` | Install alongside the original. Use synthetic data for early testing. |
| Try the watch companion | `rep-reactor-1.7-installer.apk` | Install the helper on your phone and follow [watch pairing](#watch-installation-from-your-phone). The standalone `rep-reactor-1.7-watch.apk` is for the watch only. |
| Update a personal installation | `Rep-Reactor-1.7-Signing.zip` | Extract the entire kit and use the original signing key. |
| Prepare Play uploads | Same signing kit | Use the separate Play command and upload key below. |
| Inspect or rebuild | `Rep-Reactor-1.7-Source.zip` and `watch-installer-source-1.7.zip` | Includes code, tests, notices and installer dependency source. Git history retains the original APKs. |
| Explore the reports | `rep-reactor-example.xlsx` | Open the synthetic workbook with 11 sheets and 11 charts. |

Check downloads against `SHA256SUMS` using `sha256sum`, `shasum -a 256` or PowerShell `Get-FileHash`. The historical archive contains earlier test builds and intermediate patches for reference. Avoid installing those over your current app.

<details>
<summary>See a sample report with synthetic data</summary>

<img src="docs/rep-reactor-report.png" width="360" alt="Mobile health report populated with synthetic training and body measurements">

</details>

## Sign locally

Use JDK 17 or 21 and Android SDK Build Tools 35 or newer. Run the commands inside the extracted signing kit. The scripts in this repository also require the binary inputs from the kit. The signer runs offline. Keep keystores and passwords outside Git.

- **Personal use** — Run `Sign-Windows.cmd` or `java Sign.java`. The tool checks the input hashes and compares your certificate's SHA-256 fingerprint with the archived 1.0.1 and 1.5.0 releases. Stop on a mismatch if you need an in-place update. It signs the phone and watch, embeds the signed watch in the helper and verifies all three APKs. Install the phone and helper APKs from the signed output. A previously installed preview helper may need removal first.
- **Google Play** — Follow [key creation and enrolment](release/PLAY.md). Run `Play-Windows.cmd` or `java Sign.java play` with a dedicated RSA upload key. The tool signs both bundles with SHA256withRSA and produces a public upload certificate. Submit the signed phone (604) and Wear OS (605) bundles to their respective tracks under `com.repreactor.app`. Keep the helper off Play. Preserve the original app signing identity when enrolling if existing installs must update.
- **Google OAuth** — Android OAuth uses a public SHA-1 certificate fingerprint for identification. For installed APKs use the matching `certificate.txt`. For Play installs use Play's app signing certificate. See [Drive setup](#google-drive-and-spreadsheets). The Gemini key stays separate.

Both API 36 bundles passed bundletool validation, temporary-key signing and APK generation. Production signing, Play review, OAuth registration, physical phone and watch tests, public privacy hosting and store declarations remain with the publisher. Before sharing health information, review Google's data terms and the [privacy draft](release/PRIVACY.md). Fitness estimates are for planning and cannot diagnose a medical condition.

## Project history


The original recovery restored version 1.5.0 from the original phone APK and the project's recorded build history. The phone's HTML, JavaScript, CSS, fonts, and exercise illustrations were extracted directly. The Android sources, watch sources and build scripts were recovered from the build history, with the watch manifest, theme, and a few end-of-file helpers reconstructed. The original compiled watch APK and original signing key were unavailable during recovery.

The [original APK archive](artifacts/original/) contains the supplied phone APKs from versions 1.0.1 and 1.5.0. To build the watch companion and installer, follow the instructions below. A rebuild uses your signing key and may require a fresh installation if the existing app has a different certificate. Export your workout backup before replacing an existing installation.

## Build and test

Install JDK 21, Android SDK Platform 36, Android SDK Build Tools 35.0.0, Bash, curl, unzip, and zip. Set `ANDROID_SDK_ROOT`, `REACTOR_KEYSTORE`, and `REACTOR_KEY_PASSWORD_FILE`. The scripts default to the signing alias `rep-reactor`. Set `REACTOR_KEY_ALIAS` to override it. The phone and watch runtime APKs must use the same certificate and application ID for Wear OS Data Layer sync. Keep signing material outside this repository.

```sh
mkdir -p dist
bash build.sh "$PWD/dist/rep-reactor.apk"
bash build.sh "$PWD/dist/rep-reactor-wear.apk" wear
bash wear/installer/build.sh "$PWD/dist/rep-reactor-wear.apk" "$PWD/dist/rep-reactor-watch-installer.apk"
```

Install the phone APK on Android and the watch APK on Wear OS 3 or later. The optional Watch Installer has its own Android package ID and installs on the phone. Tap **Save watch APK** to export the embedded file, then sideload it onto the watch with your Wear OS installer or wireless ADB.

Serve `web/` over HTTP to preview the phone UI in a browser. Health Connect and watch sensors require separate on-device checks. See [AGENTS.md](AGENTS.md) for the repository map and regression checks, and [EXERCISE-CREDITS.md](EXERCISE-CREDITS.md) for image sources.

## Phone preview

Build a separate installation with `bash build.sh "$PWD/dist/rep-reactor-preview.apk" preview`. It uses `com.repreactor.preview`, has independent storage and permissions, and cannot pair with the production Wear OS package. Export a JSON backup from the original app and restore it in Preview to test with a copy of your history.

### Tracking

- Choose a routine and select **Focus** to see one exercise. The arrows switch exercises. The saved draft retains the selection.
- The previous load is suggested for the next set. Confirm it or enter a different load. Type a weight or choose from the 0–400 kg menu in 2.5 kg increments. The machine label determines the load. Use the per-side hint when present. A valid set uses the displayed reps. Enter or the menu's **Use** option confirms a prefilled load. Bodyweight sets use reps or seconds. Edit directly or tap the set number to undo. For saved workouts use **History → Reactor Report → Edit**.
- **Start set** opts into timing. End the timed set to save the effort and start rest. Ordinary weight entry needs no timer. The energy check-in suggests rest or a lighter session at levels 1–2, consistency at 3 and an extra clean rep at 4–5. At 5, a load increase is suggested only when progression history supports it. Warm-up and cooldown suggestions follow the muscle groups involved.
- Allow Android notifications for a live return shortcut. Choose a local reminder time in Settings. Reminders follow the weekday plan with date overrides, skipping rest days and days already trained. Android may delay or suppress them.

### Health and interpretation

Enable sharing in Samsung Health. On Android 14 or later, open **Recovery → Health Connect**, allow desired types, then import after syncing the tracker. A standard refresh reads up to 29 days. See [history import](#first-use) for older data. It keeps pulse samples around effort ends and within recent recorded lifting sessions. For a lift open its report and use **Link an exercise session**. Automatic linking requires a single unambiguous overlapping strength or generic session. Manual selection can override the category. No changes are written to Health Connect.

Add age in Settings and enter or import height and weight. The experimental active energy estimate uses the midpoint of the two Mifflin–St Jeor resting equations, with a heuristic lifting intensity between 3.5 and 6 MET based on heart rate relative to age-predicted maximum. It subtracts resting expenditure. This is an approximation, particularly for resistance work. Short or sparse intervals have no estimate. The report sums matched intervals only, using timed efforts or up to 90 seconds before each untimed log, clipped at the preceding set and the session boundaries. Logging late can include rest. Old untimed sets without timestamps remain unestimated. The watch estimate is separate.

Recovery bars compare elapsed time with planning windows of 12–48 hours for cardio based on duration and 24–72 hours for muscles based on direct sets and effort. These are heuristics. They cannot determine physiological readiness. Sleep efficiency is the estimated fraction of the recorded interval asleep when stages cover at least 95% of it. Peak hours use step records up to 60 minutes long grouped by start hour. Distance includes all imported activities. Avoid manually entering cardio already imported from a tracker.

The phone uses selected [Lucide](https://github.com/lucide-icons/lucide) icons from lucide-static 0.468.0, under the [bundled licence](web/lucide-LICENSE.txt).

### Mobile regression test

Serve the assets with `python -m http.server 3021 --directory web`. With Chromium at `/usr/bin/chromium` and Python Playwright installed, run `python tests/phone.py` in a second terminal. The test uses synthetic data and a test double for native calls. Verify Health Connect permissions, notification taps, alarm delivery and paired watch behaviour on physical devices separately.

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

Build the paired preview with the same signing key for both runtimes.

```sh
bash build.sh "$PWD/dist/phone-preview.apk" preview
bash build.sh "$PWD/dist/watch-preview.apk" wear-preview
bash wear/installer/build.sh "$PWD/dist/watch-preview.apk" "$PWD/dist/installer.apk"
```

Install the phone preview and installer on the phone. Keep your Galaxy Watch paired with the phone and connect both to the same trusted Wi-Fi network.

1. On the watch go to **Settings → About watch → Software information** and tap **Software version** repeatedly to enable developer options if needed. In **Developer options**, enable ADB debugging and wireless debugging. Confirm the network prompt.
2. Open **Wireless debugging → Pair new device** on the watch. In the phone installer enter the watch's local IPv4 address, pairing port and six-digit code, then tap **Pair watch**. Keep the installer open.
3. Back on the watch's main wireless debugging page, find the connection port. Enter it in the installer and tap **Install on paired watch**. Approve any watch prompt. The installer checks for the watch hardware feature and sends only its bundled APK.
4. Turn off debugging, forget the installer pairing on the watch, and open **Rep Reactor Watch**. Allow heart rate access if desired. Start a workout on the phone. For motion counting keep the watch app in the foreground. Use the plus and minus controls for corrections.
5. If pairing fails, open a fresh code and check the two ports. The fallback **Save watch APK** button exports the signed runtime for a separate Wear OS installer. Install that runtime on the watch only.

The installer uses checksum-pinned dependencies listed in [dependencies.txt](wear/installer/dependencies.txt). See [notices](wear/installer/notices/credits.txt) for licences and sources. The installer is separate from the health tracker and does not receive your Gemini key or workout data.

## 1.7 health reports

### First use

1. If using the 1.6 preview, update it with the 1.7 preview. Both use the preview application ID and test certificate. For the original production app, keep it installed and transfer a JSON backup. The spreadsheet is for analysis and cannot restore a workout database.
2. In Health Connect, let Samsung Health and Renpho write the record types you want to share. In **Recovery → Health Connect** allow Rep Reactor to read those types. For an initial backfill, choose **Allow history**, approve the Android permission and then **Import all history**. This requests records since the Unix epoch. Android availability, retention, granted permissions, rate limits and the source apps determine actual coverage. A standard foreground refresh requests the recent 29 days. An import can be partial. Retry later if Android reports unavailable types. Clear imported data before a fresh import to remove records deleted at their source.
3. Tap the weight card on **Today** to log or correct a dated weight, waist, chest, hip or stress check-in. Stress runs from 1 (calm) to 5 (very high). A manual weight takes precedence over the latest imported reading on the same date. Renpho weight, fat percentage, lean mass, bone mass and body water appear only if shared through Health Connect. Renpho tape measurements and Samsung's proprietary stress score are not read.
4. Open **Health reports** on Today or Progress. Switch between week, month and year. Use arrows for earlier periods. Body, Food, Activity and Recovery show recorded days and prior-period comparisons. The top weight curve follows recorded weigh-ins in sequence. Yearly charts use monthly points. Review macros and available meal names under Food. A logged day may be incomplete.
5. Use **Gemini review** for the selected period. Inspect the exact JSON first. The response is stored with that period and included in exports. A new request replaces the saved response for that period. Automatic morning coaching is separate. Gemini is optional and model availability depends on the account.

### Morning and daytime updates

**Today → Morning** defaults to 06:00 local time when enabled. Allow background Health Connect access to refresh while the app is closed. Android JobScheduler targets the chosen time and can delay execution due to battery or OS restrictions. The daytime option requests recent data roughly every three hours and refreshes the home widget. Reopen the app to merge the latest background snapshot into its history. The watch must sync its Samsung Health readings to the phone first.

The morning notification works without AI. After setting up a Gemini key, you can separately authorise a daily request. This sends recent sleep, pulse, HRV, weight, food and active energy, steps and the cached seven-day lifting and stress summary to Google. Turn it off in Morning. Charges and the Google Gemini terms apply. No Drive upload is automatic. Restoring a backup or clearing imported health records resets background scheduling.

### Google Drive and spreadsheets

**Health reports → Export** creates a workbook with the selected summary, charts and all retained dates for daily metrics, completed lifts, individual sets, meals, cardio, imported records, routines and saved reviews. It includes notes and other sensitive details. Health represents Rep Reactor's retained records. It does not reproduce the whole Health Connect store. For instance, steps and pulse are aggregated, and fine pulse windows are retained for about 30 days. The app uses [fflate 0.8.2](https://github.com/101arrowz/fflate) under its [MIT licence](web/fflate-LICENSE.txt).

- **Save workbook** opens Android's document picker. Choose Drive if available or save locally and open the XLSX with Google Sheets.
- **Sign in and create Google Sheet** uses Google Identity Services with the limited `drive.file` scope and imports the workbook to a new private spreadsheet in the selected account. It has no Gmail access. A Gemini API key does not authorise Drive. Google may alter charts during conversion. Keep the XLSX for the original chart definitions.
- For direct authorisation, the app owner must enable the Drive API, configure the Google OAuth consent screen and register an Android OAuth client for the signed package and SHA-1. Add the account as a test user if the project is in testing. No client secret belongs in the APK. This preview uses `com.repreactor.preview` and SHA-1 `5E:53:32:57:02:E7:3A:5B:5E:F5:D2:F3:71:3F:5B:7B:D6:34:21:F3`. For other builds run `apksigner verify --print-certs` on the actual phone APK. The registration is external to this repository.

### Watch sets

Use the matched 1.7 phone preview and 1.7 installer. Follow the wireless pairing instructions above. Start a workout on the phone. Keep Rep Reactor Watch open, permit heart rate, select the load on the watch in 2.5 kg increments if needed, and tap **Start set**. The watch estimates reps on supported motions. Correct them and tap **End set**. The watch sends the confirmed load and reps plus the mean, peak, count and time span of valid pulse samples for the set. These are associated with the set ID and can support calorie estimates even without a Samsung exercise session. No separate Samsung workout is required. The phone must receive and acknowledge each set. Untimed phone entries cannot recover missing watch readings.

### Validation

Run `python tests/phone.py` and `python tests/reports.py` against the local server described above. The second suite also needs openpyxl. It generates synthetic history, simulates a watch set and the Google/Gemini bridges, and reopens the exported workbook. Live Google account consent, Samsung and Renpho imports, scheduled execution and physical watch behaviour require device testing.

See [Google Play preparation](release/PLAY.md) for bundle builds, signing identities and release gates.
