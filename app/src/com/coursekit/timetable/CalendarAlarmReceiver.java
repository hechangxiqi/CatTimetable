package com.coursekit.timetable;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class CalendarAlarmReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        SyncScheduler.scheduleNext(context);
        if (CourseData.isAutoEnabled(context)) {
            final PendingResult result = goAsync();
            final Context app = context.getApplicationContext();
            new Thread(new Runnable() {
                @Override
                public void run() {
                    try {
                        SyncEngine.syncNow(app, true);
                    } finally {
                        result.finish();
                    }
                }
            }).start();
        }
    }
}
