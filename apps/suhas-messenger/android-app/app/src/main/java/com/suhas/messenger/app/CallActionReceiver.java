package com.suhas.messenger.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import androidx.core.app.NotificationManagerCompat;

public class CallActionReceiver extends BroadcastReceiver {
    public static final String ACTION_DECLINE = "com.suhas.messenger.app.DECLINE_CALL";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent != null && ACTION_DECLINE.equals(intent.getAction())) {
            // Dismiss the local incoming-call alert. Server-side call rejection
            // must be wired to the authenticated call-signalling endpoint.
            SuhasFirebaseMessagingService.stopCallRingtone();
            NotificationManagerCompat.from(context).cancel(82001);
        }
    }
}
