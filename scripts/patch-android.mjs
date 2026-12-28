import fs from 'node:fs';
import path from 'node:path';

const flavor = process.argv[2];
const FLAVORS = {
  admin: {
    appId: 'com.superstudylibrary.admin',
    appName: 'SSL Admin'
  },
  student: {
    appId: 'com.superstudylibrary.student',
    appName: 'SSL Student'
  }
};

if (!FLAVORS[flavor]) {
  console.error(`Invalid flavor "${flavor}". Use "admin" or "student".`);
  process.exit(1);
}

const { appId, appName } = FLAVORS[flavor];
const root = process.cwd();
const androidMain = path.join(root, 'android', 'app', 'src', 'main');

// ---------------------------------------------------------------------------
// 1. Patch AndroidManifest.xml (INTERNET, network, legacy storage & <queries>)
// ---------------------------------------------------------------------------
const manifestPath = path.join(androidMain, 'AndroidManifest.xml');
let manifest = fs.readFileSync(manifestPath, 'utf8');

const permissions = [
  { key: 'android.permission.INTERNET', xml: '    <uses-permission android:name="android.permission.INTERNET" />' },
  { key: 'android.permission.ACCESS_NETWORK_STATE', xml: '    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />' },
  { key: 'android.permission.WRITE_EXTERNAL_STORAGE', xml: '    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="28" />' }
];

for (const p of permissions) {
  if (!manifest.includes(p.key)) {
    manifest = manifest.replace('</manifest>', `${p.xml}\n</manifest>`);
  }
}

if (!manifest.includes('<queries>')) {
  const queriesXml = `
    <queries>
        <intent>
            <action android:name="android.intent.action.VIEW" />
            <data android:scheme="https" />
        </intent>
        <intent>
            <action android:name="android.intent.action.VIEW" />
            <data android:scheme="http" />
        </intent>
        <intent>
            <action android:name="android.intent.action.VIEW" />
            <data android:scheme="whatsapp" />
        </intent>
        <intent>
            <action android:name="android.intent.action.VIEW" />
            <data android:scheme="tel" />
        </intent>
        <intent>
            <action android:name="android.intent.action.VIEW" />
            <data android:scheme="mailto" />
        </intent>
    </queries>
`;
  manifest = manifest.replace('</manifest>', `${queriesXml}</manifest>`);
}

fs.writeFileSync(manifestPath, manifest, 'utf8');

// ---------------------------------------------------------------------------
// 2. Ensure exact app_name & package strings in strings.xml
// ---------------------------------------------------------------------------
const stringsPath = path.join(androidMain, 'res', 'values', 'strings.xml');
const stringsXml = `<?xml version='1.0' encoding='utf-8'?>
<resources>
    <string name="app_name">${appName}</string>
    <string name="title_activity_main">${appName}</string>
    <string name="package_name">${appId}</string>
    <string name="custom_url_scheme">${appId}</string>
</resources>
`;
fs.writeFileSync(stringsPath, stringsXml, 'utf8');

// ---------------------------------------------------------------------------
// 3. Patch MainActivity.java (Hardware Back button + PDF/file DownloadListener)
// ---------------------------------------------------------------------------
const javaDir = path.join(androidMain, 'java', ...appId.split('.'));
fs.mkdirSync(javaDir, { recursive: true });
const mainActivityPath = path.join(javaDir, 'MainActivity.java');

