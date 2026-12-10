# Rep Reactor

Rep Reactor is a local-first Android workout tracker with a Wear OS companion. It supports custom split and calendar scheduling, an illustrated English and Brazilian Portuguese exercise library, double progression, workout and rest timers, progress charts, and Health Connect recovery trends.

## Recovery snapshot

This repository restores version 1.5.0 from the original phone APK and the project's recorded build history. The phone's HTML, JavaScript, CSS, fonts, and exercise illustrations were extracted directly. The Android sources, watch sources and build scripts were recovered from the build history, with the watch manifest, theme, and a few end-of-file helpers reconstructed. The original compiled watch APK and original signing key were unavailable during recovery.

The [original APK archive](artifacts/original/) contains the supplied phone APKs from versions 1.0.1 and 1.5.0. To build the watch companion and installer, follow the instructions below. A rebuild uses your signing key and may require a fresh installation if the existing app has a different certificate. Export your workout backup before replacing an existing installation.

## Build and test

Install JDK 21, Android SDK Platform 35, Android SDK Build Tools 35.0.0, Bash, curl, unzip, and zip. Set `ANDROID_SDK_ROOT`, `REACTOR_KEYSTORE`, and `REACTOR_KEY_PASSWORD_FILE`. The scripts default to the signing alias `rep-reactor`. Set `REACTOR_KEY_ALIAS` to override it. The phone and watch runtime APKs must use the same certificate and application ID for Wear OS Data Layer sync. Keep signing material outside this repository.

```sh
mkdir -p dist
bash build.sh "$PWD/dist/rep-reactor.apk"
bash build.sh "$PWD/dist/rep-reactor-wear.apk" wear
bash wear/installer/build.sh "$PWD/dist/rep-reactor-wear.apk" "$PWD/dist/rep-reactor-watch-installer.apk"
```

Install the phone APK on Android and the watch APK on Wear OS 3 or later. The optional Watch Installer has its own Android package ID and installs on the phone. Tap **Save watch APK** to export the embedded file, then sideload it onto the watch with your Wear OS installer or wireless ADB.

Serve `web/` over HTTP to preview the phone UI in a browser. Health Connect and watch sensors require separate on-device checks. See [AGENTS.md](AGENTS.md) for the repository map and regression checks, and [EXERCISE-CREDITS.md](EXERCISE-CREDITS.md) for image sources.
