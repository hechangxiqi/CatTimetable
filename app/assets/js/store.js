(function (global) {
  "use strict";

  var LS_KEY = "ct.state.v1";

  var PALETTE = [
    "#5B8FF9", "#4CC38A", "#6A76E8", "#E8A93C", "#8E6BE8", "#3FB6C8",
    "#B86BD8", "#F0806B", "#2FA3A0", "#E86BA3", "#7BAE37", "#B98358"
  ];

  var WEEK_CHARS = ["日", "一", "二", "三", "四", "五", "六"];

  function uid() {
    return "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function defaultPeriods() {
    var raw = [
      ["08:00", "08:45"], ["08:50", "09:35"], ["10:05", "10:50"], ["10:55", "11:40"],
      ["14:00", "14:45"], ["14:50", "15:35"], ["16:05", "16:50"], ["16:55", "17:40"],
      ["18:40", "19:25"], ["19:30", "20:15"], ["20:25", "21:10"], ["21:15", "22:00"]
    ];
    return raw.map(function (p) { return { start: p[0], end: p[1] }; });
  }

  function rangeWeeks(a, b) {
    var list = [];
    for (var i = a; i <= b; i++) { list.push(i); }
    return list;
  }

  function pad2(n) { return n < 10 ? "0" + n : "" + n; }

  function fmtDateISO(d) {
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }

  function parseDate(str) {
    if (!str) { return null; }
    var m = String(str).match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (!m) { return null; }
    return new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10));
  }

  function mondayOf(d) {
    var x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    var wd = x.getDay();
    var diff = (wd === 0) ? -6 : 1 - wd;
    x.setDate(x.getDate() + diff);
    return x;
  }

  function academicSemesterName(d) {
    var y = d.getFullYear();
    var m = d.getMonth() + 1;
    if (m >= 8) { return y + "-" + (y + 1) + " 秋季学期"; }
    if (m === 1) { return (y - 1) + "-" + y + " 秋季学期"; }
    return (y - 1) + "-" + y + " 春季学期";
  }

  function fmtMD(d) {
    return (d.getMonth() + 1) + "." + d.getDate();
  }

  function demoCourses() {
    var weeks16 = rangeWeeks(1, 16);
    return [
      { id: uid(), name: "高等数学", teacher: "王强", location: "工学馆201", color: "#5B8FF9", day: 1, start: 1, end: 2, weeks: weeks16.slice() },
      { id: uid(), name: "大学英语", teacher: "李敏", location: "南教305", color: "#4CC38A", day: 3, start: 3, end: 4, weeks: weeks16.slice() },
      { id: uid(), name: "数据结构", teacher: "张伟", location: "计算中心402", color: "#6A76E8", day: 2, start: 5, end: 6, weeks: weeks16.slice() },
      { id: uid(), name: "大学物理", teacher: "赵芳", location: "工学馆108", color: "#E8A93C", day: 4, start: 7, end: 8, weeks: weeks16.slice() },
      { id: uid(), name: "体育", teacher: "刘洋", location: "体育场", color: "#3FB6C8", day: 5, start: 9, end: 10, weeks: weeks16.slice() }
    ];
  }

  function validDateISO(v) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || ""));
    if (!m) { return false; }
    var d = new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10));
    return d.getFullYear() === parseInt(m[1], 10) &&
      d.getMonth() === parseInt(m[2], 10) - 1 &&
      d.getDate() === parseInt(m[3], 10);
  }

  function defaultState() {
    var now = new Date();
    var monday = mondayOf(now);
    return {
      settings: {
        semesterName: academicSemesterName(now),
        startDate: fmtDateISO(monday),
        totalWeeks: 20,
        weekOffset: 0,
        showWeekend: true,
        theme: "auto",
        themeAnim: "ink",
        darkStart: "19:00",
        darkEnd: "07:00",
        skin: "grad",
        accent: "#4F7CF7",
        bgTheme: "default",
        bgPattern: "none",
        bgDeco: "none",
        patternOpacity: 100,
        courseOpacity: 0.8,
        courseTextColor: "auto",
        migratedOpacity80: true,
        migratedPatternNone: true,
        migratedColorNamesV2: true,
        bgImage: "",
        bgImageOpacity: 34,
        bgImageBlur: 0,
        bgTintR: 100,
        bgTintG: 100,
        bgTintB: 100,
        bgSat: 100,
        bgBright: 100,
        bgPosX: 0,
        bgPosY: 0,
        bgScale: 100,
        showLocation: true,
        showTeacher: true,
        blockRadius: "m",
        rowDensity: "normal",
        fitMode: "fit",
        lineHeightScale: "normal",
        showGridLines: false,
        showEndTime: true,
        showEmptyHint: true,
        todayStyle: "bg",
        animations: true,
        periodTint: false,
        fontWeight: "medium",
        focusMode: false,
        vacationMode: false,
        examMode: false,
        calendarAutoSync: false,
        calendar: calendarOptions(),
        nickname: "",
        periods: defaultPeriods()
      },
      courses: demoCourses()
    };
  }

  function load() {
    try {
      var raw = localStorage.getItem(LS_KEY);
      if (!raw) {
        if (historyList().length) { throw Error("Missing state"); }
        var st = defaultState();
        save(st);
        return st;
      }
      var data = JSON.parse(raw);
      if (!data || !data.settings || !Array.isArray(data.courses)) { throw Error("Invalid state"); }
      var st = normalize(data);
      if (!st.settings.migratedOpacity80) {
        var rawOpacity = data && data.settings ? data.settings.courseOpacity : undefined;
        var hasOpacity = rawOpacity != null && !isNaN(parseFloat(rawOpacity));
        if (!hasOpacity || Math.abs(parseFloat(rawOpacity) - 0.7) < 0.000001) {
          st.settings.courseOpacity = 0.8;
        }
        st.settings.migratedOpacity80 = true;
        save(st);
      }
      if (!st.settings.migratedPatternNone) {
        st.settings.bgPattern = "none";
        st.settings.migratedPatternNone = true;
        save(st);
      }
      if (!st.settings.migratedColorNamesV2) {
        repairCourseColors(st.courses);
        st.settings.migratedColorNamesV2 = true;
        save(st);
      }
      return st;
    } catch (e) {
      var old = historyList()[0];
      warn("主数据读取失败，" + (old ? "已加载最近备份" : "已暂停写入，请先恢复备份"));
      if (old) { return normalize(old); }
      blocked = true;
      var empty = defaultState();
      empty.courses = [];
      return empty;
    }
  }

  function normalize(data) {
    var def = defaultState();
    data = data || {};
    var settings = data.settings || {};
    var out = {
      settings: {
        semesterName: settings.semesterName || def.settings.semesterName,
        startDate: settings.startDate || def.settings.startDate,
        totalWeeks: clampInt(settings.totalWeeks, 1, 40, 20),
        reminder: clampInt(settings.reminder, 0, 120, 0),
        reduceMotion: settings.reduceMotion === true,
        weekOffset: clampInt(settings.weekOffset, -40, 40, 0),
        showWeekend: settings.showWeekend !== false,
        theme: ["auto", "light", "dark", "timed"].indexOf(settings.theme) >= 0 ? settings.theme : "auto",
        themeAnim: ["ink", "erode", "circle", "fade", "random", "off"].indexOf(settings.themeAnim) >= 0 ? settings.themeAnim : "ink",
        darkStart: /^([01]\d|2[0-3]):[0-5]\d$/.test(settings.darkStart || "") ? settings.darkStart : "19:00",
        darkEnd: /^([01]\d|2[0-3]):[0-5]\d$/.test(settings.darkEnd || "") ? settings.darkEnd : "07:00",
        skin: inferSkin(settings),
        accent: /^#[0-9A-Fa-f]{6}$/.test(settings.accent || "") ? settings.accent : "#4F7CF7",
        bgTheme: ["default", "sky", "sunset", "mint", "lavender", "pink", "cherry", "deepgreen", "navy", "ocean", "neon"].indexOf(settings.bgTheme) >= 0 ? settings.bgTheme : "default",
        bgPattern: ["none", "dots", "grid", "diagonal", "rings", "cross", "mini"].indexOf(settings.bgPattern) >= 0 ? settings.bgPattern : "none",
        bgDeco: ["none", "hearts", "snow", "petals", "stars", "bubbles", "pixels"].indexOf(settings.bgDeco) >= 0 ? settings.bgDeco : "none",
        patternOpacity: clampInt(settings.patternOpacity, 0, 100, 100),
        courseOpacity: clampFloat(settings.courseOpacity, 0.6, 1, 0.8),
        courseTextColor: /^#[0-9A-Fa-f]{6}$/.test(String(settings.courseTextColor || ""))
          ? String(settings.courseTextColor).toUpperCase() : "auto",
        migratedOpacity80: settings.migratedOpacity80 === true,
        migratedPatternNone: settings.migratedPatternNone === true,
        migratedColorNamesV2: settings.migratedColorNamesV2 === true,
        bgImage: typeof settings.bgImage === "string" && settings.bgImage.indexOf("data:image/") === 0 ? settings.bgImage : "",
        bgImageOpacity: clampInt(settings.bgImageOpacity, 0, 100, 34),
        bgImageBlur: clampInt(settings.bgImageBlur, 0, 20, 0),
        bgTintR: clampInt(settings.bgTintR, 50, 150, 100),
        bgTintG: clampInt(settings.bgTintG, 50, 150, 100),
        bgTintB: clampInt(settings.bgTintB, 50, 150, 100),
        bgSat: clampInt(settings.bgSat, 0, 200, 100),
        bgBright: clampInt(settings.bgBright, 50, 150, 100),
        bgPosX: clampInt(settings.bgPosX, -50, 50, 0),
        bgPosY: clampInt(settings.bgPosY, -50, 50, 0),
        bgScale: clampInt(settings.bgScale, 20, 400, 100),
        showLocation: settings.showLocation !== false,
        showTeacher: settings.showTeacher !== false,
        blockRadius: ["s", "m", "l"].indexOf(settings.blockRadius) >= 0 ? settings.blockRadius : "m",
        rowDensity: ["compact", "normal", "cozy"].indexOf(settings.rowDensity) >= 0 ? settings.rowDensity : "normal",
        fitMode: settings.fitMode === "free" ? "free" : "fit",
        lineHeightScale: ["compact", "normal", "loose"].indexOf(settings.lineHeightScale) >= 0 ? settings.lineHeightScale : "normal",
        showGridLines: settings.showGridLines === true,
        showEndTime: settings.showEndTime !== false,
        showEmptyHint: settings.showEmptyHint !== false,
        todayStyle: ["none", "bg", "border", "bold"].indexOf(settings.todayStyle) >= 0 ? settings.todayStyle : "bg",
        animations: settings.animations !== false,
        periodTint: settings.periodTint === true,
        fontWeight: ["normal", "medium", "bold"].indexOf(settings.fontWeight) >= 0 ? settings.fontWeight : "medium",
        focusMode: settings.focusMode === true,
        vacationMode: settings.vacationMode === true,
        examMode: settings.examMode === true,
        calendarAutoSync: settings.calendarAutoSync === true,
        calendar: calendarOptions(settings.calendar),
        nickname: String(settings.nickname || "").slice(0, 12),
        periods: normalizePeriods(settings.periods)
      },
      courses: []
    };
    var courses = Array.isArray(data.courses) ? data.courses : [];
    out.courses = courses.map(function (c) {
      return {
        id: c.id || uid(),
        name: String(c.name || "").trim(),
        teacher: String(c.teacher || ""),
        location: String(c.location || ""),
        color: c.color || PALETTE[0],
        colorAuto: c.colorAuto === true,
        hasExam: c.hasExam === true,
        examDate: validDateISO(c.examDate) ? String(c.examDate) : "",
        examTime: /^([01]\d|2[0-3]):[0-5]\d$/.test(String(c.examTime || "")) ? String(c.examTime) : "",
        examRoom: String(c.examRoom || "").slice(0, 40),
        examSeat: String(c.examSeat || "").slice(0, 20),
        day: clampInt(c.day, 1, 7, 1),
        start: clampInt(c.start, 1, 40, 1),
        end: clampInt(c.end, 1, 40, 1),
        weeks: Array.isArray(c.weeks) ? c.weeks.filter(function (w) { return typeof w === "number" && w > 0; }) : []
      };
    }).filter(function (c) { return c.name; });
    return out;
  }

  var SKIN_IDS = ["grad", "pixel", "clean"];

  function inferSkin(settings) {
    return SKIN_IDS.indexOf(settings.skin) >= 0 ? settings.skin : "grad";
  }

  function clampInt(v, min, max, dft) {
    var n = parseInt(v, 10);
    if (isNaN(n)) { return dft; }
    return Math.min(max, Math.max(min, n));
  }

  function clampFloat(v, min, max, dft) {
    var n = parseFloat(v);
    if (isNaN(n)) { return dft; }
    return Math.min(max, Math.max(min, n));
  }

  function normalizePeriods(periods) {
    if (!Array.isArray(periods) || !periods.length) { return defaultPeriods(); }
    return periods.map(function (p) {
      return {
        start: /^\d{1,2}:\d{2}$/.test(p && p.start) ? p.start : "08:00",
        end: /^\d{1,2}:\d{2}$/.test(p && p.end) ? p.end : "08:50"
      };
    });
  }

  var blocked = false;
  var historyKey = LS_KEY + ".history";
  function warn(text) {
    setTimeout(function () { window.alert(text); }, 0);
  }
  function historyList() {
    try {
      var list = JSON.parse(localStorage.getItem(historyKey) || "[]");
      return list.filter(function (x) { return x && x.settings && Array.isArray(x.courses); });
    } catch (e) { return []; }
  }
  function snapshot(state) {
    var cfg = state.settings;
    return { settings: { startDate: cfg.startDate, totalWeeks: cfg.totalWeeks,
      weekOffset: cfg.weekOffset || 0, semesterName: cfg.semesterName, periods: cfg.periods },
      courses: state.courses };
  }
  function calendarOptions(raw) {
    var o = raw || {};
    return {
      target: typeof o.target === "string" && o.target ? o.target : "local",
      range: ["week", "fortnight", "term"].indexOf(o.range) >= 0 ? o.range : "week",
      name: o.name !== false, room: o.room !== false, teacher: o.teacher !== false, exams: o.exams === true
    };
  }
  function calendarData(state) {
    var cfg = state.settings;
    return {
      startDate: cfg.startDate, totalWeeks: cfg.totalWeeks, weekOffset: cfg.weekOffset || 0,
      periods: cfg.periods, reminder: cfg.reminder || 0, vacationMode: !!cfg.vacationMode,
      calendarAutoSync: cfg.calendarAutoSync === true, calendar: calendarOptions(cfg.calendar),
      courses: state.courses
    };
  }
  function save(state, recovery, configuring) {
    var previous, oldHistory;
    try {
      if (blocked && !recovery) { throw Error("Storage locked"); }
      var raw = localStorage.getItem(LS_KEY);
      try { previous = JSON.parse(raw); } catch (ignored) {}
      if (previous && previous.settings && Array.isArray(previous.courses)) {
        var item = snapshot(previous);
        if (JSON.stringify(item) !== JSON.stringify(snapshot(state))) {
          item.time = Date.now();
          oldHistory = localStorage.getItem(historyKey);
          localStorage.setItem(historyKey, JSON.stringify([item].concat(historyList().slice(0, 4))));
        }
      }
      localStorage.setItem(LS_KEY, JSON.stringify(state));
      blocked = false;
    } catch (e) {
      if (oldHistory !== undefined) {
        try {
          if (oldHistory === null) { localStorage.removeItem(historyKey); }
          else { localStorage.setItem(historyKey, oldHistory); }
        } catch (ignored) {}
      }
      if (previous && previous.settings && Array.isArray(previous.courses)) {
        state.settings = previous.settings;
        state.courses = previous.courses;
      }
      warn("保存失败，请检查存储空间。请先导出备份，再重试。");
      return false;
    }
    try {
      if (window.AndroidApp && window.AndroidApp.saveCourseData) {
        var json = JSON.stringify(calendarData(state));
        var written = configuring ? AndroidApp.configureCalendar(json) : AndroidApp.saveCourseData(json);
        if (written === false) { throw Error("native save"); }
      }
    } catch (e) {
      if (configuring && previous) {
        state.settings = previous.settings;
        try { localStorage.setItem(LS_KEY, raw); } catch (ignored) {}
        warn("未能保存日历设置，请检查存储空间后重试。");
        return false;
      }
      warn("课表已保存，系统日历或桌面组件更新失败。");
    }
    return true;
  }

  function derivedWeek(state, nowDate) {
    var start = parseDate(state.settings.startDate);
    if (!start) { return 1; }
    var now = nowDate || new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var diffDays = Math.round((today.getTime() - start.getTime()) / 86400000);
    return Math.floor(diffDays / 7) + 1;
  }

  function currentWeek(state, nowDate) {
    var wk = derivedWeek(state, nowDate);
    var off = parseInt(state.settings.weekOffset, 10);
    if (!isFinite(off)) { off = 0; }
    wk += off;
    if (wk < 1) { wk = 1; }
    if (wk > state.settings.totalWeeks) { wk = state.settings.totalWeeks; }
    return wk;
  }

  function weekStart(state, week) {
    var start = parseDate(state.settings.startDate) || mondayOf(new Date());
    var d = new Date(start.getTime());
    d.setDate(d.getDate() + (week - 1 - (Number(state.settings.weekOffset) || 0)) * 7);
    return d;
  }

  function addDays(d, n) {
    var x = new Date(d.getTime());
    x.setDate(x.getDate() + n);
    return x;
  }

  function hashString(str) {
    var h = 0;
    for (var i = 0; i < str.length; i++) {
      h = ((h << 5) - h + str.charCodeAt(i)) | 0;
    }
    return Math.abs(h);
  }

  function colorNameKey(name) {
    var s = String(name || "").trim();
    s = s.replace(/[０-９Ａ-Ｚａ-ｚ]/g, function (ch) {
      return String.fromCharCode(ch.charCodeAt(0) - 65248);
    });
    s = s.replace(/（/g, "(").replace(/）/g, ")");
    return s.replace(/\s+/g, "");
  }

  // 一门课一个颜色：按课程名哈希取起点，再找第一个没被占用的色盘位。
  // 对课程名排序后分配，避免“不同课撞色”；同名不同老师也不再拆成两种颜色。
  function buildCourseColorMap(courses) {
    var names = [];
    var seen = {};
    (courses || []).forEach(function (c) {
      var key = colorNameKey(c && c.name);
      if (key && !seen[key]) { seen[key] = true; names.push(key); }
    });
    names.sort();
    var used = {};
    var map = {};
    names.forEach(function (key) {
      var start = hashString(key) % PALETTE.length;
      var chosen = start;
      for (var step = 0; step < PALETTE.length; step++) {
        var idx = (start + step) % PALETTE.length;
        if (!used[idx]) { chosen = idx; break; }
      }
      used[chosen] = true;
      map[key] = PALETTE[chosen];
    });
    return map;
  }

  function colorForName(name) {
    var key = colorNameKey(name);
    return buildCourseColorMap([{ name: name }])[key] || PALETTE[0];
  }

  // v1.0.2 一次性修复旧状态中“同名课多种颜色 + 不同课撞色”的配色。
  // 同名课取出现最多的颜色（并列取先出现的），不同课若撞色则改到下一个空闲色盘位。
  function repairCourseColors(courses) {
    var groups = {};
    var order = [];
    (courses || []).forEach(function (c) {
      if (!c) { return; }
      var key = colorNameKey(c.name);
      if (!key) { return; }
      if (!groups[key]) {
        groups[key] = { colors: [], count: {}, items: [] };
        order.push(key);
      }
      var g = groups[key];
      var color = String(c.color || PALETTE[0]).trim() || PALETTE[0];
      var lc = color.toLowerCase();
      if (!g.count[lc]) { g.colors.push(color); g.count[lc] = 0; }
      g.count[lc]++;
      g.items.push(c);
    });
    var used = {};
    var changed = 0;
    order.forEach(function (key) {
      var g = groups[key];
      var best = g.colors[0] || PALETTE[0];
      var bestCount = -1;
      g.colors.forEach(function (color) {
        var n = g.count[color.toLowerCase()] || 0;
        if (n > bestCount) { best = color; bestCount = n; }
      });
      var candidate = best;
      if (used[candidate.toLowerCase()]) {
        for (var step = 0; step < PALETTE.length; step++) {
          var pc = PALETTE[(hashString(key) + step) % PALETTE.length];
          if (!used[pc.toLowerCase()]) { candidate = pc; break; }
        }
      }
      used[candidate.toLowerCase()] = true;
      g.items.forEach(function (c) {
        if (c.color !== candidate) { c.color = candidate; changed++; }
      });
    });
    return changed;
  }

  function courseKey(c) {
    return [c.name, c.teacher, c.location, c.day, c.start, c.end, (c.weeks || []).join(",")].join("|");
  }

  global.Store = {
    LS_KEY: LS_KEY,
    PALETTE: PALETTE,
    WEEK_CHARS: WEEK_CHARS,
    uid: uid,
    defaultPeriods: defaultPeriods,
    rangeWeeks: rangeWeeks,
    fmtDateISO: fmtDateISO,
    parseDate: parseDate,
    mondayOf: mondayOf,
    fmtMD: fmtMD,
    academicSemesterName: academicSemesterName,
    defaultState: defaultState,
    load: load,
    save: save,
    calendarData: calendarData,
    historyList: historyList,
    snapshot: snapshot,
    currentWeek: currentWeek,
    derivedWeek: derivedWeek,
    weekStart: weekStart,
    addDays: addDays,
    colorForName: colorForName,
    colorNameKey: colorNameKey,
    buildCourseColorMap: buildCourseColorMap,
    courseKey: courseKey
  };
})(window);
