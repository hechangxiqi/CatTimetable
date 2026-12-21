const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const assets = path.join(__dirname, '..', 'app', 'assets');
const corpus = path.join(__dirname, 'corpus');
const html = fs.readFileSync(path.join(assets, 'index.html'), 'utf8');
const storeJs = fs.readFileSync(path.join(assets, 'js/store.js'), 'utf8');
const skinsJs = fs.readFileSync(path.join(assets, 'js/skins.js'), 'utf8');
const appJs = fs.readFileSync(path.join(assets, 'js/app.js'), 'utf8');

const cleaned = html
  .replace(/<script src="data\/universities.js"><\/script>/, '')
  .replace(/<script src="js\/store.js"><\/script>/, '')
  .replace(/<script src="js\/skins.js"><\/script>/, '')
  .replace(/<script src="js\/app.js"><\/script>/, '');
const dom = new JSDOM(cleaned, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true });
const win = dom.window;
win.AndroidApp = {
  getVersion: () => '0.14.4', toast: () => {}, setThemeDark: () => {},
  hasCalendarPermission: () => false, requestCalendarPermission: () => {},
  getCalendarPermissionState: () => 'first', saveCourseData: () => {},
  catchUpCalendar: () => {}, setAutoSync: () => 'disabled', isSystemDark: () => false,
  startImport: () => {}, startMockImport: () => {}, shareCourseFile: () => {},
  shareTimetableImage: () => {}, parseXlsxBase64: () => '{"rows":[]}'
};
win.matchMedia = win.matchMedia || (() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
win.requestAnimationFrame = (cb) => setTimeout(cb, 0);
win.eval(storeJs);
win.eval(skinsJs);
const state = win.Store.defaultState();
state.courses = [];
state.settings.skin = 'grad';
state.settings.theme = 'light';
state.settings.totalWeeks = 20;
win.localStorage.setItem(win.Store.LS_KEY, JSON.stringify(state));
win.eval(appJs);

function decodeText(buf) {
  const utf8 = buf.toString('utf8');
  if (utf8.indexOf('\uFFFD') >= 0) {
    try { return new TextDecoder('gbk').decode(buf); } catch (e) { }
  }
  return utf8;
}

function norm(list) {
  const map = new Map();
  for (const c of list || []) {
    const k = [(c.name || '').trim(), c.day, c.start, c.end, (c.teacher || '').trim(), (c.location || '').trim()].join('|');
    const set = map.get(k) || new Set();
    (c.weeks || []).forEach((w) => set.add(w));
    map.set(k, set);
  }
  return map;
}

function compare(expected, actual) {
  const E = norm(expected), A = norm(actual);
  const miss = [], extra = [], wk = [];
  for (const [k, v] of E) {
    if (!A.has(k)) { miss.push(k); continue; }
    const a = [...A.get(k)].sort((x, y) => x - y), e = [...v].sort((x, y) => x - y);
    if (a.join(',') !== e.join(',')) { wk.push(k + ' exp=' + e.join(',') + ' got=' + a.join(',')); }
  }
  for (const k of A.keys()) { if (!E.has(k)) { extra.push(k); } }
  return { miss, extra, wk };
}

const bases = fs.readdirSync(corpus).filter((f) => f.endsWith('.json') && !f.endsWith('.rows.json')).sort();
let pass = 0;
const lines = [];
for (const jf of bases) {
  const base = jf.replace(/\.json$/, '');
  const expected = JSON.parse(fs.readFileSync(path.join(corpus, jf), 'utf8'));
  const htmlPath = path.join(corpus, base + '.html');
  const csvPath = path.join(corpus, base + '.csv');
  const rowsPath = path.join(corpus, base + '.rows.json');
  let actual = [];
  let err = '';
  try {
    if (fs.existsSync(htmlPath)) {
      actual = win.__parseHtmlForTest(decodeText(fs.readFileSync(htmlPath))) || [];
    } else if (fs.existsSync(csvPath)) {
      const rows = win.__parseCsvForTest(decodeText(fs.readFileSync(csvPath)));
      actual = win.__parseTableForTest(rows, 20) || [];
    } else if (fs.existsSync(rowsPath)) {
      const rows = JSON.parse(fs.readFileSync(rowsPath, 'utf8'));
      actual = win.__parseTableForTest(rows, 20) || [];
    }
  } catch (e) { err = e.message; }
  const d = compare(expected, actual);
  const ok = !err && d.miss.length === 0 && d.extra.length === 0 && d.wk.length === 0;
  if (ok) { pass++; }
  lines.push((ok ? 'PASS ' : 'FAIL ') + base + (err ? ' ERROR ' + err : '') +
    (d.miss.length ? ' | miss=' + d.miss.join(' ; ') : '') +
    (d.extra.length ? ' | extra=' + d.extra.join(' ; ') : '') +
    (d.wk.length ? ' | weeks=' + d.wk.join(' ; ') : ''));
}
console.log(lines.join('\n'));
console.log('SCORE ' + pass + '/' + bases.length);
process.exit(pass === bases.length ? 0 : 1);
