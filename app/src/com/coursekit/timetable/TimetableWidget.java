package com.coursekit.timetable;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.Calendar;
import java.util.ArrayList;
import java.util.Collections;

public class TimetableWidget extends AppWidgetProvider {
    @Override public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) { refresh(ctx); }

    static void refresh(Context ctx) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        if (mgr == null) return;
        ComponentName provider = new ComponentName(ctx, TimetableWidget.class);
        if (mgr.getAppWidgetIds(provider).length == 0) return;
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.timetable_widget);
        Calendar now = Calendar.getInstance();
        int day = (now.get(Calendar.DAY_OF_WEEK) + 5) % 7 + 1;
        JSONObject data = CourseData.read(ctx);
        int[] base = SyncEngine.parseDate(data.optString("startDate"));
        int total = data.optInt("totalWeeks", 20);
        int week = base == null ? 0 : SyncEngine.currentWeek(base,total,data.optInt("weekOffset",0));
        String title = "周" + "一二三四五六日".charAt(day-1) + "   ·   ";
        boolean active = week >= 1 && week <= total && !data.optBoolean("vacationMode");
        v.setTextViewText(R.id.widget_title, title + (active ? "第 " + week + " 周" : "小猫课程表"));
        JSONArray courses = data.optJSONArray("courses"), periods = data.optJSONArray("periods");
        ArrayList<String> lines = new ArrayList<>();
        String today = android.text.format.DateFormat.format("yyyy-MM-dd", now).toString();
        String exam = "", nextExam = "";
        int nearest = Integer.MAX_VALUE;
        for (int i=0; courses != null && i<courses.length(); i++) {
            JSONObject c = courses.optJSONObject(i);
            if (c == null) continue;
            if (c.optBoolean("hasExam") && today.equals(c.optString("examDate")))
                exam += "考试 " + c.optString("examTime") + " " + c.optString("name") + " " + c.optString("examRoom") + "\n";
            if (c.optBoolean("hasExam") && c.optString("examDate").compareTo(today) > 0) {
                int[] date = SyncEngine.parseDate(c.optString("examDate"));
                if (date != null) {
                    Calendar test = (Calendar) now.clone();
                    test.set(date[0],date[1]-1,date[2]);
                    int days = (int) Math.round((test.getTimeInMillis()-now.getTimeInMillis())/86400000.0);
                    if (days < nearest) {
                        nearest = days;
                        nextExam = c.optString("name") + "考试还有 " + days + " 天";
                    }
                }
            }
            if (!active || c.optInt("day") != day || !SyncEngine.containsWeek(c.optJSONArray("weeks"),week)) continue;
            JSONObject p = periods == null ? null : periods.optJSONObject(c.optInt("start")-1);
            if (p != null) lines.add(p.optString("start") + "   " + c.optString("name") + "  " + c.optString("location"));
        }
        Collections.sort(lines);
        String body = lines.isEmpty() ? (base == null ? "点击打开课表" : "今天没有课程") : android.text.TextUtils.join("\n",lines);
        v.setTextViewText(R.id.widget_courses, exam + body + (nextExam.isEmpty() ? "" : "\n" + nextExam));
        v.setOnClickPendingIntent(R.id.widget_card,PendingIntent.getActivity(ctx,0,new Intent(ctx,MainActivity.class),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        mgr.updateAppWidget(provider,v);
    }
}
