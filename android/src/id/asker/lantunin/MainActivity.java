package id.asker.lantunin;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

/** Membuka situs Lantunin sebagai aplikasi. Video YouTube tetap diputar oleh pemutar resminya. */
public class MainActivity extends Activity {
    static final String HOME = "https://reksa-yp.github.io/lantunin/";
    static final int FILES = 1, MIC = 2;

    FrameLayout root;
    WebView web;
    View full;
    WebChromeClient.CustomViewCallback fullDone;
    ValueCallback<Uri[]> picker;
    PermissionRequest micAsk;
    /** Host situs saat ini. Ikut berubah bila GitHub Pages mengalihkan ke domain sendiri. */
    String host = Uri.parse(HOME).getHost();

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        root = new FrameLayout(this);
        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setUserAgentString(s.getUserAgentString() + " LantuninApp/1.0");
        web.setWebViewClient(new Pages());
        web.setWebChromeClient(new Chrome());
        if (state == null || web.restoreState(state) == null) web.loadUrl(HOME);
    }

    boolean ours(Uri u) { return u != null && "https".equals(u.getScheme()) && host.equalsIgnoreCase(u.getHost()); }

    void outside(Uri u) {
        String sc = u.getScheme();
        if (!"https".equals(sc) && !"http".equals(sc)) return;
        try { startActivity(new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE)); } catch (Exception e) { }
    }

    class Pages extends WebViewClient {
        // Dipanggil pada Android 7 ke atas.
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            if (!r.isForMainFrame()) return false;
            Uri u = r.getUrl();
            if (ours(u)) {
                if (u.getPath() != null && u.getPath().endsWith(".apk")) { outside(u); return true; }
                return false;
            }
            // Pengalihan dari alamat awal ke domain sendiri: tetap di dalam aplikasi.
            if (!r.hasGesture() && "https".equals(u.getScheme()) && web.getProgress() < 100 && !loaded) { host = u.getHost(); return false; }
            outside(u);
            return true;
        }
        boolean loaded;
        @Override public void onPageFinished(WebView v, String url) { if (ours(Uri.parse(url))) loaded = true; }
        @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
            if (!r.isForMainFrame()) return;
            v.loadDataWithBaseURL(HOME, "<meta name=viewport content='width=device-width'><body style='background:#000;color:#fff;font:18px sans-serif;display:grid;place-content:center;gap:20px;height:90vh;text-align:center;padding:24px'><div>Lantunin belum bisa dibuka.<br>Periksa koneksi internet.</div><a href='" + HOME + "' style='background:#ff5574;color:#24040c;padding:14px;border-radius:24px;text-decoration:none;font-weight:bold'>Coba lagi</a>", "text/html", "utf-8", HOME);
        }
    }

    class Chrome extends WebChromeClient {
        @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
            if (picker != null) picker.onReceiveValue(null);
            picker = cb;
            Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
            try { startActivityForResult(Intent.createChooser(i, "Pilih lagu"), FILES); } catch (Exception e) { picker = null; return false; }
            return true;
        }
        @Override public void onPermissionRequest(PermissionRequest r) {
            boolean audio = false;
            for (String x : r.getResources()) if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(x)) audio = true;
            if (!audio || !ours(r.getOrigin())) { r.deny(); return; }
            if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) grantMic(r);
            else { if (micAsk != null) micAsk.deny(); micAsk = r; requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, MIC); }
        }
        @Override public void onShowCustomView(View v, CustomViewCallback cb) {
            if (full != null) { cb.onCustomViewHidden(); return; }
            full = v; fullDone = cb;
            root.addView(v, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            web.setVisibility(View.INVISIBLE);
            root.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION);
        }
        @Override public void onHideCustomView() { closeFull(); }
    }

    void grantMic(PermissionRequest r) { r.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE}); }

    void closeFull() {
        if (full == null) return;
        root.removeView(full); full = null;
        web.setVisibility(View.VISIBLE);
        root.setSystemUiVisibility(View.SYSTEM_UI_FLAG_VISIBLE);
        if (fullDone != null) { fullDone.onCustomViewHidden(); fullDone = null; }
    }

    @Override public void onRequestPermissionsResult(int code, String[] p, int[] g) {
        if (code != MIC || micAsk == null) return;
        if (g.length > 0 && g[0] == PackageManager.PERMISSION_GRANTED) grantMic(micAsk); else micAsk.deny();
        micAsk = null;
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        if (code != FILES || picker == null) return;
        Uri[] out = null;
        if (result == RESULT_OK && data != null) {
            ClipData c = data.getClipData();
            if (c != null) { out = new Uri[c.getItemCount()]; for (int i = 0; i < out.length; i++) out[i] = c.getItemAt(i).getUri(); }
            else if (data.getData() != null) out = new Uri[]{data.getData()};
        }
        picker.onReceiveValue(out); picker = null;
    }

    @Override public void onBackPressed() {
        if (full != null) closeFull(); else if (web.canGoBack()) web.goBack(); else super.onBackPressed();
    }
    // Aplikasi ditutup atau layar mati: semua pemutaran berhenti, sesuai aturan pemutar YouTube.
    @Override protected void onPause() { web.evaluateJavascript("window.lantuninPause&&lantuninPause()", null); web.onPause(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); }
    @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); web.saveState(b); }
    @Override protected void onDestroy() { root.removeView(web); web.destroy(); super.onDestroy(); }
}
