#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

sdk=${ANDROID_SDK_ROOT:-${ANDROID_HOME:-}}
: "${sdk:?Set ANDROID_SDK_ROOT to an Android SDK installation}"
: "${REACTOR_KEYSTORE:?Set REACTOR_KEYSTORE to your signing keystore}"
: "${REACTOR_KEY_PASSWORD_FILE:?Set REACTOR_KEY_PASSWORD_FILE to the file containing its password}"
tools=${ANDROID_BUILD_TOOLS:-"$sdk/build-tools/35.0.0"}
platform=${ANDROID_PLATFORM_JAR:-"$sdk/platforms/android-35/android.jar"}
compiler=${JAVA_HOME:+"$JAVA_HOME/bin/"}javac
variant=${2:-phone}
case "$variant" in
  phone) manifest=AndroidManifest.xml; app_sources=android; app_resources=res; minimum=26; assets=(-A web -A wear/notices) ;;
  wear) manifest=wear/AndroidManifest.xml; app_sources=wear/src; app_resources=wear/res; minimum=30; assets=(-A wear/notices) ;;
  *) printf 'Unknown variant: %s\n' "$variant" >&2; exit 2 ;;
esac
output=${1:-"$PWD/rep-reactor-$variant.apk"}
build=$(mktemp -d)
trap 'rm -rf "$build"' EXIT
mkdir -p "$build/java" "$build/dex" "$build/generated" "$build/deps"
cache=${REACTOR_DEPS_DIR:-"${TMPDIR:-/tmp}/rep-reactor-wear-maven"}
mkdir -p "$cache"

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
done < wear/dependencies.txt

"$tools/aapt2" compile --dir "$app_resources" -o "$build/resources.zip"
if [ "$variant" = wear ]; then
    "$tools/aapt2" compile res/drawable/reactor_icon.xml -o "$build"
    compiled+=(-R "$build/drawable_reactor_icon.xml.flat")
fi
extra=$(IFS=:; printf '%s' "${packages[*]}")
"$tools/aapt2" link -I "$platform" --manifest "$manifest" "${assets[@]}" --java "$build/generated" \
    --extra-packages "$extra" --auto-add-overlay "${compiled[@]}" -R "$build/resources.zip" -o "$build/unsigned.apk"

classpath=$(IFS=:; printf '%s' "${libraries[*]}")
mapfile -d '' sources < <(find "$app_sources" wear/shared "$build/generated" -name '*.java' -print0)
"$compiler" -encoding UTF-8 --release 17 -classpath "$platform:$classpath" -d "$build/java" "${sources[@]}"
mapfile -d '' classes < <(find "$build/java" -name '*.class' -print0)
"$tools/d8" --lib "$platform" --min-api "$minimum" --output "$build/dex" "${classes[@]}" "${libraries[@]}"
(cd "$build/dex" && zip -q -j "$build/unsigned.apk" classes*.dex)

"$tools/zipalign" -p -f 4 "$build/unsigned.apk" "$build/aligned.apk"
mkdir -p "$(dirname "$output")"
"$tools/apksigner" sign --ks "$REACTOR_KEYSTORE" \
    --ks-key-alias "${REACTOR_KEY_ALIAS:-rep-reactor}" \
    --ks-pass "file:$REACTOR_KEY_PASSWORD_FILE" --v4-signing-enabled false \
    --out "$output" "$build/aligned.apk"
"$tools/apksigner" verify "$output"
