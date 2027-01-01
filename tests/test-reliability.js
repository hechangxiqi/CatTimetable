const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const assets = path.join(__dirname, '..', 'app', 'assets');
const html = fs.readFileSync(path.join(assets, 'index.html'), 'utf8')
  .replace(/<script src="data\/universities.js"><\/script>/, '')
  .replace(/<script src="js\/store.js"><\/script>/, '')
  .replace(/<script src="js\/skins.js"><\/script>/, '')
  .replace(/<script src="js\/app.js"><\/script>/, '');
const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true });
const w = dom.window;
w.AndroidApp = {
  toast() {}, setThemeDark() {}, hasCalendarPermission() { return false; },
  requestCalendarPermission() {}, getCalendarPermissionState() { return 'first'; },
  saveCourseData() {}, catchUpCalendar() {}, setAutoSync() { return 'disabled'; },
  isSystemDark() { return false; }
};
w.matchMedia = w.matchMedia || (() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
w.requestAnimationFrame = (cb) => setTimeout(cb, 0);
w.eval(fs.readFileSync(path.join(assets, 'js/store.js'), 'utf8'));
w.eval(fs.readFileSync(path.join(assets, 'js/skins.js'), 'utf8'));
const state = w.Store.defaultState();
state.courses = [];
state.settings.totalWeeks = 20;
w.localStorage.setItem(w.Store.LS_KEY, JSON.stringify(state));
w.eval(fs.readFileSync(path.join(assets, 'js/semester.js'), 'utf8'));
w.eval(fs.readFileSync(path.join(assets, 'js/app.js'), 'utf8'));

const assert = require("node:assert/strict");
const store = w.Store;
const get = () => JSON.parse(w.localStorage.getItem(store.LS_KEY));
const course = {name:"高数", teacher:"王", location:"A", day:1, start:1, end:2, weeks:[1,18,23]};
const byId = id => w.document.getElementById(id);
let warnings = [];
w.alert = x => warnings.push(x);
w.confirm = () => true;
w.prompt = () => "春季学期";
try {
  for (let offset = -2; offset <= 2; offset++) {
    const data = {settings:{startDate:"2026-12-21",totalWeeks:20,weekOffset:offset}};
    const week = store.currentWeek(data,new w.Date(2027,0,4));
    assert.equal(week,3+offset);
    assert.equal(store.fmtDateISO(store.weekStart(data,week)),"2027-01-04");
  }
  for (let first=1; first<=20; first++) {
    for (let size=1; size<=20; size++) {
      const end = first + size - 1;
      assert.deepEqual(Array.from(w.__parseWeeksForTest(first+"-"+end+"周",40)),Array.from({length:size},(_,i)=>first+i));
    }
  }
  for (let n=1; n<=20; n++) {
    for (let day=1; day<=5; day++) {
      const rows = [["课程名称","星期","节次","周次","教师","教室"],["数学"+n, "星期"+"一二三四五"[day-1],"1-2","1-"+n+"周","教师甲","A101"]];
      const parsed = w.__parseTableForTest(rows,20);
      assert.equal(parsed.length,1);
      assert.equal(parsed[0].day,day);
      assert.equal(parsed[0].weeks.length,n);
    }
  }
  console.log("PASS 400 组周次范围 + 100 组课程表解析");
  assert.equal(w.__fiConfirmForTest([course],true).added,1);
  assert.equal(get().settings.totalWeeks,23);
  assert.deepEqual(get().courses[0].weeks,[1,18,23]);
  const good = get();
  for (const bad of [{day:8},{name:""},{weeks:[]},{weeks:[-1,41]},{start:0},{end:55}]) {
    w.__fiConfirmForTest([{...course,...bad}],true);
    assert.deepEqual(get(),good);
  }
  w.__fiConfirmForTest([course,{...course,name:""}],true);
  assert.deepEqual(get(),good);
  w.__fiConfirmForTest([{...course,location:"B",weeks:[2]}],false);
  assert.equal(get().courses.length,2);
  assert.equal(w.TimetableTools.stats(get().courses).conflicts.length,0);
  assert.equal(w.TimetableTools.stats([course,{...course,name:"英语"}]).conflicts.length,3);
  byId("meTools").click();
  const action = text => Array.from(byId("toolsBody").querySelectorAll("button")).find(b=>b.textContent.includes(text)).click();
  action("新建空白");
  assert.equal(get().courses.length,0);
  action("切换");
  assert.equal(get().courses.length,2);
  action("减少动效");
  assert.equal(get().settings.reduceMotion,true);
  byId("toolsBody").querySelector("select").value = "15";
  byId("toolsBody").querySelector("select").dispatchEvent(new w.Event("change"));
  assert.equal(get().settings.reminder,15);
  w.__onAndroidBack();
  for(let n=0;n<12;n++) {
    for(const tab of ["today","me","timetable"]) {
      w.document.querySelector('[data-tab="'+tab+'"]').click();
      assert.equal(w.document.querySelector(".tab-item.active").dataset.tab,tab);
      assert.equal(w.document.querySelectorAll(".page.active").length,1);
      assert.ok(byId("page-"+tab).classList.contains("active"));
      assert.equal(w.document.querySelectorAll(".page-leaving").length,0);
      assert.equal(w.document.querySelectorAll(".page-entering").length,0);
      assert.equal(get().courses.length,2);
    }
  }
  console.log("PASS 36 次三页切换，216 项状态断言");
  byId("meRowBackup").click();
  assert.ok(byId("backupBody").querySelector(".snapshot"));
  const saved = get();
  let test = get();
  const proto = w.Storage.prototype;
  const original = proto.setItem;
  proto.setItem = function(k,v){ if(k===store.LS_KEY) throw Error("quota"); original.call(this,k,v); };
  test.courses = [];
  assert.equal(store.save(test),false);
  assert.deepEqual(get(),saved);
  assert.equal(test.courses.length,2);
  proto.setItem = original;
  for(let i=0;i<8;i++){ test.settings.semesterName="学期"+i; assert.ok(store.save(test)); }
  assert.equal(store.historyList().length,5);
  w.localStorage.setItem(store.LS_KEY,"broken");
  assert.equal(store.load().courses.length,2);
  console.log("PASS 日期、覆盖保护、周次、分教室、冲突、学期切换、保存失败和历史恢复");
} finally { w.close(); }
