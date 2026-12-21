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

    public static synchronized long ensureCalendar(Context ctx) {
        Account account = ensureAccount(ctx);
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
            if (c != null && c.moveToFirst()) {
                return c.getLong(0);
            }
        } catch (Exception e) {
            Log.w(TAG, "query calendar failed", e);
        } finally {
            if (c != null) {
                c.close();
            }
        }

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
