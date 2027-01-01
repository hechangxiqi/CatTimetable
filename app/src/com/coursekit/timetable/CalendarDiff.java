package com.coursekit.timetable;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Only entries marked by this installation for this calendar are removable. */
final class CalendarDiff {
    static final class Row {
        long id, start, end;
        String title, room, notes, zone;
        boolean allDay;
        int alert = 0;
        String key(String prefix) {
            int pos = notes.lastIndexOf(prefix);
            if (pos < 0) return null;
            String key = notes.substring(pos + prefix.length());
            return key.matches("[ce][0-9a-f-]{36}") ? key : null;
        }
    }

    static final class Change {
        final Row before;
        final CalendarPlan.Entry after;
        Change(Row before, CalendarPlan.Entry after) {
            this.before = before;
            this.after = after;
        }
    }

    static List<Change> compute(CalendarPlan plan, List<Row> existing, String prefix,
                                boolean local, boolean clear) {
        List<Change> changes = new ArrayList<>();
        Map<String,Row> owned = new HashMap<>(), legacy = new HashMap<>();
        Set<String> ambiguous = new HashSet<>();
        for (Row r : existing) {
            String key = r.key(prefix);
            if (key != null) {
                if (owned.put(key,r) != null) ambiguous.add(key);
            } else if (local && !clear && !r.allDay && r.notes.endsWith("由小猫课程表自动同步")) {
                // v1.1: adopt only a unique, exact match in the dedicated local account.
                String match = CalendarPlan.legacyKey(r.title, r.room, r.notes, r.start, r.end);
                if (legacy.put(match,r) != null) ambiguous.add(match);
            }
        }
        if (!clear) {
            for (CalendarPlan.Entry e : plan.entries.values()) {
                Row old = owned.remove(e.key);
                if (ambiguous.contains(e.key)) continue;
                if (old == null && e.legacy != null && !ambiguous.contains(e.legacy)) old = legacy.remove(e.legacy);
                int alert = e.allDay ? 0 : plan.reminder;
                if (old == null || old.start != e.start || old.end != e.end || old.allDay != e.allDay
                        || !e.title.equals(old.title) || !e.room.equals(old.room)
                        || !(e.notes + prefix + e.key).equals(old.notes)
                        || old.alert != alert || !(e.allDay ? "UTC" : plan.zone.getID()).equals(old.zone)) {
                    changes.add(new Change(old, e));
                }
            }
        }
        for (Map.Entry<String,Row> item : owned.entrySet()) {
            if (ambiguous.contains(item.getKey())) continue;
            Row row = item.getValue();
            if (!clear && (row.start < (row.allDay ? plan.mondayUtc : plan.monday)
                    || (plan.vacation && item.getKey().startsWith("c")))) continue;
            changes.add(new Change(row, null));
        }
        return changes;
    }
}
