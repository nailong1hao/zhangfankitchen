package com.zhangfan.kitchen;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URL;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.cert.Certificate;
import java.security.cert.CertificateException;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import javax.net.ssl.HostnameVerifier;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLPeerUnverifiedException;
import javax.net.ssl.TrustManager;
import javax.net.ssl.TrustManagerFactory;
import javax.net.ssl.X509TrustManager;

@CapacitorPlugin(name = "ZhangfanUpdater")
public class ZhangfanUpdaterPlugin extends Plugin {

    static final String SERVER_HOST = "47.93.11.64";
    static final int SERVER_PORT = 18080;
    static final String SERVER_ORIGIN = "https://47.93.11.64:18080";
    private static final String ALLOWED_DOWNLOAD_PATH_PREFIX = "/downloads/";
    private static final int CONNECT_TIMEOUT_MS = 15_000;
    private static final int READ_TIMEOUT_MS = 30_000;
    private static final long PROGRESS_THROTTLE_MS = 150L;

    private static final float DEFAULT_TTS_RATE = 0.92f;
    private static final float DEFAULT_TTS_PITCH = 1.03f;

    private final ExecutorService downloadExecutor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean downloading = new AtomicBoolean(false);
    private final Object ttsLock = new Object();
    private TextToSpeech textToSpeech;
    private boolean ttsReady = false;
    private boolean ttsInitializing = false;
    private boolean destroyed = false;
    private String pendingSpeakText = null;
    private float pendingSpeakRate = DEFAULT_TTS_RATE;
    private PluginCall pendingSpeakCall = null;
    private PluginCall activeSpeakCall = null;
    private String activeUtteranceId = null;

    @Override
    public void load() {
        super.load();
        ensureTtsInitialized();
    }

    private void ensureTtsInitialized() {
        Context context = getContext();
        if (context == null) {
            return;
        }
        synchronized (ttsLock) {
            if (destroyed || textToSpeech != null || ttsInitializing) {
                return;
            }
            ttsInitializing = true;
        }

        final Context appContext = context.getApplicationContext();
        TextToSpeech created = null;
        try {
            created = new TextToSpeech(appContext, status -> {
                String queuedText = null;
                float queuedRate = 1.0f;
                PluginCall queuedCall = null;
                PluginCall failedCall = null;
                TextToSpeech engineToSpeak = null;
                TextToSpeech engineToShutdown = null;
                synchronized (ttsLock) {
                    ttsInitializing = false;
                    if (destroyed) {
                        engineToShutdown = textToSpeech;
                        textToSpeech = null;
                        ttsReady = false;
                        failedCall = pendingSpeakCall;
                        pendingSpeakCall = null;
                        pendingSpeakText = null;
                    } else if (status == TextToSpeech.SUCCESS && textToSpeech != null) {
                        configureTtsEngine(textToSpeech);
                        ttsReady = true;
                        if (pendingSpeakText != null && !pendingSpeakText.isEmpty()) {
                            queuedText = pendingSpeakText;
                            queuedRate = pendingSpeakRate;
                            queuedCall = pendingSpeakCall;
                            pendingSpeakText = null;
                            pendingSpeakCall = null;
                            engineToSpeak = textToSpeech;
                        }
                    } else {
                        ttsReady = false;
                        engineToShutdown = textToSpeech;
                        textToSpeech = null;
                        failedCall = pendingSpeakCall;
                        pendingSpeakCall = null;
                        pendingSpeakText = null;
                    }
                }
                if (engineToShutdown != null) {
                    try {
                        engineToShutdown.shutdown();
                    } catch (Exception ignored) {
                        // ignore
                    }
                }
                if (failedCall != null) {
                    resolveSpeakCall(failedCall, false);
                }
                if (queuedText != null && engineToSpeak != null) {
                    speakWithReadyEngine(engineToSpeak, queuedText, queuedRate, queuedCall);
                }
            });
        } catch (Exception ignored) {
            PluginCall failedCall;
            synchronized (ttsLock) {
                ttsInitializing = false;
                failedCall = pendingSpeakCall;
                pendingSpeakCall = null;
                pendingSpeakText = null;
            }
            if (failedCall != null) {
                resolveSpeakCall(failedCall, false);
            }
            return;
        }

        boolean shouldShutdownImmediately = false;
        synchronized (ttsLock) {
            if (destroyed) {
                shouldShutdownImmediately = true;
            } else {
                textToSpeech = created;
            }
        }
        if (shouldShutdownImmediately && created != null) {
            try {
                created.shutdown();
            } catch (Exception ignored) {
                // ignore
            }
        }
    }

