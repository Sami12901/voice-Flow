import fs from 'node:fs';
import path from 'node:path';

const androidRoot = path.resolve(process.cwd(), 'android');
const manifestPath = path.join(androidRoot, 'app', 'src', 'main', 'AndroidManifest.xml');
const mainActivityPath = path.join(
  androidRoot,
  'app',
  'src',
  'main',
  'java',
  'com',
  'voiceflowlocal',
  'mobile',
  'MainActivity.java'
);

if (!fs.existsSync(manifestPath)) {
  console.error('Android project not initialized yet. Run `npx @capacitor/cli@6 add android` first.');
  process.exit(1);
}

// 1. Ensure microphone permissions exist in AndroidManifest.xml
let manifest = fs.readFileSync(manifestPath, 'utf8');
const perms = [
  '<uses-permission android:name="android.permission.RECORD_AUDIO" />',
  '<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />',
];
for (const perm of perms) {
  if (!manifest.includes(perm)) {
    manifest = manifest.replace('<application', `    ${perm}\n    <application`);
  }
}
fs.writeFileSync(manifestPath, manifest, 'utf8');

// 2. Patch MainActivity.java to request runtime RECORD_AUDIO permission and grant WebView audio capture
const mainActivityJava = `package com.voiceflowlocal.mobile;

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final int AUDIO_PERMISSION_REQUEST_CODE = 1001;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(
                this,
                new String[]{Manifest.permission.RECORD_AUDIO},
                AUDIO_PERMISSION_REQUEST_CODE
            );
        }

        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().setWebChromeClient(new WebChromeClient() {
                @Override
                public void onPermissionRequest(final PermissionRequest request) {
                    runOnUiThread(() -> request.grant(request.getResources()));
                }
            });
        }
    }
}
`;

fs.mkdirSync(path.dirname(mainActivityPath), { recursive: true });
fs.writeFileSync(mainActivityPath, mainActivityJava, 'utf8');

// 3. Copy VoiceFlow Local PNG icons into Android mipmap launcher resources
const icon512 = path.resolve(process.cwd(), 'public', 'icons', 'icon-512.png');
const icon192 = path.resolve(process.cwd(), 'public', 'icons', 'icon-192.png');
const resDir = path.join(androidRoot, 'app', 'src', 'main', 'res');
const mipmaps = [
  ['mipmap-mdpi', icon192],
  ['mipmap-hdpi', icon192],
  ['mipmap-xhdpi', icon192],
  ['mipmap-xxhdpi', icon512],
  ['mipmap-xxxhdpi', icon512],
];

for (const [folder, srcIcon] of mipmaps) {
  if (!fs.existsSync(srcIcon)) continue;
  const targetDir = path.join(resDir, folder);
  if (fs.existsSync(targetDir)) {
    fs.copyFileSync(srcIcon, path.join(targetDir, 'ic_launcher.png'));
    fs.copyFileSync(srcIcon, path.join(targetDir, 'ic_launcher_round.png'));
    fs.copyFileSync(srcIcon, path.join(targetDir, 'ic_launcher_foreground.png'));
  }
}

console.log('Android manifest, MainActivity audio bridge, and launcher icons configured.');
