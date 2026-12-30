package com.mychat.gaming;

import android.Manifest;
import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import androidx.activity.result.ActivityResult;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;
import java.util.List;

@CapacitorPlugin(
    name = "VoiceNotification",
    permissions = {
        @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }),
        @Permission(alias = "microphone", strings = { Manifest.permission.RECORD_AUDIO })
    }
)
public class VoiceNotificationPlugin extends Plugin {

    private BroadcastReceiver notificationActionReceiver;
    private String currentChannelName = "Voice Channel";
    private String currentServerName = "";
    private boolean currentMuted = false;
    private boolean currentDeafened = false;
    private boolean serviceActive = false;
    private boolean screenSharingActive = false;

    @Override
    public void load() {
        super.load();
        registerNotificationActionReceiver();
    }

    @Override
    protected void handleOnDestroy() {
        VoiceCallService.setScreenCaptureListener(null);
        unregisterNotificationActionReceiver();
        stopCallServiceInternal();
        super.handleOnDestroy();
    }

    @PluginMethod
    public void requestCallPermissions(PluginCall call) {
        List<String> neededAliases = new ArrayList<>();

        if (ContextCompat.checkSelfPermission(getContext(), Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            neededAliases.add("microphone");
        }
        if (
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            neededAliases.add("notifications");
        }

        if (neededAliases.isEmpty()) {
            call.resolve(buildPermissionResult());
            return;
        }

        requestPermissionForAliases(neededAliases.toArray(new String[0]), call, "callPermissionsCallback");
    }

    @PermissionCallback
    private void callPermissionsCallback(PluginCall call) {
        call.resolve(buildPermissionResult());
    }

    @PluginMethod
    public void startCallNotification(PluginCall call) {
        String channelName = call.getString("channelName", "Voice Channel");
        String serverName = call.getString("serverName", "");
        boolean isMuted = Boolean.TRUE.equals(call.getBoolean("isMuted", false));
        boolean isDeafened = Boolean.TRUE.equals(call.getBoolean("isDeafened", false));

        currentChannelName = channelName != null && !channelName.trim().isEmpty() ? channelName.trim() : "Voice Channel";
        currentServerName = serverName != null ? serverName.trim() : "";
        currentMuted = isMuted;
        currentDeafened = isDeafened;
        serviceActive = true;

        Intent serviceIntent = new Intent(getContext(), VoiceCallService.class);
        serviceIntent.setAction(VoiceCallService.ACTION_START);
        serviceIntent.putExtra(VoiceCallService.EXTRA_CHANNEL_NAME, currentChannelName);
        serviceIntent.putExtra(VoiceCallService.EXTRA_SERVER_NAME, currentServerName);
        serviceIntent.putExtra(VoiceCallService.EXTRA_IS_MUTED, currentMuted);
        serviceIntent.putExtra(VoiceCallService.EXTRA_IS_DEAFENED, currentDeafened);

        ContextCompat.startForegroundService(getContext(), serviceIntent);
        call.resolve();
    }

    @PluginMethod
    public void updateCallState(PluginCall call) {
        String channelName = call.getString("channelName");
        String serverName = call.getString("serverName");
        Boolean isMuted = call.getBoolean("isMuted");
        Boolean isDeafened = call.getBoolean("isDeafened");

        if (channelName != null && !channelName.trim().isEmpty()) {
            currentChannelName = channelName.trim();
        }
        if (serverName != null) {
            currentServerName = serverName.trim();
        }
        if (isMuted != null) {
            currentMuted = isMuted;
        }
        if (isDeafened != null) {
            currentDeafened = isDeafened;
        }

        if (!serviceActive) {
            call.resolve();
            return;
        }

        dispatchUpdateIntent();
        call.resolve();
    }

    @PluginMethod
    public void stopCallNotification(PluginCall call) {
        stopCallServiceInternal();
        call.resolve();
    }

    @PluginMethod
    public void startScreenShare(PluginCall call) {
        MediaProjectionManager projectionManager =
            (MediaProjectionManager) getContext().getSystemService(Context.MEDIA_PROJECTION_SERVICE);
        if (projectionManager == null) {
            call.reject("MediaProjectionManager is not available on this device.");
            return;
        }

        Intent captureIntent = projectionManager.createScreenCaptureIntent();
        startActivityForResult(call, captureIntent, "handleScreenCaptureResult");
    }

    @ActivityCallback
    private void handleScreenCaptureResult(PluginCall call, ActivityResult result) {
        if (call == null) return;

        int resultCode = result.getResultCode();
        Intent resultData = result.getData();
        if (resultCode != Activity.RESULT_OK || resultData == null) {
            call.reject("Screen share permission was cancelled.");
            return;
        }

        screenSharingActive = true;
        serviceActive = true;

        VoiceCallService.setScreenCaptureListener(new VoiceCallService.ScreenCaptureListener() {
            @Override
            public void onScreenFrame(String dataUrl, int width, int height) {
                JSObject payload = new JSObject();
                payload.put("dataUrl", dataUrl);
                payload.put("width", width);
                payload.put("height", height);
                notifyListeners("screenCaptureFrame", payload, false);
            }

            @Override
            public void onScreenShareStopped() {
                screenSharingActive = false;
                VoiceCallService.setScreenCaptureListener(null);
                notifyListeners("screenShareStopped", new JSObject(), true);
            }
        });

        Intent serviceIntent = new Intent(getContext(), VoiceCallService.class);
        serviceIntent.setAction(VoiceCallService.ACTION_START_SCREEN_SHARE);
        serviceIntent.putExtra(VoiceCallService.EXTRA_RESULT_CODE, resultCode);
        serviceIntent.putExtra(VoiceCallService.EXTRA_RESULT_DATA, resultData);
        serviceIntent.putExtra(VoiceCallService.EXTRA_CHANNEL_NAME, currentChannelName);
        serviceIntent.putExtra(VoiceCallService.EXTRA_SERVER_NAME, currentServerName);
        serviceIntent.putExtra(VoiceCallService.EXTRA_IS_MUTED, currentMuted);
        serviceIntent.putExtra(VoiceCallService.EXTRA_IS_DEAFENED, currentDeafened);

        ContextCompat.startForegroundService(getContext(), serviceIntent);

        JSObject response = new JSObject();
        response.put("active", true);
        call.resolve(response);
    }

    @PluginMethod
    public void stopScreenShare(PluginCall call) {
        screenSharingActive = false;
        VoiceCallService.setScreenCaptureListener(null);

        if (serviceActive) {
            Intent stopShareIntent = new Intent(getContext(), VoiceCallService.class);
            stopShareIntent.setAction(VoiceCallService.ACTION_STOP_SCREEN_SHARE);
            getContext().startService(stopShareIntent);
        }

        JSObject response = new JSObject();
        response.put("active", false);
        call.resolve(response);
    }

    private void dispatchUpdateIntent() {
        Intent serviceIntent = new Intent(getContext(), VoiceCallService.class);
        serviceIntent.setAction(VoiceCallService.ACTION_UPDATE);
        serviceIntent.putExtra(VoiceCallService.EXTRA_CHANNEL_NAME, currentChannelName);
        serviceIntent.putExtra(VoiceCallService.EXTRA_SERVER_NAME, currentServerName);
        serviceIntent.putExtra(VoiceCallService.EXTRA_IS_MUTED, currentMuted);
        serviceIntent.putExtra(VoiceCallService.EXTRA_IS_DEAFENED, currentDeafened);
        getContext().startService(serviceIntent);
    }

    private void stopCallServiceInternal() {
        screenSharingActive = false;
        VoiceCallService.setScreenCaptureListener(null);
        if (!serviceActive) return;
        serviceActive = false;
        Intent stopIntent = new Intent(getContext(), VoiceCallService.class);
        stopIntent.setAction(VoiceCallService.ACTION_STOP);
        getContext().stopService(stopIntent);
    }

    private JSObject buildPermissionResult() {
        JSObject result = new JSObject();
        boolean micGranted =
            ContextCompat.checkSelfPermission(getContext(), Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
        boolean notifGranted =
            Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
            ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;

        result.put("microphone", micGranted ? "granted" : "denied");
        result.put("notifications", notifGranted ? "granted" : "denied");
        return result;
    }

    private void registerNotificationActionReceiver() {
        if (notificationActionReceiver != null) return;

        notificationActionReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (intent == null || intent.getAction() == null) return;
                String action = intent.getAction();
                String jsAction = null;

                if (VoiceCallService.ACTION_HANGUP.equals(action)) {
                    jsAction = "hangup";
                    stopCallServiceInternal();
                } else if (VoiceCallService.ACTION_MUTE.equals(action)) {
                    jsAction = "mute";
                    currentMuted = !currentMuted;
                    if (serviceActive) dispatchUpdateIntent();
                } else if (VoiceCallService.ACTION_DEAFEN.equals(action)) {
                    jsAction = "deafen";
                    currentDeafened = !currentDeafened;
                    if (serviceActive) dispatchUpdateIntent();
                }

                if (jsAction != null) {
                    JSObject payload = new JSObject();
                    payload.put("action", jsAction);
                    notifyListeners("voiceNotificationAction", payload, true);
                }
            }
        };

        IntentFilter filter = new IntentFilter();
        filter.addAction(VoiceCallService.ACTION_HANGUP);
        filter.addAction(VoiceCallService.ACTION_MUTE);
        filter.addAction(VoiceCallService.ACTION_DEAFEN);

        ContextCompat.registerReceiver(
            getContext(),
            notificationActionReceiver,
            filter,
            ContextCompat.RECEIVER_NOT_EXPORTED
        );
    }

    private void unregisterNotificationActionReceiver() {
        if (notificationActionReceiver == null) return;
        try {
            getContext().unregisterReceiver(notificationActionReceiver);
        } catch (IllegalArgumentException ignored) {
            // Receiver already unregistered
        }
        notificationActionReceiver = null;
    }
}
