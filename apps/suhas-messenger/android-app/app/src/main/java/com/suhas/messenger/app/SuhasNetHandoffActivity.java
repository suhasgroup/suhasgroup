package com.suhas.messenger.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;

public final class SuhasNetHandoffActivity extends Activity {
    private static boolean validUuid(String value) {
        return value != null && value.matches("(?i)^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$");
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        Intent source = getIntent();
        String recipient = source == null ? "" : source.getStringExtra("recipient_id");
        String conversation = source == null ? "" : source.getStringExtra("conversation_id");
        String mode = source == null ? "" : source.getStringExtra("call_mode");
        boolean message = "message".equals(mode);
        if (!validUuid(conversation) || (!message && !validUuid(recipient)) ||
                !(message || "audio".equals(mode) || "video".equals(mode))) {
            finish();
            return;
        }
        String url = "https://suhasgroup.pages.dev/messenger.html?nativeConversation=" +
                Uri.encode(conversation) + "&nativeRecipient=" + Uri.encode(recipient) +
                "&nativeCall=" + Uri.encode(mode);
        Intent open = new Intent(this, MainActivity.class);
        open.putExtra("suhas_target_url", url);
        open.putExtra("suhas_is_call", !message);
        open.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        startActivity(open);
        finish();
    }
}
