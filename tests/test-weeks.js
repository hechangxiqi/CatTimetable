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
w.eval(fs.readFileSync(path.join(assets, 'js/app.js'), 'utf8'));

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const odd = (n) => range(1, n).filter((x) => x % 2 === 1);
const even = (n) => range(1, n).filter((x) => x % 2 === 0);
const cases = [
  ['第1-16周', range(1, 16)],
  ['1~16周', range(1, 16)],
  ['1—16周', range(1, 16)],
  ['1-16周(单)', odd(16)],
  ['1-16周(双)', even(16)],
  ['1-16单周', odd(16)],
  ['单周1-16', odd(16)],
  ['1-8,10-16周', range(1, 8).concat(range(10, 16))],
  ['1,3,5,7,9', [1, 3, 5, 7, 9]],
  ['1-16周(除8周)', range(1, 16).filter((x) => x !== 8)],
  ['1-16周(不含8周)', range(1, 16).filter((x) => x !== 8)],
  ['第一至十六周', range(1, 16)],
  ['9-11单,12-16', [9, 11].concat(range(12, 16))],
  ['单周', odd(20)],
  ['双周', even(20)]
];
let pass = 0;
for (const [expr, expected] of cases) {
  const actual = w.__parseWeeksForTest(expr, 20);
  const ok = actual.join(',') === expected.join(',');
  if (ok) pass++;
  console.log((ok ? 'PASS ' : 'FAIL ') + expr + ' -> ' + actual.join(',') + (ok ? '' : ' expected ' + expected.join(',')));
}
console.log('SCORE ' + pass + '/' + cases.length);
process.exit(pass === cases.length ? 0 : 1);
