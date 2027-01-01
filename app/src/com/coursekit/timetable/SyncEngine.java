package com.coursekit.timetable;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;
import java.util.TimeZone;

public class SyncEngine {

    private static final String TAG = "SyncEngine";
    private static final String CHANNEL_ID = "calendar_sync";

    private static String currentTarget(JSONObject data) {
        JSONObject options = data.optJSONObject("calendar");
        return options == null ? "local" : options.optString("target", "");
    }

    static String status(Context ctx, String target) {
        return ctx.getSharedPreferences("calendar_sync", Context.MODE_PRIVATE).getString("status." + target, "{}");
    }

    public static synchronized void syncNow(Context ctx, boolean notifyOnFailure) {
        JSONObject data = CourseData.read(ctx);
        if (data.optBoolean("calendarAutoSync")) {
            run(ctx, data, currentTarget(data), false, notifyOnFailure);
        }
    }

    static synchronized JSONObject manual(Context ctx, String target, boolean clear) {
        JSONObject data = CourseData.read(ctx);
        if ((!clear && !target.equals(currentTarget(data))) ||
                (clear && target.equals(currentTarget(data)) && data.optBoolean("calendarAutoSync"))) {
            return error("日历设置已变化，请重新打开日历同步");
        }
        return run(ctx, data, target, clear, false);
    }

    static JSONObject error(String text) {
        JSONObject result = new JSONObject();
        try { result.put("error", text); } catch (Exception ignored) {}
        return result;
    }

    private static JSONObject run(Context ctx, JSONObject data, String target, boolean clear, boolean notify) {
        String problem = "写入未完成，请检查日历权限、可写状态和提醒设置后重试";
        try {
            if (!CalendarSync.hasPermission(ctx)) throw new SecurityException();
            CalendarPlan plan = null;
            if (!clear) {
                try {
                    plan = new CalendarPlan(data, System.currentTimeMillis(), TimeZone.getDefault(), false);
                } catch (Exception invalid) {
                    problem = "请检查学期日期、课程节次、作息和考试时间";
                    throw invalid;
                }
            }
            long id = CalendarSync.resolve(ctx, target, !clear);
            if (id < 0) {
                problem = "目标日历不可用，请刷新列表并重新选择可写日历";
                throw new IllegalStateException("calendar");
            }
            int changed = new CalendarWriter(ctx, id, target).apply(plan, target, clear);
            JSONObject result = new JSONObject().put("time", System.currentTimeMillis()).put("changed",changed)
                    .put("clear",clear).put("count",clear ? 0 : plan.entries.size());
            if (!clear && data.toString().equals(CourseData.read(ctx).toString())) {
                CourseData.setLastSyncMonday(ctx, CalendarPlan.iso(plan.monday, plan.zone) + "/" + plan.zone.getID());
            }
            ctx.getSharedPreferences("calendar_sync", Context.MODE_PRIVATE).edit()
                    .putString("status." + target, result.toString()).apply();
            return result;
        } catch (SecurityException e) {
            problem = "未获得日历读写权限或目标日历不允许写入";
        } catch (Exception e) {
            Log.w(TAG, "Calendar operation failed: " + e.getClass().getSimpleName());
        }
        if (!clear) {
            CourseData.setLastSyncMonday(ctx, "");
            try {
                JSONObject state = new JSONObject(status(ctx, target)).put("error", problem);
                ctx.getSharedPreferences("calendar_sync", Context.MODE_PRIVATE).edit()
                        .putString("status." + target, state.toString()).apply();
            } catch (Exception ignored) {}
        }
        fail(ctx, notify, problem);
        return error(problem);
    }

    public static String mondayKey(Context ctx) {
        Calendar today = Calendar.getInstance(java.util.Locale.ROOT);
        today.add(Calendar.DAY_OF_MONTH, -((today.get(Calendar.DAY_OF_WEEK) + 5) % 7));
        return CalendarPlan.iso(today.getTimeInMillis(), today.getTimeZone()) + "/" + today.getTimeZone().getID();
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
