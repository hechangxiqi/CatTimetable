package com.coursekit.timetable;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;

import java.util.Calendar;

public class SyncScheduler {

    public static final String ACTION_WEEKLY_SYNC = "com.coursekit.timetable.action.WEEKLY_CALENDAR_SYNC";
    private static final int REQUEST_CODE = 2101;

    public static PendingIntent pendingIntent(Context ctx) {
        Intent intent = new Intent(ctx, CalendarAlarmReceiver.class);
        intent.setAction(ACTION_WEEKLY_SYNC);
        return PendingIntent.getBroadcast(ctx, REQUEST_CODE, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    public static long nextMondayOneAm() {
        Calendar t = Calendar.getInstance();
        t.set(Calendar.HOUR_OF_DAY, 1);
        t.set(Calendar.MINUTE, 0);
        t.set(Calendar.SECOND, 0);
        t.set(Calendar.MILLISECOND, 0);
        int daysAhead = (Calendar.MONDAY - t.get(Calendar.DAY_OF_WEEK) + 7) % 7;
        t.add(Calendar.DAY_OF_MONTH, daysAhead);
        if (t.getTimeInMillis() <= System.currentTimeMillis()) {
            t.add(Calendar.DAY_OF_MONTH, 7);
        }
        return t.getTimeInMillis();
    }

    public static void scheduleNext(Context ctx) {
        if (!CourseData.isAutoEnabled(ctx)) {
            cancel(ctx);
            return;
        }
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) {
            return;
        }
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, nextMondayOneAm(), pendingIntent(ctx));
    }

    public static void cancel(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am != null) {
            am.cancel(pendingIntent(ctx));
        }
    }

    public static void onAppStart(Context ctx) {
        if (!CourseData.isAutoEnabled(ctx)) {
            cancel(ctx);
            return;
        }
        scheduleNext(ctx);
        final Context app = ctx.getApplicationContext();
        final String monday = SyncEngine.mondayKey(app);
        if (!monday.isEmpty() && !monday.equals(CourseData.getLastSyncMonday(app))) {
            new Thread(new Runnable() {
                @Override
                public void run() {
                    SyncEngine.syncNow(app, true);
                }
            }).start();
        }
    }
}
