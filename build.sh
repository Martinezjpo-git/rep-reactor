#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

sdk=${ANDROID_SDK_ROOT:-${ANDROID_HOME:-}}
: "${sdk:?Set ANDROID_SDK_ROOT to an Android SDK installation}"
if [[ ${3:-} != release-inputs ]]; then
: "${REACTOR_KEYSTORE:?Set REACTOR_KEYSTORE to your signing keystore}"
: "${REACTOR_KEY_PASSWORD_FILE:?Set REACTOR_KEY_PASSWORD_FILE to the file containing its password}"
fi
tools=${ANDROID_BUILD_TOOLS:-"$sdk/build-tools/35.0.0"}
platform=${ANDROID_PLATFORM_JAR:-"$sdk/platforms/android-36/android.jar"}
compiler=${JAVA_HOME:+"$JAVA_HOME/bin/"}javac
variant=${2:-phone}
package_args=()
case "$variant" in
  phone|preview) manifest=AndroidManifest.xml; app_sources=android; app_resources=res; minimum=26; assets=(-A web -A wear/notices) ;;
  wear|wear-preview) manifest=wear/AndroidManifest.xml; app_sources=wear/src; app_resources=wear/res; minimum=30; assets=(-A wear/notices) ;;
  *) printf 'Unknown variant: %s\n' "$variant" >&2; exit 2 ;;
esac
output=${1:-"$PWD/rep-reactor-$variant.apk"}
build=$(mktemp -d)
trap 'rm -rf "$build"' EXIT
mkdir -p "$build/java" "$build/dex" "$build/generated" "$build/deps"
cache=${REACTOR_DEPS_DIR:-"${TMPDIR:-/tmp}/rep-reactor-wear-maven"}
mkdir -p "$cache"
lock=wear/dependencies.sha256
[ -f "$lock" ] || : > "$lock"

if [ "$variant" = wear-preview ]; then
    variant=wear
    package_args=(--rename-manifest-package com.repreactor.preview)
elif [ "$variant" = preview ]; then
    sed 's/android:label="Rep Reactor"/android:label="Rep Reactor Preview"/' AndroidManifest.xml > "$build/AndroidManifest.xml"
    manifest="$build/AndroidManifest.xml"
    package_args=(--rename-manifest-package com.repreactor.preview)
fi

libraries=()
compiled=()
packages=()
while IFS='|' read -r group artifact version type; do
    dest="$cache/$artifact-$version.$type"
    if [ ! -s "$dest" ]; then
        path="${group//./\/}/$artifact/$version/$artifact-$version.$type"
        download=$(mktemp "$cache/download.XXXXXX")
        if ! curl -fsSL --retry 2 "https://dl.google.com/dl/android/maven2/$path" -o "$download"; then
            rm -f "$download"
            exit 1
        fi
        mv "$download" "$dest"
    fi
    # The first build records each library's checksum. Commit dependencies.sha256, and later builds refuse a changed file.
    digest=$(sha256sum "$dest" | cut -d ' ' -f 1)
    known=$(tr -d '\r' 2>/dev/null < "$lock" | awk -v name="$artifact-$version.$type" '$2 == name { print $1 }')
    if [ -z "$known" ]; then
        printf '%s  %s\n' "$digest" "$artifact-$version.$type" >> "$lock"
    elif [ "$known" != "$digest" ]; then
        echo "Checksum mismatch for $artifact-$version.$type. Delete it from $cache and check why it changed." >&2
        exit 1
    fi
    if [ "$type" = jar ]; then
        libraries+=("$dest")
        continue
    fi
    dir="$build/deps/$artifact"
    mkdir "$dir"
    unzip -q "$dest" -d "$dir"
    if [ -f "$dir/classes.jar" ]; then libraries+=("$dir/classes.jar"); fi
    if [ -d "$dir/libs" ]; then
        while IFS= read -r -d '' library; do libraries+=("$library"); done < <(find "$dir/libs" -name '*.jar' -print0)
    fi
    if [ -d "$dir/res" ]; then
        "$tools/aapt2" compile --dir "$dir/res" -o "$dir/resources.zip"
        compiled+=(-R "$dir/resources.zip")
    fi
    if [ -s "$dir/R.txt" ]; then
        package=$(sed -n 's/.* package="\([^"]*\)".*/\1/p' "$dir/AndroidManifest.xml")
        if [ -n "$package" ]; then packages+=("$package"); fi
    fi
