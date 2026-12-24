#!/bin/bash
# Membuat dan menandatangani APK. Butuh: aapt, dalvik-exchange, zipalign, apksigner, android.jar, JDK.
# Pemakaian: KEYSTORE=/jalur/lantunin.jks KEYPASS_FILE=/jalur/sandi.txt ANDROID_JAR=/jalur/android.jar ./build.sh hasil.apk
set -e
cd "$(dirname "$0")"; B=$(mktemp -d); OUT=$(realpath -m "$1")
mkdir -p "$B/gen" "$B/cls"
aapt package -f -m -J "$B/gen" -M AndroidManifest.xml -S res -I "$ANDROID_JAR" -F "$B/a.apk"
javac -nowarn -source 8 -target 8 -bootclasspath "$ANDROID_JAR" -d "$B/cls" $(find src "$B/gen" -name '*.java')
dalvik-exchange --dex --min-sdk-version=24 --output="$B/classes.dex" "$B/cls"
(cd "$B" && aapt add a.apk classes.dex >/dev/null)
zipalign -f 4 "$B/a.apk" "$B/b.apk"
apksigner sign --ks "$KEYSTORE" --ks-pass "file:$KEYPASS_FILE" --out "$OUT" "$B/b.apk"
rm -f "$OUT.idsig"
apksigner verify --print-certs "$OUT" | grep SHA-256
