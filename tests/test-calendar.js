const fs = require("fs");
const path = require("path");
const assert = require("node:assert/strict");
const { JSDOM } = require("jsdom");
const read = f => fs.readFileSync(path.join(__dirname, "../app/assets", f), "utf8");
const dom = new JSDOM(read("index.html"), {url:"https://localhost/",runScripts:"outside-only",pretendToBeVisual:true});
const w = dom.window, $ = id => w.document.getElementById(id);
const calls = [];
let granted = false, confirm = true, fail = false, saved;
const google = "abc-def";
w.confirm = () => confirm;
w.alert = () => {};
w.matchMedia = () => ({matches:false,addEventListener(){},addListener(){}});
w.AndroidApp = {
  isSystemDark(){return false;}, setThemeDark(){}, toast(){},
  saveCourseData(json){saved = JSON.parse(json);return true;},
  configureCalendar(json){ if (fail) return false; saved = JSON.parse(json);return true; },
  hasCalendarPermission(){return granted;},
  getCalendarPermissionState(){return "first";},
  requestCalendarPermission(){calls.push("permission"); w.__onCalendarPermissionResult(granted);},
  calendarStatus(){return "{}";},
  calendarTask(id,action,payload) {
    calls.push(action);
    if (action === "list") {
      w.CalendarPanel.receive(id,JSON.stringify({targets:[{key:"mi",label:"calendar_displayname_xiaomi · 123456789",syncing:true},{key:google,google:true,syncing:true,label:"Google · <img>"}]}));
    } else if (action === "export") {
      const info=JSON.parse(payload);
      assert.equal(info.calendar.range,"term");
      assert.equal(info.calendar.exams,true);
      assert.equal(info.calendar.teacher,false);
      assert.equal(info.reminder,15);
      w.CalendarPanel.receive(id,'{"exported":true}');
    } else {
      assert.equal(payload,google);
      w.CalendarPanel.receive(id,'{"count":8,"changed":2}');
    }
  }
};
try {
  ["store","skins","semester","calendar","app"].forEach(n=>w.eval(read("js/"+n+".js")));
  $("meRowCalendar").click();
  assert.equal($("calTarget").value,"local");
  assert.equal($("calBody").querySelectorAll("label.check-row input[type=checkbox]").length,5);
  const contentHead = $("calBody").querySelector('[aria-controls="calContent"]');
  assert.equal(contentHead.getAttribute("aria-expanded"),"true");
  contentHead.click();
  assert.equal(contentHead.getAttribute("aria-expanded"),"false");
  assert.ok(!$("calContent").parentNode.classList.contains("open"));
  assert.ok($("calSettings").parentNode.classList.contains("open"));
  assert.ok($("calDirty").hidden);
  assert.ok($("calBody").contains($("calSave")) && $("calBody").contains($("calSync")));
  w.__onAndroidBack();
  $("meRowCalendar").click();
  assert.equal(contentHead.getAttribute("aria-expanded"),"false");
  contentHead.click();
  assert.equal(contentHead.getAttribute("aria-expanded"),"true");
  assert.deepEqual(calls,[]);
  w.document.querySelector('[name=calRange][value=term]').click();
  assert.equal($("calDirty").hidden,false);
  $("calExams").click();
  $("calTeacher").click();
  $("calReminder").click();
  assert.equal($("calPickTitle").textContent,"提前提醒");
  assert.equal($("calChoices").querySelectorAll("label.check-row input[type=radio]:checked").length,1);
  $("calChoices").children[3].click();
  assert.equal($("calReminder").value,"15");
  assert.ok(!$("sheet-cal-picker").classList.contains("show"));
  assert.ok($("sheet-calendar").classList.contains("show"));
  $("calExport").click();
  assert.deepEqual(calls,["export"]);
  assert.equal(saved.calendar.range,"week");
  $("calSync").click();
  assert.equal(calls.at(-1),"permission");
  assert.equal(saved.calendarAutoSync,false);
  granted=true;
  $("calTarget").click();
  $("calRefresh").click();
  assert.ok($("calChoices").textContent.includes("小米日历"));
  assert.ok($("calChoices").textContent.includes("尾号 6789"));
  assert.ok(!/calendar_displayname|123456789/.test($("calChoices").textContent));
  assert.equal($("calChoices").querySelector("img"), null);
  $("calChoices").children[1].click();
  assert.equal($("calTargetTitle").textContent, "小米日历");
  assert.ok(!$("calPrivacy").textContent.includes("尾号"));
  $("calTarget").click();
  w.__onAndroidBack();
  assert.ok(!$("sheet-cal-picker").classList.contains("show"));
  assert.ok(!$("sheet-calendar").hasAttribute("inert"));
  $("calTarget").value=google;
  $("calTarget").dispatchEvent(new w.Event("change",{bubbles:true}));
  assert.equal($("calPrivacy").querySelector("img"),null);
  confirm=false;
  $("calSync").click();
  assert.equal(calls.at(-1),"list");
  confirm=true;
  $("calSync").click();
  assert.equal(calls.at(-1),"sync");
  assert.equal(saved.calendarAutoSync,false);
  const hits = calls.length;
  $("calSync").click();
  assert.equal(calls.length,hits);
  assert.equal(saved.calendar.target,google);
  assert.equal($("calDirty").hidden,true);
  assert.equal(w.Store.load().settings.calendar.range,"term");
  assert.equal(w.Store.load().settings.calendar.teacher,false);
  $("calAuto").click();
  $("calSave").click();
  assert.equal(saved.calendarAutoSync,true);
  const updates = calls.length;
  $("calSave").click();
  assert.equal(calls.length,updates);
  assert.equal(saved.reminder,15);
  assert.ok(!w.localStorage.getItem(w.Store.LS_KEY).includes("Google ·"));
  confirm=false;
  $("calClear").click();
  assert.equal(saved.calendarAutoSync,true);
  assert.equal(calls.includes("clear"),false);
  confirm=true;
  $("calClear").click();
  assert.equal(saved.calendarAutoSync,false);
  assert.equal(calls.at(-1),"clear");
  fail=true;
  $("calAuto").click();
  $("calSave").click();
  assert.equal(calls.at(-1),"clear");
  assert.equal(w.Store.load().settings.calendarAutoSync,false);
  fail=false;
  w.__onAndroidBack();
  granted=false;
  $("meRowCalendar").click();
  assert.equal($("calTarget").value,google);
  $("calSync").click();
  assert.equal(calls.at(-1),"clear");
  assert.match($("calMessage").textContent,/不可用/);
  w.__onAndroidBack();
  granted=true;
  let pending;
  w.AndroidApp.calendarTask = (id,action) => { assert.equal(action,"list"); pending = id; };
  $("meRowCalendar").click();
  assert.match($("calTargetTitle").textContent,/正在读取/);
  assert.ok($("calPrivacy").hidden);
  w.CalendarPanel.receive(pending,JSON.stringify({targets:[{key:google,label:"我的日历"}]}));
  assert.equal($("calTargetTitle").textContent,"我的日历");
  assert.ok(!$("calPrivacy").hidden);
  w.__onAndroidBack();
  $("meRowCalendar").click();
  w.CalendarPanel.receive(pending,JSON.stringify({error:"无法读取"}));
  assert.match($("calTargetTitle").textContent,/不可用/);
  console.log("PASS 日历面板：分组、单选、延迟加载、权限、独立导出、显式同意、设置持久化、清理、写入回滚、无账户回退");
} finally { w.close(); }