const mainActivityJava = `package ${appId};

import android.app.DownloadManager;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.URLUtil;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

public class MainActivity extends BridgeActivity {
    private long lastBackPressMs = 0L;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (this.getBridge() != null && this.getBridge().getWebView() != null) {
            WebView webView = this.getBridge().getWebView();
            WebSettings settings = webView.getSettings();
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
            settings.setJavaScriptCanOpenWindowsAutomatically(true);
            settings.setSupportMultipleWindows(false);

            // Handle direct PDF, JSON backup, and data-URL file downloads cleanly
            webView.setDownloadListener(new DownloadListener() {
                @Override
                public void onDownloadStart(String url, String userAgent, String contentDisposition, String mimeType, long contentLength) {
                    handleDownload(url, userAgent, contentDisposition, mimeType);
                }
            });
        }

        // Clean hardware Back button handling: close modal -> goBack -> double-press to exit
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (getBridge() == null || getBridge().getWebView() == null) {
                    handleExitConfirm();
                    return;
                }
                WebView webView = getBridge().getWebView();
                webView.evaluateJavascript(
                    "(function(){try{if(typeof window.__sslHandleBackButton==='function'){var r=window.__sslHandleBackButton();if(r==='handled')return 'handled';}}catch(e){}var m=document.querySelector('#modalRoot .fixed');if(m&&typeof closeModal==='function'){closeModal();return 'closed';}return 'none';})()",
                    result -> {
                        if (result != null && (result.contains("handled") || result.contains("closed"))) {
                            return;
                        }
                        if (webView.canGoBack()) {
                            webView.goBack();
                        } else {
                            handleExitConfirm();
                        }
                    }
                );
            }
        });
    }

    private void handleExitConfirm() {
        long now = System.currentTimeMillis();
        if (now - lastBackPressMs < 2000L) {
            finish();
        } else {
            lastBackPressMs = now;
            Toast.makeText(this, "Press back again to exit ${appName}", Toast.LENGTH_SHORT).show();
        }
    }

    private void handleDownload(String url, String userAgent, String contentDisposition, String mimeType) {
        if (url == null || url.isEmpty()) return;

        // Handle Base64 data: URLs (e.g. reassembled chunked PDFs)
        if (url.startsWith("data:")) {
            saveDataUrlToDownloads(url, mimeType);
            return;
        }

        // Fallback to external browser/viewer for blob: or non-http links
        if (!url.startsWith("http://") && !url.startsWith("https://")) {
            try {
                Intent viewIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                startActivity(viewIntent);
            } catch (Exception e) {
                Toast.makeText(this, "Unable to open link", Toast.LENGTH_SHORT).show();
            }
            return;
        }

        try {
            DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
            String safeMime = (mimeType != null && !mimeType.isEmpty()) ? mimeType : "application/octet-stream";
            String fileName = URLUtil.guessFileName(url, contentDisposition, safeMime);
            request.setMimeType(safeMime);
            String cookies = CookieManager.getInstance().getCookie(url);
            if (cookies != null) request.addRequestHeader("cookie", cookies);
            if (userAgent != null) request.addRequestHeader("User-Agent", userAgent);
            request.setTitle(fileName);
            request.setDescription("Downloading file...");
            request.allowScanningByMediaScanner();
            request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName);
            DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
            if (dm != null) {
                dm.enqueue(request);
                Toast.makeText(this, "Downloading " + fileName, Toast.LENGTH_SHORT).show();
            }
        } catch (Exception e) {
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
            } catch (Exception ignored) {
                Toast.makeText(this, "Download failed", Toast.LENGTH_SHORT).show();
            }
        }
    }

    private void saveDataUrlToDownloads(String dataUrl, String fallbackMime) {
        try {
            int commaIdx = dataUrl.indexOf(',');
            if (commaIdx < 0) return;
            String header = dataUrl.substring(5, commaIdx);
            String payload = dataUrl.substring(commaIdx + 1);
            String mime = fallbackMime != null && !fallbackMime.isEmpty() ? fallbackMime : "application/pdf";
            int semiIdx = header.indexOf(';');
            if (semiIdx > 0) mime = header.substring(0, semiIdx);
            String ext = mime.contains("pdf") ? ".pdf" : mime.contains("json") ? ".json" : ".bin";
            String fileName = "SSL-" + System.currentTimeMillis() + ext;
            byte[] bytes = header.contains("base64")
                ? Base64.decode(payload, Base64.DEFAULT)
                : Uri.decode(payload).getBytes("UTF-8");

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, fileName);
                values.put(MediaStore.Downloads.MIME_TYPE, mime);
                values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (uri != null) {
                    try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                        if (out != null) out.write(bytes);
                    }
                }
            } else {
                File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                File target = new File(dir, fileName);
                try (FileOutputStream fos = new FileOutputStream(target)) {
                    fos.write(bytes);
                }
            }
            Toast.makeText(this, "Saved to Downloads: " + fileName, Toast.LENGTH_LONG).show();
        } catch (Exception e) {
            Toast.makeText(this, "Could not save file", Toast.LENGTH_SHORT).show();
        }
    }
}
`;

