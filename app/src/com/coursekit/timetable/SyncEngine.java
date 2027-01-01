package com.coursekit.timetable;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ContentResolver;
import android.content.ContentProviderOperation;
import java.util.ArrayList;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.CalendarContract;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;
import java.util.TimeZone;

public class SyncEngine {

    private static final String TAG = "SyncEngine";
    private static final String CHANNEL_ID = "calendar_sync";

    public static synchronized String syncNow(Context ctx, boolean notifyOnFailure) {
        try {
            JSONObject data = CourseData.read(ctx);
            if (!data.optBoolean("calendarAutoSync", false)) {
                return "disabled";
            }
            int[] base = parseDate(data.optString("startDate", ""));
            JSONArray courses = data.optJSONArray("courses");
            if (base == null || courses == null) {
                return "no_data";
            }
            int totalWeeks = Math.max(1, data.optInt("totalWeeks", 20));
            int weekOffset = clamp(data.optInt("weekOffset", 0), -40, 40);
            JSONArray periods = data.optJSONArray("periods");

            int week = currentWeek(base, totalWeeks, weekOffset);
            Calendar monday = mondayOfWeek(base, week - weekOffset);
            long startMs = monday.getTimeInMillis();
            Calendar nextMonday = (Calendar) monday.clone();
            nextMonday.add(Calendar.DAY_OF_MONTH, 7);
            long endMs = nextMonday.getTimeInMillis();

            if (!CalendarSync.hasPermission(ctx)) {
                fail(ctx, notifyOnFailure, "未获得日历读写权限，本次同步未执行");
                return "no_permission";
            }
            long calId = CalendarSync.ensureCalendar(ctx);
            if (calId <= 0) {
                fail(ctx, notifyOnFailure, "无法创建「小猫课程表」日历，请检查系统日历账户");
                return "no_calendar";
            }

            ContentResolver cr = ctx.getContentResolver();
            Uri events = CalendarContract.Events.CONTENT_URI;
            String calCond = CalendarContract.Events.CALENDAR_ID + "=?";
            ArrayList<ContentProviderOperation> ops = new ArrayList<>();
            ops.add(ContentProviderOperation.newDelete(events)
                    .withSelection(calCond + " AND dtstart>=? AND dtstart<? AND description LIKE ?",
                            new String[]{String.valueOf(calId), String.valueOf(startMs),
                                    String.valueOf(endMs), "%由小猫课程表自动同步"}).build());
            int count = 0;
            if (week >= 1 && week <= totalWeeks && !data.optBoolean("vacationMode", false)) {
                count = insertCourses(ops, calId, courses, periods, monday, week,
                        clamp(data.optInt("reminder", 0), 0, 120));
            }
            cr.applyBatch(CalendarContract.AUTHORITY, ops);
            CourseData.setLastSyncMonday(ctx, isoDate(monday));
            return "ok:" + count;
        } catch (SecurityException e) {
            fail(ctx, notifyOnFailure, "未获得日历读写权限，本次同步未执行");
            return "no_permission";
        } catch (Exception e) {
            Log.e(TAG, "sync failed", e);
            fail(ctx, notifyOnFailure, "同步日历失败：" + e.getMessage());
            return "error:" + e.getMessage();
        }
    }

    public static String mondayKey(Context ctx) {
        try {
            JSONObject data = CourseData.read(ctx);
            int[] base = parseDate(data.optString("startDate", ""));
            if (base == null) {
                return "";
            }
            int totalWeeks = Math.max(1, data.optInt("totalWeeks", 20));
            int weekOffset = clamp(data.optInt("weekOffset", 0), -40, 40);
            return isoDate(mondayOfWeek(base, currentWeek(base, totalWeeks, weekOffset) - weekOffset));
        } catch (Exception e) {
            return "";
        }
    }

    private static int insertCourses(ArrayList<ContentProviderOperation> ops, long calId, JSONArray courses,
                                     JSONArray periods, Calendar monday, int week, int reminder) throws Exception {
        int count = 0;
        for (int i = 0; i < courses.length(); i++) {
            JSONObject course = courses.optJSONObject(i);
            if (course == null || !containsWeek(course.optJSONArray("weeks"), week)) {
                continue;
            }
            try {
                int day = clamp(course.optInt("day", 1), 1, 7);
                int startP = course.optInt("start", 1);
                int endP = course.optInt("end", startP);
                int[] st = parseTime(periodTime(periods, startP, true), 8, 0);
                int[] et = parseTime(periodTime(periods, endP, false), 9, 0);

                Calendar day0 = (Calendar) monday.clone();
                day0.add(Calendar.DAY_OF_MONTH, day - 1);
                Calendar s = (Calendar) day0.clone();
                s.set(Calendar.HOUR_OF_DAY, st[0]);
                s.set(Calendar.MINUTE, st[1]);
                Calendar e = (Calendar) day0.clone();
                e.set(Calendar.HOUR_OF_DAY, et[0]);
                e.set(Calendar.MINUTE, et[1]);
                if (e.getTimeInMillis() <= s.getTimeInMillis()) {
                    throw new IllegalArgumentException("作息结束时间必须晚于开始时间");
                }

                String teacher = course.optString("teacher", "");
                String description = (teacher.isEmpty() ? "" : "教师：" + teacher + "\n") + "由小猫课程表自动同步";
                ContentValues cv = new ContentValues();
                cv.put(CalendarContract.Events.CALENDAR_ID, calId);
                cv.put(CalendarContract.Events.DTSTART, s.getTimeInMillis());
                cv.put(CalendarContract.Events.DTEND, e.getTimeInMillis());
                cv.put(CalendarContract.Events.TITLE, course.optString("name", "课程"));
                cv.put(CalendarContract.Events.EVENT_LOCATION, course.optString("location", ""));
                cv.put(CalendarContract.Events.DESCRIPTION, description);
                cv.put(CalendarContract.Events.EVENT_TIMEZONE, TimeZone.getDefault().getID());
                cv.put(CalendarContract.Events.HAS_ALARM, reminder > 0 ? 1 : 0);
                int eventIndex = ops.size();
                ops.add(ContentProviderOperation.newInsert(CalendarContract.Events.CONTENT_URI)
                        .withValues(cv).build());
                if (reminder > 0) {
                    ops.add(ContentProviderOperation.newInsert(CalendarContract.Reminders.CONTENT_URI)
                            .withValueBackReference(CalendarContract.Reminders.EVENT_ID, eventIndex)
                            .withValue(CalendarContract.Reminders.MINUTES, reminder)
                            .withValue(CalendarContract.Reminders.METHOD, CalendarContract.Reminders.METHOD_ALERT)
                            .build());
                }
                count++;
            } catch (Exception e) {
                throw new IllegalArgumentException("课程无法同步", e);
            }
        }
        return count;
    }

