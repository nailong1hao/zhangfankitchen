package com.zhangfan.kitchen;

import android.Manifest;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.net.http.SslCertificate;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.PermissionRequest;
import android.webkit.SslErrorHandler;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.ContextCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;
import com.getcapacitor.BridgeWebViewClient;
import java.security.MessageDigest;
import java.security.cert.X509Certificate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

public class MainActivity extends BridgeActivity {

    private static final String ALLOWED_SERVER_HOST = ZhangfanUpdaterPlugin.SERVER_HOST;
    private static final int ALLOWED_SERVER_PORT = 18080;
    private static final int CREAM_BAR_COLOR = Color.parseColor("#FAFAF6");

    private PermissionRequest pendingWebPermissionRequest;
    private List<String> pendingGrantedResources = new ArrayList<>();
    private ActivityResultLauncher<String[]> runtimePermissionLauncher;
    private byte[] pinnedServerCertSha256;
    private boolean initialErrorRetried = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        pinnedServerCertSha256 = loadPinnedServerCertSha256();
        registerPlugin(ZhangfanUpdaterPlugin.class);

        runtimePermissionLauncher = registerForActivityResult(
            new ActivityResultContracts.RequestMultiplePermissions(),
            this::handleRuntimePermissionResult
        );

        super.onCreate(savedInstanceState);
        configureSystemBars();
    }

    @Override
    protected void load() {
        super.load();
        configureWebViewBridge();
    }

    @Override
    public void onResume() {
        super.onResume();
        configureSystemBars();
    }

    private void configureSystemBars() {
        Window window = getWindow();
        if (window == null) {
            return;
        }
        WindowCompat.setDecorFitsSystemWindows(window, true);
        window.clearFlags(
            WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS |
            WindowManager.LayoutParams.FLAG_TRANSLUCENT_NAVIGATION |
            WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS
        );
        window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        window.setStatusBarColor(CREAM_BAR_COLOR);
        window.setNavigationBarColor(CREAM_BAR_COLOR);

        View decorView = window.getDecorView();
        WindowInsetsControllerCompat insetsController = WindowCompat.getInsetsController(window, decorView);
        if (insetsController != null) {
            insetsController.setAppearanceLightStatusBars(true);
            insetsController.setAppearanceLightNavigationBars(true);
        }

        View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            contentView.setBackgroundColor(CREAM_BAR_COLOR);
            contentView.setFitsSystemWindows(true);
        }
    }

    private void configureWebViewBridge() {
        Bridge bridge = getBridge();
        if (bridge == null || bridge.getWebView() == null) {
            return;
        }

        WebView webView = bridge.getWebView();
        webView.setBackgroundColor(CREAM_BAR_COLOR);
        WebSettings settings = webView.getSettings();
        settings.setDomStorageEnabled(true);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setMediaPlaybackRequiresUserGesture(false);

        bridge.setWebViewClient(
            new BridgeWebViewClient(bridge) {
                @Override
                public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
                    if (isPinnedServerSslError(error)) {
                        handler.proceed();
                    } else {
                        handler.cancel();
                    }
                }
            }
        );

        webView.setWebChromeClient(
            new BridgeWebChromeClient(bridge) {
                @Override
                public void onPermissionRequest(final PermissionRequest request) {
                    runOnUiThread(() -> handleWebPermissionRequest(request));
                }

                @Override
                public void onPermissionRequestCanceled(PermissionRequest request) {
                    if (pendingWebPermissionRequest == request) {
                        pendingWebPermissionRequest = null;
                        pendingGrantedResources.clear();
                    }
                    super.onPermissionRequestCanceled(request);
                }
            }
        );

        // 若首次加载早于自定义 WebViewClient 挂载而落入离线兜底页，主动重试一次正式线上地址
        String currentUrl = webView.getUrl();
        String errorUrl = bridge.getErrorUrl();
        String serverUrl = bridge.getServerUrl();
        if (
            !initialErrorRetried &&
            serverUrl != null &&
            errorUrl != null &&
            currentUrl != null &&
            currentUrl.startsWith(errorUrl)
        ) {
            initialErrorRetried = true;
            webView.post(() -> webView.loadUrl(serverUrl));
        }
    }

    private byte[] loadPinnedServerCertSha256() {
        try {
            X509Certificate cert = ZhangfanUpdaterPlugin.loadPinnedServerCert(this);
            return ZhangfanUpdaterPlugin.sha256Bytes(cert.getEncoded());
        } catch (Exception e) {
            return null;
        }
    }

    private boolean isPinnedServerSslError(SslError error) {
        if (error == null || pinnedServerCertSha256 == null) {
            return false;
        }
        int primaryError = error.getPrimaryError();
        if (primaryError == SslError.SSL_EXPIRED || primaryError == SslError.SSL_NOTYETVALID) {
            return false;
        }
        String url = error.getUrl();
        if (url == null) {
            return false;
        }
        Uri uri = Uri.parse(url);
        if (
            uri == null ||
            !ALLOWED_SERVER_HOST.equalsIgnoreCase(uri.getHost()) ||
            uri.getPort() != ALLOWED_SERVER_PORT
        ) {
            return false;
        }

        byte[] certDer = extractCertificateDer(error.getCertificate());
        if (certDer == null || certDer.length == 0) {
            return false;
        }
        try {
            byte[] actualSha256 = ZhangfanUpdaterPlugin.sha256Bytes(certDer);
            return MessageDigest.isEqual(actualSha256, pinnedServerCertSha256);
        } catch (Exception e) {
            return false;
        }
    }

    private static byte[] extractCertificateDer(SslCertificate sslCert) {
        if (sslCert == null) {
            return null;
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                X509Certificate x509 = sslCert.getX509Certificate();
                if (x509 != null) {
                    return x509.getEncoded();
                }
            }
            Bundle bundle = SslCertificate.saveState(sslCert);
            if (bundle != null) {
                return bundle.getByteArray("x509-certificate");
            }
        } catch (Exception ignored) {
            return null;
        }
        return null;
    }

    private static boolean isAllowedPermissionOrigin(Uri origin) {
        if (origin == null) {
            return false;
        }
        String scheme = origin.getScheme();
        String host = origin.getHost();
        int port = origin.getPort();
        if (!"https".equalsIgnoreCase(scheme) || host == null) {
            return false;
        }
        if (ALLOWED_SERVER_HOST.equalsIgnoreCase(host) && port == ALLOWED_SERVER_PORT) {
            return true;
        }
        return "localhost".equalsIgnoreCase(host) && (port == -1 || port == 443);
    }

    private void handleWebPermissionRequest(PermissionRequest request) {
        if (request == null) {
            return;
        }

        if (!isAllowedPermissionOrigin(request.getOrigin())) {
            request.deny();
            return;
        }

        List<String> allowedResources = new ArrayList<>();
        List<String> neededPermissions = new ArrayList<>();
        for (String resource : request.getResources()) {
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) {
                allowedResources.add(resource);
                if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
                    neededPermissions.add(Manifest.permission.CAMERA);
                }
            } else if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) {
                allowedResources.add(resource);
                if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                    neededPermissions.add(Manifest.permission.RECORD_AUDIO);
                }
            }
        }

        if (allowedResources.isEmpty()) {
            request.deny();
            return;
        }

        if (neededPermissions.isEmpty() || Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
            request.grant(allowedResources.toArray(new String[0]));
            return;
        }

        if (pendingWebPermissionRequest != null) {
            pendingWebPermissionRequest.deny();
        }
        pendingWebPermissionRequest = request;
        pendingGrantedResources = allowedResources;
        runtimePermissionLauncher.launch(neededPermissions.toArray(new String[0]));
    }

    private void handleRuntimePermissionResult(Map<String, Boolean> results) {
        PermissionRequest request = pendingWebPermissionRequest;
        List<String> resourcesToGrant = new ArrayList<>(pendingGrantedResources);
        pendingWebPermissionRequest = null;
        pendingGrantedResources.clear();
        if (request == null) {
            return;
        }

        boolean allGranted = true;
        for (Boolean granted : results.values()) {
            if (!Boolean.TRUE.equals(granted)) {
                allGranted = false;
                break;
            }
        }

        final boolean finalGranted = allGranted;
        runOnUiThread(() -> {
            if (finalGranted && !resourcesToGrant.isEmpty()) {
                request.grant(resourcesToGrant.toArray(new String[0]));
            } else {
                request.deny();
            }
        });
    }
}
