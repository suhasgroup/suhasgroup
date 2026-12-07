package com.suhas.nativeapp;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONObject;

/** Single source of truth for call alert settings (shared by the settings UI and CallRingService). */
public final class CallPrefs {
  public static final String FILE = "suhas_call_settings";
  public static final String MODE_RING = "ring", MODE_RING_VIBRATE = "ring_vibrate", MODE_VIBRATE = "vibrate", MODE_RING_THEN_VIBRATE = "ring_then_vibrate";
  public static final String[] KEYS = {"alert_mode","volume","gradual","ring_first_secs","vib_pattern","vib_strength","ring_secs","follow_silent","wake_screen","msg_sound","msg_vibrate"};

  private CallPrefs() {}
  public static SharedPreferences sp(Context c) { return c.getSharedPreferences(FILE, Context.MODE_PRIVATE); }

  public static String mode(Context c) { return sp(c).getString("alert_mode", MODE_RING_VIBRATE); }
  /** 0-100; -1 means "use the phone ringtone volume". */
  public static int volume(Context c) { return sp(c).getInt("volume", -1); }
  public static boolean gradual(Context c) { return sp(c).getBoolean("gradual", false); }
  public static int ringFirstSecs(Context c) { return sp(c).getInt("ring_first_secs", 10); }
  public static String vibPattern(Context c) { return sp(c).getString("vib_pattern", "classic"); }
  public static int vibStrength(Context c) { return sp(c).getInt("vib_strength", 100); }
  public static int ringSecs(Context c) { return sp(c).getInt("ring_secs", 45); }
  public static boolean followSilent(Context c) { return sp(c).getBoolean("follow_silent", true); }
  public static boolean wakeScreen(Context c) { return sp(c).getBoolean("wake_screen", true); }
  public static boolean msgSound(Context c) { return sp(c).getBoolean("msg_sound", true); }
  public static boolean msgVibrate(Context c) { return sp(c).getBoolean("msg_vibrate", true); }

  public static long[] pattern(String name) {
    switch (name == null ? "" : name) {
      case "short":     return new long[]{0, 300, 250, 300, 250, 300, 900};
      case "long":      return new long[]{0, 1500, 700};
      case "heartbeat": return new long[]{0, 120, 140, 120, 900};
      case "pulse":     return new long[]{0, 500, 200, 500, 200, 500, 200, 500, 1200};
      default:          return new long[]{0, 800, 600, 800, 600, 1200, 900}; // classic
    }
  }

  public static JSONObject toJson(Context c) {
    SharedPreferences p = sp(c);
    JSONObject o = new JSONObject();
    try {
      o.put("alert_mode", mode(c)).put("volume", volume(c)).put("gradual", gradual(c))
       .put("ring_first_secs", ringFirstSecs(c)).put("vib_pattern", vibPattern(c)).put("vib_strength", vibStrength(c))
       .put("ring_secs", ringSecs(c)).put("follow_silent", followSilent(c)).put("wake_screen", wakeScreen(c))
       .put("msg_sound", msgSound(c)).put("msg_vibrate", msgVibrate(c))
       .put("ringtone_name", p.getString("ringtone_name", "Default device ringtone"));
    } catch (Exception ignored) { }
    return o;
  }

  public static boolean set(Context c, String key, String value) {
    boolean known = false;
    for (String k : KEYS) if (k.equals(key)) known = true;
    if (!known || value == null) return false;
    SharedPreferences.Editor e = sp(c).edit();
    try {
      switch (key) {
        case "alert_mode":
          if (!(value.equals(MODE_RING) || value.equals(MODE_RING_VIBRATE) || value.equals(MODE_VIBRATE) || value.equals(MODE_RING_THEN_VIBRATE))) return false;
          e.putString(key, value); break;
        case "vib_pattern":
          if (!(value.equals("classic") || value.equals("short") || value.equals("long") || value.equals("heartbeat") || value.equals("pulse"))) return false;
          e.putString(key, value); break;
        case "volume": e.putInt(key, Math.max(-1, Math.min(100, Integer.parseInt(value)))); break;
        case "vib_strength": e.putInt(key, Math.max(10, Math.min(100, Integer.parseInt(value)))); break;
        case "ring_first_secs": e.putInt(key, Math.max(3, Math.min(30, Integer.parseInt(value)))); break;
        case "ring_secs": e.putInt(key, Math.max(15, Math.min(45, Integer.parseInt(value)))); break;
        default: e.putBoolean(key, "true".equals(value) || "1".equals(value));
      }
    } catch (Exception ex) { return false; }
    e.apply();
    return true;
  }

  public static void reset(Context c) {
    SharedPreferences.Editor e = sp(c).edit();
    for (String k : KEYS) e.remove(k);
    e.apply();
  }
}
