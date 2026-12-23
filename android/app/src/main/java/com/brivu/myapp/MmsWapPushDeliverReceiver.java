package com.brivu.myapp;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

/**
 * Required Android Default SMS Handler receiver for incoming MMS WAP Push intents.
 * Keeps handling strictly local without uploading any data externally.
 */
public class MmsWapPushDeliverReceiver extends BroadcastReceiver {
    private static final String TAG = "MmsWapPushReceiver";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        Log.d(TAG, "Received MMS WAP push intent locally.");
    }
}
