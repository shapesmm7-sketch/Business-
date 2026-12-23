package com.brivu.myapp;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

/**
 * Lightweight standalone launcher activity for "Briivu SMS".
 * Shares the exact same APK, WebView bundle, and hardware-encrypted on-device SMS vault
 * as MainActivity without initializing the main Briivu dashboard or AdMob SDK.
 */
public class BriivuSmsActivity extends BridgeActivity {
    private String initialRecipient = "";
    private String initialBody = "";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(BriivuSmsPlugin.class);
        extractSmsIntentData(getIntent());
        super.onCreate(savedInstanceState);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        extractSmsIntentData(intent);
        BriivuSmsPlugin.notifySmsIntentUpdated(initialRecipient, initialBody);
    }

    public String getInitialRecipient() {
        return initialRecipient != null ? initialRecipient : "";
    }

    public String getInitialBody() {
        return initialBody != null ? initialBody : "";
    }

    public void clearInitialIntentData() {
        initialRecipient = "";
        initialBody = "";
    }

    private void extractSmsIntentData(Intent intent) {
        initialRecipient = "";
        initialBody = "";
        if (intent == null) return;
        String action = intent.getAction();
        if (Intent.ACTION_SENDTO.equals(action) || Intent.ACTION_SEND.equals(action)) {
            Uri data = intent.getData();
            if (data != null) {
                String ssp = data.getSchemeSpecificPart();
                if (ssp != null) {
                    int qIdx = ssp.indexOf('?');
                    if (qIdx >= 0) {
                        String query = ssp.substring(qIdx + 1);
                        ssp = ssp.substring(0, qIdx);
                        for (String part : query.split("&")) {
                            if (part.startsWith("body=")) {
                                initialBody = Uri.decode(part.substring(5));
                            }
                        }
                    }
                    initialRecipient = ssp.trim();
                }
            }
            String extraBody = intent.getStringExtra("sms_body");
            if (extraBody == null) {
                extraBody = intent.getStringExtra(Intent.EXTRA_TEXT);
            }
            if (extraBody != null && !extraBody.isEmpty()) {
                initialBody = extraBody;
            }
        }
    }
}
