package com.coursekit.timetable;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class CalendarAlarmReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent == null ? null : intent.getAction();
        if (SyncScheduler.ACTION_WEEKLY_SYNC.equals(action)) {
            final PendingResult result = goAsync();
            SyncScheduler.scheduleNext(context);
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
        } else {
            SyncScheduler.scheduleNext(context);
        }
    }
}
