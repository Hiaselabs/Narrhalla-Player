// Passt das von Capacitor erzeugte Android-Projekt an:
// - Narrhalla-Icon statt Capacitor-Standard
// - Versionsnummer (VERSION_CODE, steigt immer) und Versionsname (VERSION_NAME = 1.0.<Build-Nummer>, sonst APP_VERSION)
// - Mikrofon-Berechtigung (eigene Zählstimme)
// - Hintergrund-Dienst, damit Wiedergabe und Bluetooth beim Sperren weiterlaufen
// - Release-Build mit festem Schlüssel, damit neue Versionen sich über die alte installieren
//   lassen, ohne Daten zu verlieren. Der Schlüssel liegt NICHT im Repo: Der Workflow erzeugt ihn
//   beim ersten Lauf, legt ihn verschlüsselt im Branch "android-signing" ab und übergibt ihn über
//   ANDROID_KEYSTORE_FILE und ANDROID_KEYSTORE_PASSWORD (Repository-Secret).
import { copyFileSync, readdirSync, rmSync, readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const res = 'android/app/src/main/res';
for (const dir of readdirSync(res).filter((d) => d.startsWith('mipmap-'))) {
  if (dir.includes('anydpi')) { rmSync(join(res, dir), { recursive: true }); continue; }
  for (const name of ['ic_launcher.png', 'ic_launcher_round.png']) copyFileSync('icons/icon-192.png', join(res, dir, name));
  const fg = join(res, dir, 'ic_launcher_foreground.png');
  if (existsSync(fg)) rmSync(fg);
}

const gradleFile = 'android/app/build.gradle';
let gradle = readFileSync(gradleFile, 'utf8');

// versionCode muss bei jedem Update größer werden, sonst verweigert Android die Installation
const code = process.env.VERSION_CODE || process.env.BUILD_NUMBER;
const appVersion = process.env.VERSION_NAME || (readFileSync('app.js', 'utf8').match(/APP_VERSION = '([^']+)'/) || [])[1] || '0.0.0';
if (code) {
  gradle = gradle
    .replace(/versionCode \d+/, `versionCode ${code}`)
    .replace(/versionName "[^"]*"/, `versionName "${appVersion}"`);
}

if (!gradle.includes('signingConfigs')) {
  gradle = gradle.replace(/buildTypes \{\s*release \{/, `signingConfigs {
        release {
            if (System.getenv('ANDROID_KEYSTORE_FILE')) {
                storeFile file(System.getenv('ANDROID_KEYSTORE_FILE'))
                storePassword System.getenv('ANDROID_KEYSTORE_PASSWORD')
                keyAlias 'narrhalla'
                keyPassword System.getenv('ANDROID_KEYSTORE_PASSWORD')
                enableV1Signing true
                enableV2Signing true
                enableV3Signing true
            }
        }
    }
    buildTypes {
        release {
            if (System.getenv('ANDROID_KEYSTORE_FILE')) signingConfig signingConfigs.release`);
}
writeFileSync(gradleFile, gradle);

// Berechtigungen: Mikrofon (eigene Zählstimme), Hintergrund-Wiedergabe (Bluetooth wach halten)
const manifestFile = 'android/app/src/main/AndroidManifest.xml';
let manifest = readFileSync(manifestFile, 'utf8');
for (const perm of [
  'android.permission.RECORD_AUDIO', 'android.permission.MODIFY_AUDIO_SETTINGS',
  'android.permission.FOREGROUND_SERVICE', 'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
  'android.permission.WAKE_LOCK', 'android.permission.POST_NOTIFICATIONS',
  'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
  'android.permission.REQUEST_INSTALL_PACKAGES', // Update in der App
]) {
  if (!manifest.includes(perm)) manifest = manifest.replace('</manifest>', `    <uses-permission android:name="${perm}" />\n</manifest>`);
}
if (!manifest.includes('KeepAliveService')) {
  manifest = manifest.replace('</application>', `    <service android:name=".KeepAliveService" android:exported="false" android:foregroundServiceType="mediaPlayback" />\n    </application>`);
}
writeFileSync(manifestFile, manifest);

// eigener Code: Hintergrund-Dienst und Plugin „KeepAlive“
const javaDir = 'android/app/src/main/java/de/narrhalla/player';
for (const f of readdirSync('native/android/java')) copyFileSync(join('native/android/java', f), join(javaDir, f));
mkdirSync(join(res, 'drawable'), { recursive: true });
for (const f of readdirSync('native/android/res/drawable')) copyFileSync(join('native/android/res/drawable', f), join(res, 'drawable', f));
console.log('Android-Projekt angepasst (Icons, Version, Signatur)');
