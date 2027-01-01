package com.coursekit.timetable;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONObject;

public class CourseData {

    private static final String PREFS = "course_data";
    private static final String KEY_JSON = "json";
    private static final String PREFS_SYNC = "calendar_sync";
    private static final String KEY_LAST_MONDAY = "last_sync_monday";

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static SharedPreferences syncPrefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS_SYNC, Context.MODE_PRIVATE);
    }

    public static boolean save(Context ctx, String json) {
        if (json == null || json.isEmpty()) {
            return false;
        }
        try {
            new JSONObject(json);
        } catch (Exception e) {
            return false;
        }
        return prefs(ctx).edit().putString(KEY_JSON, json).commit();
    }

    public static JSONObject read(Context ctx) {
        try {
            return new JSONObject(prefs(ctx).getString(KEY_JSON, "{}"));
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    public static boolean isAutoEnabled(Context ctx) {
        return read(ctx).optBoolean("calendarAutoSync", false);
    }

    public static String getLastSyncMonday(Context ctx) {
        return syncPrefs(ctx).getString(KEY_LAST_MONDAY, "");
    }

    public static void setLastSyncMonday(Context ctx, String monday) {
        syncPrefs(ctx).edit().putString(KEY_LAST_MONDAY, monday).apply();
    }
}