    private void configureTtsEngine(TextToSpeech engine) {
        try {
            engine.setOnUtteranceProgressListener(
                new UtteranceProgressListener() {
                    @Override
                    public void onStart(String utteranceId) {
                        // no-op
                    }

                    @Override
                    public void onDone(String utteranceId) {
                        completeUtterance(utteranceId, true);
                    }

                    @Override
                    @SuppressWarnings("deprecation")
                    public void onError(String utteranceId) {
                        completeUtterance(utteranceId, false);
                    }

                    @Override
                    public void onError(String utteranceId, int errorCode) {
                        completeUtterance(utteranceId, false);
                    }

                    @Override
                    public void onStop(String utteranceId, boolean interrupted) {
                        completeUtterance(utteranceId, true);
                    }
                }
            );
        } catch (Exception ignored) {
            // ignore
        }

        try {
            AudioAttributes audioAttributes = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                .build();
            engine.setAudioAttributes(audioAttributes);
        } catch (Exception ignored) {
            // ignore
        }

        int langResult = engine.setLanguage(Locale.SIMPLIFIED_CHINESE);
        if (
            langResult == TextToSpeech.LANG_MISSING_DATA ||
            langResult == TextToSpeech.LANG_NOT_SUPPORTED
        ) {
            langResult = engine.setLanguage(Locale.CHINA);
        }
        if (
            langResult == TextToSpeech.LANG_MISSING_DATA ||
            langResult == TextToSpeech.LANG_NOT_SUPPORTED
        ) {
            engine.setLanguage(Locale.CHINESE);
        }

        try {
            Set<Voice> voices = engine.getVoices();
            Voice bestVoice = selectBestChineseVoice(voices);
            if (bestVoice != null) {
                engine.setVoice(bestVoice);
            }
        } catch (Exception ignored) {
            // ignore
        }

        try {
            engine.setPitch(DEFAULT_TTS_PITCH);
            engine.setSpeechRate(DEFAULT_TTS_RATE);
        } catch (Exception ignored) {
            // ignore
        }
    }

    private static Voice selectBestChineseVoice(Set<Voice> voices) {
        if (voices == null || voices.isEmpty()) {
            return null;
        }
        Voice best = null;
        int bestScore = Integer.MIN_VALUE;
        for (Voice voice : voices) {
            if (voice == null || voice.getLocale() == null) {
                continue;
            }
            Locale locale = voice.getLocale();
            if (!"zh".equalsIgnoreCase(locale.getLanguage())) {
                continue;
            }
            int quality = voice.getQuality();
            if (quality < Voice.QUALITY_NORMAL) {
                continue;
            }
            int score = 0;
            if ("CN".equalsIgnoreCase(locale.getCountry())) {
                score += 1000;
            }
            if (!voice.isNetworkConnectionRequired()) {
                score += 500;
            }
            if (quality >= Voice.QUALITY_VERY_HIGH) {
                score += 300;
            } else if (quality >= Voice.QUALITY_HIGH) {
                score += 200;
            } else {
                score += 100;
            }
            if (voice.getLatency() <= Voice.LATENCY_NORMAL) {
                score += 40;
            }
            if (score > bestScore) {
                bestScore = score;
                best = voice;
            }
        }
        return best;
    }

    private static void resolveSpeakCall(PluginCall call, boolean ok) {
        if (call == null) {
            return;
        }
        try {
            JSObject result = new JSObject();
            result.put("ok", ok);
            call.resolve(result);
        } catch (Exception ignored) {
            // ignore
        }
    }