fs.writeFileSync(mainActivityPath, mainActivityJava, 'utf8');

// ---------------------------------------------------------------------------
// 4. Patch android/app/build.gradle (Auto-Increment Version + Release Signing)
// ---------------------------------------------------------------------------
const buildGradlePath = path.join(root, 'android', 'app', 'build.gradle');
if (fs.existsSync(buildGradlePath)) {
  let gradle = fs.readFileSync(buildGradlePath, 'utf8');

  if (!gradle.includes(`applicationId "${appId}"`) && !gradle.includes(`applicationId '${appId}'`)) {
    throw new Error(`Unexpected applicationId in ${buildGradlePath}; expected "${appId}".`);
  }

  const versionCodeEnv = (process.env.APP_VERSION_CODE || '').trim();
  const versionNameEnv = (process.env.APP_VERSION_NAME || '').trim();

  if (versionCodeEnv) {
    const code = Number.parseInt(versionCodeEnv, 10);
    if (!Number.isInteger(code) || code <= 0) {
      throw new Error(`Invalid APP_VERSION_CODE: "${versionCodeEnv}"`);
    }
    if (!/versionCode\s+\d+/.test(gradle)) {
      throw new Error(`Could not locate versionCode in ${buildGradlePath}`);
    }
    gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${code}`);
    console.log(`Set versionCode = ${code}`);
  }

  if (versionNameEnv) {
    const safeName = versionNameEnv.replace(/["'\\]/g, '');
    if (!/versionName\s+["'][^"']*["']/.test(gradle)) {
      throw new Error(`Could not locate versionName in ${buildGradlePath}`);
    }
    gradle = gradle.replace(/versionName\s+["'][^"']*["']/, `versionName "${safeName}"`);
    console.log(`Set versionName = "${safeName}"`);
  }

  const ksPath = (process.env.ANDROID_KEYSTORE_PATH || '').trim();
  if (ksPath) {
    const required = [
      'ANDROID_KEYSTORE_PATH',
      'ANDROID_KEYSTORE_PASSWORD',
      'ANDROID_KEY_ALIAS',
      'ANDROID_KEY_PASSWORD'
    ];
    for (const k of required) {
      if (!(process.env[k] || '').trim()) {
        throw new Error(`Missing required signing env var: ${k}`);
      }
    }

    if (!gradle.includes('signingConfigs {')) {
      const signingBlock = `    signingConfigs {
        release {
            storeFile file(System.getenv("ANDROID_KEYSTORE_PATH"))
            storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
            keyAlias System.getenv("ANDROID_KEY_ALIAS")
            keyPassword System.getenv("ANDROID_KEY_PASSWORD")
        }
    }
    buildTypes {`;
      if (!/buildTypes\s*\{/.test(gradle)) {
        throw new Error(`Could not locate buildTypes block in ${buildGradlePath}`);
      }
      gradle = gradle.replace(/buildTypes\s*\{/, signingBlock);
    }

    if (!gradle.includes('signingConfig signingConfigs.release')) {
      const releaseRegex = /(buildTypes\s*\{[\s\S]*?release\s*\{)/;
      if (!releaseRegex.test(gradle)) {
        throw new Error(`Could not locate buildTypes.release block in ${buildGradlePath}`);
      }
      gradle = gradle.replace(releaseRegex, '$1\n            signingConfig signingConfigs.release');
    }
    console.log('Configured Gradle release signingConfig (reading credentials from env vars).');
  } else {
    console.log('ANDROID_KEYSTORE_PATH not set; skipping release signingConfig patch.');
  }

  fs.writeFileSync(buildGradlePath, gradle, 'utf8');
} else {
  console.warn(`Warning: ${buildGradlePath} not found; skipping Gradle patch.`);
}

console.log(`Patched AndroidManifest.xml, strings.xml, MainActivity.java, and build.gradle for ${appName} (${appId}).`);
