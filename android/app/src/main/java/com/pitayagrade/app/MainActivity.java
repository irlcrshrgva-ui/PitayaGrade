package com.pitayagrade.app;

import com.getcapacitor.BridgeActivity;
import android.os.Bundle;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ReportExportPlugin.class);
        registerPlugin(PitayaDatabasePlugin.class);
        super.onCreate(savedInstanceState);
        if (android.os.Build.VERSION.SDK_INT >= 26) {
            android.content.pm.PackageInfo provider = android.webkit.WebView.getCurrentWebViewPackage();
            if (provider != null && provider.versionName != null &&
                    provider.versionName.matches("([0-9]|[1-7][0-9]|8[0-5])\\..*")) {
                new android.app.AlertDialog.Builder(this)
                    .setTitle("Update Android System WebView")
                    .setMessage("The installed WebView cannot load the grading engine. Update WebView or Chrome and reopen PitayaGrade before scanning.")
                    .setPositiveButton("OK", null).show();
            }
        }
    }
}

