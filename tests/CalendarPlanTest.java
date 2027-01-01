package com.coursekit.timetable;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.TimeZone;
import java.time.Instant;
import org.json.JSONArray;
import org.json.JSONObject;

public class CalendarPlanTest {
    static final TimeZone zone = TimeZone.getTimeZone("Asia/Shanghai");
    static final long now = Instant.parse("2027-01-01T04:00:00Z").toEpochMilli();
    static final String prefix = "\nCT:test/";

    private static void check(boolean result, String message) {
        if (!result) throw new AssertionError(message);
    }
    private static CalendarPlan plan(JSONObject data) throws Exception {
        return new CalendarPlan(data,now,zone,false);
    }
    private static CalendarDiff.Row row(CalendarPlan.Entry e) {
        CalendarDiff.Row r = new CalendarDiff.Row();
        r.notes = e.notes + prefix + e.key;
        r.title = e.title;
        r.room = e.room;
        r.zone = zone.getID();
        r.start = e.start;
        r.end = e.end;
        r.alert = 15;
        return r;
    }

    public static void main(String[] args) throws Exception {
        JSONObject options = new JSONObject();
        JSONObject c = new JSONObject().put("id","c1").put("name","线性代数, A;B\\C\n数学🐱")
                .put("teacher","教师甲").put("location","工学馆 A101").put("day",1)
                .put("start",1).put("end",1).put("weeks",new JSONArray("[1,3,4,6]"))
                .put("hasExam",true).put("examDate","2027-01-04").put("examTime","09:30")
                .put("examSeat","10").put("examRoom","B103");
        JSONObject data = new JSONObject().put("startDate","2026-12-21").put("weekOffset",1)
                .put("totalWeeks",6).put("calendar",options).put("reminder",15)
                .put("periods",new JSONArray().put(new JSONObject().put("start","08:00").put("end","08:45")))
                .put("courses",new JSONArray().put(c));
        CalendarPlan p = plan(data);
        check(p.entries.size()==1,"week");
        CalendarPlan.Entry e = p.entries.values().iterator().next();
        check(e.start==Instant.parse("2026-12-28T00:00:00Z").toEpochMilli(),"manual offset");
        CalendarDiff.Row old = row(e);
        List<CalendarDiff.Row> rows = Collections.singletonList(old);
        check(CalendarDiff.compute(p,rows,prefix,false,false).isEmpty(),"repeat sync");
        old.room = "before";
        List<CalendarDiff.Change> changes = CalendarDiff.compute(p,rows,prefix,false,false);
        check(changes.size()==1 && changes.get(0).before==old && changes.get(0).after==e,"update in place");
        old.room = e.room;
        old.alert = 10;
        check(CalendarDiff.compute(p,rows,prefix,false,false).size()==1,"reminder change");
        old.alert = 15;
        old.notes = e.notes;
        check(CalendarDiff.compute(p,rows,prefix,true,false).get(0).before==old,"v1.1 local exact match");
        check(CalendarDiff.compute(p,rows,prefix,false,false).get(0).before==null,"foreign calendar");
        check(CalendarDiff.compute(null,rows,prefix,true,true).isEmpty(),"do not clear legacy or user entries");
        old.notes = e.notes + prefix + e.key;
        CalendarDiff.Row other = row(e);
        other.notes = "other";
        check(CalendarDiff.compute(null,Arrays.asList(old,other),prefix,false,true).size()==1,"clear owned");
        check(CalendarDiff.compute(null,rows,"\nCT:different/",false,true).isEmpty(),"other installation");
        check(CalendarDiff.compute(null,Arrays.asList(old,row(e)),prefix,false,true).isEmpty(),"copied event");
        data.put("courses",new JSONArray());
        check(CalendarDiff.compute(plan(data),rows,prefix,false,false).get(0).after==null,"cancellation");
        old.start = p.monday-1;
        check(CalendarDiff.compute(plan(data),rows,prefix,false,false).isEmpty(),"history");
        data.put("courses",new JSONArray().put(c));
        options.put("range","fortnight").put("exams",true);
        check(plan(data).entries.size()==3,"two weeks and exam");
        options.put("range","term");
        check(plan(data).entries.size()==5,"whole term");
        data.put("vacationMode",true);
        check(plan(data).entries.size()==1,"vacation keeps exam");
        check(new CalendarPlan(data,now,zone,true).entries.size()==5,"export bypasses vacation");
        data.put("vacationMode",false);
        options.put("room",false).put("teacher",false).put("name",false);
        String privateIcs = IcsWriter.write(plan(data), now);
        check(!privateIcs.contains("工学馆") && !privateIcs.contains("教师甲") && !privateIcs.contains("B103")
                && !privateIcs.contains("座位") && !privateIcs.contains("数学"),"redaction");
        options.put("room",true).put("teacher",true).put("name",true);
        JSONObject second = new JSONObject(c.toString()).put("id","c2").put("name","考试安排".repeat(12))
                .put("examTime","").put("weeks",new JSONArray()).put("examDate","2027-01-06");
        data.getJSONArray("courses").put(second);
        String ics = IcsWriter.write(plan(data),now);
        check(ics.contains("DTSTART;VALUE=DATE:20270106\r\nDTEND;VALUE=DATE:20270107"),"all day");
        check(ics.contains("DTEND:20270104T033000Z"),"two hour exam");
        check(ics.contains("线性代数\\, A\\;B\\\\C\\n数学🐱"),"escaping");
        check(ics.split("BEGIN:VALARM",-1).length==6,"timed alarms only");
        for(String line:ics.split("\r\n")) check(line.getBytes(StandardCharsets.UTF_8).length<=75,"75 octets");
        if(args.length!=0) Files.write(Paths.get(args[0]),ics.getBytes(StandardCharsets.UTF_8));
        c.put("end",9);
        try { plan(data); throw new AssertionError("invalid period"); } catch (org.json.JSONException expected) {}
        System.out.println("PASS CalendarPlan, CalendarDiff and RFC 5545 serialization");
    }
}
