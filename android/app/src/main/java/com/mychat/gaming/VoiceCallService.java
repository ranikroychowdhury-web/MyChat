package com.mychat.gaming;

import android.Manifest;
import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.PixelFormat;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.Image;
import android.media.ImageReader;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.util.Base64;
import android.util.DisplayMetrics;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.Logger;
import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;

/**
 * Foreground service keeping MyChat voice audio and optional Android MediaProjection
 * screen capture active while the user plays games or switches apps, backed by a
 * persistent notification with Hang up / Mute / Deafen controls.
 */
public class VoiceCallService extends Service {

    public interface ScreenCaptureListener {
        void onScreenFrame(String dataUrl, int width, int height);
        void onScreenShareStopped();
    }

    public static final String CHANNEL_ID = "mychat_voice_call";
    public static final int NOTIFICATION_ID = 4242;

    public static final String ACTION_START = "com.mychat.gaming.ACTION_START_VOICE_CALL";
    public static final String ACTION_UPDATE = "com.mychat.gaming.ACTION_UPDATE_VOICE_CALL";
    public static final String ACTION_STOP = "com.mychat.gaming.ACTION_STOP_VOICE_CALL";
    public static final String ACTION_START_SCREEN_SHARE = "com.mychat.gaming.ACTION_START_SCREEN_SHARE";
    public static final String ACTION_STOP_SCREEN_SHARE = "com.mychat.gaming.ACTION_STOP_SCREEN_SHARE";

    public static final String ACTION_HANGUP = "com.mychat.gaming.ACTION_HANGUP";
    public static final String ACTION_MUTE = "com.mychat.gaming.ACTION_MUTE";
    public static final String ACTION_DEAFEN = "com.mychat.gaming.ACTION_DEAFEN";

    public static final String EXTRA_CHANNEL_NAME = "channelName";
    public static final String EXTRA_SERVER_NAME = "serverName";
    public static final String EXTRA_IS_MUTED = "isMuted";
    public static final String EXTRA_IS_DEAFENED = "isDeafened";
    public static final String EXTRA_RESULT_CODE = "resultCode";
    public static final String EXTRA_RESULT_DATA = "resultData";

    private static final int REQ_OPEN_APP = 100;
    private static final int REQ_HANGUP = 101;
    private static final int REQ_MUTE = 102;
    private static final int REQ_DEAFEN = 103;
    private static final long MIN_FRAME_INTERVAL_MS = 85L;

    @Nullable
    private static volatile ScreenCaptureListener screenCaptureListener;

    public static void setScreenCaptureListener(@Nullable ScreenCaptureListener listener) {
        screenCaptureListener = listener;
    }

    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    private String channelName = "Voice Channel";
    private String serverName = "";
    private boolean isMuted = false;
    private boolean isDeafened = false;
    private boolean isScreenSharing = false;
    private boolean foregroundStarted = false;
    private PowerManager.WakeLock wakeLock;

    @Nullable
    private MediaProjection mediaProjection;

    @Nullable
    private MediaProjection.Callback mediaProjectionCallback;

    @Nullable
    private VirtualDisplay virtualDisplay;

    @Nullable
    private ImageReader imageReader;

    @Nullable
    private HandlerThread captureThread;

    @Nullable
    private Handler captureHandler;

