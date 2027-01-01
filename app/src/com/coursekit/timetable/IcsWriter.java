package com.coursekit.timetable;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** RFC 5545. Timed occurrences use UTC. All-day dates have an exclusive end. */
final class IcsWriter {
    private final StringBuilder out = new StringBuilder();
    private final SimpleDateFormat utc = new SimpleDateFormat("yyyyMMdd'T'HHmmss'Z'", Locale.ROOT);

    private IcsWriter() { utc.setTimeZone(CalendarPlan.UTC); }

    private String stamp(long millis) { return utc.format(new Date(millis)); }

    private static String escape(String text) {
        return text.replace("\\", "\\\\").replace("\r\n", "\n").replace('\r','\n')
                .replace("\n","\\n").replace(";", "\\;").replace(",", "\\,")
                .replaceAll("[\\x00-\\x08\\x0B-\\x1F\\x7F]", "");
    }

    private void line(String text) {
        int bytes = 0;
        for (int i = 0; i < text.length();) {
            int cp = text.codePointAt(i);
            int size = cp <= 127 ? 1 : cp <= 2047 ? 2 : cp <= 65535 ? 3 : 4;
            if (bytes + size > 75) {
                out.append("\r\n ");
                bytes = 1;
            }
            out.appendCodePoint(cp);
            bytes += size;
            i += Character.charCount(cp);
        }
        out.append("\r\n");
    }

    static String write(CalendarPlan plan, long now) {
        IcsWriter w = new IcsWriter();
        w.line("BEGIN:VCALENDAR");
        w.line("VERSION:2.0");
        w.line("PRODID:-//CourseKit//CatTimetable//ZH");
        w.line("CALSCALE:GREGORIAN");
        String created = w.stamp(now);
        for (CalendarPlan.Entry e : plan.entries.values()) {
            w.line("BEGIN:VEVENT");
            w.line("UID:" + e.key + "@cat-timetable.invalid");
            w.line("DTSTAMP:" + created);
            w.line("SUMMARY:" + escape(e.title));
            if (e.allDay) {
                w.line("DTSTART;VALUE=DATE:" + w.stamp(e.start).substring(0,8));
                w.line("DTEND;VALUE=DATE:" + w.stamp(e.end).substring(0,8));
            } else {
                w.line("DTSTART:" + w.stamp(e.start));
                w.line("DTEND:" + w.stamp(e.end));
            }
            if (!e.room.isEmpty()) w.line("LOCATION:" + escape(e.room));
            String notes = e.notes.replace("由小猫课程表自动同步","").trim();
            if (!notes.isEmpty()) w.line("DESCRIPTION:" + escape(notes));
            if (plan.reminder > 0 && !e.allDay) {
                w.line("BEGIN:VALARM");
                w.line("ACTION:DISPLAY");
                w.line("DESCRIPTION:" + escape(e.title));
                w.line("TRIGGER:-PT" + plan.reminder + "M");
                w.line("END:VALARM");
            }
            w.line("END:VEVENT");
        }
        w.line("END:VCALENDAR");
        return w.out.toString();
    }
}
