package com.mychat.gaming;

import android.Manifest;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.webkit.PermissionRequest;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends BridgeActivity {

    private static final int REQ_MEDIA_PERMISSIONS = 2001;
    private static final int REQ_WEBVIEW_PERMISSIONS = 2002;

    @Nullable
    private PermissionRequest pendingWebPermissionRequest;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(VoiceNotificationPlugin.class);
        super.onCreate(savedInstanceState);

        WindowInsetsControllerCompat controller =
            WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (controller != null) {
            controller.setAppearanceLightStatusBars(false);
            controller.setAppearanceLightNavigationBars(false);
        }

        getWindow().getDecorView().setBackgroundColor(Color.parseColor("#121218"));

        View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            contentView.setBackgroundColor(Color.parseColor("#121218"));
            contentView.setPadding(0, 0, 0, 0);
        }

        requestRuntimeMediaPermissionsIfNeeded();

        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().setBackgroundColor(Color.parseColor("#121218"));
            this.bridge.getWebView().setWebChromeClient(new BridgeWebChromeClient(this.bridge) {
                @Override
                public void onPermissionRequest(final PermissionRequest request) {
                    if (request == null) return;
                    runOnUiThread(() -> handleWebPermissionRequest(request));
                }
            });
        }
    }

    private void requestRuntimeMediaPermissionsIfNeeded() {
        List<String> missing = new ArrayList<>();
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            missing.add(Manifest.permission.RECORD_AUDIO);
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            missing.add(Manifest.permission.CAMERA);
        }
        if (
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            missing.add(Manifest.permission.POST_NOTIFICATIONS);
        }

        if (!missing.isEmpty()) {
            ActivityCompat.requestPermissions(this, missing.toArray(new String[0]), REQ_MEDIA_PERMISSIONS);
        }
    }

    private void handleWebPermissionRequest(@NonNull PermissionRequest request) {
        String[] requestedResources = request.getResources();
        if (requestedResources == null || requestedResources.length == 0) {
            request.grant(new String[0]);
            return;
        }

        List<String> missingAndroidPermissions = new ArrayList<>();
        for (String resource : requestedResources) {
            if (
                PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource) &&
                ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED
            ) {
                missingAndroidPermissions.add(Manifest.permission.RECORD_AUDIO);
            } else if (
                PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource) &&
                ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED
            ) {
                missingAndroidPermissions.add(Manifest.permission.CAMERA);
            }
        }

        if (missingAndroidPermissions.isEmpty()) {
            request.grant(requestedResources);
            return;
        }

        if (pendingWebPermissionRequest != null) {
            pendingWebPermissionRequest.deny();
        }
        pendingWebPermissionRequest = request;
        ActivityCompat.requestPermissions(
            this,
            missingAndroidPermissions.toArray(new String[0]),
            REQ_WEBVIEW_PERMISSIONS
        );
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);

        if (
            (requestCode == REQ_WEBVIEW_PERMISSIONS || requestCode == REQ_MEDIA_PERMISSIONS) &&
            pendingWebPermissionRequest != null
        ) {
            PermissionRequest webRequest = pendingWebPermissionRequest;
            pendingWebPermissionRequest = null;

            List<String> grantedResources = new ArrayList<>();
            for (String resource : webRequest.getResources()) {
                if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) {
                    if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                        grantedResources.add(resource);
                    }
                } else if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) {
                    if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                        grantedResources.add(resource);
                    }
                } else {
                    grantedResources.add(resource);
                }
            }

            if (!grantedResources.isEmpty()) {
                webRequest.grant(grantedResources.toArray(new String[0]));
            } else {
                webRequest.deny();
            }
        }
    }
}
