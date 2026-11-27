package ir.personalfinance.app;

import android.app.AlertDialog;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.JsResult;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

public class MainActivity extends ComponentActivity {
    private WebView webView;
    private String pendingBackupJson;

    private final ActivityResultLauncher<String> createBackupLauncher =
            registerForActivityResult(new ActivityResultContracts.CreateDocument("application/json"), uri -> {
                if (uri == null) {
                    toast("ذخیره فایل پشتیبان لغو شد.");
                    return;
                }
                writeBackup(uri);
            });

    private final ActivityResultLauncher<String[]> openBackupLauncher =
            registerForActivityResult(new ActivityResultContracts.OpenDocument(), uri -> {
                if (uri == null) {
                    toast("انتخاب فایل پشتیبان لغو شد.");
                    return;
                }
                readBackup(uri);
            });

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(Color.rgb(20, 36, 61));
        getWindow().setNavigationBarColor(Color.WHITE);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);

        webView = new WebView(this);
        webView.setBackgroundColor(Color.rgb(243, 246, 251));
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowFileAccessFromFileURLs(true);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setAllowContentAccess(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setGeolocationEnabled(false);

        webView.setWebViewClient(new WebViewClient());
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onJsConfirm(WebView view, String url, String message, JsResult result) {
                new AlertDialog.Builder(MainActivity.this)
                        .setMessage(message)
                        .setPositiveButton("تأیید", (dialog, which) -> result.confirm())
                        .setNegativeButton("انصراف", (dialog, which) -> result.cancel())
                        .setOnCancelListener(dialog -> result.cancel())
                        .show();
                return true;
            }

            @Override
            public boolean onJsAlert(WebView view, String url, String message, JsResult result) {
                new AlertDialog.Builder(MainActivity.this)
                        .setMessage(message)
                        .setPositiveButton("باشه", (dialog, which) -> result.confirm())
                        .setOnCancelListener(dialog -> result.cancel())
                        .show();
                return true;
            }
        });
        webView.addJavascriptInterface(new AndroidBridge(), "AndroidBridge");
        setContentView(webView);
        webView.loadUrl("file:///android_asset/index.html");

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (webView == null) {
                    finish();
                    return;
                }
                webView.evaluateJavascript("window.closeModalOrGoHome ? window.closeModalOrGoHome() : false", result -> {
                    if ("false".equals(result) || "null".equals(result)) finish();
                });
            }
        });
    }

    private class AndroidBridge {
        @JavascriptInterface
        public void exportBackup(String json) {
            pendingBackupJson = json;
            runOnUiThread(() -> createBackupLauncher.launch("پشتیبان_حسابداری_شخصی.json"));
        }

        @JavascriptInterface
        public void importBackup() {
            runOnUiThread(() -> openBackupLauncher.launch(new String[]{"application/json", "text/json", "*/*"}));
        }
    }

    private void writeBackup(Uri uri) {
        try (OutputStream output = getContentResolver().openOutputStream(uri)) {
            if (output == null) throw new IllegalStateException("امکان نوشتن در فایل انتخاب‌شده وجود ندارد.");
            output.write((pendingBackupJson == null ? "{}" : pendingBackupJson).getBytes(StandardCharsets.UTF_8));
            output.flush();
            pendingBackupJson = null;
            toast("فایل پشتیبان با موفقیت ذخیره شد.");
        } catch (Exception exception) {
            toast("ذخیره پشتیبان ناموفق بود: " + exception.getMessage());
        }
    }

    private void readBackup(Uri uri) {
        new Thread(() -> {
            try (InputStream input = getContentResolver().openInputStream(uri);
                 ByteArrayOutputStream buffer = new ByteArrayOutputStream()) {
                if (input == null) throw new IllegalStateException("فایل قابل خواندن نیست.");
                byte[] data = new byte[8192];
                int count;
                while ((count = input.read(data)) != -1) buffer.write(data, 0, count);
                String rawJson = buffer.toString(StandardCharsets.UTF_8.name());
                final String json = (!rawJson.isEmpty() && rawJson.charAt(0) == '\uFEFF')
                        ? rawJson.substring(1) : rawJson;
                new JSONObject(json); // Validate JSON before passing it to the WebView.
                runOnUiThread(() -> {
                    if (webView != null) {
                        String safelyQuoted = JSONObject.quote(json);
                        webView.evaluateJavascript("window.receiveBackup(" + safelyQuoted + ")", null);
                    }
                });
            } catch (Exception exception) {
                toast("خواندن فایل پشتیبان ناموفق بود: " + exception.getMessage());
            }
        }).start();
    }

    private void toast(String message) {
        runOnUiThread(() -> Toast.makeText(this, message, Toast.LENGTH_LONG).show());
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.removeJavascriptInterface("AndroidBridge");
            webView.stopLoading();
            webView.loadUrl("about:blank");
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
