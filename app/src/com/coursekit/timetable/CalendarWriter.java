package com.coursekit.timetable;

import android.content.ContentProviderOperation;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.provider.CalendarContract;
import android.provider.CalendarContract.Events;
import android.provider.CalendarContract.Reminders;
import android.text.TextUtils;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Provider access is serialized by SyncEngine; no provider work on the UI thread. */
final class CalendarWriter {
    private final Context context;
    private final ContentResolver cr;
    private final long calendar;
    private final boolean local;
    private final String prefix;
    private final ArrayList<ContentProviderOperation> ops = new ArrayList<>();
    private static final String GUARD = Events._ID + "=? AND " + Events.CALENDAR_ID +
            "=? AND " + Events.DESCRIPTION + "=? AND " + Events.DELETED + "=0";

    CalendarWriter(Context ctx, long calendar, String target) {
        context = ctx;
        cr = ctx.getContentResolver();
        this.calendar = calendar;
        local = "local".equals(target);
        SharedPreferences prefs = ctx.getSharedPreferences("calendar_sync", Context.MODE_PRIVATE);
        String name = "owner." + target;
        String token = prefs.getString(name,null);
        if (token == null) {
            token = UUID.randomUUID().toString().replace("-","");
            if (!prefs.edit().putString(name,token).commit()) throw new IllegalStateException("owner");
        }
        prefix = "\nCT:" + token + "/";
    }

    private static String value(Cursor c, int n) { return c.isNull(n) ? "" : c.getString(n); }

    private List<CalendarDiff.Row> read(boolean clear) {
        List<CalendarDiff.Row> rows = new ArrayList<>();
        String[] cols = {Events._ID, Events.DTSTART, Events.DTEND, Events.TITLE,
                Events.EVENT_LOCATION, Events.DESCRIPTION, Events.EVENT_TIMEZONE, Events.ALL_DAY,
                Events.RRULE, Events.RDATE, Events.ORIGINAL_ID};
        String filter = Events.CALENDAR_ID + "=? AND " + Events.DELETED + "=0 AND " + Events.DESCRIPTION + " LIKE ?";
        String[] args = {Long.toString(calendar), local && !clear ? "%由小猫课程表自动同步%" : "%" + prefix + "%"};
        try (Cursor c = cr.query(Events.CONTENT_URI, cols, filter, args, null)) {
            if (c == null) throw new IllegalStateException("events");
            while (c.moveToNext()) {
                if (!value(c,8).isEmpty() || !value(c,9).isEmpty() || !c.isNull(10)) continue;
                CalendarDiff.Row row = new CalendarDiff.Row();
                row.id = c.getLong(0);
                row.start = c.getLong(1);
                row.end = c.getLong(2);
                row.title = value(c,3);
                row.room = value(c,4);
                row.notes = value(c,5);
                row.zone = value(c,6);
                row.allDay = c.getInt(7) != 0;
                rows.add(row);
            }
        }
        if (!clear) {
            for (int i = 0; i < rows.size(); i += 100) {
                Map<Long,CalendarDiff.Row> ids = new HashMap<>();
                for (int j = i; j < Math.min(rows.size(), i + 100); j++) ids.put(rows.get(j).id, rows.get(j));
                // These are numeric provider IDs, never user input.
                String selection = Reminders.EVENT_ID + " IN (" + TextUtils.join(",", ids.keySet()) + ") AND "
                        + Reminders.METHOD + "=" + Reminders.METHOD_ALERT;
                try (Cursor c = cr.query(Reminders.CONTENT_URI, new String[]{Reminders.EVENT_ID, Reminders.MINUTES},
                        selection, null, null)) {
                    if (c == null) throw new IllegalStateException("reminders");
                    while (c.moveToNext()) {
                        CalendarDiff.Row row = ids.get(c.getLong(0));
                        if (row != null) row.alert = c.getInt(1);
                    }
                }
            }
        }
        return rows;
    }

    int apply(CalendarPlan plan, String target, boolean clear) throws Exception {
        List<CalendarDiff.Change> changes = CalendarDiff.compute(plan, read(clear), prefix, local, clear);
        for (CalendarDiff.Change change : changes) {
            CalendarDiff.Row row = change.before;
            CalendarPlan.Entry e = change.after;
            String[] args = row == null ? null : new String[]{Long.toString(row.id), Long.toString(calendar), row.notes};
            if (e == null) {
                ops.add(ContentProviderOperation.newDelete(Events.CONTENT_URI)
                        .withSelection(GUARD, args).withExpectedCount(1).build());
            } else {
                int reminder = e.allDay ? 0 : plan.reminder;
                ContentValues cv = new ContentValues();
                if (row == null) cv.put(Events.CALENDAR_ID, calendar);
                cv.put(Events.DTSTART, e.start);
                cv.put(Events.DTEND, e.end);
                cv.put(Events.ALL_DAY, e.allDay ? 1 : 0);
                cv.put(Events.TITLE, e.title);
                cv.put(Events.EVENT_LOCATION, e.room);
                cv.put(Events.DESCRIPTION, e.notes + prefix + e.key);
                cv.put(Events.EVENT_TIMEZONE, e.allDay ? "UTC" : plan.zone.getID());
                int index = ops.size();
                ContentProviderOperation.Builder event = row == null
                        ? ContentProviderOperation.newInsert(Events.CONTENT_URI)
                        : ContentProviderOperation.newUpdate(Events.CONTENT_URI).withSelection(GUARD, args).withExpectedCount(1);
                ops.add(event.withValues(cv).build());
                if (row == null || row.alert != reminder) {
                    if (row != null && row.alert != 0) {
                        ops.add(ContentProviderOperation.newDelete(Reminders.CONTENT_URI)
                                .withSelection(Reminders.EVENT_ID + "=? AND " + Reminders.METHOD + "=?",
                                        new String[]{Long.toString(row.id), String.valueOf(Reminders.METHOD_ALERT)}).build());
                    }
                    if (reminder > 0) {
                        ContentProviderOperation.Builder alarm = ContentProviderOperation.newInsert(Reminders.CONTENT_URI)
                                .withValue(Reminders.MINUTES, reminder).withValue(Reminders.METHOD, Reminders.METHOD_ALERT);
                        if (row == null) alarm.withValueBackReference(Reminders.EVENT_ID,index);
                        else alarm.withValue(Reminders.EVENT_ID,row.id);
                        ops.add(alarm.build());
                    }
                }
            }
            // Bound binder payload. Keep an event and its reminder in the same transaction.
            if (ops.size() >= 100) flush(target);
        }
        flush(target);
        return changes.size();
    }

    private void flush(String target) throws Exception {
        if (ops.isEmpty()) return;
        if (!local && CalendarSync.resolve(context, target, false) != calendar)
            throw new IllegalStateException("target changed");
        cr.applyBatch(CalendarContract.AUTHORITY, ops);
        ops.clear();
    }
}
