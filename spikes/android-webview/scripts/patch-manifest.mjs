// Adds camera/mic permissions to the Capacitor-generated manifest (android/ is not committed).
import { readFileSync, writeFileSync } from 'node:fs';
const f = 'android/app/src/main/AndroidManifest.xml';
const perms = ['CAMERA', 'RECORD_AUDIO', 'MODIFY_AUDIO_SETTINGS']
  .map((p) => `    <uses-permission android:name="android.permission.${p}" />`).join('\n');
const xml = readFileSync(f, 'utf8');
if (!xml.includes('permission.CAMERA')) writeFileSync(f, xml.replace(/(\s*<uses-permission android:name="android.permission.INTERNET" \/>)/, `$1\n${perms}`));
