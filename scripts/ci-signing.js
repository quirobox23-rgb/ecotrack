// Used by the GitHub build: after `expo prebuild`, sign release builds with
// the upload key (from GitHub secrets) instead of the debug key.
const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, '..', 'android', 'app', 'build.gradle');
let g = fs.readFileSync(file, 'utf8');

const release = `
        release {
            storeFile file(System.getenv('ANDROID_KEYSTORE_PATH'))
            storePassword System.getenv('ANDROID_KEYSTORE_PASSWORD')
            keyAlias System.getenv('ANDROID_KEY_ALIAS')
            keyPassword System.getenv('ANDROID_KEY_PASSWORD')
        }`;

if (!g.includes("System.getenv('ANDROID_KEYSTORE_PATH')")) {
  g = g.replace(/signingConfigs \{\n(\s+debug \{[\s\S]*?\n\s+\})/, (m) => m + release);
  const marker = /(release \{\n(?:\s*\/\/.*\n)*\s*)signingConfig signingConfigs\.debug/;
  if (!marker.test(g)) throw new Error('Could not find the release signing line in build.gradle');
  g = g.replace(marker, '$1signingConfig signingConfigs.release');
}
fs.writeFileSync(file, g);
console.log('Release signing configured');