    private int captureWidth = 540;
    private int captureHeight = 960;
    private long lastFrameSentMs = 0L;

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();
    }

    @Override
    public int onStartCommand(@Nullable Intent intent, int flags, int startId) {
        if (intent == null) {
            return START_NOT_STICKY;
        }

        String action = intent.getAction();
        if (ACTION_STOP.equals(action)) {
            stopScreenCaptureInternal(false);
            stopVoiceForeground();
            return START_NOT_STICKY;
        }

        if (intent.hasExtra(EXTRA_CHANNEL_NAME)) {
            String incomingChannel = intent.getStringExtra(EXTRA_CHANNEL_NAME);
            if (incomingChannel != null && !incomingChannel.trim().isEmpty()) {
                channelName = incomingChannel.trim();
            }
        }
        if (intent.hasExtra(EXTRA_SERVER_NAME)) {
            String incomingServer = intent.getStringExtra(EXTRA_SERVER_NAME);
            serverName = incomingServer != null ? incomingServer.trim() : "";
        }
        if (intent.hasExtra(EXTRA_IS_MUTED)) {
            isMuted = intent.getBooleanExtra(EXTRA_IS_MUTED, false);
        }
        if (intent.hasExtra(EXTRA_IS_DEAFENED)) {
            isDeafened = intent.getBooleanExtra(EXTRA_IS_DEAFENED, false);
        }

        if (ACTION_START_SCREEN_SHARE.equals(action)) {
            int resultCode = intent.getIntExtra(EXTRA_RESULT_CODE, Activity.RESULT_CANCELED);
            Intent resultData = extractResultData(intent);
            if (resultCode == Activity.RESULT_OK && resultData != null) {
                isScreenSharing = true;
                acquireWakeLock();
                // Android 14+ requires startForeground with MEDIA_PROJECTION type before getMediaProjection()
                startForegroundWithTypes(buildNotification(), true);
                startScreenCaptureInternal(resultCode, resultData);
            }
            return START_NOT_STICKY;
        }

        if (ACTION_STOP_SCREEN_SHARE.equals(action)) {
            stopScreenCaptureInternal(false);
            if (foregroundStarted) {
                startForegroundWithTypes(buildNotification(), false);
            }
            return START_NOT_STICKY;
        }

        Notification notification = buildNotification();

        if (ACTION_START.equals(action) || !foregroundStarted) {
            acquireWakeLock();
            startForegroundWithTypes(notification, isScreenSharing);
        } else {
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.notify(NOTIFICATION_ID, notification);
            }
        }

        return START_NOT_STICKY;
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        stopScreenCaptureInternal(false);
        stopVoiceForeground();
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        stopScreenCaptureInternal(false);
        releaseWakeLock();
        foregroundStarted = false;
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager != null) {
            manager.cancel(NOTIFICATION_ID);
        }
        super.onDestroy();
    }

    @SuppressWarnings("deprecation")
    @Nullable
    private Intent extractResultData(Intent intent) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return intent.getParcelableExtra(EXTRA_RESULT_DATA, Intent.class);
        }
        return intent.getParcelableExtra(EXTRA_RESULT_DATA);
    }

    private void startForegroundWithTypes(Notification notification, boolean includeMediaProjection) {
        boolean hasMicPermission =
            ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;

        int foregroundType = 0;
        if (hasMicPermission && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            foregroundType |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE;
        } else if (hasMicPermission && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            foregroundType |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MANIFEST;
        }

        if (includeMediaProjection && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            foregroundType |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION;
        }

        try {
            ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, foregroundType);
            foregroundStarted = true;
        } catch (SecurityException ex) {
            Logger.warn("VoiceCallService", "Unable to start foreground service with requested types: " + ex.getMessage());
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.notify(NOTIFICATION_ID, notification);
            }
        }
    }

    private void startScreenCaptureInternal(int resultCode, Intent resultData) {
        stopScreenCaptureInternal(false);

        MediaProjectionManager projectionManager =
            (MediaProjectionManager) getSystemService(MEDIA_PROJECTION_SERVICE);
        if (projectionManager == null) {
            Logger.warn("VoiceCallService", "MediaProjectionManager unavailable");
            notifyScreenShareStopped();
            return;
        }

        MediaProjection projection;
        try {
            projection = projectionManager.getMediaProjection(resultCode, resultData);
        } catch (SecurityException ex) {
            Logger.warn("VoiceCallService", "Failed to get MediaProjection: " + ex.getMessage());
            notifyScreenShareStopped();
            return;
        }

        if (projection == null) {
            notifyScreenShareStopped();
            return;
        }

        isScreenSharing = true;
        mediaProjection = projection;

        DisplayMetrics metrics = getResources().getDisplayMetrics();
        int rawW = Math.max(360, metrics.widthPixels);
        int rawH = Math.max(360, metrics.heightPixels);
        float scale = Math.min(1f, 960f / Math.max(rawW, rawH));
        captureWidth = Math.max(320, ((int) (rawW * scale)) & ~1);
        captureHeight = Math.max(320, ((int) (rawH * scale)) & ~1);

        captureThread = new HandlerThread("MyChatScreenCapture");
        captureThread.start();
        captureHandler = new Handler(captureThread.getLooper());

        mediaProjectionCallback = new MediaProjection.Callback() {
            @Override
            public void onStop() {
                mainHandler.post(() -> {
                    stopScreenCaptureInternal(true);
                    if (foregroundStarted) {
                        startForegroundWithTypes(buildNotification(), false);
                    }
                });
            }
        };
        projection.registerCallback(mediaProjectionCallback, captureHandler);

        imageReader = ImageReader.newInstance(captureWidth, captureHeight, PixelFormat.RGBA_8888, 2);
        imageReader.setOnImageAvailableListener(reader -> {
            long now = System.currentTimeMillis();
            if (now - lastFrameSentMs < MIN_FRAME_INTERVAL_MS) {
                Image skipped = reader.acquireLatestImage();
                if (skipped != null) skipped.close();
                return;
            }
            lastFrameSentMs = now;

            Image image = null;
            Bitmap rawBitmap = null;
            Bitmap croppedBitmap = null;
            try {
                image = reader.acquireLatestImage();
                if (image == null) return;

                Image.Plane[] planes = image.getPlanes();
                if (planes == null || planes.length == 0) return;

                ByteBuffer buffer = planes[0].getBuffer();
                int pixelStride = planes[0].getPixelStride();
                int rowStride = planes[0].getRowStride();
                int rowPadding = rowStride - pixelStride * captureWidth;

                int bitmapWidth = captureWidth + Math.max(0, rowPadding / Math.max(1, pixelStride));
                int expectedBytes = bitmapWidth * captureHeight * pixelStride;
                if (buffer.remaining() >= expectedBytes) {
                    rawBitmap = Bitmap.createBitmap(bitmapWidth, captureHeight, Bitmap.Config.ARGB_8888);
                    rawBitmap.copyPixelsFromBuffer(buffer);
                } else {
                    rawBitmap = Bitmap.createBitmap(captureWidth, captureHeight, Bitmap.Config.ARGB_8888);
                    int rowBytes = captureWidth * pixelStride;
                    ByteBuffer packed = ByteBuffer.allocateDirect(rowBytes * captureHeight);
                    byte[] rowBuf = new byte[rowStride];
                    for (int y = 0; y < captureHeight; y++) {
                        int toRead = Math.min(rowStride, buffer.remaining());
                        buffer.get(rowBuf, 0, toRead);
                        packed.put(rowBuf, 0, Math.min(rowBytes, toRead));
                    }
                    packed.rewind();
                    rawBitmap.copyPixelsFromBuffer(packed);
                }

                Bitmap outputBitmap = rawBitmap;
                if (rawBitmap.getWidth() != captureWidth) {
                    croppedBitmap = Bitmap.createBitmap(rawBitmap, 0, 0, captureWidth, captureHeight);
                    outputBitmap = croppedBitmap;
                }

                ByteArrayOutputStream baos = new ByteArrayOutputStream();
                outputBitmap.compress(Bitmap.CompressFormat.JPEG, 55, baos);
                String encoded = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
                String dataUrl = "data:image/jpeg;base64," + encoded;

                ScreenCaptureListener listener = screenCaptureListener;
                if (listener != null) {
                    listener.onScreenFrame(dataUrl, captureWidth, captureHeight);
                }
            } catch (Throwable t) {
                Logger.warn("VoiceCallService", "Screen frame capture skipped: " + t.getMessage());
            } finally {
                if (croppedBitmap != null) croppedBitmap.recycle();
                if (rawBitmap != null) rawBitmap.recycle();
                if (image != null) image.close();
            }
        }, captureHandler);

        try {
            virtualDisplay = projection.createVirtualDisplay(
                "MyChatScreenShare",
                captureWidth,
                captureHeight,
                Math.max(160, metrics.densityDpi),
                DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
                imageReader.getSurface(),
                null,
                captureHandler
            );
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.notify(NOTIFICATION_ID, buildNotification());
            }
        } catch (Throwable t) {
            Logger.warn("VoiceCallService", "Failed to create VirtualDisplay: " + t.getMessage());
            stopScreenCaptureInternal(true);
        }
    }

    private void stopScreenCaptureInternal(boolean notifyJs) {
        boolean wasSharing = isScreenSharing;
        isScreenSharing = false;

        if (virtualDisplay != null) {
            try {
                virtualDisplay.release();
            } catch (Throwable ignored) {
                // Ignore release errors
            }
            virtualDisplay = null;
        }

        if (imageReader != null) {
            try {
                imageReader.setOnImageAvailableListener(null, null);
                imageReader.close();
            } catch (Throwable ignored) {
                // Ignore close errors
            }
            imageReader = null;
        }

        if (mediaProjection != null) {
            if (mediaProjectionCallback != null) {
                try {
                    mediaProjection.unregisterCallback(mediaProjectionCallback);
                } catch (Throwable ignored) {
                    // Ignore unregister errors
                }
                mediaProjectionCallback = null;
            }
            try {
                mediaProjection.stop();
            } catch (Throwable ignored) {
                // Ignore stop errors
            }
            mediaProjection = null;
        }

        if (captureThread != null) {
            captureThread.quitSafely();
            captureThread = null;
            captureHandler = null;
        }

        if (notifyJs && wasSharing) {
            notifyScreenShareStopped();
        }
    }

    private void notifyScreenShareStopped() {
        ScreenCaptureListener listener = screenCaptureListener;
        if (listener != null) {
            listener.onScreenShareStopped();
        }
    }

    private void stopVoiceForeground() {
        releaseWakeLock();
        foregroundStarted = false;
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager != null) {
            manager.cancel(NOTIFICATION_ID);
        }
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    private void createNotificationChannel() {
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager == null) return;

        NotificationChannel channel = new NotificationChannel(
            CHANNEL_ID,
            "MyChat Voice Call",
            NotificationManager.IMPORTANCE_LOW
        );
        channel.setDescription("Ongoing voice call and screen share controls while gaming");
        channel.setSound(null, null);
        channel.enableVibration(false);
        channel.setShowBadge(false);
        channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        manager.createNotificationChannel(channel);
    }

    private Notification buildNotification() {
        String title = serverName.isEmpty() ? channelName : channelName + " • " + serverName;

        StringBuilder status = new StringBuilder("Voice Connected");
        if (isMuted && isDeafened) {
            status.append(" • Muted & Deafened");
        } else if (isDeafened) {
            status.append(" • Deafened");
        } else if (isMuted) {
            status.append(" • Muted");
        }
        if (isScreenSharing) {
            status.append(" • Sharing Screen");
        }

        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent openPendingIntent = PendingIntent.getActivity(
            this,
            REQ_OPEN_APP,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        PendingIntent hangupIntent = createActionPendingIntent(ACTION_HANGUP, REQ_HANGUP);
        PendingIntent muteIntent = createActionPendingIntent(ACTION_MUTE, REQ_MUTE);
        PendingIntent deafenIntent = createActionPendingIntent(ACTION_DEAFEN, REQ_DEAFEN);

        String muteLabel = isMuted ? "Unmute" : "Mute";
        String deafenLabel = isDeafened ? "Undeafen" : "Deafen";

        return new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(status.toString())
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .setContentIntent(openPendingIntent)
            .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Hang up", hangupIntent)
            .addAction(android.R.drawable.ic_btn_speak_now, muteLabel, muteIntent)
            .addAction(android.R.drawable.ic_lock_silent_mode_off, deafenLabel, deafenIntent)
            .build();
    }

    private PendingIntent createActionPendingIntent(String action, int requestCode) {
        Intent intent = new Intent(action);
        intent.setPackage(getPackageName());
        return PendingIntent.getBroadcast(
            this,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private void acquireWakeLock() {
        PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
        if (pm == null) return;
        if (wakeLock == null) {
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "MyChat::VoiceCallWakeLock");
            wakeLock.setReferenceCounted(false);
        }
        if (!wakeLock.isHeld()) {
            wakeLock.acquire(4 * 60 * 60 * 1000L);
        }
    }

    private void releaseWakeLock() {
        if (wakeLock != null && wakeLock.isHeld()) {
            try {
                wakeLock.release();
            } catch (RuntimeException ignored) {
                // Ignore duplicate wake lock release
            }
        }
    }
}