    private void completeUtterance(String utteranceId, boolean ok) {
        PluginCall callToResolve = null;
        synchronized (ttsLock) {
            if (activeSpeakCall != null && utteranceId != null && utteranceId.equals(activeUtteranceId)) {
                callToResolve = activeSpeakCall;
                activeSpeakCall = null;
                activeUtteranceId = null;
            }
        }
        if (callToResolve != null) {
            resolveSpeakCall(callToResolve, ok);
        }
    }

    private void speakWithReadyEngine(TextToSpeech engine, String text, float rate, PluginCall call) {
        String utteranceId = "zf-" + System.nanoTime();
        PluginCall previousCall;
        synchronized (ttsLock) {
            previousCall = activeSpeakCall;
            activeSpeakCall = call;
            activeUtteranceId = utteranceId;
        }
        if (previousCall != null && previousCall != call) {
            resolveSpeakCall(previousCall, true);
        }
        try {
            engine.setSpeechRate(rate);
            int speakStatus = engine.speak(text, TextToSpeech.QUEUE_FLUSH, null, utteranceId);
            if (speakStatus != TextToSpeech.SUCCESS) {
                completeUtterance(utteranceId, false);
            }
        } catch (Exception ignored) {
            completeUtterance(utteranceId, false);
        }
    }

