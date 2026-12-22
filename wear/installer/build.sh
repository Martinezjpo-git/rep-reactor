#!/usr/bin/env bash
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
sdk=${ANDROID_SDK_ROOT:-${ANDROID_HOME:-}}
: "${sdk:?Set ANDROID_SDK_ROOT}"
tools=${ANDROID_BUILD_TOOLS:-"$sdk/build-tools/35.0.0"}
platform=${ANDROID_PLATFORM_JAR:-"$sdk/platforms/android-35/android.jar"}
compiler=${JAVA_HOME:+"$JAVA_HOME/bin/"}javac
build=$(mktemp -d)
trap 'rm -rf "$build"' EXIT
mkdir -p "$build/assets" "$build/java" "$build/dex"
cache=${INSTALLER_DEPS_DIR:-"${TMPDIR:-/tmp}/installer-deps"}
mkdir -p "$cache" "$build/lib"
cp -R "$here/notices" "$build/assets/"
libraries=()
while read -r digest url; do
    file="$cache/${url##*/}"
    if [ ! -s "$file" ]; then curl -fsSL --retry 2 "$url" -o "$file"; fi
    echo "$digest  $file" | sha256sum -c -
    if [[ "$file" = *.aar ]]; then
        jar="$build/$(basename "$file" .aar).jar"
        unzip -p "$file" classes.jar > "$jar"
        if [[ "$file" = *conscrypt* ]]; then
            unzip -q "$file" 'jni/*/*.so' -d "$build"
            cp -R "$build/jni/." "$build/lib/"
        fi
        libraries+=("$jar")
    else
        libraries+=("$file")
    fi
done < <(tr -d '\r' < "$here/dependencies.txt")
sep=:; bat=''
win_path() { printf '%s' "$1"; }
case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) sep=';'; bat='.bat'; win_path() { cygpath -m "$1"; } ;; esac
win_libs=()
for lib in "${libraries[@]}"; do win_libs+=("$(win_path "$lib")"); done
classpath=$(IFS="$sep"; printf '%s' "${win_libs[*]}")
cp "${1:?Supply the signed Wear OS APK}" "$build/assets/rep-reactor-wear.apk"
"$tools/apksigner$bat" verify "$(win_path "$build/assets/rep-reactor-wear.apk")"
"$tools/aapt2" link -I "$platform" --manifest "$here/AndroidManifest.xml" -A "$build/assets" -o "$build/unsigned.apk"
"$compiler" -encoding UTF-8 --release 17 -classpath "$(win_path "$platform")$sep$classpath" -d "$build/java" "$here"/*.java
"${JAVA_HOME:+$JAVA_HOME/bin/}jar" cf "$(win_path "$build/app.jar")" -C "$(win_path "$build/java")" .
"$tools/d8$bat" --lib "$(win_path "$platform")" --min-api 26 --output "$(win_path "$build/dex")" "$(win_path "$build/app.jar")" "${win_libs[@]}"
(cd "$build/dex" && zip -q -j "$build/unsigned.apk" classes*.dex)
(cd "$build" && zip -q -r unsigned.apk lib)
"$tools/zipalign" -p -f 4 "$build/unsigned.apk" "$build/aligned.apk"
"$tools/apksigner$bat" sign --ks "$(win_path "${REACTOR_KEYSTORE:?}")" --ks-key-alias "${REACTOR_KEY_ALIAS:-rep-reactor}" \
    --ks-pass "file:$(win_path "${REACTOR_KEY_PASSWORD_FILE:?}")" --v4-signing-enabled false --out "$(win_path "${2:?Supply the output path}")" "$(win_path "$build/aligned.apk")"
"$tools/apksigner$bat" verify "$(win_path "$2")"