    static boolean containsWeek(JSONArray weeks, int week) {
        if (weeks == null) {
            return false;
        }
        for (int i = 0; i < weeks.length(); i++) {
            if (weeks.optInt(i, -1) == week) {
                return true;
            }
        }
        return false;
    }

    private static int clamp(int v, int min, int max) {
        return v < min ? min : (v > max ? max : v);
    }

    private static String periodTime(JSONArray periods, int n, boolean start) {
        if (periods == null || n < 1 || n > periods.length()) {
            return "";
        }
        try {
            JSONObject p = periods.getJSONObject(n - 1);
            return p.optString(start ? "start" : "end", "");
        } catch (Exception e) {
            return "";
        }
    }

    private static int[] parseTime(String hhmm, int defHour, int defMin) {
        try {
            String[] parts = hhmm.split(":");
            if (parts.length >= 2) {
                int h = Integer.parseInt(parts[0].trim());
                int m = Integer.parseInt(parts[1].trim());
                if (h >= 0 && h < 24 && m >= 0 && m < 60) {
                    return new int[]{h, m};
                }
            }
        } catch (Exception ignored) {
        }
        return new int[]{defHour, defMin};
    }

    static int[] parseDate(String iso) {
        try {
            String[] parts = iso.split("-");
            if (parts.length != 3) {
                return null;
            }
            int y = Integer.parseInt(parts[0]);
            int m = Integer.parseInt(parts[1]);
            int d = Integer.parseInt(parts[2]);
            if (y < 1970 || m < 1 || m > 12 || d < 1 || d > 31) {
                return null;
            }
            return new int[]{y, m, d};
        } catch (Exception e) {
            return null;
        }
    }

    private static Calendar calendarAt(int[] date) {
        Calendar c = Calendar.getInstance();
        c.set(date[0], date[1] - 1, date[2], 0, 0, 0);
        c.set(Calendar.MILLISECOND, 0);
        return c;
    }

    static int currentWeek(int[] base, int totalWeeks, int weekOffset) {
        Calendar start = calendarAt(base);
        Calendar today = Calendar.getInstance();
        today.set(Calendar.HOUR_OF_DAY, 0);
        today.set(Calendar.MINUTE, 0);
        today.set(Calendar.SECOND, 0);
        today.set(Calendar.MILLISECOND, 0);
        long diff = today.getTimeInMillis() - start.getTimeInMillis();
        long days = Math.round(diff / 86400000.0);
        int week = (int) Math.floor(days / 7.0) + 1 + weekOffset;
        return week;
    }

    private static Calendar mondayOfWeek(int[] base, int week) {
        Calendar c = calendarAt(base);
        c.add(Calendar.DAY_OF_MONTH, (week - 1) * 7);
        return c;
    }

    private static String isoDate(Calendar c) {
        int y = c.get(Calendar.YEAR);
        int m = c.get(Calendar.MONTH) + 1;
        int d = c.get(Calendar.DAY_OF_MONTH);
        return String.format(java.util.Locale.US, "%04d-%02d-%02d", y, m, d);
    }

    private static void fail(Context ctx, boolean notify, String msg) {
        if (!notify) {
            return;
        }
        try {
            if (Build.VERSION.SDK_INT >= 33
                    && ctx.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                return;
            }
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) {
                return;
            }
            if (Build.VERSION.SDK_INT >= 26) {
                NotificationChannel channel = new NotificationChannel(
                        CHANNEL_ID, "日历同步", NotificationManager.IMPORTANCE_DEFAULT);
                channel.setDescription("每周自动同步课程到系统日历");
                nm.createNotificationChannel(channel);
            }
            Intent intent = new Intent(ctx, MainActivity.class);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent pi = PendingIntent.getActivity(ctx, 0, intent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            Notification.Builder builder;
            if (Build.VERSION.SDK_INT >= 26) {
                builder = new Notification.Builder(ctx, CHANNEL_ID);
            } else {
                builder = new Notification.Builder(ctx);
            }
            builder.setSmallIcon(R.mipmap.ic_launcher)
                    .setContentTitle("日历同步失败")
                    .setContentText(msg)
                    .setStyle(new Notification.BigTextStyle().bigText(msg))
                    .setAutoCancel(true)
                    .setContentIntent(pi);
            nm.notify(1001, builder.build());
        } catch (Exception e) {
            Log.w(TAG, "post notification failed", e);
        }
    }
}