    @PluginMethod
    public void getAppInfo(PluginCall call) {
        try {
            Context context = getContext();
            String packageName = context.getPackageName();
            PackageManager pm = context.getPackageManager();
            PackageInfo packageInfo = getPackageInfoCompat(pm, packageName);
            long versionCode =
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                    ? packageInfo.getLongVersionCode()
                    : packageInfo.versionCode;
            String versionName = packageInfo.versionName != null ? packageInfo.versionName : "1.0.0";

            JSObject result = new JSObject();
            result.put("versionCode", versionCode);
            result.put("versionName", versionName);
            result.put("packageName", packageName);
            call.resolve(result);
        } catch (Exception e) {
            call.reject("获取应用版本信息失败: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void setScreenOrientation(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("无法获取当前应用窗口");
            return;
        }

        String rawOrientation = call.getString("orientation", "auto");
        final String normalized;
        final int requestedOrientation;
        if ("landscape".equalsIgnoreCase(rawOrientation)) {
            normalized = "landscape";
            requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE;
        } else if ("portrait".equalsIgnoreCase(rawOrientation)) {
            normalized = "portrait";
            requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_PORTRAIT;
        } else {
            normalized = "auto";
            requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED;
        }

        activity.runOnUiThread(() -> {
            try {
                activity.setRequestedOrientation(requestedOrientation);
                JSObject result = new JSObject();
                result.put("orientation", normalized);
                call.resolve(result);
            } catch (Exception e) {
                call.reject("切换屏幕方向失败: " + e.getMessage(), e);
            }
        });
    }

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        Context context = getContext();
        if (context == null) {
            call.reject("应用上下文不可用");
            return;
        }

        String rawUrl = call.getString("url");
        if (rawUrl == null || rawUrl.trim().isEmpty()) {
            call.reject("缺少安装包下载地址");
            return;
        }

        String resolvedUrl = resolveTrustedDownloadUrl(rawUrl.trim());
        if (resolvedUrl == null) {
            call.reject("仅允许从官方 HTTPS 服务器下载安装包");
            return;
        }

        String expectedSha256 = call.getString("sha256");
        final String normalizedSha256 =
            expectedSha256 != null ? expectedSha256.trim().toLowerCase(Locale.US) : "";
        if (!normalizedSha256.matches("^[0-9a-f]{64}$")) {
            call.reject("缺少有效的安装包 SHA-256 安全校验摘要");
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            if (!context.getPackageManager().canRequestPackageInstalls()) {
                Intent permissionIntent = new Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + context.getPackageName())
                );
                permissionIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(permissionIntent);

                JSObject result = new JSObject();
                result.put("status", "permission_required");
                call.resolve(result);
                return;
            }
        }

        if (!downloading.compareAndSet(false, true)) {
            call.reject("正在下载更新包，请稍候");
            return;
        }

        downloadExecutor.execute(() -> {
            File partFile = null;
            HttpsURLConnection connection = null;
            try {
                X509Certificate pinnedCert = null;
                byte[] pinnedSha256 = null;
                try {
                    pinnedCert = loadPinnedServerCert(context);
                    pinnedSha256 = sha256Bytes(pinnedCert.getEncoded());
                } catch (Exception ignored) {
                    // 系统根证书校验仍可用
                }
                SSLContext sslContext = createTrustedSslContext(pinnedCert);
                HostnameVerifier hostnameVerifier = createTrustedHostnameVerifier(pinnedSha256);

                File updatesDir = new File(context.getCacheDir(), "updates");
                if (!updatesDir.exists() && !updatesDir.mkdirs()) {
                    throw new IOException("无法创建更新缓存目录");
                }
                partFile = new File(updatesDir, "zhangfan-update.apk.part");
                File finalApkFile = new File(updatesDir, "zhangfan-update.apk");
                if (partFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                }

                URL url = new URL(resolvedUrl);
                connection = (HttpsURLConnection) url.openConnection();
                connection.setRequestMethod("GET");
                connection.setInstanceFollowRedirects(false);
                connection.setConnectTimeout(CONNECT_TIMEOUT_MS);
                connection.setReadTimeout(READ_TIMEOUT_MS);
                connection.setSSLSocketFactory(sslContext.getSocketFactory());
                connection.setHostnameVerifier(hostnameVerifier);
                connection.setRequestProperty("Accept", "application/vnd.android.package-archive, */*");

                int statusCode = connection.getResponseCode();
                if (statusCode != HttpsURLConnection.HTTP_OK) {
                    throw new IOException("服务器返回状态码 " + statusCode);
                }

                long totalBytes =
                    Build.VERSION.SDK_INT >= Build.VERSION_CODES.N
                        ? connection.getContentLengthLong()
                        : connection.getContentLength();

                MessageDigest digest = MessageDigest.getInstance("SHA-256");
                long downloadedBytes = 0L;
                long lastNotifyTime = 0L;
                int lastPercent = -1;

                emitProgress(0, 0L, Math.max(totalBytes, 0L));

                try (
                    InputStream input = connection.getInputStream();
                    FileOutputStream output = new FileOutputStream(partFile)
                ) {
                    byte[] buffer = new byte[16 * 1024];
                    int read;
                    while ((read = input.read(buffer)) != -1) {
                        output.write(buffer, 0, read);
                        digest.update(buffer, 0, read);
                        downloadedBytes += read;

                        int percent =
                            totalBytes > 0
                                ? (int) Math.min(99L, (downloadedBytes * 100L) / totalBytes)
                                : 0;
                        long now = System.currentTimeMillis();
                        if (now - lastNotifyTime >= PROGRESS_THROTTLE_MS || percent >= lastPercent + 2) {
                            lastNotifyTime = now;
                            lastPercent = percent;
                            emitProgress(percent, downloadedBytes, Math.max(totalBytes, 0L));
                        }
                    }
                    output.flush();
                }

                if (downloadedBytes <= 0L) {
                    throw new IOException("下载的安装包为空");
                }

                String actualSha256 = toHexLower(digest.digest());
                if (!normalizedSha256.equals(actualSha256)) {
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                    call.reject("安装包校验失败");
                    return;
                }

                if (finalApkFile.exists() && !finalApkFile.delete()) {
                    throw new IOException("无法替换旧的安装包缓存");
                }
                if (!partFile.renameTo(finalApkFile)) {
                    throw new IOException("无法保存更新安装包");
                }
                partFile = null;

                emitProgress(100, downloadedBytes, totalBytes > 0 ? totalBytes : downloadedBytes);

                Uri apkUri = FileProvider.getUriForFile(
                    context,
                    context.getPackageName() + ".fileprovider",
                    finalApkFile
                );
                Intent installIntent = new Intent(Intent.ACTION_VIEW);
                installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);

                Activity activity = getActivity();
                if (activity != null) {
                    activity.runOnUiThread(() -> {
                        try {
                            activity.startActivity(installIntent);
                            JSObject result = new JSObject();
                            result.put("status", "installing");
                            call.resolve(result);
                        } catch (Exception startErr) {
                            call.reject("无法拉起系统安装界面: " + startErr.getMessage(), startErr);
                        }
                    });
                } else {
                    context.startActivity(installIntent);
                    JSObject result = new JSObject();
                    result.put("status", "installing");
                    call.resolve(result);
                }
            } catch (Exception e) {
                if (partFile != null && partFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                }
                call.reject("下载安装包失败: " + e.getMessage(), e);
            } finally {
                if (connection != null) {
                    connection.disconnect();
                }
                downloading.set(false);
            }
        });
    }

    @PluginMethod
    public void adjustMediaVolume(PluginCall call) {
        Context context = getContext();
        if (context == null) {
            call.reject("应用上下文不可用");
            return;
        }
        AudioManager audioManager = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
        if (audioManager == null) {
            call.reject("无法获取系统音频服务");
            return;
        }

        Integer rawDelta = call.getInt("deltaPercent", 10);
        int deltaPercent = rawDelta != null ? rawDelta : 10;
        int maxVol = audioManager.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
        int curVol = audioManager.getStreamVolume(AudioManager.STREAM_MUSIC);

        if (maxVol <= 0) {
            JSObject result = new JSObject();
            result.put("volumePercent", 0);
            call.resolve(result);
            return;
        }

        int nextVol = curVol;
        if (deltaPercent != 0) {
            int deltaSteps = Math.round((maxVol * deltaPercent) / 100.0f);
            if (deltaSteps == 0) {
                deltaSteps = deltaPercent > 0 ? 1 : -1;
            }
            nextVol = Math.max(0, Math.min(maxVol, curVol + deltaSteps));
        }

        audioManager.setStreamVolume(AudioManager.STREAM_MUSIC, nextVol, AudioManager.FLAG_SHOW_UI);
        int volumePercent = Math.round((nextVol * 100.0f) / maxVol);

        JSObject result = new JSObject();
        result.put("volumePercent", volumePercent);
        call.resolve(result);
    }

    @PluginMethod
    public void speak(PluginCall call) {
        String rawText = call.getString("text", "");
        String text = rawText != null ? rawText.trim() : "";
        Float rawRate = call.getFloat("rate", DEFAULT_TTS_RATE);
        float rate = Math.max(0.5f, Math.min(2.0f, rawRate != null ? rawRate : DEFAULT_TTS_RATE));

        if (text.isEmpty()) {
            resolveSpeakCall(call, true);
            return;
        }

        TextToSpeech readyEngine = null;
        PluginCall supersededPendingCall = null;
        boolean needInit = false;
        synchronized (ttsLock) {
            if (destroyed) {
                resolveSpeakCall(call, false);
                return;
            }
            if (ttsReady && textToSpeech != null) {
                supersededPendingCall = pendingSpeakCall;
                pendingSpeakText = null;
                pendingSpeakCall = null;
                readyEngine = textToSpeech;
            } else {
                supersededPendingCall = pendingSpeakCall;
                pendingSpeakText = text;
                pendingSpeakRate = rate;
                pendingSpeakCall = call;
                needInit = textToSpeech == null && !ttsInitializing;
            }
        }

        if (supersededPendingCall != null && supersededPendingCall != call) {
            resolveSpeakCall(supersededPendingCall, true);
        }

        if (readyEngine != null) {
            speakWithReadyEngine(readyEngine, text, rate, call);
        } else if (needInit) {
            ensureTtsInitialized();
        }
    }

    @PluginMethod
    public void stopSpeaking(PluginCall call) {
        TextToSpeech engineToStop;
        PluginCall cancelledPending;
        PluginCall cancelledActive;
        synchronized (ttsLock) {
            pendingSpeakText = null;
            cancelledPending = pendingSpeakCall;
            pendingSpeakCall = null;
            cancelledActive = activeSpeakCall;
            activeSpeakCall = null;
            activeUtteranceId = null;
            engineToStop = textToSpeech;
        }
        if (engineToStop != null) {
            try {
                engineToStop.stop();
            } catch (Exception ignored) {
                // ignore
            }
        }
        if (cancelledPending != null) {
            resolveSpeakCall(cancelledPending, true);
        }
        if (cancelledActive != null && cancelledActive != cancelledPending) {
            resolveSpeakCall(cancelledActive, true);
        }
        JSObject okResult = new JSObject();
        okResult.put("ok", true);
        call.resolve(okResult);
    }

    @Override
    protected void handleOnDestroy() {
        downloadExecutor.shutdownNow();
        TextToSpeech engineToShutdown;
        PluginCall cancelledPending;
        PluginCall cancelledActive;
        synchronized (ttsLock) {
            destroyed = true;
            ttsReady = false;
            ttsInitializing = false;
            pendingSpeakText = null;
            cancelledPending = pendingSpeakCall;
            pendingSpeakCall = null;
            cancelledActive = activeSpeakCall;
            activeSpeakCall = null;
            activeUtteranceId = null;
            engineToShutdown = textToSpeech;
            textToSpeech = null;
        }
        if (cancelledPending != null) {
            resolveSpeakCall(cancelledPending, false);
        }
        if (cancelledActive != null && cancelledActive != cancelledPending) {
            resolveSpeakCall(cancelledActive, false);
        }
        if (engineToShutdown != null) {
            try {
                engineToShutdown.stop();
                engineToShutdown.shutdown();
            } catch (Exception ignored) {
                // ignore
            }
        }
        super.handleOnDestroy();
    }

    private void emitProgress(int percent, long bytesDownloaded, long totalBytes) {
        JSObject data = new JSObject();
        data.put("percent", percent);
        data.put("bytesDownloaded", bytesDownloaded);
        data.put("totalBytes", totalBytes);
        notifyListeners("downloadProgress", data);
    }

    private String resolveTrustedDownloadUrl(String rawUrl) {
        if (rawUrl.startsWith("/")) {
            if (!rawUrl.startsWith(ALLOWED_DOWNLOAD_PATH_PREFIX) || rawUrl.contains("..")) {
                return null;
            }
            return SERVER_ORIGIN + rawUrl;
        }
        Uri parsed = Uri.parse(rawUrl);
        if (parsed == null) {
            return null;
        }
        String scheme = parsed.getScheme();
        String host = parsed.getHost();
        int port = parsed.getPort();
        String path = parsed.getPath();
        if (
            !"https".equalsIgnoreCase(scheme) ||
            !SERVER_HOST.equalsIgnoreCase(host) ||
            port != SERVER_PORT ||
            path == null ||
            !path.startsWith(ALLOWED_DOWNLOAD_PATH_PREFIX) ||
            path.contains("..")
        ) {
            return null;
        }
        return rawUrl;
    }

    @SuppressWarnings("deprecation")
    private static PackageInfo getPackageInfoCompat(PackageManager pm, String packageName)
        throws PackageManager.NameNotFoundException {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return pm.getPackageInfo(packageName, PackageManager.PackageInfoFlags.of(0));
        }
        return pm.getPackageInfo(packageName, 0);
    }

    static X509Certificate loadPinnedServerCert(Context context) throws Exception {
        CertificateFactory cf = CertificateFactory.getInstance("X.509");
        try (InputStream certStream = context.getResources().openRawResource(R.raw.zhangfan_server_cert)) {
            Certificate cert = cf.generateCertificate(certStream);
            if (!(cert instanceof X509Certificate)) {
                throw new IllegalStateException("无效的 X.509 服务端证书");
            }
            return (X509Certificate) cert;
        }
    }

    static byte[] sha256Bytes(byte[] input) throws Exception {
        return MessageDigest.getInstance("SHA-256").digest(input);
    }

    private static X509TrustManager findX509TrustManager(TrustManager[] managers) {
        if (managers == null) {
            return null;
        }
        for (TrustManager manager : managers) {
            if (manager instanceof X509TrustManager) {
                return (X509TrustManager) manager;
            }
        }
        return null;
    }

    private static SSLContext createTrustedSslContext(X509Certificate fallbackPinnedCert) throws Exception {
        TrustManagerFactory defaultTmf = TrustManagerFactory.getInstance(
            TrustManagerFactory.getDefaultAlgorithm()
        );
        defaultTmf.init((KeyStore) null);
        final X509TrustManager systemTrustManager = findX509TrustManager(defaultTmf.getTrustManagers());

        X509TrustManager pinnedTm = null;
        if (fallbackPinnedCert != null) {
            KeyStore keyStore = KeyStore.getInstance(KeyStore.getDefaultType());
            keyStore.load(null, null);
            keyStore.setCertificateEntry("zhangfan_server", fallbackPinnedCert);

            TrustManagerFactory pinnedTmf = TrustManagerFactory.getInstance(
                TrustManagerFactory.getDefaultAlgorithm()
            );
            pinnedTmf.init(keyStore);
            pinnedTm = findX509TrustManager(pinnedTmf.getTrustManagers());
        }
        final X509TrustManager fallbackTrustManager = pinnedTm;
        if (systemTrustManager == null && fallbackTrustManager == null) {
            throw new IllegalStateException("无法初始化 TLS 证书信任管理器");
        }

        X509TrustManager compositeTrustManager = new X509TrustManager() {
            @Override
            public void checkClientTrusted(X509Certificate[] chain, String authType) throws CertificateException {
                if (systemTrustManager != null) {
                    systemTrustManager.checkClientTrusted(chain, authType);
                } else if (fallbackTrustManager != null) {
                    fallbackTrustManager.checkClientTrusted(chain, authType);
                } else {
                    throw new CertificateException("无可用的客户端证书信任管理器");
                }
            }

            @Override
            public void checkServerTrusted(X509Certificate[] chain, String authType) throws CertificateException {
                CertificateException systemError = null;
                if (systemTrustManager != null) {
                    try {
                        systemTrustManager.checkServerTrusted(chain, authType);
                        return;
                    } catch (CertificateException e) {
                        systemError = e;
                    }
                }
                if (fallbackTrustManager != null) {
                    try {
                        fallbackTrustManager.checkServerTrusted(chain, authType);
                        return;
                    } catch (CertificateException fallbackError) {
                        if (systemError != null) {
                            throw systemError;
                        }
                        throw fallbackError;
                    }
                }
                throw systemError != null ? systemError : new CertificateException("服务端证书校验失败");
            }

            @Override
            public X509Certificate[] getAcceptedIssuers() {
                List<X509Certificate> issuers = new ArrayList<>();
                if (systemTrustManager != null) {
                    X509Certificate[] systemIssuers = systemTrustManager.getAcceptedIssuers();
                    if (systemIssuers != null) {
                        issuers.addAll(Arrays.asList(systemIssuers));
                    }
                }
                if (fallbackTrustManager != null) {
                    X509Certificate[] fallbackIssuers = fallbackTrustManager.getAcceptedIssuers();
                    if (fallbackIssuers != null) {
                        issuers.addAll(Arrays.asList(fallbackIssuers));
                    }
                }
                return issuers.toArray(new X509Certificate[0]);
            }
        };

        SSLContext sslContext = SSLContext.getInstance("TLS");
        sslContext.init(null, new TrustManager[] { compositeTrustManager }, null);
        return sslContext;
    }

    private static HostnameVerifier createTrustedHostnameVerifier(byte[] fallbackPinnedSha256) {
        final HostnameVerifier defaultVerifier = HttpsURLConnection.getDefaultHostnameVerifier();
        return (hostname, session) -> {
            if (!SERVER_HOST.equalsIgnoreCase(hostname)) {
                return false;
            }
            if (defaultVerifier != null && defaultVerifier.verify(hostname, session)) {
                return true;
            }
            if (fallbackPinnedSha256 == null) {
                return false;
            }
            try {
                Certificate[] peerCerts = session.getPeerCertificates();
                if (peerCerts == null || peerCerts.length == 0) {
                    return false;
                }
                byte[] actualSha256 = sha256Bytes(peerCerts[0].getEncoded());
                return MessageDigest.isEqual(actualSha256, fallbackPinnedSha256);
            } catch (SSLPeerUnverifiedException e) {
                return false;
            } catch (Exception e) {
                return false;
            }
        };
    }

    private static String toHexLower(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(String.format(Locale.US, "%02x", b));
        }
        return sb.toString();
    }
}
