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

let failed = 0;
function check(name, ok, detail) {
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' => ' + detail : ''));
  if (!ok) failed++;
}

// 1) 自动配色只认课程名：换老师、空格、全半角括号都不能变。
const name = '高等数学B(一)';
check('auto-color same name ignores teacher', w.Store.colorForName(name, '邢媛媛') === w.Store.colorForName(name, '其他老师'));
check('auto-color name normalization', w.Store.colorForName(' 高等数学 B（一） ') === w.Store.colorForName(name));

// 2) 对全部课程名分配时，不超过色盘数量就绝不撞色，结果与输入顺序无关。
const names = ['高等数学B(一)', '心理健康教育', 'C++程序设计', '体育(一)羽毛球', '大学英语（一）B', '线性代数B', '习近平新时代中国特色社会主义思想概论', '计算机导论', '劳动教育', '职业生涯与发展规划'];
const mapA = w.Store.buildCourseColorMap(names.map((name) => ({ name })));
const mapB = w.Store.buildCourseColorMap(names.slice().reverse().map((name) => ({ name })));
check('course color map is collision-free', new Set(Object.values(mapA)).size === names.length, Object.keys(mapA).length + '/' + new Set(Object.values(mapA)).size);
check('course color map is order-independent', JSON.stringify(mapA) === JSON.stringify(mapB));

// 3) 旧状态迁移：模拟截图第 15 周：C++ 两位老师两色，心理/习概撞色、体育/C++ 吕撞色。
const old = [
  ['高等数学B(一)', '邢媛媛', '工学馆103', 1, 1, 2, '#E8A93C'],
  ['心理健康教育', '许旭', '工学馆129', 1, 3, 4, '#8E6BE8'],
  ['体育(一)羽毛球', '葛宏亮', '体育馆', 2, 1, 2, '#B98358'],
  ['C++程序设计', '宋欣', '工学馆220', 2, 3, 4, '#4CC38A'],
  ['线性代数B', '刘松树', '工学馆231', 2, 5, 6, '#F0806B'],
  ['大学英语（一）B', '任艳', '人文楼216', 2, 7, 8, '#5B8FF9'],
  ['高等数学B(一)', '邢媛媛', '工学馆103', 3, 1, 2, '#E8A93C'],
  ['习近平新时代中国特色社会主义思想概论', '李姿', '工学馆414', 3, 3, 4, '#8E6BE8'],
  ['C++程序设计', '吕艳霞', '综合楼1108', 3, 5, 6, '#B98358'],
  ['心理健康教育', '许旭', '工学馆129', 3, 9, 10, '#8E6BE8'],
  ['大学英语（一）B', '任艳', '人文楼216', 4, 3, 4, '#5B8FF9'],
  ['C++程序设计', '宋欣', '工学馆206', 4, 5, 6, '#4CC38A'],
  ['高等数学B(一)', '邢媛媛', '工学馆103', 5, 1, 2, '#E8A93C'],
  ['线性代数B', '刘松树', '工学馆231', 5, 5, 6, '#F0806B'],
  ['习近平新时代中国特色社会主义思想概论', '李姿', '工学馆414', 5, 7, 8, '#8E6BE8']
];
const state = w.Store.defaultState();
delete state.settings.migratedColorNamesV2;
state.settings.startDate = w.Store.fmtDateISO(w.Store.mondayOf(new Date()));
state.settings.totalWeeks = 20;
state.settings.theme = 'light';
state.courses = old.map((r, i) => ({
  id: 'c' + i, name: r[0], teacher: r[1], location: r[2], day: r[3], start: r[4], end: r[5],
  weeks: [1], color: r[6], colorAuto: false
}));
w.localStorage.setItem(w.Store.LS_KEY, JSON.stringify(state));
const st = w.Store.load();
const byName = {};
st.courses.forEach((c) => { (byName[c.name] = byName[c.name] || new Set()).add(c.color); });
check('one-time color migration flag saved', st.settings.migratedColorNamesV2 === true);
check('same-name courses share one color after migration', Object.values(byName).every((set) => set.size === 1));
check('all different course names get distinct colors after migration', new Set(st.courses.map((c) => c.color)).size === Object.keys(byName).length, new Set(st.courses.map((c) => c.color)).size + '/' + Object.keys(byName).length);
check('C++ keeps the majority green instead of changing teacher', st.courses.filter((c) => c.name === 'C++程序设计').every((c) => c.color === '#4CC38A'));
const afterFirst = JSON.stringify(st.courses.map((c) => c.color));
const second = w.Store.load();
check('color migration is idempotent', JSON.stringify(second.courses.map((c) => c.color)) === afterFirst);

// 4) 渲染层：浅色主题浅色块应带深色字 class，避免白字压浅底。
w.eval(fs.readFileSync(path.join(assets, 'js/skins.js'), 'utf8'));
w.eval(fs.readFileSync(path.join(assets, 'js/app.js'), 'utf8'));
check('timetable renders expected 15 blocks', w.document.querySelectorAll('.g-course').length === 15, '' + w.document.querySelectorAll('.g-course').length);
check('light course blocks use ink-text class', w.document.querySelectorAll('.g-course.g-course-ink').length === 15);

console.log(failed ? 'FAILED ' + failed : 'ALL COLOR TESTS PASSED');
process.exit(failed ? 1 : 0);
