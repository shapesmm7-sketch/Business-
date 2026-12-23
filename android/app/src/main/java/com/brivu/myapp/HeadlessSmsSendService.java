package com.brivu.myapp;

import android.app.Service;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.provider.Telephony;
import android.telephony.SmsManager;
import android.telephony.TelephonyManager;
import android.util.Log;
import androidx.annotation.Nullable;
import java.util.ArrayList;

/**
 * Required Android Default SMS Handler service for RESPOND_VIA_MESSAGE quick replies.
 * Sends SMS directly via the device carrier radio without touching any cloud server.
 */
public class HeadlessSmsSendService extends Service {
    private static final String TAG = "HeadlessSmsSendService";

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        try {
            if (intent != null && TelephonyManager.ACTION_RESPOND_VIA_MESSAGE.equals(intent.getAction())) {
                Uri uri = intent.getData();
                String message = intent.getStringExtra(Intent.EXTRA_TEXT);
                if (uri != null && message != null && !message.trim().isEmpty()) {
                    String recipient = uri.getSchemeSpecificPart();
                    if (recipient != null) {
                        int qIdx = recipient.indexOf('?');
                        if (qIdx >= 0) recipient = recipient.substring(0, qIdx);
                        recipient = recipient.trim();
                    }
                    if (recipient != null && !recipient.isEmpty()) {
                        SmsManager smsManager = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
                            ? getSystemService(SmsManager.class)
                            : SmsManager.getDefault();
                        if (smsManager != null) {
                            ArrayList<String> parts = smsManager.divideMessage(message);
                            smsManager.sendMultipartTextMessage(recipient, null, parts, null, null);
                            try {
                                ContentValues values = new ContentValues();
                                values.put(Telephony.Sms.Sent.ADDRESS, recipient);
                                values.put(Telephony.Sms.Sent.BODY, message);
                                values.put(Telephony.Sms.Sent.DATE, System.currentTimeMillis());
                                values.put(Telephony.Sms.Sent.READ, 1);
                                values.put(Telephony.Sms.Sent.TYPE, Telephony.Sms.MESSAGE_TYPE_SENT);
                                getContentResolver().insert(Telephony.Sms.Sent.CONTENT_URI, values);
                            } catch (Exception ignored) {
                            }
                        }
                    }
                }
            }
        } catch (Exception e) {
            Log.w(TAG, "Quick-reply send error: " + e.getMessage());
        } finally {
            stopSelf(startId);
        }
        return START_NOT_STICKY;
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
