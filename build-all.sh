#!/usr/bin/env bash
# Builds the phone app, the watch app and the watch installer with one key and writes them to dist/.
# Set ANDROID_SDK_ROOT, REACTOR_KEYSTORE and REACTOR_KEY_PASSWORD_FILE first.
#
#   bash build-all.sh            build everything
#   bash build-all.sh install    build, then install on the phone and watch that adb can see
set -euo pipefail
cd "$(dirname "$0")"
root=$PWD
version=$(tr -d '\r' < AndroidManifest.xml | sed -n 's/.*android:versionName="\([^"]*\)".*/\1/p' | head -n 1)
sdk=${ANDROID_SDK_ROOT:-${ANDROID_HOME:-}}
: "${sdk:?Set ANDROID_SDK_ROOT to an Android SDK installation}"
exe=''; bat=''
case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) exe=.exe; bat=.bat ;; esac
tools=${ANDROID_BUILD_TOOLS:-"$sdk/build-tools/35.0.0"}
phone="$root/dist/rep-reactor-$version.apk"
watch="$root/dist/rep-reactor-$version-wear.apk"
installer="$root/dist/rep-reactor-$version-watch-installer.apk"
mkdir -p dist

bash build.sh "$phone"
bash build.sh "$watch" wear
bash wear/installer/build.sh "$watch" "$installer"

# Android only updates an app that is signed with the key it was installed with.
fingerprint() { "$tools/apksigner$bat" verify --print-certs "$1" | tr -d '\r' | sed -n 's/.*certificate SHA-256 digest: //p' | head -n 1; }
key=$(fingerprint "$phone")
expected=$(tr -d '\r\n ' < release/certificate-sha256.txt)
[ "$key" = "$(fingerprint "$watch")" ] || { echo "The phone and watch apps have different keys and will not talk to each other." >&2; exit 1; }
if [ "$key" != "$expected" ]; then
    echo "WARNING: this key differs from the one that signed 1.7.0 to 2.1.1." >&2
    echo "Installing would need the old app removed first. Export a backup before that." >&2
    [ "${1:-}" != install ] || exit 1
fi
(cd dist && sha256sum "$(basename "$phone")" "$(basename "$watch")" "$(basename "$installer")" > SHA256SUMS.txt)
echo "Built version $version in dist/"

[ "${1:-}" = install ] || exit 0
adb="$sdk/platform-tools/adb$exe"
[ -x "$adb" ] || adb=adb
devices=$("$adb" devices | tr -d '\r' | awk 'NR > 1 && $2 == "device" { print $1 }')
[ -n "$devices" ] || { echo "No phone or watch is connected to adb." >&2; exit 1; }
for device in $devices; do
    if "$adb" -s "$device" shell pm has-feature android.hardware.type.watch </dev/null | grep -q true; then
        echo "Watch $device"
        "$adb" -s "$device" install -r "$watch"
        for permission in android.permission.BODY_SENSORS android.permission.health.READ_HEART_RATE android.permission.POST_NOTIFICATIONS; do
            "$adb" -s "$device" shell pm grant com.repreactor.app "$permission" </dev/null >/dev/null 2>&1 || true
        done
    else
        echo "Phone $device"
        "$adb" -s "$device" install -r "$phone"
        "$adb" -s "$device" install -r "$installer" || echo "The installer has another key. Remove the old Watch Installer and run this again."
    fi
done
