package com.brivu.myapp;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.ContactsContract;
import android.provider.Telephony;
import android.telephony.SmsMessage;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

/**
 * Required Android Default SMS Handler receiver for incoming SMS messages.
 * Stores all messages strictly on-device in Telephony.Sms.Inbox. Never uploads anywhere.
 */
public class SmsDeliverReceiver extends BroadcastReceiver {
    private static final String TAG = "SmsDeliverReceiver";
    private static final String CHANNEL_ID = "briivu_sms_incoming";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || !Telephony.Sms.Intents.SMS_DELIVER_ACTION.equals(intent.getAction())) {
            return;
        }
        try {
            SmsMessage[] messages = Telephony.Sms.Intents.getMessagesFromIntent(intent);
            if (messages == null || messages.length == 0) {
                return;
            }
            String sender = "";
            StringBuilder bodyBuilder = new StringBuilder();
            long timestamp = System.currentTimeMillis();

            for (SmsMessage msg : messages) {
                if (msg == null) continue;
                if (sender.isEmpty() && msg.getOriginatingAddress() != null) {
                    sender = msg.getOriginatingAddress();
                }
                if (msg.getMessageBody() != null) {
                    bodyBuilder.append(msg.getMessageBody());
                }
                if (msg.getTimestampMillis() > 0) {
                    timestamp = msg.getTimestampMillis();
                }
            }

            String body = bodyBuilder.toString();
            if (sender.isEmpty() && body.isEmpty()) {
                return;
            }

            // Persist incoming message locally to the device SMS Inbox provider
            try {
                ContentValues values = new ContentValues();
                values.put(Telephony.Sms.Inbox.ADDRESS, sender);
                values.put(Telephony.Sms.Inbox.BODY, body);
                values.put(Telephony.Sms.Inbox.DATE, timestamp);
                values.put(Telephony.Sms.Inbox.DATE_SENT, timestamp);
                values.put(Telephony.Sms.Inbox.READ, 0);
                values.put(Telephony.Sms.Inbox.SEEN, 0);
                values.put(Telephony.Sms.Inbox.TYPE, Telephony.Sms.MESSAGE_TYPE_INBOX);
                context.getContentResolver().insert(Telephony.Sms.Inbox.CONTENT_URI, values);
            } catch (Exception e) {
                Log.w(TAG, "Local SMS Inbox insert note: " + e.getMessage());
            }

            // Notify active WebView/plugin instance so open inbox refreshes immediately
            BriivuSmsPlugin.notifySmsReceived(sender, body, timestamp);

            // Show a local notification without sending any data off-device
            showLocalNotification(context, sender, body);
        } catch (Exception e) {
            Log.e(TAG, "SMS receive handling error: " + e.getMessage());
        }
    }

    private void showLocalNotification(Context context, String sender, String body) {
        try {
            if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) {
                return;
            }
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    context.getString(R.string.sms_channel_name),
                    NotificationManager.IMPORTANCE_HIGH
                );
                nm.createNotificationChannel(channel);
            }

            String displayTitle = resolveContactName(context, sender);
            if (displayTitle == null || displayTitle.isEmpty()) {
                displayTitle = sender.isEmpty() ? "New SMS" : sender;
            }

            Intent openIntent = new Intent(context, BriivuSmsActivity.class);
            openIntent.setAction(Intent.ACTION_SENDTO);
            openIntent.setData(Uri.parse("smsto:" + sender));
            openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent pendingIntent = PendingIntent.getActivity(
                context,
                sender.hashCode(),
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );

            NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_sms_foreground)
                .setContentTitle(displayTitle)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setAutoCancel(true)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setContentIntent(pendingIntent);

            nm.notify((int) (System.currentTimeMillis() & 0x7fffffff), builder.build());
        } catch (Exception e) {
            Log.w(TAG, "Notification note: " + e.getMessage());
        }
    }

    private String resolveContactName(Context context, String phone) {
        if (phone == null || phone.isEmpty()) return "";
        try {
            Uri uri = Uri.withAppendedPath(
                ContactsContract.PhoneLookup.CONTENT_FILTER_URI,
                Uri.encode(phone)
            );
            try (Cursor c = context.getContentResolver().query(
                uri,
                new String[] { ContactsContract.PhoneLookup.DISPLAY_NAME },
                null,
                null,
                null
            )) {
                if (c != null && c.moveToFirst()) {
                    return c.getString(0);
                }
            }
        } catch (Exception ignored) {
            // Permission may not be granted yet
        }
        return "";
    }
}
