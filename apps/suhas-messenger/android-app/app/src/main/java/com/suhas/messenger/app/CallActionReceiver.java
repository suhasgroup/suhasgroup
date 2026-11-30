package com.suhas.messenger.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;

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
            String callId = intent.getStringExtra("call_id");
            if (callId != null && callId.matches("[0-9a-fA-F-]{36}")) {
                Intent open = new Intent(context, MainActivity.class);
                open.putExtra("suhas_target_url",
                        "https://suhasgroup.pages.dev/messenger.html?declineCall=" + Uri.encode(callId));
                open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                context.startActivity(open);
            }
        }
    }
}
