package com.coursekit.timetable;

import android.Manifest;
import android.accounts.Account;
import android.accounts.AccountManager;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.provider.CalendarContract;
import android.util.Log;

import java.util.TimeZone;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;
import android.provider.CalendarContract.Calendars;

public class CalendarSync {

    public static final String ACCOUNT_NAME = "小猫课程表";
    public static final String ACCOUNT_TYPE = "com.coursekit.timetable.calendar";
    public static final String CALENDAR_NAME = "小猫课程表";
    public static final int CALENDAR_COLOR = 0xFFE8A05C;

    private static final String TAG = "CalendarSync";

    public static boolean hasPermission(Context ctx) {
        return ctx.checkSelfPermission(Manifest.permission.READ_CALENDAR) == PackageManager.PERMISSION_GRANTED
                && ctx.checkSelfPermission(Manifest.permission.WRITE_CALENDAR) == PackageManager.PERMISSION_GRANTED;
    }

    private static String value(String s) { return s == null ? "" : s.trim(); }

    private static final class Target {
        final long id;
        final String key, label, accountHint, provider;
        final boolean google, syncing;
        Target(Cursor c) {
            id = c.getLong(0);
            String type = c.getString(1), account = c.getString(2);
            // Do not choose a different account if CalendarProvider ever reuses a row id.
            key = CalendarPlan.id(id + "/" + type + "/" + account + "/" + c.getString(3));
            google = "com.google".equals(type);
            String title = value(c.getString(4));
            String source = (value(type) + " " + title).toLowerCase(java.util.Locale.ROOT);
            provider = google ? "Google 日历" : source.contains("xiaomi") || source.contains("miui") ? "小米日历"
                    : source.contains("huawei") ? "华为日历" : source.contains("samsung") ? "三星日历"
                    : source.contains("oppo") ? "OPPO 日历" : source.contains("vivo") ? "vivo 日历" : "系统日历";
            String owner = value(account);
            if (owner.isEmpty() && title.matches("[0-9]{5,}")) owner = title;
            boolean internal = title.isEmpty() || title.equalsIgnoreCase(owner)
                    || title.matches("(?i)(@string/|calendar[_\\.-]?display[_\\.-]?name|com\\.).*")
                    || title.matches("[0-9]{5,}") || title.indexOf('\uFFFD') >= 0;
            label = internal ? provider : title;
            accountHint = owner.matches("[0-9]{5,}") ? "尾号 " + owner.substring(owner.length() - 4)
                    : (owner.matches("(?i)calendar[_\\.-]?display[_\\.-]?name.*") ? "" : owner);
            syncing = c.getInt(5) != 0;
        }
    }

    private static List<Target> targets(Context ctx) {
        ArrayList<Target> result = new ArrayList<>();
        String[] projection = { Calendars._ID, Calendars.ACCOUNT_TYPE, Calendars.ACCOUNT_NAME,
                Calendars.NAME, Calendars.CALENDAR_DISPLAY_NAME, Calendars.SYNC_EVENTS,
                Calendars.CALENDAR_ACCESS_LEVEL };
        try (Cursor c = ctx.getContentResolver().query(Calendars.CONTENT_URI, projection, null, null, null)) {
            if (c == null) throw new IllegalStateException("calendar query");
            while (c.moveToNext()) {
                if (ACCOUNT_TYPE.equals(c.getString(1)) || c.getInt(6) < Calendars.CAL_ACCESS_CONTRIBUTOR) continue;
                result.add(new Target(c));
            }
        }
        return result;
    }

    static JSONArray list(Context ctx) throws Exception {
        JSONArray result = new JSONArray();
        for (Target t : targets(ctx)) {
            result.put(new JSONObject().put("key", t.key).put("label", t.label)
                    .put("provider",t.provider).put("accountHint",t.accountHint)
                    .put("google",t.google).put("syncing",t.syncing));
        }
        return result;
    }

    static long resolve(Context ctx, String key, boolean create) {
        if ("local".equals(key)) return ensureCalendar(ctx, create);
        for (Target t : targets(ctx)) {
            if (key.equals(t.key)) return t.id;
        }
        return -1;
    }

    private static synchronized long ensureCalendar(Context ctx, boolean create) {
        Account account = create ? ensureAccount(ctx) : new Account(ACCOUNT_NAME, ACCOUNT_TYPE);
        if (account == null) {
            return -1;
        }
        ContentResolver cr = ctx.getContentResolver();
        Cursor c = null;
        try {
            c = cr.query(CalendarContract.Calendars.CONTENT_URI,
                    new String[]{CalendarContract.Calendars._ID},
                    CalendarContract.Calendars.ACCOUNT_NAME + "=? AND "
                            + CalendarContract.Calendars.ACCOUNT_TYPE + "=?",
                    new String[]{account.name, account.type}, null);
            if (c == null) return -1;
            if (c.moveToFirst()) {
                return c.getLong(0);
            }
        } catch (Exception e) {
            Log.w(TAG, "query calendar failed", e);
            return -1;
        } finally {
            if (c != null) {
                c.close();
            }
        }

        if (!create) return -1;
        Uri calUri = CalendarContract.Calendars.CONTENT_URI.buildUpon()
                .appendQueryParameter(CalendarContract.CALLER_IS_SYNCADAPTER, "true")
                .appendQueryParameter(CalendarContract.Calendars.ACCOUNT_NAME, account.name)
                .appendQueryParameter(CalendarContract.Calendars.ACCOUNT_TYPE, account.type)
                .build();
        ContentValues cv = new ContentValues();
        cv.put(CalendarContract.Calendars.ACCOUNT_NAME, account.name);
        cv.put(CalendarContract.Calendars.ACCOUNT_TYPE, account.type);
        cv.put(CalendarContract.Calendars.NAME, CALENDAR_NAME);
        cv.put(CalendarContract.Calendars.CALENDAR_DISPLAY_NAME, CALENDAR_NAME);
        cv.put(CalendarContract.Calendars.CALENDAR_COLOR, CALENDAR_COLOR);
        cv.put(CalendarContract.Calendars.CALENDAR_ACCESS_LEVEL, CalendarContract.Calendars.CAL_ACCESS_OWNER);
        cv.put(CalendarContract.Calendars.OWNER_ACCOUNT, account.name);
        cv.put(CalendarContract.Calendars.VISIBLE, 1);
        cv.put(CalendarContract.Calendars.SYNC_EVENTS, 1);
        cv.put(CalendarContract.Calendars.CALENDAR_TIME_ZONE, TimeZone.getDefault().getID());
        try {
            Uri inserted = cr.insert(calUri, cv);
            if (inserted != null) {
                return ContentUris.parseId(inserted);
            }
        } catch (Exception e) {
            Log.e(TAG, "create calendar failed", e);
        }
        return -1;
    }

    private static Account ensureAccount(Context ctx) {
        try {
            AccountManager am = AccountManager.get(ctx);
            Account[] existing = am.getAccountsByType(ACCOUNT_TYPE);
            if (existing != null && existing.length > 0) {
                return existing[0];
            }
            Account account = new Account(ACCOUNT_NAME, ACCOUNT_TYPE);
            boolean ok = am.addAccountExplicitly(account, null, null);
            if (!ok) {
                Account[] again = am.getAccountsByType(ACCOUNT_TYPE);
                if (again != null && again.length > 0) {
                    return again[0];
                }
                Log.e(TAG, "addAccountExplicitly failed");
                return null;
            }
            return account;
        } catch (Exception e) {
            Log.e(TAG, "ensureAccount failed", e);
            return null;
        }
    }
}