done < <({ cat wear/dependencies.txt; if [ "$variant" != wear ]; then cat android/drive-dependencies.txt; fi; } | tr -d '\r')

"$tools/aapt2" compile --dir "$app_resources" -o "$build/resources.zip"
if [ "$variant" = wear ]; then
    icon_path=res/drawable/reactor_icon.xml
    case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) icon_path='res\drawable\reactor_icon.xml' ;; esac
    "$tools/aapt2" compile "$icon_path" -o "$build"
    compiled+=(-R "$build/drawable_reactor_icon.xml.flat")
fi
extra=$(IFS=:; printf '%s' "${packages[*]}")
"$tools/aapt2" link -I "$platform" "${package_args[@]}" --manifest "$manifest" "${assets[@]}" --java "$build/generated" \
    --extra-packages "$extra" --auto-add-overlay "${compiled[@]}" -R "$build/resources.zip" -o "$build/unsigned.apk"

sep=:; bat=''
win_path() { printf '%s' "$1"; }
case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) sep=';'; bat='.bat'; win_path() { cygpath -m "$1"; } ;; esac
win_libs=()
for lib in "${libraries[@]}"; do win_libs+=("$(win_path "$lib")"); done
classpath=$(IFS="$sep"; printf '%s' "${win_libs[*]}")
mapfile -d '' sources < <(find "$app_sources" wear/shared "$build/generated" -name '*.java' -print0)
"$compiler" -encoding UTF-8 --release 17 -classpath "$(win_path "$platform")$sep$classpath" -d "$build/java" "${sources[@]}"
"${JAVA_HOME:+$JAVA_HOME/bin/}jar" cf "$(win_path "$build/app.jar")" -C "$(win_path "$build/java")" .
"$tools/d8$bat" --lib "$(win_path "$platform")" --min-api "$minimum" --output "$(win_path "$build/dex")" "$(win_path "$build/app.jar")" "${win_libs[@]}"
(cd "$build/dex" && zip -q -j "$build/unsigned.apk" classes*.dex)

"$tools/zipalign" -p -f 4 "$build/unsigned.apk" "$build/aligned.apk"
mkdir -p "$(dirname "$output")"
if [[ ${3:-} == release-inputs ]]; then
    : "${BUNDLETOOL:?Set BUNDLETOOL to bundletool-all-1.18.2.jar}"
    [[ "$output" = /*.apk && ${#package_args[@]} == 0 ]] || exit 2
    cp "$build/aligned.apk" "$output"
    "$tools/aapt2" convert --output-format proto -o "$build/proto.zip" "$build/unsigned.apk"
    mkdir -p "$build/base/manifest" "$build/base/dex"
    (
        cd "$build/base"
        unzip -q ../proto.zip
        mv AndroidManifest.xml manifest/
        mv classes*.dex dex/
        zip -qr ../base.zip .
    )
    java -jar "$BUNDLETOOL" build-bundle --modules="$build/base.zip" --output="$build/app.aab"
    java -jar "$BUNDLETOOL" validate --bundle="$build/app.aab"
    cp "$build/app.aab" "${output%.apk}.aab"
    exit 0
fi
"$tools/apksigner$bat" sign --ks "$(win_path "$REACTOR_KEYSTORE")" \
    --ks-key-alias "${REACTOR_KEY_ALIAS:-rep-reactor}" \
    --ks-pass "file:$(win_path "$REACTOR_KEY_PASSWORD_FILE")" --v4-signing-enabled false \
    --out "$(win_path "$output")" "$(win_path "$build/aligned.apk")"
"$tools/apksigner$bat" verify "$(win_path "$output")"
