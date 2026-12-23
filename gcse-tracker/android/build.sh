#!/usr/bin/env bash
# Builds gcse-paper-tracker.apk with Ubuntu's Android tools:
#   sudo apt-get install aapt dalvik-exchange zipalign apksigner android-sdk-platform-23 openjdk-17-jdk-headless
# The signing key is made on first run and kept outside the repository
# (KEYSTORE, default ~/.gcse-tracker-release.jks). Updating an installed copy
# needs the same key; with a new key, uninstall the old app first. Papers live
# in your claude.ai account, so reinstalling loses nothing.
set -euo pipefail
cd "$(dirname "$0")"
JAR=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}
KEYSTORE=${KEYSTORE:-$HOME/.gcse-tracker-release.jks}
KS_PASS=${KS_PASS:-gcse-tracker}
OUT=build
rm -rf "$OUT" && mkdir -p "$OUT/gen" "$OUT/classes"
aapt package -f -m -J "$OUT/gen" -M AndroidManifest.xml -S res -I "$JAR" \
  --min-sdk-version 24 --target-sdk-version 35 \
  --version-code "${VERSION_CODE:-3}" --version-name "${VERSION_NAME:-1.2}" \
  -F "$OUT/unsigned.apk"
javac -nowarn -Xlint:-options -source 8 -target 8 -bootclasspath "$JAR" -d "$OUT/classes" \
  $(find src "$OUT/gen" -name '*.java')
dalvik-exchange --dex --output="$OUT/classes.dex" "$OUT/classes"
(cd "$OUT" && aapt add unsigned.apk classes.dex >/dev/null)
zipalign -f 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"
if [ ! -f "$KEYSTORE" ]; then
  keytool -genkeypair -keystore "$KEYSTORE" -alias tracker -keyalg RSA -keysize 3072 -validity 10000 \
    -storepass "$KS_PASS" -keypass "$KS_PASS" -dname "CN=GCSE paper tracker" 2>/dev/null
fi
apksigner sign --ks "$KEYSTORE" --ks-key-alias tracker --ks-pass "pass:$KS_PASS" \
  --out gcse-paper-tracker.apk "$OUT/aligned.apk"
apksigner verify gcse-paper-tracker.apk
echo "Built $(pwd)/gcse-paper-tracker.apk"
