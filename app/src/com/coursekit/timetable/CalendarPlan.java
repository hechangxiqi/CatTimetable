package com.coursekit.timetable;

import org.json.JSONArray;
import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.GregorianCalendar;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.TimeZone;
import java.util.UUID;

/** The Android provider and ICS export share one expansion of teaching weeks. */
final class CalendarPlan {
    static final TimeZone UTC = TimeZone.getTimeZone("UTC");
    final Map<String, Entry> entries = new LinkedHashMap<>();
    final TimeZone zone;
    final long monday, mondayUtc;
    final boolean vacation;
    final int reminder;

    static final class Entry {
        final String key, title, room, notes, legacy;
        final long start, end;
        final boolean allDay;
        Entry(String key, String title, String room, String notes, String legacy,
              long start, long end, boolean allDay) {
            this.key = key;
            this.title = title;
            this.room = room;
            this.notes = notes;
            this.legacy = legacy;
            this.start = start;
            this.end = end;
            this.allDay = allDay;
        }
    }

    static String id(String value) {
        return UUID.nameUUIDFromBytes(value.getBytes(StandardCharsets.UTF_8)).toString();
    }

    private static Calendar date(String text, TimeZone zone) {
        if (!text.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}")) throw new IllegalArgumentException("date");
        Calendar c = new GregorianCalendar(zone, Locale.ROOT);
        c.clear();
        c.setLenient(false);
        c.set(Integer.parseInt(text.substring(0,4)), Integer.parseInt(text.substring(5,7))-1,
                Integer.parseInt(text.substring(8)));
        c.getTimeInMillis();
        return c;
    }

    private static Calendar plus(Calendar date, int days) {
        Calendar c = (Calendar) date.clone();
        c.add(Calendar.DAY_OF_MONTH, days);
        return c;
    }

    private static long at(Calendar day, String time) {
        if (!time.matches("([01]?[0-9]|2[0-3]):[0-5][0-9]")) throw new IllegalArgumentException("time");
        Calendar c = (Calendar) day.clone();
        c.set(Calendar.HOUR_OF_DAY, Integer.parseInt(time.split(":")[0]));
        c.set(Calendar.MINUTE, Integer.parseInt(time.split(":")[1]));
        return c.getTimeInMillis();
    }

    static String iso(long time, TimeZone zone) {
        SimpleDateFormat fmt = new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT);
        fmt.setTimeZone(zone);
        return fmt.format(time);
    }

    CalendarPlan(JSONObject data, long now, TimeZone tz, boolean export) throws Exception {
        zone = tz;
        Calendar today = date(iso(now, tz), tz);
        Calendar first = plus(today, -((today.get(Calendar.DAY_OF_WEEK) + 5) % 7));
        monday = first.getTimeInMillis();
        mondayUtc = date(iso(monday, tz), UTC).getTimeInMillis();
        JSONObject options = data.optJSONObject("calendar");
        if (options == null) options = new JSONObject();
        String range = options.optString("range", "week");
        boolean term = "term".equals(range);
        long until = plus(first, "fortnight".equals(range) ? 14 : 7).getTimeInMillis();
        int offset = data.optInt("weekOffset", 0);
        int weeks = data.getInt("totalWeeks");
        Calendar base = date(data.getString("startDate"), tz);
        if (weeks < 1 || weeks > 40 || offset < -40 || offset > 40) throw new IllegalArgumentException("term");
        base = plus(base, -((base.get(Calendar.DAY_OF_WEEK) + 5) % 7) - offset * 7);
        JSONArray periods = data.getJSONArray("periods");
        JSONArray courses = data.getJSONArray("courses");
        vacation = !export && data.optBoolean("vacationMode");
        reminder = Math.max(0, Math.min(120, data.optInt("reminder", 0)));
        boolean includeRoom = options.optBoolean("room", true);
        boolean includeTeacher = options.optBoolean("teacher", true);
        boolean includeName = options.optBoolean("name", true);
        for (int i = 0; i < courses.length(); i++) {
            JSONObject course = courses.getJSONObject(i);
            String cid = course.getString("id");
            String raw = course.getString("name");
            if (cid.isEmpty() || raw.trim().isEmpty()) throw new IllegalArgumentException("course");
            String teacher = course.optString("teacher", "");
            String teacherLine = teacher.isEmpty() ? "" : "教师：" + teacher + "\n";
            String notes = (includeTeacher ? teacherLine : "") + "由小猫课程表自动同步";
            String location = course.optString("location", "");
            String title = includeName ? raw : "上课";
            if (!vacation) {
                int day = course.getInt("day");
                if (day < 1 || day > 7) throw new IllegalArgumentException("day");
                JSONArray courseWeeks = course.getJSONArray("weeks");
                for (int n = 0; n < courseWeeks.length(); n++) {
                    int week = courseWeeks.getInt(n);
                    if (week < 1 || week > weeks) continue;
                    Calendar day0 = plus(base, (week-1)*7 + day-1);
                    if (!term && (day0.getTimeInMillis() < monday || day0.getTimeInMillis() >= until)) continue;
                    long start = at(day0, periods.getJSONObject(course.getInt("start")-1).getString("start"));
                    long end = at(day0, periods.getJSONObject(course.getInt("end")-1).getString("end"));
                    if (end <= start) throw new IllegalArgumentException("period");
                    String key = "c" + id(cid + "/" + week);
                    String legacy = teacherLine + "由小猫课程表自动同步";
                    add(new Entry(key, title, includeRoom ? location : "", notes,
                            legacyKey(raw, location, legacy, start, end), start, end, false));
                }
            }
            if (options.optBoolean("exams", false) && course.optBoolean("hasExam")
                    && !course.optString("examDate").isEmpty()) {
                String examDate = course.getString("examDate");
                long local = date(examDate, tz).getTimeInMillis();
                if (!term && (local < monday || local >= until)) continue;
                String time = course.optString("examTime");
                boolean allDay = time.isEmpty();
                long start = allDay ? date(examDate, UTC).getTimeInMillis() : at(date(examDate, tz), time);
                long end = start + (allDay ? 86400000L : 7200000L);
                String room = includeRoom ? course.optString("examRoom") : "";
                String seat = includeRoom ? course.optString("examSeat") : "";
                String examNotes = (seat.isEmpty() ? "" : "座位：" + seat + "\n") + notes;
                add(new Entry("e" + id(cid), includeName ? "考试 · " + raw : "考试",
                        room, examNotes, null, start, end, allDay));
            }
        }
    }

    static String legacyKey(String name, String location, String notes, long start, long end) {
        return id(name + "\n" + location + "\n" + notes + "\n" + start + "/" + end);
    }

    private void add(Entry e) {
        Entry prev = entries.put(e.key, e);
        if (prev != null && (prev.start != e.start || prev.end != e.end || !prev.title.equals(e.title)
                || !prev.room.equals(e.room) || !prev.notes.equals(e.notes))) {
            throw new IllegalArgumentException("duplicate course id");
        }
    }
}
