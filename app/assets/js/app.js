(function () {
  "use strict";

  var S = Store.load();
  var viewWeek = 0;
  var currentTab = "timetable";
  var sheetStack = [];
  var editingId = null;
  var importData = null;
  var newSel = null;
  var suppressClick = false;
  var sheetOpenedAt = 0;

  var ICONS = {
    book: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none"><rect x="4" y="4.5" width="16" height="15" rx="2.5" stroke="currentColor" stroke-width="1.8"/><path d="M4 9h16M8.5 3v3M15.5 3v3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    clock: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none"><circle cx="12" cy="12" r="8" stroke="currentColor" stroke-width="1.8"/><path d="M12 7.5V12l3 2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    download: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none"><path d="M12 4v11m0 0l-4-4m4 4l4-4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 19.5h14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    lock: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none"><rect x="5.5" y="10.5" width="13" height="9" rx="2" stroke="currentColor" stroke-width="1.8"/><path d="M8.5 10.5V8a3.5 3.5 0 017 0v2.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    info: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none"><circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.8"/><path d="M12 11v5M12 7.6v.2" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
    moon: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none"><path d="M20 13.5A8 8 0 1110.5 4a6.5 6.5 0 009.5 9.5z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
    sun: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none"><circle cx="12" cy="12" r="4" stroke="currentColor" stroke-width="1.8"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.2 5.2l1.4 1.4M17.4 17.4l1.4 1.4M18.8 5.2l-1.4 1.4M6.6 17.4l-1.4 1.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    palette: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none"><path d="M12 3.5a8.5 8.5 0 100 17c1.2 0 2-.9 2-2 0-.6-.2-1-.5-1.4-.3-.4-.5-.8-.5-1.3 0-1 .8-1.8 1.8-1.8h1.4a4.3 4.3 0 004.3-4.3C20.5 6 16.7 3.5 12 3.5z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><circle cx="7.8" cy="10.2" r="1.15" fill="currentColor"/><circle cx="11.4" cy="7.4" r="1.15" fill="currentColor"/><circle cx="15.5" cy="9" r="1.15" fill="currentColor"/></svg>',
    flask: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none"><path d="M9 3.5h6M10.5 3.5v6L5.8 17a2.4 2.4 0 002.1 3.5h8.2a2.4 2.4 0 002.1-3.5L13.5 9.5v-6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };

  function $(id) { return document.getElementById(id); }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function toast(msg) {
    var wrap = $("toastWrap");
    var el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(function () {
      el.classList.add("out");
      setTimeout(function () { el.remove(); }, 240);
    }, 2100);
  }

  var toastActionTimer = null;
  var toastActionEl = null;

  function clearToastAction() {
    if (toastActionTimer) { clearTimeout(toastActionTimer); toastActionTimer = null; }
    if (toastActionEl && toastActionEl.parentNode) {
      toastActionEl.parentNode.removeChild(toastActionEl);
    }
    toastActionEl = null;
  }

  function toastAction(msg, actionText, onAction, timeout) {
    clearToastAction();
    var wrap = $("toastWrap");
    var el = document.createElement("div");
    el.id = "toastAction";
    el.className = "toast-action";
    el.innerHTML = '<span class="toast-action-msg">' + esc(msg) +
      '</span><button class="toast-action-btn" type="button">' + esc(actionText) + "</button>";
    wrap.appendChild(el);
    toastActionEl = el;
    el.querySelector(".toast-action-btn").addEventListener("click", function (e) {
      e.stopPropagation();
      clearToastAction();
      if (onAction) { onAction(); }
    });
    toastActionTimer = setTimeout(function () {
      clearToastAction();
    }, timeout || 4000);
  }

  function normalizeCourseName(name) {
    var s = String(name || "").trim();
    s = s.replace(/[０-９]/g, function (ch) { return String.fromCharCode(ch.charCodeAt(0) - 65248); });
    s = s.replace(/[（]/g, "(").replace(/[）]/g, ")");
    s = s.replace(/\s+/g, "");
    return s.replace(/\(一\)$/, "");
  }

  function courseOverlap(a, b) {
    return Math.max(a.start, b.start) <= Math.min(a.end, b.end);
  }

  function mergeCoursesInto(list, opts) {
    opts = opts || {};
    if (!list.length) { return {added:0, merged:0, skipped:0}; }
    if (opts.replaceAll) { S.courses = []; }
    var added = 0;
    var merged = 0;
    var skipped = 0;
    (list || []).forEach(function (c) {
      var name = String(c.name || "").trim();
      var day = parseInt(c.day, 10);
      var start = parseInt(c.start, 10);
      var end = parseInt(c.end, 10);
      if (!name || !(day >= 1 && day <= 7) || !(start >= 1) || !(end >= start)) {
        skipped += 1;
        return;
      }
      var weeks = Array.isArray(c.weeks) ? c.weeks.slice() : [];
      var teacher = String(c.teacher || "").trim();
      var location = String(c.location || "").trim();
      var norm = normalizeCourseName(name);
      var target = S.courses.filter(function (x) {
        return x.day === day && normalizeCourseName(x.name) === norm
          && x.start === start && x.end === end && x.location === location && x.teacher === teacher;
      })[0];
      if (target) {
        var union = {};
        (target.weeks || []).concat(weeks).forEach(function (w) { union[w] = true; });
        target.weeks = Object.keys(union).map(Number).sort(function (a, b) { return a - b; });
        if (teacher) { target.teacher = teacher; }
        if (location) { target.location = location; }
        target.start = Math.min(target.start, start);
        target.end = Math.max(target.end, end);
        merged += 1;
        return;
      }
      S.courses.push({
        id: c.id || Store.uid(),
        name: name,
        teacher: teacher,
        location: location,
        color: c.color || (Store.colorForName ? Store.colorForName(name) : "#4F7CF7"),
        colorAuto: c.colorAuto !== false,
        hasExam: c.hasExam === true,
        examDate: c.examDate || "",
        examTime: c.examTime || "",
        examRoom: c.examRoom || "",
        examSeat: c.examSeat || "",
        day: day,
        start: start,
        end: end,
        weeks: weeks
      });
      added += 1;
    });
    return { added: added, merged: merged, skipped: skipped };
  }


  function dayName(day) { return "周" + Store.WEEK_CHARS[day % 7]; }

  function todayDayIndex(d) {
    var wd = (d || new Date()).getDay();
    return wd === 0 ? 7 : wd;
  }

  function timeToMin(t) {
    var m = String(t || "").match(/^(\d{1,2}):(\d{2})$/);
    if (!m) { return 0; }
    return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
  }

  function weeksSummary(weeks) {
    if (!weeks || !weeks.length) { return "未设置"; }
    var sorted = weeks.slice().sort(function (a, b) { return a - b; });
    var all = true;
    var odd = true;
    var even = true;
    for (var i = 0; i < sorted.length; i++) {
      if (sorted[i] !== i + 1) { all = false; }
      if (sorted[i] % 2 !== 1) { odd = false; }
      if (sorted[i] % 2 !== 0) { even = false; }
    }
    if (all) { return "全周（1-" + sorted.length + "周）"; }
    if (odd) { return "单周（" + sorted.join(",") + "周）"; }
    if (even) { return "双周（" + sorted.join(",") + "周）"; }
    var ranges = [];
    var start = sorted[0];
    var prev = sorted[0];
    for (var j = 1; j <= sorted.length; j++) {
      var cur = sorted[j];
      if (cur !== prev + 1 || j === sorted.length) {
        ranges.push(start === prev ? ("" + start) : (start + "-" + prev));
        start = cur; prev = cur;
      } else {
        prev = cur;
      }
    }
    return ranges.join(",") + "周";
  }

  // ============ Sheet 管理 ============
  function openSheet(id) {
    closeImportDropdown();
    closeShareDropdown();
    var el = $(id);
    if (!el) { return; }
    if (sheetStack.indexOf(id) >= 0) { return; }
    sheetStack.push(id);
    sheetOpenedAt = Date.now();
    el.classList.add("show");
    $("backdrop").classList.add("show");
  }

  function closeTopSheet() {
    var id = sheetStack.pop();
    if (!id) { return; }
    $(id).classList.remove("show");
    if (!sheetStack.length) {
      $("backdrop").classList.remove("show");
    } else {
      var top = $(sheetStack[sheetStack.length - 1]);
      if (top) { top.classList.add("show"); }
    }
  }

  function closeAllSheets() {
    while (sheetStack.length) { closeTopSheet(); }
  }

  // ============ 初始化 ============
  function init() {
    if (detectHarmonyOS()) { document.documentElement.setAttribute("data-os", "harmony"); }
    document.documentElement.classList.toggle("doc-hidden", document.hidden);
    viewWeek = Store.currentWeek(S);
    bindStatic();
    bindTabbarSwipe();
    applyTheme();
    renderAll();
    setTab("timetable");
    Store.save(S);
    if (S.settings.calendarAutoSync && window.AndroidApp && AndroidApp.catchUpCalendar) {
      try { AndroidApp.catchUpCalendar(); } catch (e) { }
    }
    setInterval(function () {
      if (currentTab === "today") { renderToday(); }
    }, 30000);

    if (window.matchMedia) {
      try {
        window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function () {
          if (S.settings.theme === "auto") { applyTheme(); }
        });
      } catch (e) { }
    }
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(function () { scheduleReflow(); });
      ro.observe($("ttScroll"));
    }
    window.addEventListener("resize", scheduleReflow);
    document.addEventListener("visibilitychange", function () {
      document.documentElement.classList.toggle("doc-hidden", document.hidden);
      if (document.hidden) { return; }
      if ((S.settings.theme || "auto") === "timed") { applyTheme(); }
      if (currentTab === "today") { renderToday(); }
    });
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", scheduleReflow);
    }
  }

  function clearDropdownAnim(dd) {
    if (!dd) { return; }
    if (dd.__dropTimer) { clearTimeout(dd.__dropTimer); dd.__dropTimer = 0; }
    dd.classList.remove("dd-drop-in");
    dd.style.removeProperty("--dd-dx");
    dd.style.removeProperty("--dd-dy");
  }

  function playDropdownDrop(dd, r) {
    clearDropdownAnim(dd);
    if (!dd || prefersReducedMotion()) { return; }
    var bw = (r && r.width) ? r.width : 36;
    dd.style.setProperty("--dd-dx", (-bw / 2) + "px");
    dd.style.setProperty("--dd-dy", "-8px");
    void dd.offsetWidth;
    dd.classList.add("dd-drop-in");
    dd.__dropTimer = setTimeout(function () {
      dd.__dropTimer = 0;
      dd.classList.remove("dd-drop-in");
      dd.style.removeProperty("--dd-dx");
      dd.style.removeProperty("--dd-dy");
    }, 120);
  }

  function closeImportDropdown() {
    var dd = $("importDropdown");
    if (dd) {
      dd.classList.add("hidden");
      clearDropdownAnim(dd);
    }
  }

  function toggleImportDropdown() {
    var dd = $("importDropdown");
    var btn = $("btnImportTop");
    if (!dd || !btn) { return; }
    if (!dd.classList.contains("hidden")) {
      closeImportDropdown();
      return;
    }
    closeShareDropdown();
    var r = btn.getBoundingClientRect();
    dd.style.position = "fixed";
    dd.style.top = (r.bottom + 8) + "px";
    dd.style.right = (window.innerWidth - r.right) + "px";
    dd.classList.remove("hidden");
    playDropdownDrop(dd, r);
  }

  function closeShareDropdown() {
    var dd = $("shareDropdown");
    if (dd) {
      dd.classList.add("hidden");
      clearDropdownAnim(dd);
    }
  }

  function toggleShareDropdown() {
    var dd = $("shareDropdown");
    var btn = $("btnShare");
    if (!dd || !btn) { return; }
    if (!dd.classList.contains("hidden")) {
      closeShareDropdown();
      return;
    }
    closeImportDropdown();
    var r = btn.getBoundingClientRect();
    dd.style.position = "fixed";
    dd.style.top = (r.bottom + 8) + "px";
    dd.style.right = (window.innerWidth - r.right) + "px";
    dd.classList.remove("hidden");
    playDropdownDrop(dd, r);
  }

  function bindStatic() {
    document.querySelectorAll(".tab-item").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (btn.dataset.tab === currentTab) { return; }
        setTab(btn.dataset.tab);
      });
    });
    $("wkBlock").addEventListener("click", openWeekPicker);
    $("btnAddCourse").addEventListener("click", function () { openCourseEditor(null, null); });
    $("btnImportTop").addEventListener("click", function () {
      toggleImportDropdown();
    });
    $("importMenuSchool").addEventListener("click", function () {
      closeImportDropdown();
      startJwImport();
    });
    $("importMenuFile").addEventListener("click", function () {
      closeImportDropdown();
      openFileImportSheet();
    });
    document.addEventListener("click", function (e) {
      var t = e.target;
      var imp = $("importDropdown");
      if (imp && !imp.classList.contains("hidden")) {
        if (!(t && t.closest && (t.closest("#importDropdown") || t.closest("#btnImportTop")))) {
          closeImportDropdown();
        }
      }
      var sh = $("shareDropdown");
      if (sh && !sh.classList.contains("hidden")) {
        if (!(t && t.closest && (t.closest("#shareDropdown") || t.closest("#btnShare")))) {
          closeShareDropdown();
        }
      }
    }, true);
    window.addEventListener("scroll", function () {
      closeImportDropdown();
      closeShareDropdown();
    }, true);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" || e.keyCode === 27) {
        closeImportDropdown();
        closeShareDropdown();
      }
    });
    $("btnShare").addEventListener("click", toggleShareDropdown);
    $("shareImageItem").addEventListener("click", function () {
      closeShareDropdown();
      shareTimetableImage();
    });
    $("shareFileItem").addEventListener("click", function () {
      closeShareDropdown();
      shareCourseFile();
    });
    $("btnMore").addEventListener("click", openMoreSheet);
    $("backdrop").addEventListener("click", function () {
      if (Date.now() - sheetOpenedAt < 300) { return; }
      closeTopSheet();
    });
    document.addEventListener("click", function (e) {
      if (!newSel) { return; }
      if (e.target.closest(".g-new") || e.target.closest("#ttGrid")) { return; }
      clearNewSel();
    });
    document.querySelectorAll(".sheet-close").forEach(function (btn) {
      btn.addEventListener("click", closeTopSheet);
    });
    var titleEl = $("wkBlock");
    var pressTimer = null;
    var pressFired = false;
    function pressStart() {
      if (pressTimer) { clearTimeout(pressTimer); }
      pressFired = false;
      pressTimer = setTimeout(function () {
        pressTimer = null;
        pressFired = true;
        openDiagnostics();
      }, 1500);
    }
    function pressEnd() {
      if (pressTimer) {
        clearTimeout(pressTimer);
        pressTimer = null;
      }
    }
    titleEl.addEventListener("click", function (e) {
      if (pressFired) {
        pressFired = false;
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    }, true);
    titleEl.addEventListener("pointerdown", pressStart);
    titleEl.addEventListener("pointerup", pressEnd);
    titleEl.addEventListener("pointercancel", pressEnd);
    titleEl.addEventListener("pointerleave", pressEnd);
    titleEl.addEventListener("touchstart", pressStart, { passive: true });
    titleEl.addEventListener("touchend", pressEnd);
    titleEl.addEventListener("touchcancel", pressEnd);
    titleEl.addEventListener("contextmenu", function (e) { e.preventDefault(); });
  }

  var pageAnimTimer = null;
  var pageAnimFrom = null;
  var pageAnimTo = null;

  function detectHarmonyOS() {
    try {
      if (window.AndroidApp && typeof window.AndroidApp.isHarmonyOS === "function") {
        return !!window.AndroidApp.isHarmonyOS();
      }
    } catch (e) { }
    try {
      return /HUAWEI|HARMONY/i.test(navigator.userAgent || "");
    } catch (e) { }
    return false;
  }

  function pickThemeAnim() {
    var a = S.settings.themeAnim || "ink";
    if (a === "random") {
      var list = ["ink", "erode", "circle", "fade"];
      a = list[Math.floor(Math.random() * list.length)];
    }
    if ((a === "ink" || a === "erode") && detectHarmonyOS()) { a = "fade"; }
    return a;
  }

  function runThemeTransition(x, y, fn) {
    var anim = pickThemeAnim();
    if ((anim === "ink" || anim === "erode") && detectHarmonyOS()) { anim = "fade"; }
    if (anim === "off" || prefersReducedMotion() || !document.startViewTransition) {
      fn();
      return;
    }
    var root = document.documentElement;
    root.style.setProperty("--vt-x", (x || window.innerWidth / 2) + "px");
    root.style.setProperty("--vt-y", (y || window.innerHeight / 2) + "px");
    root.setAttribute("data-vt-anim", anim);
    var ran = false;
    var run = function () {
      if (ran) { return; }
      ran = true;
      fn();
    };
    try {
      var vt = document.startViewTransition(run);
      var clean = function () { root.removeAttribute("data-vt-anim"); };
      if (vt && vt.finished && vt.finished.finally) {
        vt.finished.finally(clean);
      } else {
        setTimeout(clean, 900);
      }
    } catch (err) {
      root.removeAttribute("data-vt-anim");
      run();
    }
  }

  function prefersReducedMotion() {
    if (S.settings.reduceMotion) { return true; }
    try {
      return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch (e) { return false; }
  }

  function cleanupPageAnim() {
    if (pageAnimTimer) { clearTimeout(pageAnimTimer); pageAnimTimer = null; }
    if (pageAnimFrom && pageAnimFrom !== pageAnimTo) {
      pageAnimFrom.classList.remove("active");
    }
    document.querySelectorAll(".page").forEach(function (p) {
      p.classList.remove("page-leaving", "page-entering", "page-out-left", "page-out-right", "page-in-left", "page-in-right");
    });
    if (pageAnimTo) { pageAnimTo.classList.add("active"); }
    pageAnimFrom = null;
    pageAnimTo = null;
  }

  function setTab(tab, opts) {
    var light = opts && opts.light;
    cleanupPageAnim();
    var prevTab = currentTab;
    clearNewSel();
    if (bgAdjusting && tab !== "timetable") {
      bgAdjusting = false;
      var ae = $("bgAdjuster");
      if (ae) { ae.classList.remove("show", "expanded"); }
    }
    currentTab = tab;
    document.querySelectorAll(".tab-item").forEach(function (b) {
      b.classList.toggle("active", b.dataset.tab === tab);
    });
    if (!light) {
      if (tab === "today") { renderToday(); }
      if (tab === "me") { renderMe(); }
      if (tab === "timetable") { renderTimetable(); }
    }

    var oldPage = $("page-" + prevTab);
    var newPage = $("page-" + tab);
    if (tab !== prevTab && oldPage && newPage && oldPage !== newPage && !prefersReducedMotion()) {
      var order = { timetable: 0, today: 1, me: 2 };
      var forward = (order[tab] || 0) > (order[prevTab] || 0);
      oldPage.classList.add("active", "page-leaving", forward ? "page-out-left" : "page-out-right");
      newPage.classList.add("active", "page-entering", forward ? "page-in-right" : "page-in-left");
      if (tab === "me") { requestAnimationFrame(function () { updateThemeThumb(false); }); }
      pageAnimFrom = oldPage;
      pageAnimTo = newPage;
      pageAnimTimer = setTimeout(function () {
        oldPage.classList.remove("active", "page-leaving", "page-out-left", "page-out-right");
        newPage.classList.remove("page-entering", "page-in-right", "page-in-left");
        pageAnimFrom = null;
        pageAnimTo = null;
        pageAnimTimer = null;
      }, 200);
      return;
    }
    document.querySelectorAll(".page").forEach(function (p) {
      p.classList.remove("active", "page-leaving", "page-entering", "page-out-left", "page-out-right", "page-in-left", "page-in-right");
    });
    if (newPage) { newPage.classList.add("active"); }
    if (tab === "me") { requestAnimationFrame(function () { updateThemeThumb(false); }); }
  }

  var weekAnimTimer = null;
  var weekCommitFinalizer = null;
  var weekGhostEl = null;
  var weekHeadGhostEl = null;
  var weekPreviewGridEl = null;
  var weekPreviewHeadEl = null;

  function cleanupWeekAnim() {
    if (weekAnimTimer) { clearTimeout(weekAnimTimer); weekAnimTimer = null; }
    weekCommitFinalizer = null;
    if (weekGhostEl && weekGhostEl.parentNode) { weekGhostEl.parentNode.removeChild(weekGhostEl); }
    weekGhostEl = null;
    if (weekHeadGhostEl && weekHeadGhostEl.parentNode) { weekHeadGhostEl.parentNode.removeChild(weekHeadGhostEl); }
    weekHeadGhostEl = null;
    if (weekPreviewGridEl && weekPreviewGridEl.parentNode) { weekPreviewGridEl.parentNode.removeChild(weekPreviewGridEl); }
    weekPreviewGridEl = null;
    if (weekPreviewHeadEl && weekPreviewHeadEl.parentNode) { weekPreviewHeadEl.parentNode.removeChild(weekPreviewHeadEl); }
    weekPreviewHeadEl = null;
    var grid = $("ttGrid");
    var head = $("ttHead");
    if (grid) {
      grid.classList.remove("week-anim", "week-in-next", "week-in-prev", "week-snap", "week-dragging");
      grid.style.transform = "";
      grid.style.transition = "";
      grid.style.willChange = "";
      grid.style.visibility = "";
    }
    if (head) {
      head.classList.remove("week-anim", "week-in-next", "week-in-prev", "week-head-anim", "week-snap", "week-dragging");
      head.style.transform = "";
      head.style.transition = "";
      head.style.willChange = "";
      head.style.visibility = "";
    }
    ["weekLabel", "weekRange"].forEach(function (id) {
      var el = $(id);
      if (el) { el.classList.remove("week-title-anim"); }
    });
  }

  function suppressCourseEnterAnim(root) {
    if (!root) { return; }
    root.querySelectorAll(".g-course").forEach(function (el) {
      el.style.animation = "none";
    });
  }

  function settleWeekAnimation() {
    if (typeof weekCommitFinalizer === "function") { weekCommitFinalizer(); }
    else if (weekAnimTimer) { cleanupWeekAnim(); }
  }

  function commitDragWeek(delta, fromDx, preview) {
    var target = viewWeek + delta;
    if (target < 1 || target > S.settings.totalWeeks) { return false; }
    var grid = $("ttGrid");
    var head = $("ttHead");
    var previewGrid = preview && preview.grid;
    var previewHead = preview && preview.head;
    if (!grid || !previewGrid || !previewGrid.parentNode || typeof fromDx !== "number") {
      var fallbackOk = changeWeek(delta);
      if (preview && preview.drag) {
        preview.drag.previewDir = 0;
        preview.drag.previewGrid = null;
        preview.drag.previewHead = null;
        preview.drag.previewW = 0;
        preview.drag.previewHeadW = 0;
      }
      return fallbackOk;
    }
    var gridW = preview.gridW || 0;
    var headW = preview.headW || 0;
    if (!gridW) { gridW = grid.getBoundingClientRect().width || grid.offsetWidth || 0; }
    if (!headW && head) { headW = head.getBoundingClientRect().width || head.offsetWidth || 0; }
    grid.style.willChange = "transform";
    grid.style.transition = "none";
    grid.style.transform = "translate3d(" + fromDx + "px,0,0)";
    if (head) {
      head.style.willChange = "transform";
      head.style.transition = "none";
      head.style.transform = "translate3d(" + fromDx + "px,0,0)";
    }
    previewGrid.style.transition = "none";
    previewGrid.style.willChange = "transform";
    previewGrid.style.transform = "translate3d(" + ((delta > 0 ? gridW : -gridW) + fromDx) + "px,0,0)";
    if (previewHead) {
      previewHead.style.transition = "none";
      previewHead.style.willChange = "transform";
      previewHead.style.transform = "translate3d(" + ((delta > 0 ? headW : -headW) + fromDx) + "px,0,0)";
    }
    var days = visibleDays();
    var ws = Store.weekStart(S, target);
    var we = Store.addDays(ws, days.length - 1);
    var labelEl = $("weekLabel");
    var rangeEl = $("weekRange");
    if (labelEl) {
      labelEl.textContent = "第 " + target + " 周";
      labelEl.classList.add("week-title-anim");
    }
    if (rangeEl) {
      rangeEl.textContent = (ws.getMonth() + 1) + "月" + ws.getDate() + "日-" + (we.getMonth() + 1) + "月" + we.getDate() + "日";
      rangeEl.classList.add("week-title-anim");
    }
    if (grid) { void grid.offsetWidth; }
    var ease = "transform .28s cubic-bezier(.25,.46,.45,.94)";
    grid.style.transition = ease;
    grid.style.transform = "translate3d(" + (fromDx - delta * gridW) + "px,0,0)";
    if (head) {
      head.style.transition = ease;
      head.style.transform = "translate3d(" + (fromDx - delta * headW) + "px,0,0)";
    }
    previewGrid.style.transition = ease;
    previewGrid.style.transform = "translate3d(0,0,0)";
    if (previewHead) {
      previewHead.style.transition = ease;
      previewHead.style.transform = "translate3d(0,0,0)";
    }
    var finalized = false;
    function refreshRowHAfterCommit() {
      lastReflowRowH = computeRowH();
    }
    function onWeekTE(ev) {
      if (ev.target !== previewGrid || ev.propertyName !== "transform") { return; }
      setTimeout(finishWeekCommit, 0);
    }
    function finishWeekCommit() {
      if (finalized) { return; }
      finalized = true;
      weekCommitFinalizer = null;
      previewGrid.removeEventListener("transitionend", onWeekTE);
      if (weekAnimTimer) { clearTimeout(weekAnimTimer); weekAnimTimer = null; }
      var targetGrid = $("ttGrid");
      var targetHead = $("ttHead");
      var scrollHost = $("ttScroll");
      var previewOverlays = (preview && preview.overlays) || [];
      if (!previewGrid || !previewGrid.firstChild || !targetGrid || (targetHead && !previewHead)) {
        if (previewGrid && previewGrid.parentNode) { previewGrid.parentNode.removeChild(previewGrid); }
        if (previewHead && previewHead.parentNode) { previewHead.parentNode.removeChild(previewHead); }
        cleanupWeekAnim();
        if (weekPreviewGridEl === previewGrid) { weekPreviewGridEl = null; }
        if (weekPreviewHeadEl === previewHead) { weekPreviewHeadEl = null; }
        var fd = preview && preview.drag;
        if (fd) {
          fd.previewDir = 0;
          fd.previewGrid = null;
          fd.previewHead = null;
          fd.previewW = 0;
          fd.previewHeadW = 0;
          fd.previewOverlays = [];
        }
        viewWeek = target;
        renderTimetable();
        return;
      }
      viewWeek = target;
      clearNewSel();
      Array.prototype.slice.call(document.querySelectorAll(".vacation-overlay")).forEach(function (ov) {
        if (ov.parentNode) { ov.parentNode.removeChild(ov); }
      });
      if (scrollHost) {
        previewOverlays.forEach(function (ov) {
          if (ov) { scrollHost.appendChild(ov); }
        });
      }
      var ghostClasses = ["week-anim", "week-in-next", "week-in-prev", "week-snap", "week-dragging", "week-ghost", "week-neighbor", "week-commit-ghost"];
      var cleanGridClass = targetGrid.className.split(/\s+/).filter(function (c) {
        return c && ghostClasses.indexOf(c) < 0;
      }).join(" ");
      ["position", "left", "top", "width", "height", "minWidth", "margin", "pointerEvents", "zIndex", "willChange", "transition", "transform"].forEach(function (p) {
        previewGrid.style[p] = "";
      });
      previewGrid.id = "ttGrid";
      previewGrid.className = cleanGridClass || "tt-grid";
      previewGrid.onclick = targetGrid.onclick;
      for (var gk in targetGrid) {
        if (gk.length > 2 && gk.indexOf("on") === 0 && typeof targetGrid[gk] === "function") {
          try { previewGrid[gk] = targetGrid[gk]; } catch (e) { }
        }
      }
      if (targetGrid.parentNode) { targetGrid.parentNode.replaceChild(previewGrid, targetGrid); }
      if (targetHead && previewHead) {
        var headGhostClasses = ghostClasses.concat(["week-head-anim"]);
        var cleanHeadClass = targetHead.className.split(/\s+/).filter(function (c) {
          return c && headGhostClasses.indexOf(c) < 0;
        }).join(" ");
        ["position", "left", "top", "width", "height", "minWidth", "margin", "pointerEvents", "zIndex", "willChange", "transition", "transform"].forEach(function (p) {
          previewHead.style[p] = "";
        });
        previewHead.id = "ttHead";
        previewHead.className = cleanHeadClass || "tt-head";
        previewHead.onclick = targetHead.onclick;
        for (var hk in targetHead) {
          if (hk.length > 2 && hk.indexOf("on") === 0 && typeof targetHead[hk] === "function") {
            try { previewHead[hk] = targetHead[hk]; } catch (e) { }
          }
        }
        if (targetHead.parentNode) { targetHead.parentNode.replaceChild(previewHead, targetHead); }
      }
      weekPreviewGridEl = null;
      weekPreviewHeadEl = null;
      cleanupWeekAnim();
      var d = preview.drag;
      if (d) {
        d.previewDir = 0;
        d.previewGrid = null;
        d.previewHead = null;
        d.previewW = 0;
        d.previewHeadW = 0;
        d.previewOverlays = [];
      }
      setTimeout(refreshRowHAfterCommit, 0);
    }
    previewGrid.addEventListener("transitionend", onWeekTE);
    weekCommitFinalizer = finishWeekCommit;
    weekAnimTimer = setTimeout(finishWeekCommit, 600);
    return true;
  }

  function changeWeek(delta, opts) {
    delta = delta > 0 ? 1 : (delta < 0 ? -1 : 0);
    if (!delta) { return false; }
    var target = viewWeek + delta;
    if (target < 1 || target > S.settings.totalWeeks) { return false; }
    if (prefersReducedMotion()) {
      cleanupWeekAnim();
      viewWeek = target;
      renderTimetable();
      return true;
    }
    if (opts && typeof opts.fromDx === "number") {
      return commitDragWeek(delta, opts.fromDx, opts.preview);
    }
    cleanupWeekAnim();
    var grid = $("ttGrid");
    var scroll = $("ttScroll");
    var head = $("ttHead");
    var ghost = null;
    var headGhost = null;
    var headParent = null;
    if (grid && scroll) {
      var rect = grid.getBoundingClientRect();
      var srect = scroll.getBoundingClientRect();
      ghost = grid.cloneNode(true);
      ghost.removeAttribute("id");
      ghost.classList.remove("week-anim", "week-in-next", "week-in-prev", "week-snap", "week-dragging");
      ghost.classList.add("week-ghost", delta > 0 ? "week-out-next" : "week-out-prev");
      ghost.style.position = "absolute";
      ghost.style.left = ((rect.left - srect.left) + scroll.scrollLeft) + "px";
      ghost.style.top = ((rect.top - srect.top) + scroll.scrollTop) + "px";
      ghost.style.width = rect.width + "px";
      ghost.style.height = rect.height + "px";
      ghost.style.margin = "0";
      ghost.style.pointerEvents = "none";
      ghost.style.zIndex = "3";
      ghost.style.willChange = "transform";
    }
    if (head && head.parentNode) {
      headParent = head.parentNode;
      var hrect = head.getBoundingClientRect();
      var prect = headParent.getBoundingClientRect();
      headGhost = head.cloneNode(true);
      headGhost.removeAttribute("id");
      headGhost.classList.remove("week-anim", "week-in-next", "week-in-prev", "week-head-anim", "week-snap", "week-dragging");
      headGhost.classList.add("week-ghost", delta > 0 ? "week-out-next" : "week-out-prev");
      headGhost.style.position = "absolute";
      headGhost.style.left = ((hrect.left - prect.left) + headParent.scrollLeft) + "px";
      headGhost.style.top = ((hrect.top - prect.top) + headParent.scrollTop) + "px";
      headGhost.style.width = hrect.width + "px";
      headGhost.style.height = hrect.height + "px";
      headGhost.style.margin = "0";
      headGhost.style.pointerEvents = "none";
      headGhost.style.zIndex = "3";
      headGhost.style.willChange = "transform";
    }
    viewWeek = target;
    renderTimetable();
    if (ghost && grid && scroll) {
      scroll.appendChild(ghost);
      weekGhostEl = ghost;
      grid.classList.add("week-anim", delta > 0 ? "week-in-next" : "week-in-prev");
    }
    if (headGhost && headParent) {
      headParent.appendChild(headGhost);
      weekHeadGhostEl = headGhost;
    }
    if (head) {
      head.classList.add("week-anim", delta > 0 ? "week-in-next" : "week-in-prev");
    }
    ["weekLabel", "weekRange"].forEach(function (id) {
      var el = $(id);
      if (el) { el.classList.add("week-title-anim"); }
    });
    weekAnimTimer = setTimeout(function () {
      if (weekGhostEl && weekGhostEl.parentNode) { weekGhostEl.parentNode.removeChild(weekGhostEl); }
      weekGhostEl = null;
      if (weekHeadGhostEl && weekHeadGhostEl.parentNode) { weekHeadGhostEl.parentNode.removeChild(weekHeadGhostEl); }
      weekHeadGhostEl = null;
      if (grid) { grid.classList.remove("week-anim", "week-in-next", "week-in-prev"); }
      if (head) { head.classList.remove("week-anim", "week-in-next", "week-in-prev"); }
      ["weekLabel", "weekRange"].forEach(function (id) {
        var el = $(id);
        if (el) { el.classList.remove("week-title-anim"); }
      });
      weekAnimTimer = null;
    }, 220);
    return true;
  }

  // ============ 主题 ============
  function minutesOf(hhmm) {
    var m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(hhmm || ""));
    if (!m) { return 0; }
    return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
  }

  function isTimedDark() {
    var start = minutesOf(S.settings.darkStart || "19:00");
    var end = minutesOf(S.settings.darkEnd || "07:00");
    var now = new Date();
    var cur = now.getHours() * 60 + now.getMinutes();
    if (start === end) { return false; }
    if (start < end) { return cur >= start && cur < end; }
    return cur >= start || cur < end;
  }

  function isDarkNow() {
    var mode = S.settings.theme || "auto";
    if (mode === "dark") { return true; }
    if (mode === "light") { return false; }
    if (mode === "timed") { return isTimedDark(); }
    try {
      if (window.AndroidApp && AndroidApp.isSystemDark) {
        return !!AndroidApp.isSystemDark();
      }
    } catch (e) { }
    return !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
  }

  var timedThemeTimer = null;

  function ensureTimedThemeTimer() {
    if ((S.settings.theme || "auto") === "timed") {
      if (!timedThemeTimer) {
        timedThemeTimer = setInterval(function () {
          if ((S.settings.theme || "auto") !== "timed") { return; }
          var dark = isDarkNow();
          if (document.documentElement.getAttribute("data-theme") !== (dark ? "dark" : "light")) {
            applyTheme();
          }
        }, 60000);
      }
    } else if (timedThemeTimer) {
      clearInterval(timedThemeTimer);
      timedThemeTimer = null;
    }
  }

  function applyTheme() {
    document.documentElement.classList.toggle("reduced", !!S.settings.reduceMotion);
    var dark = isDarkNow();
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) { meta.setAttribute("content", dark ? "#0F1014" : "#F7F8FA"); }
    applyAppearance(dark);
    ensureTimedThemeTimer();
    try {
      if (window.AndroidApp && AndroidApp.setThemeDark) { AndroidApp.setThemeDark(dark); }
    } catch (e) { }
  }

  // ============ 个性化 ============
  var ACCENTS = [
    { name: "品牌蓝", hex: "#4F7CF7" },
    { name: "宝石蓝", hex: "#1E4FD8" },
    { name: "雾蓝", hex: "#6E9BD8" },
    { name: "黛青", hex: "#1F4E6B" },
    { name: "暮紫", hex: "#7A5AF8" },
    { name: "玫瑰", hex: "#E8618C" },
    { name: "珊瑚", hex: "#F0785A" },
    { name: "琥珀", hex: "#C08A3E" },
    { name: "琥珀绿", hex: "#8A9A3B" },
    { name: "松石绿", hex: "#2E9E8F" },
    { name: "青柠", hex: "#7BAE37" },
    { name: "石墨", hex: "#2B2F36" }
  ];

  var THEME_PRESETS = [
    { name: "基础风", skin: "grad", bg: "default", pattern: "none", deco: "none", pOp: 100 },
    { name: "像素风", skin: "pixel", bg: "navy", pattern: "grid", deco: "pixels", pOp: 90 },
    { name: "极简风", skin: "clean", bg: "default", pattern: "none", deco: "none", pOp: 100 }
  ];


  var BG_PRESETS = {
    "default": { name: "默认", light: "", dark: "" },
    "sky": { name: "晴空", light: "linear-gradient(180deg,#E8F0FF 0%,#F7F8FA 42%)", dark: "linear-gradient(180deg,#111A2E 0%,#0F1014 42%)" },
    "sunset": { name: "暖阳", light: "linear-gradient(180deg,#FFEBDD 0%,#F7F8FA 42%)", dark: "linear-gradient(180deg,#221610 0%,#0F1014 42%)" },
    "mint": { name: "薄荷", light: "linear-gradient(180deg,#E2FAEF 0%,#F7F8FA 42%)", dark: "linear-gradient(180deg,#0F1F19 0%,#0F1014 42%)" },
    "lavender": { name: "薰衣草", light: "linear-gradient(180deg,#EFEAFF 0%,#F7F8FA 42%)", dark: "linear-gradient(180deg,#1A1430 0%,#0F1014 42%)" },
    "pink": { name: "粉樱", light: "linear-gradient(180deg,#FFE4F1 0%,#FFF9FC 45%)", dark: "linear-gradient(180deg,#2A1622 0%,#0F1014 45%)" },
    "cherry": { name: "樱花", light: "linear-gradient(180deg,#FFE9F0 0%,#FFFBFD 45%)", dark: "linear-gradient(180deg,#261323 0%,#0F1014 45%)" },
    "deepgreen": { name: "松林", light: "linear-gradient(180deg,#E5F6EC 0%,#F7FBF8 45%)", dark: "linear-gradient(180deg,#0D2016 0%,#0F1014 45%)" },
    "navy": { name: "夜蓝", light: "linear-gradient(180deg,#E8EDFF 0%,#F7F8FA 45%)", dark: "linear-gradient(180deg,#101833 0%,#0F1014 45%)" },
    "ocean": { name: "海洋", light: "linear-gradient(180deg,#E1F7FB 0%,#F7F8FA 45%)", dark: "linear-gradient(180deg,#0A1B22 0%,#0F1014 45%)" },
    "neon": { name: "霓虹", light: "linear-gradient(180deg,#F3E9FF 0%,#F7F8FA 45%)", dark: "linear-gradient(180deg,#170D24 0%,#0F1014 45%)" }
  };

  var PATTERNS = {
    "none": { name: "无", css: "" },
    "dots": { name: "波点", css: "background-image:radial-gradient(var(--pattern-ink) 1.3px, transparent 1.4px);background-size:14px 14px;" },
    "grid": { name: "网格", css: "background-image:linear-gradient(var(--pattern-ink) 1px, transparent 1px),linear-gradient(90deg, var(--pattern-ink) 1px, transparent 1px);background-size:24px 24px;" },
    "diagonal": { name: "斜纹", css: "background-image:repeating-linear-gradient(45deg, var(--pattern-ink) 0, var(--pattern-ink) 1px, transparent 1px, transparent 12px);" },
    "rings": { name: "圆环", css: "background-image:radial-gradient(circle, transparent 0 10px, var(--pattern-ink) 11px, transparent 12px);background-size:26px 26px;" },
    "cross": { name: "交叉", css: "background-image:repeating-linear-gradient(45deg, var(--pattern-ink) 0, var(--pattern-ink) 1px, transparent 1px, transparent 16px),repeating-linear-gradient(-45deg, var(--pattern-ink) 0, var(--pattern-ink) 1px, transparent 1px, transparent 16px);" },
    "mini": { name: "细点", css: "background-image:radial-gradient(var(--pattern-ink) 0.9px, transparent 1px);background-size:8px 8px;" }
  };

  function hexToRgba(hex, alpha) {
    var raw = String(hex || "");
    var h = raw.replace("#", "");
    if (h.length === 3) {
      h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
    }
    if (!/^[0-9A-Fa-f]{6}$/.test(h)) { return raw; }
    var r = parseInt(h.slice(0, 2), 16);
    var g = parseInt(h.slice(2, 4), 16);
    var b = parseInt(h.slice(4, 6), 16);
    return "rgba(" + r + "," + g + "," + b + "," + alpha + ")";
  }

  function applyAppearance(dark) {
    var root = document.documentElement;
    var sk = S.settings.skin || "grad";
    if (sk === "pixel" || sk === "clean") {
      var accent = S.settings.accent || "#4F7CF7";
      root.style.setProperty("--brand", accent);
      root.style.setProperty("--brand-weak", hexToRgba(accent, dark ? 0.24 : 0.13));
    } else {
      root.style.removeProperty("--brand");
      root.style.removeProperty("--brand-weak");
    }
    var preset = BG_PRESETS[S.settings.bgTheme] || BG_PRESETS["default"];
    var grad = dark ? preset.dark : preset.light;
    if (grad && (sk === "pixel" || sk === "clean")) {
      root.style.setProperty("--page-bg", grad);
    } else {
      root.style.removeProperty("--page-bg");
    }
    var base = document.getElementById("bgBase");
    var image = document.getElementById("bgImage");
    document.documentElement.classList.toggle("has-bg-image", !!S.settings.bgImage);
    if (base) {
      if (sk === "grad" || !grad) {
        base.style.removeProperty("background");
      } else {
        base.style.background = grad;
      }
    }
    if (image) {
      if (S.settings.bgImage) {
        image.style.display = "block";
        image.style.backgroundImage = "url(\"" + S.settings.bgImage + "\")";
        image.style.opacity = String((S.settings.bgImageOpacity == null ? 34 : S.settings.bgImageOpacity) / 100);
        var fR = document.getElementById("bgFuncR");
        var fG = document.getElementById("bgFuncG");
        var fB = document.getElementById("bgFuncB");
        if (fR) { fR.setAttribute("slope", String((S.settings.bgTintR || 100) / 100)); }
        if (fG) { fG.setAttribute("slope", String((S.settings.bgTintG || 100) / 100)); }
        if (fB) { fB.setAttribute("slope", String((S.settings.bgTintB || 100) / 100)); }
        image.style.filter = "url(#bgRgbFilter) saturate(" + ((S.settings.bgSat == null ? 100 : S.settings.bgSat) / 100) +
          ") brightness(" + ((S.settings.bgBright == null ? 100 : S.settings.bgBright) / 100) +
          ") blur(" + (S.settings.bgImageBlur || 0) + "px)";
        image.style.transform = "translate(" + (S.settings.bgPosX || 0) + "%, " + (S.settings.bgPosY || 0) + "%) scale(" +
          ((S.settings.bgScale || 100) / 100) + ")";
      } else {
        image.style.display = "none";
        image.style.backgroundImage = "";
      }
    }
    var pattern = document.getElementById("bgPattern");
    if (pattern) {
      var p = PATTERNS[S.settings.bgPattern] || PATTERNS["none"];
      pattern.style.cssText = p.css;
      pattern.style.opacity = String((S.settings.patternOpacity == null ? 100 : S.settings.patternOpacity) / 100);
    }
    var decor = document.getElementById("bgDecor");
    if (decor) {
      var d = S.settings.bgDeco || "none";
      decor.className = "bg-decor" + (d !== "none" ? " show deco-" + d : "");
    }
    var radiusMap = { s: "4px", m: "8px", l: "14px" };
    root.style.setProperty("--course-radius", radiusMap[S.settings.blockRadius] || "8px");
    var densMap = {
      compact: ["2px", "9.5px", "8px", "1.14"],
      normal: ["4px", "10.5px", "9px", "1.22"],
      cozy: ["7px", "12px", "10px", "1.34"]
    };
    var freeMode = (S.settings.fitMode || "fit") === "free";
    if (freeMode) {
      var dv = densMap[S.settings.rowDensity] || densMap.normal;
      root.style.setProperty("--course-pad", dv[0]);
      root.style.setProperty("--course-name-fs", dv[1]);
      root.style.setProperty("--course-sub-fs", dv[2]);
      root.style.setProperty("--course-lineh", dv[3]);
    } else {
      root.style.removeProperty("--course-pad");
      root.style.removeProperty("--course-name-fs");
      root.style.removeProperty("--course-sub-fs");
      root.style.removeProperty("--course-lineh");
    }
    root.style.removeProperty("zoom");
    root.style.setProperty("--course-lineh", String(courseLineHeightFactor()));
    var weightMap = {
      normal: ["500", "500", "400"],
      medium: ["700", "600", "400"],
      bold: ["800", "700", "500"]
    };
    var wv = weightMap[S.settings.fontWeight] || weightMap.medium;
    root.style.setProperty("--w-course-name", wv[0]);
    root.style.setProperty("--w-time-num", wv[1]);
    root.style.setProperty("--w-time-txt", wv[2]);
    document.documentElement.classList.toggle("no-anim", S.settings.animations === false);
    if (window.Skin && Skin.apply) {
      Skin.apply(S.settings.skin || "grad");
    }
  }

  // ============ 课表渲染 ============
  function visibleDays() {
    if (S.settings.focusMode) {
      return [todayDayIndex(new Date())];
    }
    return S.settings.showWeekend ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5];
  }

  function wrapDigits(raw) {
    var s = String(raw == null ? "" : raw);
    var parts = s.split(/([0-9A-Za-z][0-9A-Za-z\-]*)/);
    var out = "";
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (!p) { continue; }
      if (i % 2 === 1 && /[0-9]/.test(p)) {
        out += '<span class="loc-num">' + esc(p) + "</span>";
      } else {
        out += esc(p);
      }
    }
    return out;
  }

  function formatLocationLines(loc) {
    var s = String(loc || "").trim();
    if (!s) { return ""; }
    return wrapDigits(s);
  }

  function currentZoom() {
    return 1;
  }

  function courseLineHeightFactor() {
    var lineMap = { compact: 1.15, normal: 1.22, loose: 1.32 };
    return lineMap[S.settings.lineHeightScale] || 1.22;
  }

  function hashColor(name) {
    if (window.Store && typeof Store.colorForName === "function") {
      return Store.colorForName(name);
    }
    return "#4F7CF7";
  }

  function getAutoColor(name) {
    if (window.Store && typeof Store.buildCourseColorMap === "function") {
      var key = Store.colorNameKey(name);
      var map = Store.buildCourseColorMap((S.courses || []).concat([{ name: name }]));
      if (map[key]) { return map[key]; }
    }
    return hashColor(name);
  }

  function getCourseColor(c) {
    if (!c) { return "#4F7CF7"; }
    if (c.colorAuto) { return getAutoColor(c.name); }
    return c.color || (window.Store ? Store.PALETTE[0] : "#4F7CF7");
  }

  function mixColor(hex, targetHex, ratio) {
    var h = String(hex || "").replace("#", "");
    var t = String(targetHex || "").replace("#", "");
    if (!/^[0-9A-Fa-f]{6}$/.test(h) || !/^[0-9A-Fa-f]{6}$/.test(t)) { return hex; }
    var r1 = parseInt(h.slice(0, 2), 16);
    var g1 = parseInt(h.slice(2, 4), 16);
    var b1 = parseInt(h.slice(4, 6), 16);
    var r2 = parseInt(t.slice(0, 2), 16);
    var g2 = parseInt(t.slice(2, 4), 16);
    var b2 = parseInt(t.slice(4, 6), 16);
    var r = Math.round(r1 + (r2 - r1) * ratio);
    var g = Math.round(g1 + (g2 - g1) * ratio);
    var b = Math.round(b1 + (b2 - b1) * ratio);
    function hx(n) { var v = n.toString(16); return v.length === 1 ? "0" + v : v; }
    return "#" + hx(r) + hx(g) + hx(b);
  }

  function slotOfPeriod(start) {
    var total = (S.settings.periods || []).length;
    var eveningStart = total >= 10 ? 9 : Math.max(1, total - 1);
    if (start >= eveningStart) { return "evening"; }
    if (start <= 4) { return "morning"; }
    return "afternoon";
  }

  function getCourseDisplayColor(c) {
    var base = getCourseColor(c);
    if (!S.settings.periodTint || !c) { return base; }
    var slot = slotOfPeriod(c.start);
    if (slot === "morning") { return mixColor(base, "#FFFFFF", 0.06); }
    if (slot === "evening") { return mixColor(base, "#000000", 0.06); }
    return base;
  }

  function relativeLuminance(hex) {
    var h = String(hex || "").replace("#", "");
    if (!/^[0-9A-Fa-f]{6}$/.test(h)) { return 0; }
    var rgb = [0, 2, 4].map(function (i) {
      var v = parseInt(h.slice(i, i + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  }

  function contrastRatio(hexA, hexB) {
    var a = relativeLuminance(hexA);
    var b = relativeLuminance(hexB);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  }

  // 浅色主题下 0.8 透明度的课程底色偏亮，白字大多只有 1.8–2.9:1。
  // 用真实显示色与深色字/白字的对比度比较，浅底选深色字、深底保留白字。
  function courseBlockNeedsInk(c) {
    var opacity = S.settings.courseOpacity == null ? 0.8 : S.settings.courseOpacity;
    var shown = mixColor(getCourseDisplayColor(c), "#FFFFFF", 1 - opacity);
    return contrastRatio(shown, "#1B2430") > contrastRatio(shown, "#FFFFFF");
  }

  function getGlobalCourseTextColor() {
    var v = String(S.settings.courseTextColor || "").toUpperCase();
    return /^#[0-9A-F]{6}$/.test(v) ? v : "";
  }

  function examsOn(courses, dateStr) {
    var out = [];
    (courses || []).forEach(function (c) {
      if (!c || c.hasExam !== true || c.examDate !== dateStr) { return; }
      var dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(c.examDate || ""));
      if (!dm) { return; }
      var tm = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(c.examTime || ""));
      var hh = tm ? parseInt(tm[1], 10) : 8;
      var mm = tm ? parseInt(tm[2], 10) : 0;
      out.push({ course: c, at: new Date(parseInt(dm[1], 10), parseInt(dm[2], 10) - 1, parseInt(dm[3], 10), hh, mm, 0, 0) });
    });
    out.sort(function (a, b) { return a.at.getTime() - b.at.getTime(); });
    return out;
  }

  function nextExam(courses, now) {
    var best = null;
    (courses || []).forEach(function (c) {
      if (!c || c.hasExam !== true || !c.examDate) { return; }
      var dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(c.examDate));
      if (!dm) { return; }
      var tm = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(c.examTime || ""));
      var hh = tm ? parseInt(tm[1], 10) : 8;
      var mm = tm ? parseInt(tm[2], 10) : 0;
      var at = new Date(parseInt(dm[1], 10), parseInt(dm[2], 10) - 1, parseInt(dm[3], 10), hh, mm, 0, 0);
      if (at.getTime() <= now.getTime()) { return; }
      if (!best || at.getTime() < best.at.getTime()) {
        best = { course: c, at: at };
      }
    });
    return best;
  }

  function examCardHtml(nx, now) {
    var c = nx.course;
    var at = nx.at;
    var isToday = nx.type === "today";
    var startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var examDay = new Date(at.getFullYear(), at.getMonth(), at.getDate());
    var dayDelta = Math.round((examDay.getTime() - startOfToday.getTime()) / 86400000);
    var diffMs = at.getTime() - now.getTime();
    var hours = Math.max(1, Math.floor(diffMs / 3600000));
    var label;
    var tone;
    var title;
    if (isToday) {
      title = "今天考试";
      tone = "soon";
      label = hours >= 24 ? "今天" : hours + " 小时后";
    } else {
      title = "下一场考试";
      if (dayDelta >= 1) {
        label = "还有 " + dayDelta + " 天";
        tone = dayDelta <= 7 ? "week" : "far";
      } else if (hours >= 24) {
        label = "今天";
        tone = "soon";
      } else {
        label = hours + " 小时后";
        tone = "soon";
      }
    }
    var parts;
    if (isToday) {
      parts = [pad2(at.getHours()) + ":" + pad2(at.getMinutes())];
    } else {
      parts = [(at.getMonth() + 1) + "月" + at.getDate() + "日 " + dayName(at.getDay() === 0 ? 7 : at.getDay()),
        pad2(at.getHours()) + ":" + pad2(at.getMinutes())];
    }
    if (c.examRoom) { parts.push(c.examRoom); }
    if (c.examSeat) { parts.push("座位 " + c.examSeat); }
    var more = (isToday && nx.todayCount > 1)
      ? '<span class="today-exam-more">今天还有 ' + nx.todayCount + ' 场</span>' : "";
    return '<div class="today-exam-card exam-' + tone + '">' +
      '<div class="today-exam-count">' + esc(label) + "</div>" +
      '<div class="today-exam-main"><span class="today-exam-dot"></span>' +
      '<span class="today-exam-course">' + esc(c.name) + "</span>" +
      '<span class="today-exam-title">' + title + "</span></div>" +
      '<div class="today-exam-sub">' + esc(parts.join(" · ")) + more + "</div></div>";
  }

  function currentNameFontSize() {
    if ((S.settings.fitMode || "fit") !== "free") { return 10.5; }
    var sizeMap = { compact: 9.5, normal: 10.5, cozy: 12 };
    return sizeMap[S.settings.rowDensity] || 10.5;
  }

  function computeRowH() {
    var periods = S.settings.periods || [];
    if ((S.settings.fitMode || "fit") === "free") {
      var freeMap = { compact: 50, normal: 64, cozy: 80 };
      return freeMap[S.settings.rowDensity] || 64;
    }
    var scrollEl = $("ttScroll");
    var avail = scrollEl ? scrollEl.clientHeight - 16 : 0;
    if (avail > 0 && periods.length > 0) {
      var zoom = currentZoom();
      var fit = Math.floor(avail / periods.length / zoom);
      return Math.min(84, Math.max(44, fit));
    }
    return 52;
  }

  var lastReflowRowH = -1;
  var reflowScheduled = false;

  function clearNewSel() {
    newSel = null;
    var el = document.querySelector(".g-new");
    if (el && el.parentNode) { el.parentNode.removeChild(el); }
    document.body.classList.remove("adjusting");
    var tip = document.getElementById("gNewTip");
    if (tip) { tip.remove(); }
  }

  function showNewSelHint() {
    try {
      if (!localStorage.getItem("ct.newsel.hint")) {
        localStorage.setItem("ct.newsel.hint", "1");
        toast("长按或用 ↑↓ 调整节数，点 ＋ 添加课程");
      }
    } catch (e) { }
  }

  function scheduleReflow() {
    if (reflowScheduled) { return; }
    reflowScheduled = true;
    requestAnimationFrame(function () {
      reflowScheduled = false;
      if (currentTab !== "timetable") { return; }
      var h = computeRowH();
      if (h > 0 && h !== lastReflowRowH) {
        lastReflowRowH = h;
        renderTimetable();
      }
    });
  }

  function openDiagnostics() {
    var rowH = computeRowH();
    var periods = S.settings.periods || [];
    var scrollEl = $("ttScroll");
    var lines = [
      "window.innerHeight: " + window.innerHeight,
      "documentElement.clientHeight: " + document.documentElement.clientHeight,
      "ttScroll.clientHeight: " + (scrollEl ? scrollEl.clientHeight : "n/a"),
      "ttScroll.offsetHeight: " + (scrollEl ? scrollEl.offsetHeight : "n/a"),
      "devicePixelRatio: " + window.devicePixelRatio,
      "rowH: " + rowH + " px",
      "periods.length: " + periods.length,
      "blockH 单节: " + (rowH - 4) + " px",
      "blockH 双节: " + (rowH * 2 - 4) + " px",
      "fitMode: " + (S.settings.fitMode || "fit"),
      "UA: " + navigator.userAgent
    ];
    var wrap = document.createElement("div");
    wrap.className = "diag-wrap";
    wrap.innerHTML = '<div class="diag-backdrop"></div>' +
      '<div class="diag-panel">' +
      '<div class="diag-title">布局诊断</div>' +
      '<pre class="diag-pre">' + esc(lines.join("\n")) + "</pre>" +
      '<button class="btn" id="diagClose">关闭</button></div>';
    document.body.appendChild(wrap);
    function close() {
      if (wrap.parentNode) { wrap.parentNode.removeChild(wrap); }
    }
    wrap.querySelector(".diag-backdrop").addEventListener("click", close);
    wrap.querySelector("#diagClose").addEventListener("click", close);
  }

  function renderAll() {
    renderTimetable();
    renderToday();
    renderMe();
  }

  function renderTimetable() {
    try { window.__rtCount = (window.__rtCount || 0) + 1; } catch (e) { }
    var days = visibleDays();
    var periods = S.settings.periods;
    var currentWk = Store.currentWeek(S);
    viewWeek = Math.min(Math.max(1, viewWeek), S.settings.totalWeeks);
    clearNewSel();

    $("weekLabel").textContent = "第 " + viewWeek + " 周";
    var ws = Store.weekStart(S, viewWeek);
    var we = Store.addDays(ws, days.length - 1);
    $("weekRange").textContent = (ws.getMonth() + 1) + "月" + ws.getDate() + "日-" + (we.getMonth() + 1) + "月" + we.getDate() + "日";
    var examBadge = document.getElementById("wkExamBadge");
    if (S.settings.examMode) {
      if (!examBadge) {
        examBadge = document.createElement("span");
        examBadge.id = "wkExamBadge";
        examBadge.className = "wk-exam-badge";
        examBadge.textContent = "考试周";
        var wkHost = $("wkBlock");
        if (wkHost) { wkHost.appendChild(examBadge); }
      }
    } else if (examBadge && examBadge.parentNode) {
      examBadge.parentNode.removeChild(examBadge);
    }

    var grid = $("ttGrid");
    var oldVac = document.querySelector(".vacation-overlay");
    if (oldVac && oldVac.parentNode) { oldVac.parentNode.removeChild(oldVac); }
    var rowH = computeRowH();
    grid.classList.toggle("gd-lines", S.settings.showGridLines === true);
    lastReflowRowH = rowH;
    var gridCols = "46px repeat(" + days.length + ", 1fr)";
    grid.style.gridTemplateColumns = gridCols;
    grid.style.gridTemplateRows = "repeat(" + periods.length + ", " + rowH + "px)";

    var tHead = $("ttHead");
    if (tHead) {
      var headHtml = '<div class="g-corner"></div>';
      var now = new Date();
      days.forEach(function (day, i) {
        var d = Store.addDays(ws, day - 1);
        var isToday = (viewWeek === currentWk) && (day === todayDayIndex(now));
        headHtml += '<div class="g-day' + (isToday ? " today today-" + (S.settings.todayStyle || "bg") : "") + '">' +
          '<span class="g-day-name">' + dayName(day) + "</span>" +
          '<span class="g-day-date">' + d.getDate() + "</span></div>";
      });
      tHead.style.gridTemplateColumns = gridCols;
      tHead.innerHTML = headHtml;
    }

    var html = "";
    periods.forEach(function (p, pi) {
      html += '<div class="g-time" style="grid-row:' + (pi + 1) + ';grid-column:1;">' +
        '<span class="g-time-num">' + (pi + 1) + "</span>" +
        '<span class="g-time-txt">' + esc(p.start) + "</span>" +
        (S.settings.showEndTime !== false ? '<span class="g-time-end">' + esc(p.end) + "</span>" : "") + "</div>";
      days.forEach(function (day, di) {
        html += '<div class="g-cell' + ((pi + 1) % 2 === 0 ? " even" : "") + '" style="grid-row:' + (pi + 1) + ';grid-column:' + (di + 2) +
          ';" data-day="' + day + '" data-period="' + (pi + 1) + '"></div>';
      });
    });

    var inWeek = [];
    S.courses.forEach(function (c) {
      if (days.indexOf(c.day) < 0) { return; }
      if ((c.weeks || []).indexOf(viewWeek) < 0) { return; }
      if (S.settings.examMode && !c.hasExam) { return; }
      inWeek.push(c);
    });

    function blockHtml(c) {
      var col = days.indexOf(c.day) + 2;
      if (col < 2) { return ""; }
      var start = Math.max(1, Math.min(c.start, periods.length));
      var end = Math.max(start, Math.min(c.end, periods.length));
      var span = end - start + 1;
      var blockH = rowH * span - 4;
      var zoom = currentZoom();
      var nameFs = currentNameFontSize();
      var clampLines = Math.max(1, Math.min(3, Math.floor((blockH - 6) / (nameFs * zoom * courseLineHeightFactor()))));
      var showLoc = S.settings.showLocation !== false && c.location && blockH >= 60;
      var showTeacher = S.settings.showTeacher !== false && c.teacher && blockH >= 78;
      var locClass = blockH >= 78 ? " two" : "";
      var globalTextColor = getGlobalCourseTextColor();
      var inkClass = !globalTextColor && courseBlockNeedsInk(c) ? " g-course-ink" : "";
      var textClass = globalTextColor ? " g-course-text-custom" : "";
      var textStyle = globalTextColor ? ";--course-text:" + globalTextColor : "";
      return '<div class="g-course' + inkClass + textClass + '" data-id="' + esc(c.id) + '" style="grid-row:' +
        start + "/" + (end + 1) + ";grid-column:" + col + ";background:" + esc(hexToRgba(getCourseDisplayColor(c), S.settings.courseOpacity)) + textStyle + ';">' +
        (c.hasExam && c.examDate ? '<span class="g-course-exam-dot"></span>' : "") +
        '<div class="g-course-name" style="-webkit-line-clamp:' + clampLines + ';">' + wrapDigits(c.name) + "</div>" +
        (showLoc ? '<div class="g-course-loc' + locClass + '">' + formatLocationLines(c.location) + "</div>" : "") +
        (showTeacher ? '<div class="g-course-teacher">' + esc(c.teacher) + "</div>" : "") +
        "</div>";
    }

    if (!S.settings.vacationMode) {
      inWeek.forEach(function (c) { html += blockHtml(c); });
    }

    grid.innerHTML = html;

    if (S.settings.vacationMode) {
      var vac = document.createElement("div");
      vac.className = "vacation-overlay";
      vac.innerHTML = '<div class="vacation-card"><div class="vacation-title">假期中 · 本周无课</div>' +
        '<button class="btn" id="vacationOffBtn" style="width:auto;height:38px;padding:0 16px;margin-top:14px">关闭假期模式</button></div>';
      var scrollHost = $("ttScroll");
      if (scrollHost) { scrollHost.appendChild(vac); }
      var offBtn = vac.querySelector("#vacationOffBtn");
      if (offBtn) {
        offBtn.addEventListener("click", function (ev) {
          ev.stopPropagation();
          S.settings.vacationMode = false;
          if (!Store.save(S)) { return; }
          renderAll();
          toast("已关闭假期模式");
        });
      }
    } else if (S.settings.examMode && inWeek.length === 0) {
      var examEmpty = document.createElement("div");
      examEmpty.className = "vacation-overlay";
      examEmpty.innerHTML = '<div class="vacation-card"><div class="vacation-title">本周没有考试安排</div></div>';
      var host2 = $("ttScroll");
      if (host2) { host2.appendChild(examEmpty); }
    }

    var newWrap = null;

    function updateNewSelGeometry() {
      if (!newWrap || !newSel) { return; }
      newWrap.style.gridRow = newSel.start + "/" + (newSel.end + 1);
    }

    function removeNewSelEl() {
      if (newWrap && newWrap.parentNode) { newWrap.parentNode.removeChild(newWrap); }
      newWrap = null;
    }

    function renderNewSel() {
      if (!newSel) { return; }
      var col = days.indexOf(newSel.day) + 2;
      if (col < 2) { newSel = null; return; }
      removeNewSelEl();
      var el = document.createElement("div");
      el.className = "g-new";
      el.style.gridRow = newSel.start + "/" + (newSel.end + 1);
      el.style.gridColumn = String(col);
      el.innerHTML = '<button class="g-new-plus" aria-label="添加课程">＋</button>';
      var selHost = $("ttGrid") || grid;
      selHost.appendChild(el);
      newWrap = el;

      el.addEventListener("click", function (ev) {
        ev.stopPropagation();
        if (suppressClick) { return; }
        if (!newSel) { return; }
        var picked = { day: newSel.day, start: newSel.start, end: newSel.end };
        clearNewSel();
        openCourseEditor(null, picked);
      });


      var arming = false;
      var dragActive = false;
      var armStartX = 0;
      var armStartY = 0;
      var dragStartY = 0;
      var dragBaseStart = 1;
      var dragBaseEnd = 0;
      var dragMode = null;
      var dragRowPx = 24;
      var holdTimer = null;
      var pressStartTime = 0;
      var lastX = 0;
      var lastY = 0;

      function cancelHold() {
        if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
      }

      function updateDragTip() {
        var tip = document.getElementById("gNewTip");
        if (tip && newSel) {
          tip.textContent = "第 " + newSel.start + "–" + newSel.end + " 节";
        }
      }

      function showDragTip() {
        var tip = document.getElementById("gNewTip");
        if (!tip) {
          tip = document.createElement("div");
          tip.id = "gNewTip";
          tip.className = "g-new-tip";
          document.body.appendChild(tip);
        }
        updateDragTip();
        tip.classList.add("show");
      }

      function hideDragTip() {
        var tip = document.getElementById("gNewTip");
        if (tip) { tip.classList.remove("show"); }
      }

      function activateDrag() {
        if (dragActive) { return; }
        cancelHold();
        dragActive = true;
        dragStartY = armStartY;
        dragBaseStart = newSel ? newSel.start : 1;
        dragBaseEnd = newSel ? newSel.end : 1;
        dragMode = null;
        dragRowPx = Math.max(10, computeRowH() * currentZoom() * 0.55);
        suppressClick = true;
        document.body.classList.add("adjusting");
        el.classList.add("drag-active");
        showDragTip();
        try {
          if (!localStorage.getItem("ct.newsel.draghint")) {
            localStorage.setItem("ct.newsel.draghint", "1");
          }
        } catch (e) { }
      }

      function moveDrag(y) {
        if (!dragActive || !newSel) { return; }
        var delta = Math.round((y - dragStartY) / dragRowPx);
        if (dragMode === null && Math.abs(delta) >= 1) {
          dragMode = delta < 0 ? "up" : "down";
        }
        var nextStart = dragBaseStart;
        var nextEnd = dragBaseEnd;
        // 锚点锁定：首次方向决定本次拖动的锚点，之后不翻转
        // up：底部(baseEnd)固定，仅 start ∈ [1, baseStart]；down：顶部(baseStart)固定，仅 end ∈ [baseEnd, periods.length]
        if (dragMode === "up") {
          nextStart = Math.max(1, Math.min(dragBaseStart, dragBaseStart + delta));
        } else if (dragMode === "down") {
          nextEnd = Math.min(periods.length, Math.max(dragBaseEnd, dragBaseEnd + delta));
        }
        if (nextStart !== newSel.start || nextEnd !== newSel.end) {
          newSel.start = nextStart;
          newSel.end = nextEnd;
          updateNewSelGeometry();
          updateDragTip();
        }
      }

      function unbindGlobalDrag() {
        document.removeEventListener("touchmove", onDocTouchMove);
        document.removeEventListener("touchend", onDocTouchEnd);
        document.removeEventListener("touchcancel", onDocTouchEnd);
        document.removeEventListener("mousemove", onDocMouseMove);
        document.removeEventListener("mouseup", onDocMouseUp);
      }

      function exitDrag() {
        cancelHold();
        dragActive = false;
        arming = false;
        dragMode = null;
        document.body.classList.remove("adjusting");
        el.classList.remove("drag-active", "dragging");
        hideDragTip();
        unbindGlobalDrag();
        suppressClick = true;
        setTimeout(function () { suppressClick = false; }, 250);
      }

      function onDocMove(clientX, clientY) {
        if (!arming && !dragActive) { return false; }
        lastX = clientX;
        lastY = clientY;
        var dx = clientX - armStartX;
        var dy = clientY - armStartY;
        var adx = Math.abs(dx);
        var ady = Math.abs(dy);
        if (dragActive) {
          moveDrag(clientY);
          return true;
        }
        if (ady > 10 && ady > adx) {
          activateDrag();
          moveDrag(clientY);
          return true;
        }
        if (adx > 10 && adx >= ady) {
          cancelHold();
          arming = false;
          unbindGlobalDrag();
          return false;
        }
        return false;
      }

      function onDocTouchMove(ev) {
        var t = ev.touches && ev.touches[0] ? ev.touches[0] : null;
        if (!t) { return; }
        if (onDocMove(t.clientX, t.clientY)) {
          ev.preventDefault();
        }
      }
      function finishPress() {
        cancelHold();
        arming = false;
        if (dragActive) {
          exitDrag();
        } else {
          unbindGlobalDrag();
        }
      }
      function onDocTouchEnd() {
        finishPress();
      }
      function onDocMouseMove(ev) {
        if (onDocMove(ev.clientX, ev.clientY)) {
          ev.preventDefault();
        }
      }
      function onDocMouseUp() {
        finishPress();
      }

      function bindGlobalDrag() {
        document.addEventListener("touchmove", onDocTouchMove, { passive: false });
        document.addEventListener("touchend", onDocTouchEnd);
        document.addEventListener("touchcancel", onDocTouchEnd);
        document.addEventListener("mousemove", onDocMouseMove);
        document.addEventListener("mouseup", onDocMouseUp);
      }

      function armPress(x, y) {
        cancelHold();
        arming = true;
        armStartX = x;
        armStartY = y;
        lastX = x;
        lastY = y;
        pressStartTime = Date.now();
        dragStartY = y;
        dragBaseStart = newSel ? newSel.start : 1;
        dragBaseEnd = newSel ? newSel.end : 1;
        bindGlobalDrag();
        holdTimer = setTimeout(function () {
          holdTimer = null;
          activateDrag();
        }, 300);
      }

      el.addEventListener("touchstart", function (ev) {
        var t = ev.touches[0];
        armPress(t.clientX, t.clientY);
      }, { passive: true });
      el.addEventListener("mousedown", function (ev) {
        ev.preventDefault();
        armPress(ev.clientX, ev.clientY);
      });
      el.addEventListener("contextmenu", function (ev) { ev.preventDefault(); });

      showNewSelHint();
    }

    grid.onclick = function (e) {
      if (e.target.closest(".g-new") || e.target.closest(".g-course")) { return; }
      var cell = e.target.closest(".g-cell");
      if (!cell) {
        clearNewSel();
        return;
      }
      var day = parseInt(cell.dataset.day, 10);
      var period = parseInt(cell.dataset.period, 10);
      if (!newSel || newSel.day !== day || newSel.start !== period) {
        newSel = { day: day, start: period, end: period };
      }
      renderNewSel();
    };
    grid.querySelectorAll(".g-course").forEach(function (el) {
      el.addEventListener("click", function (ev) {
        ev.stopPropagation();
        clearNewSel();
        var c = S.courses.filter(function (x) { return x.id === el.dataset.id; })[0];
        if (c) { openCourseDetail(c); }
      });
    });
    bindSwipe();
    scheduleReflow();
  }

  function bindTabbarSwipe() {
    var tabbar = document.querySelector(".tabbar");
    if (!tabbar || tabbar.__tabSwipeBound) { return; }
    tabbar.__tabSwipeBound = true;
    var capsule = document.getElementById("tabCapsule");
    var drag = null;
    var capsuleTimer = 0;
    var capsuleAnim = null;
    var rafFn = window.requestAnimationFrame || function (cb) { return setTimeout(cb, 16); };
    var cafFn = window.cancelAnimationFrame || function (id) { clearTimeout(id); };
    var tabs = Array.prototype.slice.call(tabbar.querySelectorAll(".tab-item"));

    function cancelCapsuleTimer() {
      if (capsuleTimer) { clearTimeout(capsuleTimer); capsuleTimer = 0; }
    }
    function cancelCapsuleAnim() {
      if (capsuleAnim) {
        var a = capsuleAnim;
        capsuleAnim = null;
        try { if (a.cancel) { a.cancel(); } } catch (err) { }
      }
    }
    function resetCapsuleStyles() {
      if (!capsule) { return; }
      capsule.style.transition = "";
      capsule.style.transform = "";
      capsule.style.opacity = "";
      capsule.style.transformOrigin = "";
    }
    function tabAt(x) {
      if (!drag || !drag.tabRects) { return null; }
      var rs = drag.tabRects;
      for (var i = 0; i < rs.length; i++) {
        if (x >= rs[i].left && x <= rs[i].right) { return rs[i].tab; }
      }
      return null;
    }
    function capsuleX(clientX) {
      var x = clientX - drag.barLeft - drag.capW / 2;
      var maxX = Math.max(0, drag.barW - drag.capW);
      return Math.max(0, Math.min(maxX, x));
    }
    function placeCapsule(clientX) {
      if (!capsule || !drag) { return; }
      cancelCapsuleTimer();
      cancelCapsuleAnim();
      var x = capsuleX(clientX);
      drag.tx = x;
      capsule.style.transition = "none";
      capsule.style.transform = "translate3d(" + x + "px, 0, 0) scale(1)";
      capsule.style.opacity = "1";
    }
    function playCapsuleEntry(x0, x, originX) {
      if (!capsule) { return; }
      capsule.style.transition = "none";
      capsule.style.transformOrigin = originX + "px 50%";
      capsule.style.transform = "translate3d(" + x0 + "px, 0, 0) scale(.15)";
      capsule.style.opacity = "0";
      if (!prefersReducedMotion() && typeof capsule.animate === "function") {
        try {
          var anim = capsule.animate([
            { transform: "translate3d(" + x0 + "px, 0, 0) scale(.15)", opacity: 0 },
            { transform: "translate3d(" + x + "px, 0, 0) scale(1.05)", opacity: 1, offset: 0.75 },
            { transform: "translate3d(" + x + "px, 0, 0) scale(1)", opacity: 1 }
          ], { duration: 260, easing: "cubic-bezier(.2,.8,.3,1)" });
          capsuleAnim = anim || null;
          if (anim) {
            anim.onfinish = function () {
              if (capsuleAnim === anim) { capsuleAnim = null; }
              if (drag && drag.moved && capsule) {
                capsule.style.transition = "none";
                capsule.style.transform = "translate3d(" + x + "px, 0, 0) scale(1)";
                capsule.style.opacity = "1";
              }
            };
          } else {
            capsule.style.transform = "translate3d(" + x + "px, 0, 0) scale(1)";
            capsule.style.opacity = "1";
          }
          return;
        } catch (err) {
          capsuleAnim = null;
        }
      }
      void capsule.offsetWidth;
      capsule.style.transition = "transform .24s cubic-bezier(.2,.8,.3,1), opacity .24s ease-out";
      capsule.style.transform = "translate3d(" + x + "px, 0, 0) scale(1)";
      capsule.style.opacity = "1";
      capsuleTimer = setTimeout(function () {
        capsuleTimer = 0;
        if (drag && drag.moved && capsule) {
          capsule.style.transition = "none";
          capsule.style.transform = "translate3d(" + drag.tx + "px, 0, 0) scale(1)";
          capsule.style.opacity = "1";
        }
      }, 260);
    }
    tabbar.addEventListener("pointerdown", function (e) {
      var target = e.target && e.target.closest ? e.target.closest(".tab-item") : null;
      if (!target) { return; }
      cancelCapsuleTimer();
      cancelCapsuleAnim();
      tabbar.classList.remove("tabbar-swiping");
      drag = { pointerId: e.pointerId, startX: e.clientX, moved: false, pendingX: null, raf: 0, lightSwitched: false };
      try { if (tabbar.setPointerCapture) { tabbar.setPointerCapture(e.pointerId); } } catch (err) { }
      tabbar.classList.add("tabbar-dragging");
      var br = tabbar.getBoundingClientRect();
      drag.tabRects = tabs.map(function (t) {
        var r = t.getBoundingClientRect();
        return { tab: t.dataset.tab, left: r.left, right: r.right, center: r.left + r.width / 2 };
      });
      if (capsule) {
        var targetRect = null;
        for (var i = 0; i < drag.tabRects.length; i++) {
          if (drag.tabRects[i].tab === target.dataset.tab) { targetRect = drag.tabRects[i]; break; }
        }
        var barLeft = br.left || 0;
        var barW = br.width || tabbar.clientWidth || tabbar.offsetWidth || 0;
        var tabW = targetRect ? (targetRect.right - targetRect.left) : (target.offsetWidth || 0);
        var capW = Math.max(0, tabW - 16);
        drag.barLeft = barLeft;
        drag.barW = barW;
        drag.capW = capW;
        capsule.style.width = capW + "px";
        capsule.style.transition = "none";
        capsule.style.opacity = "0";
        var maxX = Math.max(0, barW - capW);
        var x = e.clientX - barLeft - capW / 2;
        x = Math.max(0, Math.min(maxX, x));
        drag.tx = x;
        capsule.style.transform = "translate3d(" + x + "px, 0, 0) scale(.15)";
        var originX = e.clientX - (barLeft + x);
        originX = Math.max(0, Math.min(capW, originX));
        capsule.style.transformOrigin = originX + "px 50%";
      }
    });
    function flushDrag() {
      if (!drag) { return; }
      var clientX = drag.pendingX;
      drag.pendingX = null;
      if (typeof clientX !== "number") { return; }
      var entering = false;
      if (!drag.moved && Math.abs(clientX - drag.startX) > 4) {
        drag.moved = true;
        entering = true;
        cancelCapsuleTimer();
        cancelCapsuleAnim();
        if (capsule) {
          var maxX = Math.max(0, drag.barW - drag.capW);
          var x0 = drag.startX - drag.barLeft - drag.capW / 2;
          x0 = Math.max(0, Math.min(maxX, x0));
          var originX = drag.startX - (drag.barLeft + x0);
          originX = Math.max(0, Math.min(drag.capW, originX));
          var x = capsuleX(clientX);
          drag.tx = x;
          playCapsuleEntry(x0, x, originX);
        }
        tabbar.classList.add("tabbar-swiping");
      }
      if (drag.moved && !entering) { placeCapsule(clientX); }
      var tab = tabAt(clientX);
      if (tab && tab !== currentTab) {
        drag.lightSwitched = true;
        setTab(tab, { light: true });
      }
    }
    tabbar.addEventListener("pointermove", function (e) {
      if (!drag) { return; }
      if (e.pointerId !== undefined && e.pointerId !== drag.pointerId) { return; }
      drag.pendingX = e.clientX;
      if (!drag.raf) {
        drag.raf = rafFn(function () {
          if (!drag) { return; }
          drag.raf = 0;
          flushDrag();
        });
      }
    });
    function endDrag(e) {
      if (!drag) { return; }
      if (e && e.pointerId !== undefined && e.pointerId !== drag.pointerId) { return; }
      if (drag.raf) {
        cafFn(drag.raf);
        drag.raf = 0;
      }
      var pid = drag.pointerId;
      var wasMoved = drag.moved;
      var lightSwitched = drag.lightSwitched;
      cancelCapsuleTimer();
      cancelCapsuleAnim();
      if (lightSwitched) { setTab(currentTab); }
      if (wasMoved && capsule) {
        if (e && e.type === "pointerup" && typeof e.clientX === "number" && drag.capW !== undefined) {
          var tx = typeof drag.tx === "number" ? drag.tx : 0;
          var localX = e.clientX - (drag.barLeft + tx);
          localX = Math.max(0, Math.min(drag.capW, localX));
          capsule.style.transformOrigin = localX + "px 50%";
        }
        var targetX = typeof drag.tx === "number" ? drag.tx : 0;
        if (drag.capW !== undefined && drag.tabRects) {
          var targetRect = null;
          for (var i = 0; i < drag.tabRects.length; i++) {
            if (drag.tabRects[i].tab === currentTab) { targetRect = drag.tabRects[i]; break; }
          }
          if (targetRect) {
            var maxX = Math.max(0, drag.barW - drag.capW);
            targetX = targetRect.center - drag.barLeft - drag.capW / 2;
            targetX = Math.max(0, Math.min(maxX, targetX));
          }
        }
        drag.tx = targetX;
        capsule.style.transition = "transform .2s ease-out, opacity .2s ease-out";
        capsule.style.transform = "translate3d(" + targetX + "px, 0, 0) scale(.2)";
        capsule.style.opacity = "0";
        drag = null;
        try {
          if (tabbar.hasPointerCapture && tabbar.hasPointerCapture(pid)) {
            tabbar.releasePointerCapture(pid);
          }
        } catch (err) { }
        capsuleTimer = setTimeout(function () {
          capsuleTimer = 0;
          if (drag) { return; }
          tabbar.classList.remove("tabbar-swiping", "tabbar-dragging");
          resetCapsuleStyles();
        }, 220);
        return;
      }
      drag = null;
      try {
        if (tabbar.hasPointerCapture && tabbar.hasPointerCapture(pid)) {
          tabbar.releasePointerCapture(pid);
        }
      } catch (err) { }
      tabbar.classList.remove("tabbar-dragging", "tabbar-swiping");
      resetCapsuleStyles();
    }
    function flushBeforeEnd(e) {
      if (!drag) { return false; }
      if (e && e.pointerId !== undefined && e.pointerId !== drag.pointerId) { return false; }
      flushDrag();
      return true;
    }
    tabbar.addEventListener("pointerup", function (e) {
      if (!flushBeforeEnd(e)) { return; }
      endDrag(e);
    });
    tabbar.addEventListener("pointercancel", function (e) {
      if (!flushBeforeEnd(e)) { return; }
      endDrag(e);
    });
  }

  function bindSwipe() {
    var el = $("ttScroll");
    if (!el || el.__swipeBound) { return; }
    el.__swipeBound = true;
    var rafFn = window.requestAnimationFrame || function (cb) { return setTimeout(cb, 16); };
    var cafFn = window.cancelAnimationFrame || function (id) { clearTimeout(id); };
    var drag = {
      pointerId: null, startX: 0, startY: 0, lastX: 0, lastY: 0, startTime: 0,
      locked: false, raf: 0, pendingDx: 0, previewDir: 0,
      previewGrid: null, previewHead: null, previewW: 0, previewHeadW: 0, previewOverlays: []
    };
    function nowMs() {
      return (window.performance && typeof performance.now === "function") ? performance.now() : Date.now();
    }
    function removePreview() {
      if (drag.previewGrid && drag.previewGrid.parentNode) { drag.previewGrid.parentNode.removeChild(drag.previewGrid); }
      if (drag.previewHead && drag.previewHead.parentNode) { drag.previewHead.parentNode.removeChild(drag.previewHead); }
      if (drag.previewOverlays && drag.previewOverlays.length) {
        drag.previewOverlays.forEach(function (ov) {
          if (ov && ov.parentNode) { ov.parentNode.removeChild(ov); }
        });
      }
      if (weekPreviewGridEl === drag.previewGrid) { weekPreviewGridEl = null; }
      if (weekPreviewHeadEl === drag.previewHead) { weekPreviewHeadEl = null; }
      drag.previewDir = 0;
      drag.previewGrid = null;
      drag.previewHead = null;
      drag.previewW = 0;
      drag.previewHeadW = 0;
      drag.previewOverlays = [];
    }
    function buildPreview(dir) {
      removePreview();
      var grid = $("ttGrid");
      var scroll = $("ttScroll");
      var head = $("ttHead");
      if (!grid || !scroll) { return; }
      var rect = grid.getBoundingClientRect();
      var srect = scroll.getBoundingClientRect();
      var hrect = head ? head.getBoundingClientRect() : null;
      var headParent = head ? head.parentNode : null;
      var prect = headParent ? headParent.getBoundingClientRect() : null;
      var oldWeek = viewWeek;
      var labelEl = $("weekLabel");
      var rangeEl = $("weekRange");
      var snapLabel = labelEl ? labelEl.textContent : "";
      var snapRange = rangeEl ? rangeEl.textContent : "";
      var snapGridClass = grid.className;
      var snapGridStyle = grid.getAttribute("style");
      var snapGridOnclick = grid.onclick;
      var snapHeadClass = head ? head.className : "";
      var snapHeadStyle = head ? head.getAttribute("style") : null;
      var snapNewSel = newSel ? { day: newSel.day, start: newSel.start, end: newSel.end } : null;
      var snapGridNodes = [];
      while (grid.firstChild) { snapGridNodes.push(grid.removeChild(grid.firstChild)); }
      var snapHeadNodes = [];
      if (head) { while (head.firstChild) { snapHeadNodes.push(head.removeChild(head.firstChild)); } }
      var snapOverlays = [];
      Array.prototype.slice.call(document.querySelectorAll(".vacation-overlay")).forEach(function (ov) {
        snapOverlays.push({ node: ov, parent: ov.parentNode, next: ov.nextSibling });
      });
      snapOverlays.forEach(function (o) {
        if (o.parent) { try { o.parent.removeChild(o.node); } catch (e) { } }
      });
      viewWeek = oldWeek + dir;
      renderTimetable();
      var ng = grid.cloneNode(false);
      while (grid.firstChild) { ng.appendChild(grid.firstChild); }
      var nh = head ? head.cloneNode(false) : null;
      if (head && nh) {
        while (head.firstChild) { nh.appendChild(head.firstChild); }
      }
      suppressCourseEnterAnim(ng);
      var targetOverlays = Array.prototype.slice.call(document.querySelectorAll(".vacation-overlay"));
      viewWeek = oldWeek;
      targetOverlays.forEach(function (ov) {
        if (ov.parentNode) { ov.parentNode.removeChild(ov); }
      });
      snapOverlays.forEach(function (o) {
        if (!o.parent) { return; }
        if (o.next && o.next.parentNode === o.parent) { o.parent.insertBefore(o.node, o.next); }
        else { o.parent.appendChild(o.node); }
      });
      while (grid.firstChild) { grid.removeChild(grid.firstChild); }
      snapGridNodes.forEach(function (n) { grid.appendChild(n); });
      if (head) {
        while (head.firstChild) { head.removeChild(head.firstChild); }
        snapHeadNodes.forEach(function (n) { head.appendChild(n); });
      }
      grid.className = snapGridClass;
      if (snapGridStyle === null) { grid.removeAttribute("style"); }
      else { grid.setAttribute("style", snapGridStyle); }
      grid.onclick = snapGridOnclick;
      if (head) {
        head.className = snapHeadClass;
        if (snapHeadStyle === null) { head.removeAttribute("style"); }
        else { head.setAttribute("style", snapHeadStyle); }
      }
      if (labelEl) { labelEl.textContent = snapLabel; }
      if (rangeEl) { rangeEl.textContent = snapRange; }
      newSel = snapNewSel;
      ng.removeAttribute("id");
      ng.classList.remove("week-anim", "week-in-next", "week-in-prev", "week-snap", "week-dragging");
      ng.classList.add("week-ghost", "week-neighbor");
      ng.style.position = "absolute";
      ng.style.left = ((rect.left - srect.left) + scroll.scrollLeft) + "px";
      ng.style.top = ((rect.top - srect.top) + scroll.scrollTop) + "px";
      ng.style.width = rect.width + "px";
      ng.style.minWidth = "0px";
      ng.style.height = rect.height + "px";
      ng.style.margin = "0";
      ng.style.pointerEvents = "none";
      ng.style.zIndex = "2";
      ng.style.willChange = "transform";
      ng.style.transition = "none";
      scroll.appendChild(ng);
      var pw = rect.width;
      var phw = 0;
      if (nh && headParent && hrect && prect) {
        nh.removeAttribute("id");
        nh.classList.remove("week-anim", "week-in-next", "week-in-prev", "week-head-anim", "week-snap", "week-dragging");
        nh.classList.add("week-ghost", "week-neighbor");
        nh.style.position = "absolute";
        nh.style.left = ((hrect.left - prect.left) + headParent.scrollLeft) + "px";
        nh.style.top = ((hrect.top - prect.top) + headParent.scrollTop) + "px";
        nh.style.width = hrect.width + "px";
        nh.style.height = hrect.height + "px";
        nh.style.margin = "0";
        nh.style.pointerEvents = "none";
        nh.style.zIndex = "2";
        nh.style.willChange = "transform";
        nh.style.transition = "none";
        phw = hrect.width;
        headParent.appendChild(nh);
      }
      drag.previewDir = dir;
      drag.previewGrid = ng;
      drag.previewHead = nh;
      drag.previewW = pw;
      drag.previewHeadW = phw;
      drag.previewOverlays = targetOverlays;
      weekPreviewGridEl = ng;
      weekPreviewHeadEl = nh;
    }
    function applyDragTransform(dx) {
      var grid = $("ttGrid");
      var head = $("ttHead");
      if (grid) { grid.style.transform = "translate3d(" + dx + "px,0,0)"; }
      if (head) { head.style.transform = "translate3d(" + dx + "px,0,0)"; }
      if (drag.previewDir) {
        if (drag.previewGrid && drag.previewGrid.parentNode) {
          var pgx = (drag.previewDir > 0 ? drag.previewW : -drag.previewW) + dx;
          drag.previewGrid.style.transform = "translate3d(" + pgx + "px,0,0)";
        }
        if (drag.previewHead && drag.previewHead.parentNode) {
          var phx = (drag.previewDir > 0 ? drag.previewHeadW : -drag.previewHeadW) + dx;
          drag.previewHead.style.transform = "translate3d(" + phx + "px,0,0)";
        }
      }
    }
    function snapBack() {
      var grid = $("ttGrid");
      var head = $("ttHead");
      var targets = [grid, head].filter(function (x) { return !!x; });
      var previews = [];
      if (drag.previewGrid && drag.previewGrid.parentNode) { previews.push({ el: drag.previewGrid, w: drag.previewW }); }
      if (drag.previewHead && drag.previewHead.parentNode) { previews.push({ el: drag.previewHead, w: drag.previewHeadW }); }
      var dir = drag.previewDir;
      targets.forEach(function (t) {
        t.classList.add("week-snap");
        t.style.transform = "translate3d(0,0,0)";
      });
      previews.forEach(function (p) {
        p.el.style.transition = "transform .18s ease-out, opacity .18s ease-out";
        p.el.style.transform = "translate3d(" + (dir > 0 ? p.w : -p.w) + "px,0,0)";
        p.el.style.opacity = "0";
      });
      setTimeout(function () {
        targets.forEach(function (t) {
          t.classList.remove("week-snap");
          t.style.transform = "";
        });
        if (previews.length) { removePreview(); }
      }, 190);
    }
    function finishDrag(e, cancelled) {
      if (drag.pointerId === null) { return; }
      if (e && e.pointerId !== undefined && e.pointerId !== drag.pointerId) { return; }
      var dx = (e && e.clientX !== undefined ? e.clientX : drag.lastX) - drag.startX;
      var dt = Math.max(1, nowMs() - drag.startTime);
      var velocity = Math.abs(dx) / dt;
      var wasLocked = drag.locked;
      var pid = drag.pointerId;
      drag.pointerId = null;
      drag.locked = false;
      if (drag.raf) { cafFn(drag.raf); drag.raf = 0; }
      try {
        if (el.hasPointerCapture && el.hasPointerCapture(pid)) { el.releasePointerCapture(pid); }
      } catch (err) { }
      var grid = $("ttGrid");
      var head = $("ttHead");
      if (grid) { grid.classList.remove("week-dragging"); }
      if (head) { head.classList.remove("week-dragging"); }
      if (!wasLocked) { return; }
      var direction = dx < 0 ? 1 : -1;
      var target = viewWeek + direction;
      var outOfRange = target < 1 || target > S.settings.totalWeeks;
      if (!cancelled && !outOfRange && (Math.abs(dx) > 56 || velocity > 0.35)) {
        changeWeek(direction, {
          fromDx: dx,
          preview: {
            grid: drag.previewGrid,
            head: drag.previewHead,
            gridW: drag.previewW,
            headW: drag.previewHeadW,
            overlays: drag.previewOverlays || [],
            drag: drag
          }
        });
      } else {
        snapBack();
      }
    }
    el.addEventListener("pointerdown", function (e) {
      if (drag.pointerId !== null) { return; }
      if (weekAnimTimer) { settleWeekAnimation(); }
      if (e.pointerType === "mouse" && e.button !== 0) { return; }
      drag.pointerId = e.pointerId;
      drag.startX = e.clientX;
      drag.startY = e.clientY;
      drag.lastX = e.clientX;
      drag.lastY = e.clientY;
      drag.startTime = nowMs();
      drag.locked = false;
      drag.raf = 0;
      drag.pendingDx = 0;
    });
    el.addEventListener("pointermove", function (e) {
      if (drag.pointerId === null) { return; }
      if (e.pointerId !== undefined && e.pointerId !== drag.pointerId) { return; }
      var dx = e.clientX - drag.startX;
      var dy = e.clientY - drag.startY;
      if (!drag.locked) {
        if (Math.abs(dx) > Math.abs(dy) + 4) {
          drag.locked = true;
          try { el.setPointerCapture(drag.pointerId); } catch (err) { }
          var grid = $("ttGrid");
          var head = $("ttHead");
          if (grid) { grid.classList.add("week-dragging"); }
          if (head) { head.classList.add("week-dragging"); }
        } else if (Math.abs(dy) > Math.abs(dx) + 4) {
          drag.pointerId = null;
          return;
        } else {
          return;
        }
      }
      e.preventDefault();
      drag.lastX = e.clientX;
      drag.lastY = e.clientY;
      var boundary = (dx < 0 && viewWeek >= S.settings.totalWeeks) || (dx > 0 && viewWeek <= 1);
      var dir = dx < 0 ? 1 : -1;
      if (!prefersReducedMotion()) {
        if (boundary) {
          if (drag.previewDir) { removePreview(); }
        } else if (drag.previewDir !== dir) {
          buildPreview(dir);
        }
      } else if (drag.previewDir) {
        removePreview();
      }
      drag.pendingDx = prefersReducedMotion() ? 0 : (boundary ? dx * 0.3 : dx);
      if (!drag.raf) {
        drag.raf = rafFn(function () {
          drag.raf = 0;
          applyDragTransform(drag.pendingDx);
        });
      }
    }, { passive: false });
    el.addEventListener("pointerup", function (e) { finishDrag(e, false); });
    el.addEventListener("pointercancel", function (e) { finishDrag(e, true); });
  }

  // ============ 周次选择 ============
  function openWeekPicker() {
    var body = $("weekPickerBody");
    var currentWk = Store.currentWeek(S);
    var html = '<div class="week-picker-grid">';
    for (var w = 1; w <= S.settings.totalWeeks; w++) {
      var ws = Store.weekStart(S, w);
      var we = Store.addDays(ws, 6);
      var cls = "week-pick-item";
      if (w === currentWk) { cls += " current"; }
      if (w === viewWeek) { cls += " viewing"; }
      html += '<button class="' + cls + '" data-week="' + w + '"><div class="n">第' + w + "周</div>" +
        '<div class="r">' + Store.fmtMD(ws) + "-" + Store.fmtMD(we) + "</div></button>";
    }
    html += "</div>";
    body.innerHTML = html;
    body.querySelectorAll(".week-pick-item").forEach(function (btn) {
      btn.addEventListener("click", function () {
        viewWeek = parseInt(btn.dataset.week, 10);
        closeTopSheet();
        renderTimetable();
      });
    });
    openSheet("sheet-weeks");
  }

  // ============ 分享 ============
  function pad2(n) { return (n < 10 ? "0" : "") + n; }

  function shareTimetableImage() {
    if (!window.AndroidApp || typeof AndroidApp.shareTimetableImage !== "function") {
      toast("当前环境不支持分享");
      return;
    }
    var el = $("ttScroll");
    if (!el) { toast("分享失败：课表未就绪"); return; }
    var r = el.getBoundingClientRect();
    var payload = JSON.stringify({
      x: r.left, y: r.top, width: r.width, height: r.height,
      dpr: window.devicePixelRatio || 1
    });
    try {
      AndroidApp.shareTimetableImage(payload);
    } catch (e) {
      toast("分享失败：" + e.message);
    }
  }

  function shareCourseFile() {
    if (!window.AndroidApp || typeof AndroidApp.shareCourseFile !== "function") {
      toast("当前环境不支持分享");
      return;
    }
    var d = new Date();
    var name = "小猫课程表-" + d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()) + ".json";
    try {
      AndroidApp.shareCourseFile(name, JSON.stringify(S));
    } catch (e) {
      toast("分享失败：" + e.message);
    }
  }

  // ============ 更多面板 ============
  function moreIcon(name, size) {
    return (window.Skin && Skin.icon) ? Skin.icon(name, size || 20) : (ICONS[name] || "");
  }

  function openMoreSheet() {
    renderMoreSheet();
    openSheet("sheet-more");
  }

  function mpItem(id, iconSvg, label, sub) {
    return '<button class="mp-item" id="' + id + '">' +
      '<div class="mp-item-icon">' + iconSvg + "</div>" +
      '<div class="mp-item-label">' + esc(label) + "</div>" +
      (sub ? '<div class="mp-item-sub">' + esc(sub) + "</div>" : "") +
      "</button>";
  }

  function paintWeekRange() {
    var r = $("moreWeekRange");
    if (!r) { return; }
    var min = parseInt(r.min, 10);
    var max = parseInt(r.max, 10);
    var v = parseInt(r.value, 10);
    var p = max > min ? ((v - min) / (max - min)) * 100 : 0;
    r.style.backgroundImage = "linear-gradient(to right, var(--brand) 0%, var(--brand) " + p +
      "%, var(--card-2) " + p + "%, var(--card-2) 100%)";
  }

  function renderMoreSheet() {
    var totalWeeks = S.settings.totalWeeks;
    var offset = parseInt(S.settings.weekOffset, 10) || 0;
    var semName = (S.settings.semesterName || "").trim() || "未命名";
    var themeMode = S.settings.theme || "auto";
    var themeIcon = themeMode === "light" ? ICONS.sun : ICONS.moon;

    var html = '<div class="mp-section">' +
      '<div class="mp-head"><div class="mp-title">周数</div>' +
      '<button class="mp-link" id="moreWeekAdjust">' + (offset !== 0 ? "恢复自动" : "修改当前周") + "</button></div>" +
      '<input type="range" class="mp-range" id="moreWeekRange" min="1" max="' + totalWeeks +
      '" step="1" value="' + viewWeek + '">' +
      "</div>";

    html += '<div class="mp-section">' +
      '<div class="mp-head"><div class="mp-title">课表</div>' +
      '<div class="mp-links"><button class="mp-link" id="moreRename">重命名</button>' +
      '<button class="mp-link" id="moreManage">管理</button></div></div>' +
      '<button class="mp-table-card" id="moreTableCard">' +
      '<div class="mp-table-icon">✓</div>' +
      '<div class="mp-table-name">' + esc(semName) + "</div></button>" +
      "</div>";

    html += '<div class="mp-grid">' +
      mpItem("mpPeriods", moreIcon("clock"), "上课时间") +
      mpItem("mpSemester", moreIcon("book"), "课表设置") +
      mpItem("mpCourses", moreIcon("book"), "已添加课程", S.courses.length + " 门") +
      mpItem("mpStyle", moreIcon("palette"), "个性化") +
      mpItem("mpTheme", themeIcon, "夜间模式") +
      mpItem("mpAbout", moreIcon("info"), "关于") +
      "</div>";

    $("moreBody").innerHTML = html;
    paintWeekRange();

    var range = $("moreWeekRange");
    range.addEventListener("input", function () {
      viewWeek = Math.max(1, Math.min(totalWeeks, parseInt(range.value, 10) || viewWeek));
      renderTimetable();
      paintWeekRange();
    });

    $("moreWeekAdjust").addEventListener("click", function () {
      if (offset !== 0) {
        S.settings.weekOffset = 0;
        if (!Store.save(S)) { return; }
        renderTimetable();
        renderMoreSheet();
        toast("已恢复自动周数");
      } else {
        var derived = Store.derivedWeek(S);
        S.settings.weekOffset = Math.max(-40, Math.min(40, viewWeek - derived));
        if (!Store.save(S)) { return; }
        renderTimetable();
        renderMoreSheet();
        toast("已把第 " + viewWeek + " 周设为当前周");
      }
    });

    function bindNav(id, fn) {
      var el = $(id);
      if (el) {
        el.addEventListener("click", function () {
          closeTopSheet();
          fn();
        });
      }
    }
    bindNav("moreRename", openSemesterSettings);
    bindNav("moreManage", openSemesterSettings);
    bindNav("moreTableCard", openSemesterSettings);
    bindNav("mpPeriods", openPeriodSettings);
    bindNav("mpSemester", openSemesterSettings);
    bindNav("mpCourses", function () { setTab("me"); });
    bindNav("mpStyle", openStyleSheet);
    bindNav("mpAbout", openAbout);
    $("mpTheme").addEventListener("click", function () {
      var order = ["auto", "light", "dark"];
      var labels = { auto: "跟随系统", light: "浅色", dark: "深色" };
      var idx = order.indexOf(S.settings.theme);
      S.settings.theme = order[(idx + 1) % order.length];
      if (!Store.save(S)) { return; }
      applyTheme();
      renderMoreSheet();
      toast("已切换为" + labels[S.settings.theme]);
    });
  }

  
// ============ 课程详情 ============
  function openCourseDetail(course) {
    var periods = S.settings.periods;
    var st = periods[course.start - 1] ? periods[course.start - 1].start : "";
    var en = periods[course.end - 1] ? periods[course.end - 1].end : "";
    var html = "";
    html += '<div class="detail-hero" style="background:' + esc(getCourseDisplayColor(course)) + ';">' +
      '<div class="detail-hero-name">' + esc(course.name) + "</div>" +
      '<div class="detail-hero-time">' + dayName(course.day) + " · 第 " + course.start + "-" + course.end + " 节" +
      (st ? "（" + esc(st) + "-" + esc(en) + "）" : "") + "</div></div>";
    html += '<div class="detail-rows">';
    if (course.teacher) {
      html += '<div class="detail-row"><div class="k">教师</div><div class="v">' + esc(course.teacher) + "</div></div>";
    }
    if (course.location) {
      html += '<div class="detail-row"><div class="k">地点</div><div class="v">' + esc(course.location) + "</div></div>";
    }
    html += '<div class="detail-row"><div class="k">周次</div><div class="v">' + esc(weeksSummary(course.weeks)) + "</div></div>";
    html += '<div class="detail-row"><div class="k">节次</div><div class="v">第 ' + course.start + " - " + course.end + " 节</div></div>";
    if (course.hasExam && course.examDate) {
      var examParts = [course.examDate];
      if (course.examTime) { examParts.push(course.examTime); }
      if (course.examRoom) { examParts.push(course.examRoom); }
      if (course.examSeat) { examParts.push("座位 " + course.examSeat); }
      var exDate = new Date(course.examDate + "T00:00:00");
      var today0 = new Date(); today0.setHours(0, 0, 0, 0);
      var diffDays = Math.round((exDate.getTime() - today0.getTime()) / 86400000);
      var countdown = diffDays > 0 ? "距考试还有 " + diffDays + " 天" : (diffDays === 0 ? "今天考试" : "已结束");
      html += '<div class="detail-row"><div class="k">考试</div><div class="v">' + esc(examParts.join(" ")) +
        '<div class="detail-exam-countdown">' + esc(countdown) + "</div></div></div>";
    }
    html += "</div>";
    html += '<button class="btn" id="detailEdit">编辑课程</button>';
    html += '<button class="btn btn-danger" id="detailDelete">删除课程</button>';

    var occurrence = currentTab === "today" ? Store.currentWeek(S) : viewWeek;
    if (course.weeks.indexOf(occurrence) >= 0) {
      html += '<div class="image-actions"><button class="image-btn" id="changeOnce">调整第 ' + occurrence +
        ' 周</button><button class="image-btn" id="skipOnce">本周停课</button></div>';
    }
    $("detailBody").innerHTML = html;
    if ($("changeOnce")) {
      $("changeOnce").onclick = function () {
        closeTopSheet();
        var copy = Object.assign({}, course, { weeks:[occurrence] });
        if (course.weeks.length > 1) {
          Object.assign(copy,{hasExam:false,examDate:"",examTime:"",examRoom:"",examSeat:""});
        }
        openCourseEditor(copy, null, course);
      };
      $("skipOnce").onclick = function () {
        if (!window.confirm("取消第 " + occurrence + " 周的这次课？")) { return; }
        if (course.weeks.length === 1) {
          if (course.hasExam && !window.confirm("这是最后一次课，停课也会删除关联考试，是否继续？")) { return; }
          deleteCourseById(course.id); return;
        }
        course.weeks = course.weeks.filter(function (w) { return w !== occurrence; });
        if (Store.save(S)) { closeTopSheet(); renderAll(); toast("已停课，可从自动备份恢复"); }
      };
    }
    $("detailEdit").addEventListener("click", function () {
      closeTopSheet();
      openCourseEditor(course, null);
    });
    $("detailDelete").addEventListener("click", function () {
      deleteCourseById(course.id);
    });
    openSheet("sheet-detail");
  }

  function deleteCourseById(id) {
    var index = -1;
    for (var i = 0; i < S.courses.length; i++) {
      if (S.courses[i].id === id) { index = i; break; }
    }
    if (index < 0) { return null; }
    var course = S.courses[index];
    S.courses.splice(index, 1);

    if (!Store.save(S)) { return; }
    closeTopSheet();
    renderAll();
    toastAction("已删除「" + course.name + "」", "撤销", function () {
      var pos = Math.min(index, S.courses.length);
      S.courses.splice(pos, 0, course);

      if (!Store.save(S)) { return; }
      renderAll();
      toast("已撤销删除");
    }, 4000);
    return { index: index, course: course };
  }

  // ============ 课程编辑 ============
  function openCourseEditor(course, dft, original) {
    editingId = course ? course.id : null;
    var pcount = S.settings.periods.length;
    var totalWeeks = S.settings.totalWeeks;
    var sel = {
      day: course ? course.day : (dft && dft.day) || 1,
      start: course ? course.start : Math.min((dft && dft.start) || 1, pcount),
      end: course ? course.end : Math.min((dft && dft.end) || (((dft && dft.start) || 1) + 1), pcount),
      weeks: new Set(course ? course.weeks.slice() : Store.rangeWeeks(1, totalWeeks)),
      color: course ? course.color : Store.PALETTE[0],
      colorAuto: course ? course.colorAuto === true : false,
      hasExam: course ? course.hasExam === true : false,
      examDate: course ? (course.examDate || "") : "",
      examTime: course ? (course.examTime || "") : "",
      examRoom: course ? (course.examRoom || "") : "",
      examSeat: course ? (course.examSeat || "") : ""
    };
    if (sel.start > sel.end) { var tmp = sel.start; sel.start = sel.end; sel.end = tmp; }

    var html = "";
    html += '<div class="form-group"><div class="form-label">课程名称</div>' +
      '<input class="form-input" id="ceName" maxlength="40" placeholder="例如：高等数学" value="' + (course ? esc(course.name) : "") + '"></div>';
    html += '<div class="form-row">' +
      '<div class="form-group"><div class="form-label">教师</div><input class="form-input" id="ceTeacher" maxlength="30" placeholder="选填" value="' + (course ? esc(course.teacher) : "") + '"></div>' +
      '<div class="form-group"><div class="form-label">地点</div><input class="form-input" id="ceLocation" maxlength="40" placeholder="选填" value="' + (course ? esc(course.location) : "") + '"></div></div>';

    html += '<div class="form-group"><div class="form-label">星期</div><div class="chips" id="ceDayChips">';
    for (var d = 1; d <= 7; d++) {
      html += '<button class="chip' + (sel.day === d ? " active" : "") + '" data-day="' + d + '">' + dayName(d) + "</button>";
    }
    html += "</div></div>";

    html += '<div class="form-row">' +
      '<div class="form-group"><div class="form-label">开始节次</div><select class="form-select" id="ceStart"></select></div>' +
      '<div class="form-group"><div class="form-label">结束节次</div><select class="form-select" id="ceEnd"></select></div></div>';
    for (var p = 1; p <= pcount; p++) {
      // options filled below
    }

    html += '<div class="form-group"><div class="form-label">上课周次 <span class="muted" id="ceWeeksTip"></span></div>' +
      '<div class="chips" id="ceWeekPresets">' +
      '<button class="chip chip-sm" data-preset="all">全部周</button>' +
      '<button class="chip chip-sm" data-preset="odd">单周</button>' +
      '<button class="chip chip-sm" data-preset="even">双周</button>' +
      "</div>" +
      '<div class="week-grid" id="ceWeekGrid"></div></div>';

    html += '<div class="form-group"><div class="form-label">颜色</div><div class="color-grid" id="ceColors">';
    Store.PALETTE.forEach(function (color) {
      html += '<button class="color-cell' + (sel.color === color ? " active" : "") + '" data-color="' + color + '" style="background:' + color + ';"></button>';
    });
    html += "</div>";
    html += '<div class="form-row" style="margin-top:10px"><div class="form-group"><div class="form-label">自定义颜色</div>' +
      '<input type="color" class="accent-custom" id="ceColorCustom" value="' + (sel.colorAuto ? getAutoColor(course ? course.name : "") : sel.color) + '"></div>' +
      '<div class="form-group" style="display:flex;align-items:flex-end"><label class="check-row"><input type="checkbox" id="ceColorAuto" ' + (sel.colorAuto ? "checked" : "") + '><span>按课程名自动配色</span></label></div></div>';
    html += '<div class="form-tip">勾选自动配色后会按课程名稳定分配颜色；手动选择预设或自定义颜色会关闭自动配色。</div>';
    html += "</div>";

    html += '<div class="form-group"><div class="form-label">考试</div>' +
      '<label class="check-row"><input type="checkbox" id="ceHasExam" ' + (sel.hasExam ? "checked" : "") + '><span>这门课有考试</span></label>' +
      '<div id="ceExamFields" style="display:' + (sel.hasExam ? "block" : "none") + ';margin-top:8px">' +
      '<div class="form-row">' +
      '<div class="form-group"><div class="form-label">考试日期</div><input type="date" class="form-input" id="ceExamDate" value="' + esc(sel.examDate) + '"></div>' +
      '<div class="form-group"><div class="form-label">考试时间</div><input type="time" class="form-input" id="ceExamTime" value="' + esc(sel.examTime) + '"></div></div>' +
      '<div class="form-row">' +
      '<div class="form-group"><div class="form-label">考场</div><input class="form-input" id="ceExamRoom" maxlength="40" placeholder="选填" value="' + esc(sel.examRoom) + '"></div>' +
      '<div class="form-group"><div class="form-label">座位号</div><input class="form-input" id="ceExamSeat" maxlength="20" placeholder="选填" value="' + esc(sel.examSeat) + '"></div></div>' +
      '</div></div>';

    html += '<button class="btn" id="ceSave">保存</button>';

    $("editorTitle").textContent = course ? "编辑课程" : "添加课程";
    $("editorBody").innerHTML = html;

    var startSel = $("ceStart");
    var endSel = $("ceEnd");
    for (var i = 1; i <= pcount; i++) {
      var label = "第" + i + "节 " + S.settings.periods[i - 1].start;
      startSel.innerHTML += '<option value="' + i + '"' + (sel.start === i ? " selected" : "") + ">" + label + "</option>";
      endSel.innerHTML += '<option value="' + i + '"' + (sel.end === i ? " selected" : "") + ">" + label + "</option>";
    }

    $("ceDayChips").querySelectorAll(".chip").forEach(function (chip) {
      chip.addEventListener("click", function () {
        sel.day = parseInt(chip.dataset.day, 10);
        $("ceDayChips").querySelectorAll(".chip").forEach(function (c) { c.classList.remove("active"); });
        chip.classList.add("active");
      });
    });

    $("ceWeekPresets").querySelectorAll(".chip").forEach(function (chip) {
      chip.addEventListener("click", function () {
        var preset = chip.dataset.preset;
        var list = [];
        for (var w = 1; w <= totalWeeks; w++) {
          if (preset === "all") { list.push(w); }
          else if (preset === "odd" && w % 2 === 1) { list.push(w); }
          else if (preset === "even" && w % 2 === 0) { list.push(w); }
        }
        sel.weeks = new Set(list);
        paintWeekGrid();
      });
    });

    function syncColorEditorUI() {
      var custom = $("ceColorCustom");
      var auto = $("ceColorAuto");
      if (!custom || !auto) { return; }
      auto.checked = !!sel.colorAuto;
      custom.disabled = !!sel.colorAuto;
      var name = $("ceName") ? $("ceName").value.trim() : "";
      custom.value = sel.colorAuto ? getAutoColor(name) : sel.color;
      $("ceColors").querySelectorAll(".color-cell").forEach(function (c) {
        c.style.opacity = sel.colorAuto ? "0.35" : "1";
      });
    }

    $("ceColors").querySelectorAll(".color-cell").forEach(function (cell) {
      cell.addEventListener("click", function () {
        sel.colorAuto = false;
        sel.color = cell.dataset.color;
        $("ceColors").querySelectorAll(".color-cell").forEach(function (c) { c.classList.remove("active"); });
        cell.classList.add("active");
        syncColorEditorUI();
      });
    });

    $("ceColorCustom").addEventListener("input", function () {
      sel.colorAuto = false;
      sel.color = this.value;
      $("ceColors").querySelectorAll(".color-cell").forEach(function (c) { c.classList.remove("active"); });
      syncColorEditorUI();
    });
    $("ceColorAuto").addEventListener("change", function () {
      sel.colorAuto = this.checked;
      if (sel.colorAuto) {
        $("ceColors").querySelectorAll(".color-cell").forEach(function (c) { c.classList.remove("active"); });
      }
      syncColorEditorUI();
    });
    $("ceName").addEventListener("input", function () { if (sel.colorAuto) { syncColorEditorUI(); } });
    $("ceTeacher").addEventListener("input", function () { if (sel.colorAuto) { syncColorEditorUI(); } });
    syncColorEditorUI();

    $("ceHasExam").addEventListener("change", function () {
      sel.hasExam = this.checked;
      var fields = $("ceExamFields");
      if (fields) {
        fields.style.display = this.checked ? "block" : "none";
        if (this.checked && fields.scrollIntoView) {
          fields.scrollIntoView({ block: "nearest" });
        }
      }
    });

    function paintWeekGrid() {
      var grid = $("ceWeekGrid");
      var html2 = "";
      for (var w = 1; w <= totalWeeks; w++) {
        html2 += '<button class="week-cell' + (sel.weeks.has(w) ? " active" : "") + '" data-week="' + w + '">' + w + "</button>";
      }
      grid.innerHTML = html2;
      grid.querySelectorAll(".week-cell").forEach(function (cell) {
        cell.addEventListener("click", function () {
          var w = parseInt(cell.dataset.week, 10);
          if (sel.weeks.has(w)) { sel.weeks.delete(w); } else { sel.weeks.add(w); }
          paintWeekGrid();
        });
      });
      $("ceWeeksTip").textContent = "已选 " + sel.weeks.size + " 周";
    }
    paintWeekGrid();

    $("ceSave").addEventListener("click", function () {
      var name = $("ceName").value.trim();
      if (!name) { toast("请填写课程名称"); return; }
      var start = parseInt(startSel.value, 10);
      var end = parseInt(endSel.value, 10);
      if (start > end) { var t2 = start; start = end; end = t2; }
      if (!sel.weeks.size) { toast("请至少选择一周"); return; }
      var obj = {
        id: editingId || Store.uid(),
        name: name,
        teacher: $("ceTeacher").value.trim(),
        location: $("ceLocation").value.trim(),
        color: sel.color,
        colorAuto: !!sel.colorAuto,
        hasExam: !!($("ceHasExam") && $("ceHasExam").checked),
        examDate: $("ceExamDate") ? $("ceExamDate").value : "",
        examTime: $("ceExamTime") ? $("ceExamTime").value : "",
        examRoom: $("ceExamRoom") ? $("ceExamRoom").value.trim() : "",
        examSeat: $("ceExamSeat") ? $("ceExamSeat").value.trim() : "",
        day: sel.day,
        start: start,
        end: end,
        weeks: Array.from(sel.weeks).sort(function (a, b) { return a - b; })
      };
      if (original && obj.weeks.length !== 1) { toast("单次调课请只选一周"); return; }
      var clash = S.courses.find(function (c) {
        return (c.id !== editingId || (original && obj.weeks[0] !== course.weeks[0])) && c.day === obj.day && courseOverlap(c, obj) &&
          c.weeks.some(function (w) { return obj.weeks.indexOf(w) >= 0; });
      });
      if (clash && !window.confirm("与「" + clash.name + "」上课时间冲突，仍要保存吗？")) { return; }
      if (original && original.weeks.length > 1) {
        var source = S.courses.find(function (c) { return c.id === original.id; });
        if (!source) { toast("课表已变化，请重新打开课程"); return; }
        source.weeks = source.weeks.filter(function (w) { return w !== course.weeks[0]; });
        obj.id = Store.uid();
        S.courses.push(obj);
      } else if (editingId) {
        for (var idx = 0; idx < S.courses.length; idx++) {
          if (S.courses[idx].id === editingId) { S.courses[idx] = obj; break; }
        }
      } else {
        S.courses.push(obj);
      }

      if (!Store.save(S)) { return; }
      closeTopSheet();
      renderAll();
      toast(editingId ? "已保存" : "已添加课程");
    });

    openSheet("sheet-editor");
  }

  // ============ 今日页 ============
  function renderToday() {
    var now = new Date();
    var wk = Store.currentWeek(S);
    var dayIdx = todayDayIndex();
    $("todayDate").textContent = (now.getMonth() + 1) + "月" + now.getDate() + "日 · " + dayName(dayIdx);
    $("todayWeekLabel").textContent = "第 " + wk + " 周";
    var hello = $("todayHello");
    if (S.settings.nickname) {
      var h = now.getHours();
      var greet = h < 6 ? "夜深了" : h < 12 ? "早上好" : h < 18 ? "下午好" : "晚上好";
      hello.textContent = greet + "，" + S.settings.nickname;
      hello.classList.remove("hidden");
    } else {
      hello.textContent = "";
      hello.classList.add("hidden");
    }

    var periods = S.settings.periods;
    var actual = Store.derivedWeek(S) + (S.settings.weekOffset || 0);
    if (actual !== wk) { $("todayWeekLabel").textContent = actual < 1 ? "尚未开学" : "学期已结束"; }
    var list = S.courses.filter(function (c) {
      return actual === wk && c.day === dayIdx && (c.weeks || []).indexOf(wk) >= 0;
    }).sort(function (a, b) { return a.start - b.start; });

    var wrap = $("todayScroll");
    var todayStr = now.getFullYear() + "-" + pad2(now.getMonth() + 1) + "-" + pad2(now.getDate());
    var todayExams = examsOn(S.courses, todayStr);
    var upcomingToday = todayExams.filter(function (x) { return x.at.getTime() >= now.getTime(); });
    var nx = null;
    if (upcomingToday.length) {
      nx = { course: upcomingToday[0].course, at: upcomingToday[0].at, type: "today", todayCount: upcomingToday.length };
    } else {
      var future = nextExam(S.courses, now);
      if (future) { nx = { course: future.course, at: future.at, type: "next" }; }
    }
    var examCard = nx ? examCardHtml(nx, now) : "";
    if (S.settings.vacationMode) {
      wrap.innerHTML = examCard + '<div class="today-empty"><div class="big">—</div><div>假期中 · 本周无课</div></div>';
      return;
    }
    if (!list.length) {
      var emptyText = todayExams.length > 0
        ? "今天没有课，但有 " + todayExams.length + " 场考试"
        : "ฅ^•ﻌ•^ฅ　今天没有课程，好好休息";
      wrap.innerHTML = examCard + (S.settings.showEmptyHint !== false
        ? '<div class="today-empty"><div class="big">—</div><div>' + esc(emptyText) + '</div></div>'
        : '<div class="today-empty"></div>');
      return;
    }

    var nowMin = now.getHours() * 60 + now.getMinutes();
    var html = examCard;
    var nextAnnounced = false;

    list.forEach(function (c) {
      var st = periods[c.start - 1] ? periods[c.start - 1].start : "--:--";
      var en = periods[c.end - 1] ? periods[c.end - 1].end : "--:--";
      var sMin = timeToMin(st);
      var eMin = timeToMin(en);
      var status;
      var badge = "";
      if (nowMin >= eMin) {
        status = "ended";
        badge = '<span class="course-badge badge-ended">已结束</span>';
      } else if (nowMin >= sMin) {
        status = "ongoing";
        badge = '<span class="course-badge badge-ongoing">上课中</span>';
      } else {
        status = "upcoming";
        if (!nextAnnounced) {
          nextAnnounced = true;
          var left = sMin - nowMin;
          var txt = left >= 60 ? Math.floor(left / 60) + " 小时 " + (left % 60) + " 分钟" : left + " 分钟";
          html += '<div class="today-countdown">下一节课「' + esc(c.name) + '」将在 ' + txt + " 后开始（" + esc(st) + "）</div>";
          badge = '<span class="course-badge badge-upcoming">即将开始</span>';
        }
      }
      html += '<div class="course-card' + (status === "ongoing" ? " ongoing" : "") + '" data-id="' + esc(c.id) + '">' +
        '<div class="course-time-col"><div class="course-time-start">' + esc(st) + '</div><div class="course-time-end">' + esc(en) + "</div></div>" +
        '<div class="course-info">' +
        '<div class="course-name-row"><span class="course-color-dot" style="background:' + esc(getCourseDisplayColor(c)) + ';"></span>' +
        '<span class="course-name">' + esc(c.name) + "</span>" +
        (c.hasExam && c.examDate === todayStr
          ? '<span class="today-exam-tag">今日考试</span>' : "") + badge + "</div>" +
        '<div class="course-sub">' + (c.location ? formatLocationLines(c.location) : "未设置地点") + (c.teacher ? " · " + esc(c.teacher) : "") + "</div>" +
        '<div class="course-periods">第 ' + c.start + "-" + c.end + " 节 · " + esc(weeksSummary(c.weeks)) + "</div>" +
        "</div></div>";
    });

    wrap.innerHTML = html;
    wrap.querySelectorAll(".course-card").forEach(function (el) {
      el.addEventListener("click", function () {
        var c = S.courses.filter(function (x) { return x.id === el.dataset.id; })[0];
        if (c) { openCourseDetail(c); }
      });
    });
  }

  // ============ 我的页 ============
  function updateThemeThumb(animate, seg, withPop) {
    seg = seg || $("themeSeg");
    if (!seg) { return; }
    var thumb = seg.querySelector(".seg-thumb");
    var active = seg.querySelector("button.active");
    if (!thumb) { return; }
    if (!active) {
      thumb.style.opacity = "0";
      return;
    }
    thumb.style.opacity = "";
    if (!animate) { thumb.style.transition = "none"; }
    thumb.style.width = active.offsetWidth + "px";
    thumb.style.transform = "translateX(" + active.offsetLeft + "px)";
    if (!animate) {
      void thumb.offsetWidth;
      var raf = window.requestAnimationFrame || function (fn) { return setTimeout(fn, 0); };
      raf(function () {
        if (thumb.parentNode) { thumb.style.transition = ""; }
      });
    }
    if (animate && withPop && !prefersReducedMotion()) {
      if (seg.__thumbPopTimer) { clearTimeout(seg.__thumbPopTimer); }
      seg.__thumbPopTimer = setTimeout(function () {
        seg.__thumbPopTimer = null;
        if (!thumb.parentNode) { return; }
        thumb.classList.remove("thumb-pop");
        void thumb.offsetWidth;
        thumb.classList.add("thumb-pop");
        var done = function () {
          thumb.classList.remove("thumb-pop");
          thumb.removeEventListener("animationend", done);
        };
        thumb.addEventListener("animationend", done);
        setTimeout(done, 320);
      }, 300);
    }
  }

  function bindSegSlider(seg, opts) {
    if (!seg) { return; }
    opts = opts || {};
    var valueAttr = opts.valueAttr || "themeMode";
    var key = opts.key || "theme";
    var kind = opts.kind || (key === "theme" ? "theme" : "immediate");
    var thumb = seg.querySelector(".seg-thumb");
    var buttons = Array.prototype.slice.call(seg.querySelectorAll("button"));
    var SLOP = 8;
    var drag = null;
    var switchTimer = null;
    var rafFn = window.requestAnimationFrame || function (cb) { return setTimeout(cb, 16); };
    var cafFn = window.cancelAnimationFrame || function (id) { clearTimeout(id); };

    function geometry(btn) {
      var r = btn.getBoundingClientRect();
      if (r && (r.width > 0 || r.right > r.left)) {
        return { left: r.left, width: r.width, center: r.left + r.width / 2 };
      }
      var sr = seg.getBoundingClientRect();
      var left = (sr.left || 0) + (btn.offsetLeft || 0);
      var w = btn.offsetWidth || 0;
      return { left: left, width: w, center: left + w / 2 };
    }
    function segMetrics() {
      var r = seg.getBoundingClientRect();
      return {
        left: r.left || 0,
        width: r.width || seg.clientWidth || seg.offsetWidth || 0
      };
    }
    function selectMode(btn, x, y) {
      if (!btn) { return; }
      var val = btn.dataset[valueAttr];
      if (switchTimer) {
        clearTimeout(switchTimer);
        switchTimer = null;
      }
      var currentVal = key === "theme" ? (S.settings.theme || "auto") : S.settings[key];
      if (val === currentVal) {
        updateThemeThumb(false, seg);
        return;
      }
      buttons.forEach(function (b) { b.classList.toggle("active", b === btn); });
      updateThemeThumb(true, seg, true);
      var apply = function () {
        S.settings[key] = val;
        if (!Store.save(S)) { return; }
        if (key === "theme") { applyTheme(); } else { applyAppearance(isDarkNow()); }
        renderAll();
        if (opts.afterApply) { opts.afterApply(); }
      };
      if (kind === "theme") {
        switchTimer = setTimeout(function () {
          switchTimer = null;
          runThemeTransition(x, y, function () {
            S.settings.theme = val;
            if (!Store.save(S)) { return; }
            applyTheme();
            if (opts.afterApply) { opts.afterApply(); }
          });
        }, 230);
      } else if (kind === "fitMode") {
        switchTimer = setTimeout(function () {
          switchTimer = null;
          apply();
          openStyleSheet();
        }, 230);
      } else {
        apply();
      }
    }
    function nearestBtn(x) {
      var best = null;
      var bestDist = Infinity;
      buttons.forEach(function (b) {
        var g = geometry(b);
        if (g.width > 0 && x >= g.left && x <= g.left + g.width) {
          var d = Math.abs(g.center - x);
          if (d < bestDist) { bestDist = d; best = b; }
        }
      });
      if (best) { return best; }
      bestDist = Infinity;
      buttons.forEach(function (b) {
        var g = geometry(b);
        var d = Math.abs(g.center - x);
        if (d < bestDist) { bestDist = d; best = b; }
      });
      return best;
    }
    function applyDrag() {
      if (!drag) { return; }
      var x = drag.pendingX - drag.segLeft - drag.thumbW / 2;
      var maxX = Math.max(0, drag.segW - drag.thumbW);
      x = Math.max(0, Math.min(maxX, x));
      if (thumb) { thumb.style.transform = "translateX(" + x + "px) scale(1.05)"; }
      var hoverBtn = nearestBtn(drag.pendingX);
      buttons.forEach(function (b) { b.classList.toggle("seg-hover", b === hoverBtn); });
    }
    function endCleanup(state) {
      if (state && state.raf) { cafFn(state.raf); }
      seg.classList.remove("seg-dragging");
      buttons.forEach(function (b) { b.classList.remove("seg-hover"); });
      if (thumb) { thumb.style.transition = ""; }
      try {
        if (state && seg.hasPointerCapture && seg.hasPointerCapture(state.pointerId)) {
          seg.releasePointerCapture(state.pointerId);
        }
      } catch (err) { }
    }
    seg.addEventListener("pointerdown", function (e) {
      if (e.pointerType === "mouse" && e.button !== 0) { return; }
      if (drag) { return; }
      var active = seg.querySelector("button.active");
      var g = active ? geometry(active) : { width: 0 };
      var sm = segMetrics();
      drag = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        pendingX: e.clientX,
        segLeft: sm.left,
        segW: sm.width,
        thumbW: g.width || (active && active.offsetWidth) || 0,
        raf: 0,
        locked: false
      };
    });
    seg.addEventListener("pointermove", function (e) {
      if (!drag) { return; }
      if (e.pointerId !== undefined && e.pointerId !== drag.pointerId) { return; }
      if (!drag.locked) {
        var dx = e.clientX - drag.startX;
        var dy = e.clientY - drag.startY;
        if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) { return; }
        if (Math.abs(dx) > Math.abs(dy)) {
          drag.locked = true;
          try { if (seg.setPointerCapture) { seg.setPointerCapture(e.pointerId); } } catch (err) { }
          seg.classList.add("seg-dragging");
          if (thumb) { thumb.style.transition = "none"; }
        } else {
          drag = null;
          return;
        }
      }
      drag.pendingX = e.clientX;
      if (!drag.raf) {
        drag.raf = rafFn(function () {
          if (!drag) { return; }
          drag.raf = 0;
          applyDrag();
        });
      }
      e.preventDefault();
    }, { passive: false });
    seg.addEventListener("pointerup", function (e) {
      if (!drag) { return; }
      if (e.pointerId !== undefined && e.pointerId !== drag.pointerId) { return; }
      var state = drag;
      drag = null;
      var targetBtn = nearestBtn(e.clientX);
      endCleanup(state);
      if (targetBtn) { selectMode(targetBtn, e.clientX, e.clientY); } else { updateThemeThumb(true, seg); }
    });
    function cancelDrag(e) {
      if (!drag) { return; }
      if (e && e.type === "lostpointercapture" && e.target !== seg) { return; }
      if (e && e.type !== "lostpointercapture" && e.pointerId !== undefined && e.pointerId !== drag.pointerId) { return; }
      var state = drag;
      drag = null;
      endCleanup(state);
      updateThemeThumb(true, seg);
    }
    seg.addEventListener("pointercancel", cancelDrag);
    seg.addEventListener("lostpointercapture", cancelDrag);
    buttons.forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        if (e.detail !== 0) { return; }
        selectMode(btn, e.clientX, e.clientY);
      });
    });
  }

  function updateCalendarRowUI() {
    var on = !!S.settings.calendarAutoSync;
    var sw = $("calSwitch");
    if (sw) { sw.classList.toggle("on", on); }
    var sub = $("calSub") || document.querySelector("#meRowCalendar .me-row-sub");
    if (sub) {
      sub.textContent = on ? "已开启 · 每周一 01:00 自动写入系统日历" : "已关闭 · 每周一 01:00 自动写入系统日历";
    }
  }

  function renderMe() {
    var themeMode = S.settings.theme;

    var html = "";

    html += '<div class="group-label">课表</div><div class="group">';
    html += rowItem("book", "学期设置", S.settings.semesterName + " · 共 " + S.settings.totalWeeks + " 周", "meRowSemester");
    html += rowItem("clock", "作息时间", "共 " + S.settings.periods.length + " 节 · 可自定义起止时间", "meRowPeriods");
    html += rowItem("download", "教务系统导课", "树维 eams · 搜索 / 选择高校", "meRowJwImport");
    html += rowItem("info", "从文件导入课表", "支持 HTML / CSV / XLSX 导出文件", "meRowFileImport");
    html += "</div>";

    html += '<div class="group-label">通用</div><div class="group">';
    html += rowItem("palette", "个性化", "背景 · 圆角 · 昵称", "meRowStyle");
    html += '<div class="me-row theme-row"><div class="me-row-icon">' + ICONS.moon + '</div><div class="me-row-main"><div class="me-row-title">深色模式</div></div>' +
      '<div class="seg theme-slider" id="themeSeg"><span class="seg-thumb" aria-hidden="true"></span>' +
      '<button data-theme-mode="auto" class="' + (themeMode === "auto" ? "active" : "") + '">跟随系统</button>' +
      '<button data-theme-mode="light" class="' + (themeMode === "light" ? "active" : "") + '">浅色</button>' +
      '<button data-theme-mode="dark" class="' + (themeMode === "dark" ? "active" : "") + '">深色</button>' +
      '<button data-theme-mode="timed" class="' + (themeMode === "timed" ? "active" : "") + '">定时</button></div></div>';
    var calOn = !!S.settings.calendarAutoSync;
    html += '<div class="me-row cal-row" id="meRowCalendar"><div class="me-row-icon">' + ICONS.book + '</div>' +
      '<div class="me-row-main"><div class="me-row-title">每周一凌晨自动同步日历</div>' +
      '<div class="me-row-sub" id="calSub">' + (calOn ? "已开启 · 每周一 01:00 自动写入系统日历" : "已关闭 · 每周一 01:00 自动写入系统日历") + "</div></div>" +
      '<button class="switch' + (calOn ? " on" : "") + '" id="calSwitch" aria-label="每周一凌晨自动同步日历"></button></div>';
    html += rowItem("info", "学期管理与统计", "切换课表 · 查看冲突 · 日历提醒 · 减少动效", "meTools");
    html += rowItem("info", "备份与恢复", "导出完整数据 / 粘贴 JSON 恢复课程与学期", "meRowBackup");
  html += rowItem("info", "更新日志", "v1.1.0 · 课表管理与数据保护", "meRowChangelog");
  html += rowItem("info", "关于", "小猫课程表 v1.1.0 · 制作人：鹤唱曦凄", "meRowAbout");
    html += "</div>";

    var modeNote = S.settings.vacationMode ? "假期模式已开启" : (S.settings.focusMode ? "专注模式已开启" : "");
    if (modeNote) {
      html += '<div class="about-text" style="padding-bottom:4px">当前：' + esc(modeNote) + '</div>';
    }
    html += '<div class="about-text">所有课表数据仅保存在本机，无需联网即可使用。从文件导入课表在你的手机内完成解析，App 不会上传你的数据。</div>';
    html += '<div class="credit-text">制作人：鹤唱曦凄</div>';

    $("meScroll").innerHTML = html;

    function rowItem(icon, title, sub, id) {
      var iconSvg = (window.Skin && Skin.icon) ? Skin.icon(icon, 17) : (ICONS[icon] || "");
      return '<div class="me-row"' + (id ? ' id="' + id + '"' : "") + '>' +
        '<div class="me-row-icon">' + iconSvg + "</div>" +
        '<div class="me-row-main"><div class="me-row-title">' + esc(title) + "</div>" +
        '<div class="me-row-sub">' + esc(sub) + "</div></div>" +
        '<div class="me-row-arrow">›</div></div>';
    }

    var rowMap = {
      meRowSemester: openSemesterSettings,
      meRowPeriods: openPeriodSettings,
      meRowJwImport: startJwImport,
      meRowFileImport: openFileImportSheet,
      meRowStyle: openStyleSheet,
      meRowBackup: openBackupSheet,
      meTools: function () {
        TimetableTools.show(S, function () {
          viewWeek = Store.currentWeek(S);
          applyTheme(); renderAll();
        });
        openSheet("sheet-tools");
      },
      meRowChangelog: openChangelog,
      meRowAbout: openAbout
    };
    Object.keys(rowMap).forEach(function (id) {
      var el = $(id);
      if (el) { el.addEventListener("click", rowMap[id]); }
    });

    updateThemeThumb(false);
    bindSegSlider($("themeSeg"), { valueAttr: "themeMode", key: "theme", kind: "theme" });

    var calRow = $("meRowCalendar");
    if (calRow) {
      calRow.addEventListener("click", function () {
        if (!calendarSupported()) { toast("当前环境不支持系统日历"); return; }
        if (S.settings.calendarAutoSync) {
          S.settings.calendarAutoSync = false;
          if (!Store.save(S)) { return; }
          setAutoSync(false);
          updateCalendarRowUI();
          toast("已关闭每周自动同步日历");
          return;
        }
        withCalendarPermission(function (granted) {
          if (!granted) { toast("未获得日历权限，无法开启"); return; }
          S.settings.calendarAutoSync = true;
          if (!Store.save(S)) { return; }
          updateCalendarRowUI();
          var res = String(setAutoSync(true));
          if (res === "no_permission") {
            S.settings.calendarAutoSync = false;
            if (!Store.save(S)) { return; }
            updateCalendarRowUI();
            toast(calendarMsg(res));
            return;
          }
          if (res.indexOf("ok:") === 0) {
            toast("已开启，本周已同步 " + res.slice(3) + " 个日程，每周一凌晨自动更新");
          } else if (res === "no_data") {
            toast("已开启每周一凌晨自动同步日历");
          } else {
            toast(calendarMsg(res));
          }
        });
      });
    }
  }

  function startJwImport() {
    openSchoolPicker();
  }

  // ============ 高校选择 ============
  function openSchoolPicker() {
    var body = $("schoolsBody");
    body.innerHTML =
      '<div class="school-search-wrap"><div class="school-search">' +
      '<svg viewBox="0 0 24 24" width="17" height="17" fill="none"><circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="1.8"/><path d="M16.5 16.5L21 21" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>' +
      '<input id="schoolSearchInput" placeholder="搜索高校名称或域名，如：东北大学" autocomplete="off">' +
      "</div></div><div id=\"schoolList\"></div>";
    var input = $("schoolSearchInput");
    input.addEventListener("input", function () { renderSchoolList(input.value); });
    renderSchoolList("");
    openSheet("sheet-schools");
    setTimeout(function () { try { input.focus(); } catch (e) { } }, 350);
  }

  function getLastSchool() {
    try { return JSON.parse(localStorage.getItem("ct.lastSchool") || "null"); } catch (e) { return null; }
  }

  function renderSchoolList(query) {
    var list = $("schoolList");
    var all = window.UNIVERSITIES || [];
    var q = String(query || "").trim().toLowerCase();
    function match(s) {
      if (!q) { return true; }
      return s.name.toLowerCase().indexOf(q) >= 0 || String(s.host || "").indexOf(q) >= 0;
    }
    var NEUQ_NAME = "东北大学秦皇岛分校";
    var neuq = null;
    for (var i = 0; i < all.length; i++) {
      if (all[i].name === NEUQ_NAME) { neuq = all[i]; break; }
    }
    var eams = all.filter(function (s) { return s.type === "eams" && s.name !== NEUQ_NAME && match(s); });
    var others = all.filter(function (s) { return s.type !== "eams" && match(s); });

    function rowHtml(s, tag) {
      var sub = s.host ? esc(s.host) : "暂无内置地址 · 点击后自定义网址";
      return '<button class="school-row" data-name="' + esc(s.name) + '">' +
        '<div class="school-row-main"><div class="school-row-name">' + esc(s.name) +
        (tag === "eams" ? '<span class="school-tag eams">自动导入</span>' : "") +
        '</div><div class="school-row-host">' + sub + "</div></div>" +
        '<span class="me-row-arrow">›</span></button>';
    }

    var html = "";
    html += '<div class="school-section-title">常用入口</div>';
    html += '<button class="school-row" id="schoolCustomTop"><div class="school-row-main">' +
      '<div class="school-row-name">通过网址进入特定学校教务系统</div>' +
      '<div class="school-row-host">输入教务系统网址即可进入，如 https://jw.xxx.edu.cn</div></div>' +
      '<span class="me-row-arrow">›</span></button>';
    if (neuq) {
      html += rowHtml(neuq, "eams");
    }

    html += '<div class="school-custom-form hidden" id="schoolCustomForm">' +
      '<div class="form-group" style="margin-top:0"><div class="form-label">教务系统地址</div>' +
      '<input class="form-input" id="customSchoolUrl" placeholder="https://jw.example.edu.cn"></div>' +
      '<div class="form-group"><div class="form-label">学校名称（选填）</div>' +
      '<input class="form-input" id="customSchoolName" placeholder="我的大学"></div>' +
      '<label class="check-row"><input type="checkbox" id="customEams" checked><span>尝试自动导入（树维 EAMS 系教务系统）</span></label>' +
      '<button class="btn" id="customSchoolGo">进入教务系统</button></div>';

    if (eams.length) {
      html += '<div class="school-section-title">已适配自动导入 · 树维教务（' + eams.length + " 所）</div>";
      eams.forEach(function (s) { html += rowHtml(s, "eams"); });
    }
    if (others.length) {
      html += '<div class="school-section-title">更多高校 · 可进入教务系统（' + others.length + " 所）</div>";
      others.forEach(function (s) { html += rowHtml(s, ""); });
    }
    if (!eams.length && !others.length) {
      html += '<div class="school-empty">没有找到匹配的高校<br>可通过上方「通过网址进入」自定义教务地址</div>';
    }

    list.innerHTML = html;

    list.querySelectorAll(".school-row[data-name]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var name = btn.dataset.name;
        var school = null;
        for (var i2 = 0; i2 < all.length; i2++) {
          if (all[i2].name === name) { school = all[i2]; break; }
        }
        if (school) { openSchoolLogin(school); }
      });
    });

    $("schoolCustomTop").addEventListener("click", function () {
      var form = $("schoolCustomForm");
      form.classList.toggle("hidden");
      if (!form.classList.contains("hidden")) {
        try { form.scrollIntoView({ block: "nearest", behavior: "smooth" }); } catch (e) { }
      }
    });

    window.__openCustomUrlEntry = function (name) {
      var form = $("schoolCustomForm");
      if (!form) { return; }
      form.classList.remove("hidden");
      var nameInput = $("customSchoolName");
      if (nameInput && name) { nameInput.value = name; }
      try { $("customSchoolUrl").focus(); } catch (e) { }
    };

    $("customSchoolGo").addEventListener("click", function () {
      var url = $("customSchoolUrl").value.trim();
      if (!url) { toast("请填写教务系统地址"); return; }
      if (!/^https?:\/\//i.test(url)) { url = "https://" + url; }
      url = url.replace(/\/+$/, "");
      var name = $("customSchoolName").value.trim() || "自定义学校";
      var isEams = $("customEams").checked;
      openSchoolLogin({
        name: name,
        host: url.replace(/^https?:\/\//, "").split("/")[0],
        baseUrl: url,
        loginUrl: isEams ? url + "/eams/localLogin.action" : url,
        type: isEams ? "eams" : "other"
      });
    });
  }

  function openSchoolLogin(school) {
    if (!school) { return; }
    if (!school.baseUrl && !school.host && !school.loginUrl) {
      if (window.__openCustomUrlEntry) {
        window.__openCustomUrlEntry(school.name);
        toast("该校暂无内置地址，请输入教务系统网址");
      } else {
        toast("该校暂无内置教务地址");
      }
      return;
    }
    try { localStorage.setItem("ct.lastSchool", JSON.stringify(school)); } catch (e) { }
    closeAllSheets();
    try {
      if (window.AndroidApp && AndroidApp.startImportForSchool) {
        AndroidApp.startImportForSchool(JSON.stringify({
          name: school.name,
          baseUrl: school.baseUrl || ("https://" + school.host),
          loginUrl: school.loginUrl || ("https://" + school.host),
          type: school.type || "eams"
        }));
      } else {
        toast("请在 App 内使用教务导入功能");
      }
    } catch (e) {
      toast("无法启动教务系统：" + e.message);
    }
  }

  function startMockImport() {
    try {
      if (window.AndroidApp && AndroidApp.startMockImport) {
        AndroidApp.startMockImport();
      }
    } catch (e) {
      toast("无法启动模拟导入：" + e.message);
    }
  }

  function clearJwLogin() {
    try {
      if (window.AndroidApp && AndroidApp.clearJwCookies) {
        AndroidApp.clearJwCookies();
      } else {
        toast("请在 App 内使用");
      }
    } catch (e) { }
  }

  // ============ 学期设置 ============
  function openSemesterSettings() {
    var html = "";
    html += '<div class="form-group"><div class="form-label">学期名称</div>' +
      '<input class="form-input" id="stName" value="' + esc(S.settings.semesterName) + '"></div>';
    html += '<div class="form-group"><div class="form-label">开学日期（第 1 周周一）</div>' +
      '<input class="form-input" id="stStart" type="date" value="' + esc(S.settings.startDate) + '"></div>';
    html += '<div class="form-group"><div class="form-label">总周数</div>' +
      '<input class="form-input" id="stWeeks" type="number" min="1" max="40" value="' + S.settings.totalWeeks + '"></div>';
    html += '<div class="check-row"><input type="checkbox" id="stWeekend" ' + (S.settings.showWeekend ? "checked" : "") + '><span>显示周六、周日</span></div>';
    html += '<button class="btn" id="stSave">保存</button>';

    $("semesterBody").innerHTML = html;
    $("stSave").addEventListener("click", function () {
      var name = $("stName").value.trim() || S.settings.semesterName;
      var start = $("stStart").value;
      var weeks = parseInt($("stWeeks").value, 10);
      if (!isBackupDate(start) || Store.parseDate(start).getDay() !== 1) { toast("请选择第一周的周一"); return; }
      if (isNaN(weeks) || weeks < 1 || weeks > 40) { toast("总周数需在 1-40 之间"); return; }
      S.settings.semesterName = name;
      if (S.settings.startDate !== start) { S.settings.weekOffset = 0; }
      S.settings.startDate = start;
      S.settings.totalWeeks = weeks;
      S.settings.showWeekend = $("stWeekend").checked;
      viewWeek = Store.currentWeek(S);

      if (!Store.save(S)) { return; }
      closeTopSheet();
      renderAll();
      toast("已保存学期设置");
    });
    openSheet("sheet-semester");
  }

  // ============ 作息时间 ============
  function openPeriodSettings() {
    var periods = S.settings.periods;
    var html = '<div class="muted" style="padding:4px 2px 10px">每节课的起止时间可自定义，默认 12 节。</div>';
    html += '<div id="periodRows">';
    periods.forEach(function (p, i) {
      html += periodRowHtml(i, p);
    });
    html += "</div>";
    html += '<div class="btn-row" style="margin-top:12px">' +
      '<button class="btn btn-secondary" id="periodAdd" style="margin-top:0">添加一节</button>' +
      '<button class="btn btn-secondary" id="periodReset" style="margin-top:0">恢复默认</button></div>';
    html += '<button class="btn" id="periodSave">保存</button>';

    $("periodsBody").innerHTML = html;
    bindPeriodRowEvents();

    $("periodAdd").addEventListener("click", function () {
      var last = S.settings.periods[S.settings.periods.length - 1] || { start: "08:00", end: "08:50" };
      var next = { start: addMinutes(last.end, 10), end: addMinutes(last.start, 60) };
      S.settings.periods.push(next);
      $("periodRows").innerHTML = S.settings.periods.map(function (p, i) { return periodRowHtml(i, p); }).join("");
      bindPeriodRowEvents();
    });
    $("periodReset").addEventListener("click", function () {
      S.settings.periods = Store.defaultPeriods();
      $("periodRows").innerHTML = S.settings.periods.map(function (p, i) { return periodRowHtml(i, p); }).join("");
      bindPeriodRowEvents();
      toast("已恢复默认作息（12 节），记得保存");
    });
    $("periodSave").addEventListener("click", function () {
      var rows = $("periodRows").querySelectorAll(".period-row");
      var list = [];
      rows.forEach(function (row) {
        var start = row.querySelector(".p-start").value;
        var end = row.querySelector(".p-end").value;
        list.push({ start: start, end: end });
      });
      if (!list.length) { toast("至少保留一节课"); return; }
      S.settings.periods = list;

      if (!Store.save(S)) { return; }
      closeTopSheet();
      renderAll();
      toast("作息时间已保存");
    });
    openSheet("sheet-periods");
  }

  function periodRowHtml(i, p) {
    return '<div class="period-row"><span class="period-idx">第 ' + (i + 1) + ' 节</span>' +
      '<input class="period-input p-start" type="time" value="' + esc(p.start) + '">' +
      '<span class="period-sep">-</span>' +
      '<input class="period-input p-end" type="time" value="' + esc(p.end) + '"></div>';
  }

  function bindPeriodRowEvents() { }

  function addMinutes(t, delta) {
    var m = timeToMin(t) + delta;
    m = ((m % 1440) + 1440) % 1440;
    var h = Math.floor(m / 60);
    var mm = m % 60;
    return (h < 10 ? "0" + h : h) + ":" + (mm < 10 ? "0" + mm : mm);
  }

  // ============ 个性化 ============
  function styleSegRow(label, key, options) {
    var cur = S.settings[key];
    var html = '<div class="style-seg-row"><span class="lbl">' + esc(label) + '</span><div class="seg theme-slider" data-key="' + key + '"><span class="seg-thumb" aria-hidden="true"></span>';
    options.forEach(function (o) {
      html += '<button data-val="' + o[0] + '" class="' + (cur === o[0] ? "active" : "") + '">' + esc(o[1]) + "</button>";
    });
    html += "</div></div>";
    return html;
  }

  function styleGroupsState() {
    try { return JSON.parse(localStorage.getItem("ct.style.groups") || "{}") || {}; } catch (e) { return {}; }
  }

  function styleGroupOpen(id, title, defaultOpen) {
    var st = styleGroupsState();
    var open = st[id] !== undefined ? !!st[id] : !!defaultOpen;
    return '<div class="style-group' + (open ? " open" : "") + '" data-group="' + id + '">' +
      '<button class="style-group-head" data-group="' + id + '"><span>' + esc(title) + '</span>' +
      '<span class="style-group-arrow">' + (open ? "▾" : "▸") + "</span></button>" +
      '<div class="style-group-body">';
  }

  function styleGroupClose() {
    return "</div></div>";
  }

  function resetAppearance() {
    var st = S.settings;
    st.skin = "grad";
    st.bgTheme = "default";
    st.bgPattern = "none";
    st.bgDeco = "none";
    st.patternOpacity = 100;
    st.bgImage = "";
    st.bgImageOpacity = 34;
    st.bgImageBlur = 0;
    st.bgTintR = 100;
    st.bgTintG = 100;
    st.bgTintB = 100;
    st.bgSat = 100;
    st.bgBright = 100;
    st.bgPosX = 0;
    st.bgPosY = 0;
    st.bgScale = 100;
    st.courseOpacity = 0.8;
    st.courseTextColor = "auto";
    st.blockRadius = "m";
    st.fitMode = "fit";
    st.rowDensity = "normal";
    st.lineHeightScale = "normal";
    st.showGridLines = false;
    st.showEndTime = true;
    st.showEmptyHint = true;
    st.todayStyle = "bg";
    st.animations = true;
    st.periodTint = false;
    st.fontWeight = "medium";
    if (!Store.save(S)) { return; }
    applyTheme();
    renderAll();
    openStyleSheet();
    toast("已恢复默认外观");
  }

  var STYLE_WHITELIST = ["skin", "bgTheme", "bgPattern", "bgDeco", "patternOpacity",
    "courseOpacity", "courseTextColor", "blockRadius", "fitMode", "rowDensity", "lineHeightScale",
    "showGridLines", "showEndTime", "showEmptyHint", "todayStyle", "animations",
    "theme", "darkStart", "darkEnd"];

  var STYLE_PRESETS = [
    { id: "minimal-white", name: "极简白", desc: "干净白底 + 发丝网格", settings: {
      skin: "clean", bgTheme: "default", bgPattern: "none", courseOpacity: 0.85,
      blockRadius: "m", fitMode: "fit", rowDensity: "normal",
      lineHeightScale: "normal", showGridLines: false, todayStyle: "bg", animations: true } },
    { id: "paper", name: "纸感", desc: "暖白纸面 + 格线 + 宽松行距", settings: {
      skin: "grad", courseOpacity: 0.9, blockRadius: "s",
      lineHeightScale: "loose", showGridLines: true, todayStyle: "border" } },
    { id: "night-ink", name: "夜墨", desc: "深色墨蓝 + 紧凑感", settings: {
      skin: "clean", theme: "dark", courseOpacity: 0.75,
      blockRadius: "m", rowDensity: "compact" } },
    { id: "pixel-candy", name: "像素糖果", desc: "像素硬边 + 亮绿点缀", settings: {
      skin: "pixel", courseOpacity: 0.9, blockRadius: "s",
      showGridLines: true, todayStyle: "bold" } },
    { id: "fresh-blue", name: "清爽蓝", desc: "蓝调渐变 + 大圆角", settings: {
      skin: "grad", courseOpacity: 0.8, blockRadius: "l",
      rowDensity: "normal", showGridLines: false } }
  ];

  var MY_STYLE_KEY = "ct.custom.styles";

  function getMyStyles() {
    try {
      var arr = JSON.parse(localStorage.getItem(MY_STYLE_KEY) || "[]");
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }

  function saveMyStyles(arr) {
    try { localStorage.setItem(MY_STYLE_KEY, JSON.stringify(arr)); } catch (e) { }
  }

  function styleSnapshot() {
    var o = {};
    STYLE_WHITELIST.forEach(function (k) { o[k] = S.settings[k]; });
    return o;
  }

  function styleExportJson() {
    var o = { schema: "ct.style.v1", exportedAt: new Date().toISOString() };
    STYLE_WHITELIST.forEach(function (k) { o[k] = S.settings[k]; });
    return JSON.stringify(o, null, 2);
  }

  function validateStyleField(key, v) {
    var enums = {
      skin: ["grad", "pixel", "clean"],
      theme: ["auto", "light", "dark", "timed"],
      blockRadius: ["s", "m", "l"],
      fitMode: ["fit", "free"],
      rowDensity: ["compact", "normal", "cozy"],
      lineHeightScale: ["compact", "normal", "loose"],
      todayStyle: ["none", "bg", "border", "bold"],
      bgPattern: Object.keys(PATTERNS),
      bgDeco: ["none", "hearts", "snow", "petals", "stars", "bubbles", "pixels"]
    };
    if (key === "bgTheme") {
      return BG_PRESETS[v] ? v : undefined;
    }
    if (key === "patternOpacity") {
      var n1 = Number(v);
      if (!isFinite(n1)) { return undefined; }
      return Math.max(0, Math.min(100, Math.round(n1)));
    }
    if (key === "courseOpacity") {
      var n2 = Number(v);
      if (!isFinite(n2)) { return undefined; }
      return Math.max(0.6, Math.min(1, n2));
    }
    if (key === "courseTextColor") {
      var tcol = String(v || "").toUpperCase();
      if (tcol === "AUTO") { return "auto"; }
      return /^#[0-9A-F]{6}$/.test(tcol) ? tcol : undefined;
    }
    if (key === "darkStart" || key === "darkEnd") {
      return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(v || "")) ? String(v) : undefined;
    }
    if (key === "showGridLines" || key === "showEndTime" || key === "showEmptyHint" || key === "animations") {
      return typeof v === "boolean" ? v : undefined;
    }
    if (enums[key]) {
      return enums[key].indexOf(v) >= 0 ? v : undefined;
    }
    return undefined;
  }

  function applyStyleSettings(settings) {
    STYLE_WHITELIST.forEach(function (k) {
      if (settings[k] !== undefined) { S.settings[k] = settings[k]; }
    });
    if (!Store.save(S)) { return; }
    applyTheme();
    renderAll();
    openStyleSheet();
    renderMyStyleBody();
  }

  var pendingStyleDelete = null;

  function renderMyStyleBody() {
    var body = $("myStyleBody");
    if (!body) { return; }
    var styles = getMyStyles();
    var html = "";

    html += '<div class="style-section"><div class="style-section-title">内置预设</div><div class="my-preset-grid">';
    STYLE_PRESETS.forEach(function (p) {
      var active = Object.keys(p.settings).every(function (k) { return S.settings[k] === p.settings[k]; });
      html += '<button class="my-preset' + (active ? " active" : "") + '" data-preset="' + p.id + '">' +
        '<div class="my-preset-name">' + esc(p.name) + '</div>' +
        '<div class="my-preset-desc">' + esc(p.desc) + '</div></button>';
    });
    html += "</div></div>";

    html += '<div class="style-section"><div class="style-section-title">我的风格</div>';
    if (!styles.length) {
      html += '<div class="form-tip">还没有保存的风格。调好外观后在上方命名并保存。</div>';
    } else {
      styles.forEach(function (st) {
        var active = STYLE_WHITELIST.every(function (k) { return st.settings[k] === undefined || S.settings[k] === st.settings[k]; });
        html += '<div class="my-style-row' + (active ? " active" : "") + '">' +
          '<span class="my-style-name">' + esc(st.name) + '</span>' +
          '<button class="image-btn" data-apply-style="' + esc(st.id) + '">应用</button>' +
          '<button class="image-btn ghost" data-del-style="' + esc(st.id) + '">删除</button></div>';
      });
    }
    html += '<div class="my-save-row"><input class="form-input" id="myStyleName" maxlength="12" placeholder="风格名称（≤12 字）">' +
      '<button class="btn" id="myStyleSave" style="margin-top:0">保存当前外观</button></div></div>';

    html += '<div class="style-section"><div class="style-section-title">导出</div>' +
      '<textarea class="my-json" id="myStyleExport" readonly>' + esc(styleExportJson()) + '</textarea>' +
      '<div class="image-actions" style="margin-top:8px">' +
      '<button class="image-btn" id="myStyleCopy">复制文本</button>' +
      '<button class="image-btn" id="myStyleShare">分享为文件</button></div></div>';

    html += '<div class="style-section"><div class="style-section-title">导入</div>' +
      '<textarea class="my-json" id="myStyleImport" placeholder="粘贴风格 JSON（schema: ct.style.v1）"></textarea>' +
      '<button class="btn" id="myStyleImportBtn">导入应用</button></div>';

    body.innerHTML = html;

    body.querySelectorAll("[data-preset]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.dataset.preset;
        var p = STYLE_PRESETS.filter(function (x) { return x.id === id; })[0];
        if (!p) { return; }
        applyStyleSettings(p.settings);
        toast("已应用风格「" + p.name + "」");
      });
    });

    body.querySelectorAll("[data-apply-style]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.dataset.applyStyle;
        var st = getMyStyles().filter(function (x) { return x.id === id; })[0];
        if (!st) { return; }
        applyStyleSettings(st.settings);
        toast("已应用风格「" + st.name + "」");
      });
    });

    body.querySelectorAll("[data-del-style]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.dataset.delStyle;
        var now = Date.now();
        if (!pendingStyleDelete || pendingStyleDelete.id !== id || now - pendingStyleDelete.at > 3000) {
          pendingStyleDelete = { id: id, at: now };
          toast("再次点击删除该风格");
          return;
        }
        pendingStyleDelete = null;
        saveMyStyles(getMyStyles().filter(function (x) { return x.id !== id; }));
        renderMyStyleBody();
        toast("已删除该风格");
      });
    });

    $("myStyleSave").addEventListener("click", function () {
      var styles = getMyStyles();
      if (styles.length >= 20) {
        toast("最多保存 20 个风格，请先删除旧风格");
        return;
      }
      var raw = String($("myStyleName").value || "").trim().slice(0, 12);
      var base = raw || "我的风格";
      var name = base;
      var n = 2;
      while (styles.some(function (x) { return x.name === name; })) {
        name = base + "(" + n + ")";
        n += 1;
      }
      styles.push({
        id: "st_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
        name: name,
        ts: Date.now(),
        settings: styleSnapshot()
      });
      saveMyStyles(styles);
      renderMyStyleBody();
      toast("已保存风格「" + name + "」");
    });

    $("myStyleCopy").addEventListener("click", function () {
      var text = styleExportJson();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { toast("已复制导出文本"); }, function () {
          toast("复制失败，请长按文本框手动复制");
        });
      } else {
        toast("复制失败，请长按文本框手动复制");
      }
    });

    $("myStyleShare").addEventListener("click", function () {
      if (!window.AndroidApp || typeof AndroidApp.shareCourseFile !== "function") {
        toast("当前环境不支持分享");
        return;
      }
      var d = new Date();
      var name = "小猫课程表-风格-" + d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()) + ".json";
      try {
        AndroidApp.shareCourseFile(name, styleExportJson());
      } catch (e) {
        toast("分享失败：" + e.message);
      }
    });

    $("myStyleImportBtn").addEventListener("click", function () {
      var text = String($("myStyleImport").value || "").trim();
      if (!text) { toast("请先粘贴风格 JSON"); return; }
      var obj;
      try { obj = JSON.parse(text); } catch (e) { toast("JSON 格式错误"); return; }
      if (!obj || obj.schema !== "ct.style.v1") { toast("风格版本不支持（需要 ct.style.v1）"); return; }
      var applied = 0;
      var ignored = 0;
      var next = {};
      STYLE_WHITELIST.forEach(function (k) {
        if (!(k in obj)) { return; }
        var v = validateStyleField(k, obj[k]);
        if (v === undefined) { ignored += 1; } else { next[k] = v; applied += 1; }
      });
      if (!applied) {
        toast(ignored ? "已忽略 " + ignored + " 个非法项，没有可应用的字段" : "未找到可应用的外观字段");
        return;
      }
      applyStyleSettings(next);
      toast("已导入 " + applied + " 项" + (ignored ? "，已忽略 " + ignored + " 个非法项" : ""));
    });
  }

  function fiNormalize(text) {
    return String(text == null ? "" : text).replace(/^\uFEFF/, "").replace(/\u00a0/g, " ").trim();
  }

  function fiSplitCell(text) {
    return String(text || "").split(/\r?\n|\s{2,}/).map(fiNormalize).filter(function (s) { return s; });
  }

  function fiParseDay(text) {
    var t = String(text || "").replace(/\s+/g, "");
    var m = t.match(/(?:周|星期|礼拜)([一二三四五六日天1-7])/);
    if (!m && /^[一二三四五六日天1-7]$/.test(t)) { m = [t, t]; }
    if (!m) { return 0; }
    var map = { "一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "日": 7, "天": 7,
      "1": 1, "2": 2, "3": 3, "4": 4, "5": 5, "6": 6, "7": 7 };
    return map[m[1]] || 0;
  }

  function fiParsePeriod(text, periods) {
    var t = fiNormalize(text)
      .replace(/[０-９]/g, function (ch) { return String.fromCharCode(ch.charCodeAt(0) - 65248); })
      .replace(/[～~—–－]/g, "-")
      .replace(/至/g, "-")
      .replace(/：/g, ":");
    var m = t.match(/(\d{1,2})\s*-\s*(\d{1,2})\s*节?/);
    if (m) { return { start: parseInt(m[1], 10), end: parseInt(m[2], 10) }; }
    m = t.match(/第?\s*(\d{1,2})\s*节/);
    if (m) { return { start: parseInt(m[1], 10), end: parseInt(m[1], 10) }; }
    m = t.match(/^(\d{1,2})$/);
    if (m) { return { start: parseInt(m[1], 10), end: parseInt(m[1], 10) }; }
    m = t.match(/(\d{1,2}):(\d{2})/);
    if (m && periods && periods.length) {
      var time = (m[1].length === 1 ? "0" + m[1] : m[1]) + ":" + m[2];
      for (var i = 0; i < periods.length; i++) {
        if (String(periods[i].start || "") === time) {
          return { start: i + 1, end: i + 1 };
        }
      }
    }
    return null;
  }

  function fiIsWeekText(text) {
    var s = String(text || "");
    if (!s) { return false; }
    return /[单双]/.test(s) || (/\d/.test(s) && (/周/.test(s) || /^\d+([,，、\-]\d+)*$/.test(s)));
  }

  function fiParseWeeks(text, totalWeeks) {
    totalWeeks = parseInt(totalWeeks, 10) || 20;
    var raw = String(text || "");
    raw = raw.replace(/([一二三四五六七八九十]+)\s*[至到]\s*([一二三四五六七八九十]+)/g, function (all, a, b) {
      return fiCnNumber(a) + "-" + fiCnNumber(b);
    });
    raw = raw.replace(/第?([一二三四五六七八九十]+)周/g, function (all, a) {
      return fiCnNumber(a) + "周";
    });
    var excluded = {};
    raw = raw.replace(/(?:除|不含)\s*([\d,，、\-]+)(?:周)?/g, function (all, body) {
      (body.match(/\d+\s*-\s*\d+|\d+/g) || []).forEach(function (part) {
        var mm = part.split("-");
        var a = parseInt(mm[0], 10);
        var b = mm.length > 1 ? parseInt(mm[1], 10) : a;
        if (isFinite(a) && isFinite(b)) {
          if (a > b) { var t = a; a = b; b = t; }
          for (var w = a; w <= b; w++) { excluded[w] = true; }
        }
      });
      return "";
    });
    var original = raw.replace(/[～~—–－]/g, "-").replace(/[至到]/g, "-").replace(/\s+/g, "");
    if (!original) { return []; }
    if (!/\d/.test(original) && /[单双]/.test(original)) {
      var dm = /单/.test(original) ? 1 : 2;
      var def = [];
      for (var dw = 1; dw <= totalWeeks; dw++) {
        if (dm === 1 ? dw % 2 === 1 : dw % 2 === 0) { def.push(dw); }
      }
      return def.filter(function (w) { return !excluded[w]; });
    }
    var trailingMode = 0;
    var tail = original.match(/[（(]?(单|双)[）)]?$/);
    if (tail) {
      trailingMode = tail[1] === "单" ? 1 : 2;
      original = original.replace(/[单双]/g, "");
    }
    original = original.replace(/周/g, "");
    var tokens = original.split(/[,，、]/).filter(function (t) { return t; });
    var map = {};
    tokens.forEach(function (tok) {
      var mode = trailingMode;
      if (!mode) {
        if (/单/.test(tok)) { mode = 1; }
        else if (/双/.test(tok)) { mode = 2; }
      }
      tok = tok.replace(/[单双]/g, "");
      var mm = tok.match(/\d+\s*-\s*\d+|\d+/g) || [];
      mm.forEach(function (part) {
        var range = part.split("-");
        var a = parseInt(range[0], 10);
        var b = range.length > 1 ? parseInt(range[1], 10) : a;
        if (!isFinite(a) || !isFinite(b) || a < 1 || b < 1) { return; }
        if (a > b) { var t = a; a = b; b = t; }
        for (var w = a; w <= b && w <= 80; w++) {
          if (excluded[w]) { continue; }
          if (mode === 1 && w % 2 === 0) { continue; }
          if (mode === 2 && w % 2 === 1) { continue; }
          map[w] = true;
        }
      });
    });
    return Object.keys(map).map(Number).sort(function (x, y) { return x - y; });
  }

  function fiLooksLocation(text) {
    var t = fiNormalize(text);
    return /[楼馆区室教操]/.test(t) || /^[A-Za-z]?\d{2,4}$/.test(t) || /\d{3,4}/.test(t);
  }

  function fiLooksTeacher(text) {
    var t = fiNormalize(text);
    return /^[\u4e00-\u9fa5]{2,4}$/.test(t) && !/[楼馆室教节]/.test(t);
  }

  function fiStripCampus(text) {
    var s = fiNormalize(text);
    if (!s) { return ""; }
    s = s.replace(/[（(][^()（）]*$/, "").trim();
    s = s.replace(/[（(][^()（）]*[）)]\s*$/, "").trim();
    return s;
  }

  function fiSplitTail(tail, totalWeeks) {
    var parts = fiNormalize(tail).split(/\s+/).filter(function (x) { return x; });
    var weekText = "";
    if (parts.length && fiIsWeekText(parts[0])) { weekText = parts.shift(); }
    return { weeks: fiParseWeeks(weekText, totalWeeks), location: fiStripCampus(parts.join(" ")) };
  }

  function fiCleanCourseName(name) {
    var n = fiNormalize(name).replace(/\s+/g, " ");
    n = n.replace(/(^|\s)(\d+(?:\.\d+)?\s*(?:学分|学时|分)|必修|选修|限选)(?=\s|$)/g, " ");
    n = n.replace(/\s{2,}/g, " ").trim();
    var opens = (n.match(/[（(]/g) || []).length;
    var closes = (n.match(/[）)]/g) || []).length;
    if (closes > opens) { n = n.replace(/[）)]+$/, "").trim(); }
    opens = (n.match(/[（(]/g) || []).length;
    closes = (n.match(/[）)]/g) || []).length;
    if (opens > closes) { n = n.replace(/^[（(]+/, "").trim(); }
    return n;
  }

  function fiMakeCourse(name, teacher, location, weeks) {
    var finalLocation = fiStripCampus(location || "").trim();
    var finalWeeks = weeks || [];
    if (finalLocation && /^\d{1,2}\s*周$|^\d{1,2}\s*[-~～—–至到]\s*\d{1,2}\s*周?$/.test(finalLocation)) {
      if (!finalWeeks.length) { finalWeeks = fiParseWeeks(finalLocation, 20); }
      finalLocation = "";
    }
    var finalName = fiCleanCourseName(name);
    var finalTeacher = fiNormalize(teacher).replace(/^[（(]+/, "").replace(/[）)]+$/, "").trim();
    if (finalTeacher && (!/^[\u4e00-\u9fa5·]{2,6}$/.test(finalTeacher)
        || /^[一二三四五六七八九十上中下]$/.test(finalTeacher))) {
      if (finalName.indexOf("(" + finalTeacher + ")") < 0
          && finalName.indexOf("（" + finalTeacher + "）") < 0) {
        finalName += "(" + finalTeacher + ")";
      }
      finalTeacher = "";
    }
    return {
      name: finalName,
      teacher: finalTeacher,
      location: finalLocation,
      weeks: finalWeeks,
      confidence: (finalWeeks && finalWeeks.length) ? 0.85 : 0.5
    };
  }

  function fiParseEmphCourse(text, totalWeeks) {
    var re = /[（(]([^()（）]*)[）)]/g;
    var matches = [];
    var m;
    while ((m = re.exec(text)) !== null) {
      matches.push({ start: m.index, end: re.lastIndex, teacher: m[1] });
    }
    for (var i = matches.length - 1; i >= 0; i--) {
      var hit = matches[i];
      var name = fiNormalize(text.slice(0, hit.start));
      var teacher = fiNormalize(hit.teacher);
      var rest = fiNormalize(text.slice(hit.end));
      var first = rest.split(/\s+/)[0] || "";
      if (name && /\d/.test(first) && /^(?:第)?[\d,，、\-~～—–至到单双周()（）]+$/.test(first)) {
        return fiMakeCourse(name, teacher, rest.slice(first.length).trim(),
          fiParseWeeks(first, totalWeeks));
      }
    }
    return null;
  }

  function fiParseCellCourses(raw, totalWeeks) {
    var text = fiNormalize(raw);
    var out = [];
    if (!text) { return out; }
    var m;

    if (/[:：]/.test(text)) {
      var kv = {};
      var kvRe = /(课程名?|任课教师|教师|上课周次|周次|上课地点|地点|教室)[:：]\s*([^:：]*?)(?=\s*(?:课程名?|任课教师|教师|上课周次|周次|上课地点|地点|教室)[:：]|$)/g;
      while ((m = kvRe.exec(text)) !== null) {
        var key = m[1];
        var val = fiNormalize(m[2]);
        if (!val) { continue; }
        if (/^课程/.test(key)) { kv.name = val; }
        else if (/教师/.test(key)) { kv.teacher = val; }
        else if (/周次/.test(key)) { kv.weeksText = val; }
        else if (/地点|教室/.test(key)) { kv.location = val; }
      }
      if (kv.name) {
        out.push(fiMakeCourse(kv.name, kv.teacher || "", kv.location || "",
          kv.weeksText ? fiParseWeeks(kv.weeksText, totalWeeks) : []));
        return out;
      }
    }

    var bracketText = text.replace(/【/g, "[").replace(/】/g, "]");
    var pm = bracketText.match(/^(.+?)\s*[（(]([^()（）]*)[）)]\s*\[([^\]]*)\]\s*\[([^\]]*)\]/);
    if (pm) {
      out.push(fiMakeCourse(pm[1], pm[2], pm[4], fiParseWeeks(pm[3], totalWeeks)));
      return out;
    }

    var slashParts = text.split("/").map(fiNormalize).filter(function (x) { return x; });
    if (slashParts.length >= 4 && fiIsWeekText(slashParts[2])) {
      var slashLoc = slashParts[3];
      if (slashParts.length > 4 && /校区|本部|学校/.test(slashParts[4])) {
        slashLoc += " " + slashParts[4];
      }
      out.push(fiMakeCourse(slashParts[0], slashParts[1], slashLoc, fiParseWeeks(slashParts[2], totalWeeks)));
      return out;
    }

    var codeRe = /((?:[^()（）]|[（(][^()（）]*[）)])+?)\s*[（(]\s*(\d[\d.]*)\s*[）)]\s*[（(]([^()（）]*)[）)]\s*[（(]((?:[^()（）]|[（(][^()（）]*[）)])*)[）)]/g;
    while ((m = codeRe.exec(text)) !== null) {
      var tail = fiSplitTail(m[4], totalWeeks);
      out.push(fiMakeCourse(m[1], m[3], tail.location, tail.weeks));
    }
    if (out.length) { return out; }

    var noCodeRe = /((?:[^()（）\s]|[（(][^()（）]*[）)])+)\s*[（(]([^()（）]*)[）)]\s*[（(]((?:[^()（）]|[（(][^()（）]*[）)])*)[）)]/g;
    while ((m = noCodeRe.exec(text)) !== null) {
      if (!/^\s*(?:\d|第|单|双)/.test(m[3])) { continue; }
      var nt = fiSplitTail(m[3], totalWeeks);
      out.push(fiMakeCourse(m[1], m[2], nt.location, nt.weeks));
    }
    if (out.length) { return out; }

    var urpRe = /((?:[^\[\]()（）]|[（(][^()（）]*[）)])+?)\s*[（(]([^()（）]*)[）)]\s*\[([^\]]+)\]\s*([^\n]*)/g;
    while ((m = urpRe.exec(text)) !== null) {
      out.push(fiMakeCourse(m[1], m[2], m[4], fiParseWeeks(m[3], totalWeeks)));
    }
    if (out.length) { return out; }

    var emphCourse = fiParseEmphCourse(text, totalWeeks);
    if (emphCourse) {
      out.push(emphCourse);
      return out;
    }

    var dashParts = text.split(/\s+[-—–]\s+/).map(fiNormalize).filter(function (x) { return x; });
    if (dashParts.length >= 4 && fiIsWeekText(dashParts[2])) {
      out.push(fiMakeCourse(dashParts[0], dashParts[1], dashParts[3],
        fiParseWeeks(dashParts[2], totalWeeks)));
      return out;
    }

    if (/[\r\n]/.test(text)) {
      var lines = text.split(/\r?\n/).map(fiNormalize).filter(function (x) { return x; });
      if (lines.length >= 2) {
        var wi = -1;
        for (var i = 1; i < lines.length; i++) {
          if (fiIsWeekText(lines[i])) { wi = i; break; }
        }
        if (wi >= 0) {
          out.push(fiMakeCourse(lines[0], wi > 1 ? lines[1] : "", lines.slice(wi + 1).join(" "),
            fiParseWeeks(lines[wi], totalWeeks)));
        } else {
          out.push(fiMakeCourse(lines[0], lines[1] || "", lines[2] || "", []));
        }
        return out;
      }
    }

    var tokens = text.split(/\s+/).filter(function (x) { return x; });
    if (tokens.length >= 3) {
      var loc = tokens[tokens.length - 1];
      var wIdx = -1;
      if (tokens.length >= 4 && fiIsWeekText(tokens[tokens.length - 2])) {
        wIdx = tokens.length - 2;
      }
      var teacherIdx = wIdx >= 0 ? wIdx - 1 : tokens.length - 2;
      var nameEnd = teacherIdx > 0 ? teacherIdx : tokens.length - 1;
      var teacher = teacherIdx > 0 ? tokens[teacherIdx] : "";
      var name = tokens.slice(0, nameEnd).join(" ");
      if (name) {
        out.push(fiMakeCourse(name, teacher, loc, wIdx >= 0 ? fiParseWeeks(tokens[wIdx], totalWeeks) : []));
        return out;
      }
    }
    return out;
  }

  function fiParseCellParts(parts) {
    var info = { name: "", teacher: "", location: "", weeks: [] };
    if (!parts.length) { return info; }
    info.name = parts[0];
    for (var i = 1; i < parts.length; i++) {
      var p = parts[i];
      if (!info.weeks.length && /周/.test(p)) {
        var w = fiParseWeeks(p);
        if (w.length) { info.weeks = w; continue; }
      }
      if (!info.location && fiLooksLocation(p)) { info.location = p; continue; }
      if (!info.teacher && fiLooksTeacher(p)) { info.teacher = p; }
    }
    return info;
  }

  function fiParseGridPeriod(text, periods) {
    var t = fiNormalize(text);
    var cm = t.match(/^第?([一二三四五六七八九十]+)节/);
    if (cm) {
      var raw = cm[1];
      if (raw.length === 2) {
        var a = fiCnNumber(raw.charAt(0));
        var b = fiCnNumber(raw.charAt(1));
        if (a && b && b === a + 1) {
          return { start: a, end: b, compound: true };
        }
      }
      var n = fiCnNumber(raw);
      if (n) { return { start: n, end: n }; }
    }
    return fiParsePeriod(t, periods);
  }

  function fiGridCourses(rows, periods, totalWeeks) {
    var headerRow = -1;
    var dayMap = {};
    var periodCol = 0;
    var bestCount = 0;
    for (var h = 0; h < rows.length; h++) {
      var map = {};
      var count = 0;
      var pc = -1;
      for (var c = 0; c < rows[h].length; c++) {
        var txt = rows[h][c];
        if (pc < 0 && /节次|时间/.test(txt)) { pc = c; }
        var d = fiParseDay(txt);
        if (d) { map[c] = d; count += 1; }
      }
      if (count > bestCount) {
        bestCount = count;
        headerRow = h;
        dayMap = map;
        periodCol = pc >= 0 ? pc : 0;
      }
    }
    if (headerRow < 0) { return []; }

    var out = [];
    var timeSeq = 0;
    for (var r = headerRow + 1; r < rows.length; r++) {
      var row = rows[r];
      if (!row || !row.length) { continue; }
      var pText = fiNormalize(row[periodCol]);
      var p = null;
      if (/^\d{1,2}:\d{2}\s*[-~至]\s*\d{1,2}:\d{2}/.test(pText)) {
        timeSeq += 1;
        p = { start: timeSeq, end: timeSeq };
      } else {
        p = fiParseGridPeriod(pText, periods);
      }
      if (!p) { continue; }
      var gridDup = false;
      if (p.compound && rows[r + 1]) {
        var nextP = fiParseGridPeriod(fiNormalize((rows[r + 1] || [])[periodCol]), periods);
        if (nextP && nextP.start === p.end) { gridDup = true; }
      }
      var gridEnd = gridDup ? p.start : p.end;
      Object.keys(dayMap).forEach(function (key) {
        var col = parseInt(key, 10);
        var cell = row[col];
        if (!cell) { return; }
        var infos = fiParseCellCourses(cell, totalWeeks);
        infos.forEach(function (info) {
          if (!info.name) { return; }
          out.push({ name: info.name, teacher: info.teacher, location: info.location,
            day: dayMap[col], start: p.start, end: gridEnd, weeks: info.weeks, confidence: info.confidence });
        });
      });
    }
    out.sort(function (a, b) { return a.day - b.day || a.start - b.start; });
    var merged = [];
    out.forEach(function (c) {
      var prev = merged[merged.length - 1];
      if (prev && prev.day === c.day && prev.name === c.name && prev.teacher === c.teacher
          && prev.location === c.location && c.start <= prev.end + 1) {
        prev.end = Math.max(prev.end, c.end);
        var seen = {};
        prev.weeks.concat(c.weeks).forEach(function (w) { seen[w] = true; });
        prev.weeks = Object.keys(seen).map(Number).sort(function (x, y) { return x - y; });
        if (c.confidence > prev.confidence) { prev.confidence = c.confidence; }
      } else {
        merged.push(c);
      }
    });
    return merged;
  }

  function fiListCourses(rows, periods, totalWeeks) {
    var header = null;
    for (var r = 0; r < Math.min(6, rows.length); r++) {
      var map = {};
      var score = 0;
      rows[r].forEach(function (cell, c) {
        var t = fiNormalize(cell).replace(/\s+/g, "").toLowerCase();
        if (!t) { return; }
        if (map.name == null && /课程|名称|course|^name$/.test(t)) { map.name = c; score += 1; }
        else if (map.day == null && /星期|周几|周[一二三四五六日天]|^day$/.test(t)) { map.day = c; score += 1; }
        else if (map.weeks == null && /周次|周数|起止周|weeks?/.test(t)) { map.weeks = c; score += 1; }
        else if (map.location == null && /地点|教室|上课地|location|room/.test(t)) { map.location = c; score += 1; }
        else if (map.teacher == null && /教师|老师|任课|teacher/.test(t)) { map.teacher = c; score += 1; }
        else if (map.end == null && (/结束节|终止节|结束|终止|end/.test(t) || t === "止" || t === "到")) { map.end = c; score += 1; }
        else if (map.start == null && (/开始节|起始节|开始|start/.test(t) || t === "起")) { map.start = c; score += 1; }
        else if (map.period == null && /节次|上课节|period/.test(t)) { map.period = c; score += 1; }
      });
      if (score >= 2 && (!header || score > header.score)) { header = { row: r, map: map, score: score }; }
    }
    if (!header || header.map.name == null || header.map.day == null
        || (header.map.start == null && header.map.period == null && header.map.end == null)) {
      if (!rows.length) { return []; }
      header = { row: 0, score: 0, map: { name: 0, day: 1, period: 2, weeks: 3, location: 4, teacher: 5 } };
    }
    var out = [];
    var effectiveWeeks = totalWeeks;
    if (header.map.weeks != null) {
      var maxExplicit = 0;
      for (var wi = header.row + 1; wi < rows.length; wi++) {
        var cellText = fiNormalize((rows[wi] || []).slice(header.map.weeks).join(" "));
        (cellText.match(/\d+/g) || []).forEach(function (n) {
          var v = parseInt(n, 10);
          if (v > maxExplicit) { maxExplicit = v; }
        });
      }
      if (maxExplicit > 0 && maxExplicit < effectiveWeeks) { effectiveWeeks = maxExplicit; }
    }
    for (var i = header.row + 1; i < rows.length; i++) {
      var row = rows[i];
      if (!row || !row.length) { continue; }
      var delta = row.length - (rows[header.row] || []).length;
      var extra = Math.max(0, delta);
      var wcol = header.map.weeks;
      var endCol = header.map.end;
      function shifted(idx) {
        if (idx == null) { return null; }
        var real = idx;
        if (delta < 0 && endCol != null && idx > endCol) { real += delta; }
        if (delta > 0 && wcol != null && idx > wcol) { real += delta; }
        return real;
      }
      function rowCell(idx) {
        var real = shifted(idx);
        return real == null ? "" : (row[real] || "");
      }
      var name = fiNormalize(rowCell(header.map.name));
      if (!name) { continue; }
      var day = fiParseDay(rowCell(header.map.day));
      var startInfo = null;
      if (header.map.start != null) {
        startInfo = fiParsePeriod(rowCell(header.map.start), periods);
      }
      if (!startInfo && header.map.period != null) {
        startInfo = fiParsePeriod(rowCell(header.map.period), periods);
      }
      var endValue = 0;
      if (endCol != null && delta >= 0) {
        var endInfo = fiParsePeriod(rowCell(endCol), periods);
        if (endInfo) { endValue = endInfo.end; }
      }
      var start = startInfo ? startInfo.start : endValue;
      var startRange = !!(startInfo && startInfo.end > startInfo.start);
      var end = endValue || 0;
      if (startRange) { end = Math.max(end, startInfo.end); }
      if (!end) { end = startInfo ? startInfo.end : start; }
      if (end < start) { end = start; }
      if (!day || !start) { continue; }
      var weeks = [];
      if (wcol != null) {
        var weekStart = wcol;
        if (endCol != null && wcol != null && endCol < wcol) {
          var endCellInfo = fiParsePeriod(rowCell(endCol), periods);
          if (!endCellInfo || endCellInfo.end < startInfo.start || (delta > 0 && (endCellInfo.end === startInfo.start || endCellInfo.end === startInfo.end))) { weekStart = endCol; }
        }
        var weekText = "";
        if (delta < 0) {
          weekText = rowCell(wcol) || "";
        } else if (extra > 0) {
          var stop = row.length;
          [header.map.location, header.map.teacher, endCol, header.map.period, header.map.start].forEach(function (idx) {
            var real = shifted(idx);
            if (real != null && real > weekStart && real < stop) { stop = real; }
          });
          weekText = row.slice(weekStart, stop).join(",");
        } else {
          weekText = row[wcol] || "";
        }
        weeks = fiParseWeeks(weekText, effectiveWeeks);
      }
      var location = header.map.location != null ? fiStripCampus(fiNormalize(rowCell(header.map.location))) : "";
      var teacher = header.map.teacher != null ? fiNormalize(rowCell(header.map.teacher)) : "";
      out.push({ name: name, teacher: teacher, location: location, day: day,
        start: start, end: end, weeks: weeks,
        confidence: weeks.length ? (location || teacher ? 0.9 : 0.7) : 0.4 });
    }
    return out;
  }

  function fiClampPeriod(course, periodCount) {
    var start = parseInt(course.start, 10);
    var end = parseInt(course.end, 10);
    if (!isFinite(start) || start < 1) { start = 1; }
    if (!isFinite(end) || end < start) { end = start; }
    if (periodCount && periodCount > 0) {
      if (start > periodCount) { start = periodCount; }
      if (end > periodCount) { end = periodCount; }
      if (end < start) { end = start; }
    }
    course.start = start;
    course.end = end;
    return course;
  }

  function parseTableCourses(rows, totalWeeks, periods) {
    if (!Array.isArray(rows) || !rows.length) { return []; }
    rows = rows.map(function (row) { return Array.isArray(row) ? row : []; });
    var courses = fiGridCourses(rows, periods, totalWeeks);
    if (!courses.length) { courses = fiListCourses(rows, periods, totalWeeks); }
    courses.forEach(function (c) { fiClampPeriod(c, periods ? periods.length : 0); });
    return courses;
  }

  function fiCsvRows(text) {
    var lines = String(text || "").split(/\r?\n/);
    var sample = "";
    for (var li = 0; li < lines.length; li++) {
      if (lines[li].trim()) { sample = lines[li]; break; }
    }
    var commas = (sample.match(/,/g) || []).length;
    var tabs = (sample.match(/\t/g) || []).length;
    var delim = tabs > commas ? "\t" : ",";
    var src = String(text || "");
    var rows = [];
    var row = [];
    var cell = "";
    var quoted = false;
    for (var i = 0; i < src.length; i++) {
      var ch = src.charAt(i);
      if (quoted) {
        if (ch === '"') {
          if (src.charAt(i + 1) === '"') { cell += '"'; i += 1; }
          else { quoted = false; }
        } else {
          cell += ch;
        }
      } else if (ch === '"') {
        quoted = true;
      } else if (ch === delim) {
        row.push(cell); cell = "";
      } else if (ch === "\n") {
        row.push(cell); rows.push(row); row = []; cell = "";
      } else if (ch !== "\r") {
        cell += ch;
      }
    }
    row.push(cell);
    rows.push(row);
    return rows.filter(function (r) {
      return r.some(function (v) { return fiNormalize(v) !== ""; });
    });
  }

  function fiCellText(doc, td) {
    var clone = td.cloneNode(true);
    var brs = clone.querySelectorAll("br");
    for (var i = 0; i < brs.length; i++) {
      brs[i].parentNode.replaceChild(doc.createTextNode("\n"), brs[i]);
    }
    return fiNormalize(clone.textContent);
  }

  function fiExpandTable(table, doc) {
    var rows = table.querySelectorAll("tr");
    var grid = [];
    var maxRows = Math.min(rows.length, 200);
    for (var r = 0; r < maxRows; r++) {
      if (!grid[r]) { grid[r] = []; }
      var col = 0;
      var tr = rows[r];
      for (var ci = 0; ci < tr.children.length; ci++) {
        var el = tr.children[ci];
        var tag = el.tagName ? el.tagName.toUpperCase() : "";
        if (tag !== "TD" && tag !== "TH") { continue; }
        var rs = Math.max(1, parseInt(el.getAttribute("rowspan") || "1", 10) || 1);
        var cs = Math.max(1, parseInt(el.getAttribute("colspan") || "1", 10) || 1);
        var cellText = fiCellText(doc, el);
        var existing = grid[r][col];
        if (!cellText && existing && existing.originRow < r && existing.rowSpan > 1) {
          col += cs;
          continue;
        }
        var obj = { text: cellText, rowSpan: rs, colSpan: cs, originRow: r, originCol: col, isHeader: tag === "TH" };
        for (var dr = 0; dr < rs && r + dr < 200; dr++) {
          if (!grid[r + dr]) { grid[r + dr] = []; }
          for (var dc = 0; dc < cs && col + dc < 40; dc++) {
            grid[r + dr][col + dc] = obj;
          }
        }
        col += cs;
      }
    }
    return grid;
  }

  function fiCnNumber(s) {
    var map = { "一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9, "十": 10 };
    if (s === "十") { return 10; }
    var idx = s.indexOf("十");
    if (idx < 0) { return map[s] || 0; }
    if (idx === 0) { return 10 + (map[s.charAt(1)] || 0); }
    var tens = map[s.charAt(0)] || 0;
    var ones = s.length > idx + 1 ? (map[s.charAt(idx + 1)] || 0) : 0;
    return tens * 10 + ones;
  }

  function fiParseEamsPeriod(text, periods) {
    var p = fiParsePeriod(text, periods);
    if (p) { return p; }
    var m = fiNormalize(text).match(/^第([一二三四五六七八九十]+)节/);
    if (m) {
      var n = fiCnNumber(m[1]);
      if (n) { return { start: n, end: n }; }
    }
    return null;
  }

  function fiEamsCourses(table, totalWeeks, periods, doc) {
    var grid = fiExpandTable(table, doc);
    var headerRow = -1;
    var dayMap = {};
    for (var r = 0; r < grid.length; r++) {
      var row = grid[r];
      if (!row || !row[0] || !/节次/.test(row[0].text)) { continue; }
      var map = {};
      var count = 0;
      for (var c = 1; c < row.length; c++) {
        var d = row[c] ? fiParseDay(row[c].text) : 0;
        if (d) { map[c] = d; count += 1; }
      }
      if (count >= 1) { headerRow = r; dayMap = map; break; }
    }
    if (headerRow < 0) { return []; }

    var found = [];
    for (var i = headerRow + 1; i < grid.length; i++) {
      var row2 = grid[i];
      if (!row2 || !row2[0]) { continue; }
      var firstText = row2[0].text || "";
      if (/各校区|作息时间说明/.test(firstText)) { break; }
      var p = fiParseGridPeriod(firstText, periods);
      if (!p) { continue; }
      var duplicateNext = false;
      if (p.compound && grid[i + 1] && grid[i + 1][0]) {
        var nextP = fiParseGridPeriod(grid[i + 1][0].text || "", periods);
        if (nextP && nextP.start === p.end) { duplicateNext = true; }
      }
      Object.keys(dayMap).forEach(function (key) {
        var col = parseInt(key, 10);
        var cell = row2[col];
        if (!cell || !cell.text) { return; }
        if (cell.originRow !== i) { return; }
        var spanEnd = p.start + (cell.rowSpan || 1) - 1;
        var end = duplicateNext ? spanEnd : Math.max(p.end, spanEnd);
        var infos = fiParseCellCourses(cell.text, totalWeeks);
        infos.forEach(function (info) {
          if (!info.name) { return; }
          found.push({
            name: info.name, teacher: info.teacher, location: info.location,
            day: dayMap[col], start: p.start, end: end,
            weeks: info.weeks, confidence: 0.95
          });
        });
      });
    }

    var merged = [];
    var seen = {};
    found.forEach(function (c) {
      var key = [c.day, c.start, c.end, c.name, c.teacher, c.location].join("|");
      if (seen[key]) {
        var union = {};
        seen[key].weeks.concat(c.weeks).forEach(function (w) { union[w] = true; });
        seen[key].weeks = Object.keys(union).map(Number).sort(function (x, y) { return x - y; });
      } else {
        seen[key] = c;
        merged.push(c);
      }
    });
    merged.sort(function (a, b) { return a.day - b.day || a.start - b.start || a.name.localeCompare(b.name); });
    return merged;
  }

  function fiPickHtmlTable(doc) {
    var tables = doc.querySelectorAll("table");
    var best = null;
    var bestScore = -1;
    for (var t = 0; t < tables.length; t++) {
      var trs = tables[t].querySelectorAll("tr");
      var maxCols = 0;
      var nonEmpty = 0;
      for (var r = 0; r < trs.length; r++) {
        var tds = trs[r].querySelectorAll("th,td");
        if (tds.length > maxCols) { maxCols = tds.length; }
        for (var c = 0; c < tds.length; c++) {
          if (fiCellText(doc, tds[c])) { nonEmpty += 1; }
        }
      }
      var score = trs.length * maxCols + nonEmpty;
      if (score > bestScore) { bestScore = score; best = tables[t]; }
    }
    return best;
  }

  function fiHtmlRows(text) {
    var doc = new DOMParser().parseFromString(String(text || ""), "text/html");
    var table = fiPickHtmlTable(doc);
    if (!table) { return []; }
    var grid = fiExpandTable(table, doc);
    return grid.map(function (row) {
      return row.map(function (cell) { return cell ? cell.text : ""; });
    });
  }

  function fiMergeCourseLists(list) {
    var map = {};
    var out = [];
    list.forEach(function (c) {
      var key = [c.name, c.day, c.start, c.end, c.teacher, c.location].join("|");
      if (map[key]) {
        var union = {};
        map[key].weeks.concat(c.weeks || []).forEach(function (w) { union[w] = true; });
        map[key].weeks = Object.keys(union).map(Number).sort(function (x, y) { return x - y; });
      } else {
        map[key] = c;
        out.push(c);
      }
    });
    out.sort(function (a, b) { return a.day - b.day || a.start - b.start || a.name.localeCompare(b.name); });
    return out;
  }

  function fiHtmlTableIsCourseTable(table, doc) {
    var grid = fiExpandTable(table, doc);
    var maxDays = 0;
    var periodRows = 0;
    var listHeader = false;
    for (var r = 0; r < grid.length; r++) {
      var row = grid[r] || [];
      var dayCount = 0;
      var head = {};
      for (var c = 0; c < row.length; c++) {
        var text = row[c] ? row[c].text : "";
        if (!text) { continue; }
        var headerCell = r === 0 || !!(row[c] && row[c].isHeader);
        if (fiParseDay(text) && (headerCell || !/^\d+$/.test(fiNormalize(text)))) { dayCount += 1; }
        if (/节|[:：]/.test(text) ? fiParseGridPeriod(text, []) : /^\d{1,2}$/.test(text)) {
          periodRows += 1;
        }
        var t = fiNormalize(text).replace(/\s+/g, "").toLowerCase();
        if (head.name == null && /课程|名称|course|^name$/.test(t)) { head.name = c; }
        else if (head.day == null && /星期|周几|周[一二三四五六日天]|^day$/.test(t)) { head.day = c; }
        else if (head.weeks == null && /周次|周数|起止周|weeks?/.test(t)) { head.weeks = c; }
        else if (head.location == null && /地点|教室|上课地|location|room/.test(t)) { head.location = c; }
        else if (head.teacher == null && /教师|老师|任课|teacher/.test(t)) { head.teacher = c; }
        else if (head.end == null && (/结束节|终止节|结束|终止|end/.test(t) || t === "止" || t === "到")) { head.end = c; }
        else if (head.start == null && (/开始节|起始节|开始|start/.test(t) || t === "起")) { head.start = c; }
        else if (head.period == null && /节次|上课节|period/.test(t)) { head.period = c; }
      }
      if (dayCount > maxDays) { maxDays = dayCount; }
      if (head.name != null && head.day != null && (head.period != null || head.start != null || head.end != null)) {
        listHeader = true;
      }
    }
    return listHeader || (maxDays > 0 && periodRows > 0);
  }

  function fiTableHasStructuredCells(table, doc) {
    var grid = fiExpandTable(table, doc);
    for (var r = 0; r < grid.length; r++) {
      var row = grid[r];
      if (!row) { continue; }
      for (var c = 0; c < row.length; c++) {
        var text = row[c] ? row[c].text : "";
        if (!text) { continue; }
        if (/[\r\n]/.test(text) || /\[[^\]]*\]/.test(text) || /[)）]\s*[（(]/.test(text) || /[【】]/.test(text)) {
          return true;
        }
        if (/(课程|教师|任课教师|周次|地点|教室)[:：]/.test(text)) { return true; }
        var slash = text.split("/").filter(function (x) { return x.trim(); });
        if (slash.length >= 4 && fiIsWeekText(slash[2])) { return true; }
        if (/(^|\s)[—–](\s|$)|\s+-\s+/.test(text) && text.split(/\s+-\s+|\s*[—–]\s*/).length >= 4) { return true; }
      }
    }
    return false;
  }

  function parseHtmlCourses(text, totalWeeks, periods) {
    var doc = new DOMParser().parseFromString(String(text || ""), "text/html");
    var tables = doc.querySelectorAll("table");
    var all = [];
    for (var t = 0; t < tables.length; t++) {
      if (!fiHtmlTableIsCourseTable(tables[t], doc)) { continue; }
      var eams = fiTableHasStructuredCells(tables[t], doc)
        ? fiEamsCourses(tables[t], totalWeeks, periods, doc) : [];
      if (eams.length) {
        all = all.concat(eams);
        continue;
      }
      var grid = fiExpandTable(tables[t], doc);
      var rows = grid.map(function (row) {
        return row.map(function (cell) { return cell ? cell.text : ""; });
      });
      all = all.concat(parseTableCourses(rows, totalWeeks, periods));
    }
    return fiMergeCourseLists(all);
  }

  function fiReadText(file, cb, onErr) {
    var reader = new FileReader();
    reader.onload = function () { cb(String(reader.result || "")); };
    reader.onerror = function () { onErr("读取文件失败"); };
    reader.readAsText(file, "UTF-8");
  }

  function fiReadBuffer(file, cb, onErr) {
    var reader = new FileReader();
    reader.onload = function () { cb(reader.result); };
    reader.onerror = function () { onErr("读取文件失败"); };
    reader.readAsArrayBuffer(file);
  }

  function fiBufferToBase64(buf) {
    var bytes = new Uint8Array(buf);
    var bin = "";
    var chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    try { return window.btoa(bin); } catch (e) { return ""; }
  }

  var fiCourses = [];
  var fiChecked = [];
  var fiReplaceAll = false;
  var fiStartDate = "";
  var fiTotalWeeks = 0;

  function fiDefaultStartDate() {
    var sd = String(S.settings.startDate || "");
    if (/^\d{4}-\d{2}-\d{2}$/.test(sd)) { return sd; }
    var now = new Date();
    var y = now.getFullYear();
    var guess = now.getMonth() + 1 >= 8 ? new Date(y, 8, 1) : new Date(y, 1, 23);
    return Store.fmtDateISO(Store.mondayOf(guess));
  }

  function fiResetMeta() {
    fiStartDate = fiDefaultStartDate();
    var maxWeek = 0;
    fiCourses.forEach(function (c) {
      (c.weeks || []).forEach(function (w) { if (w > maxWeek) { maxWeek = w; } });
    });
    var tw = parseInt(S.settings.totalWeeks, 10);
    if (!isFinite(tw)) { tw = 20; }
    fiTotalWeeks = Math.min(40, Math.max(1, Math.max(tw, maxWeek)));
  }

  function fiSetStatus(text, isError) {
    var el = $("fileImportStatus");
    if (!el) { return; }
    el.textContent = text || "";
    el.className = isError ? "form-tip fi-error" : "form-tip";
  }

  function fiSetDiag(text) {
    var el = $("fiDiag");
    if (el) { el.textContent = text || ""; }
  }

  function openFileImportSheet(initialCourses) {
    fiCourses = [];
    fiChecked = [];
    fiReplaceAll = false;
    fiResetMeta();
    var body = $("fileImportBody");
    if (!body) { return; }
    body.innerHTML = '<div class="style-section"><div class="form-tip">选择从学校系统导出的课表文件（HTML/Excel），自动解析后可校对导入。</div>' +
      '<input type="file" id="fileImportInput" accept=".html,.htm,.csv,.tsv,.txt,.xls,.xlsx" style="display:none">' +
      '<button class="btn" id="fileImportPick" style="margin-top:10px">选择文件</button>' +
      '<div class="form-tip" id="fileImportStatus"></div>' +
      '<div class="form-tip" id="fiDiag"></div></div>' +
      '<div id="fileImportResult" style="display:none"></div>';
    $("fileImportPick").addEventListener("click", function () { $("fileImportInput").click(); });
    $("fileImportInput").addEventListener("change", function () {
      var file = this.files && this.files[0];
      this.value = "";
      if (!file) { return; }
      fiHandleFile(file);
    });
    var titleEl = document.querySelector("#sheet-file-import .sheet-title");
    if (titleEl) { titleEl.textContent = "从文件导入课表"; }
    openSheet("sheet-file-import");
    if (initialCourses && initialCourses.length) {
      fiCourses = initialCourses.map(function (c) {
        return {
          name: String(c.name || "").trim(),
          teacher: String(c.teacher || "").trim(),
          location: String(c.location || "").trim(),
          day: parseInt(c.day, 10) || 1,
          start: parseInt(c.start, 10) || 1,
          end: parseInt(c.end, 10) || 1,
          weeks: Array.isArray(c.weeks) ? c.weeks.slice() : []
        };
      });
      fiChecked = fiCourses.map(function () { return true; });
      fiSetStatus("已抓取 " + fiCourses.length + " 门课程，请校对", false);
      fiSetDiag("来自页面抓取 · 解析 " + fiCourses.length + " 门");
      if (titleEl) { titleEl.textContent = "已抓取 " + fiCourses.length + " 门课程，请校对"; }
      fiResetMeta();
      fiRenderResult();
    }
  }

  function fiLoadCourses(list) {
    openFileImportSheet(list || []);
  }

  function fiDecodeBytes(bytes) {
    var utf8 = "";
    var decoderOk = true;
    try {
      utf8 = new TextDecoder("utf-8").decode(bytes);
    } catch (e) {
      decoderOk = false;
    }
    if (!decoderOk) { return ""; }
    var bad = (utf8.match(/\uFFFD/g) || []).length;
    var hi = 0;
    for (var i = 0; i < bytes.length; i++) {
      if (bytes[i] >= 0x80) { hi += 1; }
    }
    var needGbk = (bad > 0 && bad / Math.max(1, utf8.length) > 0.005)
      || (!/[\u4e00-\u9fa5]/.test(utf8) && hi > bytes.length * 0.1);
    if (!needGbk) { return utf8; }
    try {
      var gbk = new TextDecoder("gbk").decode(bytes);
      if (gbk && gbk.indexOf("\uFFFD") < 0) { return gbk; }
    } catch (e) { }
    return bad > 0 ? "" : utf8;
  }

  function fiHandleFile(file) {
    var info = file.name + " · " + ((file.size || 0) / 1024).toFixed(1) + " KB";
    var kind = "未知";
    fiSetStatus("正在解析 " + file.name + "…", false);
    fiSetDiag(info + " · 正在识别文件类型…");
    var onErr = function (msg) {
      fiSetStatus(msg || "解析失败", true);
      fiSetDiag(info + " · 识别为 " + kind + " · 解析失败：" + (msg || "未知错误"));
    };
    var showCourses = function (courses) {
      if (!courses.length) {
        fiShowResultError("未识别到课程表格，请确认导出的是课表页");
        fiSetDiag(info + " · 识别为 " + kind + " · 解析 0 门（未识别到课程表格）");
        return;
      }
      fiCourses = courses;
      fiChecked = courses.map(function () { return true; });
      fiSetStatus("已解析 " + courses.length + " 门课程", false);
      fiSetDiag(info + " · 识别为 " + kind + " · 解析 " + courses.length + " 门");
      fiResetMeta();
      fiRenderResult();
    };
    var onRows = function (rows) {
      showCourses(parseTableCourses(rows, S.settings.totalWeeks, S.settings.periods));
    };
    fiReadBuffer(file, function (buf) {
      try {
        var bytes = new Uint8Array(buf);
        if (bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4B) {
          kind = "XLSX";
          if (!window.AndroidApp || typeof AndroidApp.parseXlsxBase64 !== "function") {
            onErr("当前环境不支持 XLSX 解析");
            return;
          }
          var b64 = fiBufferToBase64(buf);
          var res = JSON.parse(String(AndroidApp.parseXlsxBase64(b64) || "{}"));
          if (res.error) { onErr("XLSX 解析失败：" + res.error); return; }
          if (!res.rows || !res.rows.length) { onErr("未识别到课程表格，请确认导出的是课表页"); return; }
          onRows(res.rows);
          return;
        }
        if (bytes.length >= 4 && bytes[0] === 0xD0 && bytes[1] === 0xCF
            && bytes[2] === 0x11 && bytes[3] === 0xE0) {
          kind = "旧版XLS";
          onErr('旧版 .xls 二进制格式暂不支持，请选择"导出为网页/HTML"，或另存为 .xlsx');
          return;
        }
        var text = fiDecodeBytes(bytes);
        if (!text) { onErr("文件编码无法识别，请另存为 UTF-8 后重试"); return; }
        if (/<table|<html/i.test(text)) {
          kind = "HTML";
          showCourses(parseHtmlCourses(text, S.settings.totalWeeks, S.settings.periods));
        } else {
          kind = text.indexOf("\t") >= 0 ? "TSV" : "CSV";
          onRows(fiCsvRows(text));
        }
      } catch (e) { onErr("解析失败：" + e.message); }
    }, onErr);
  }

  function fiShowResultError(msg) {
    fiSetStatus(msg, true);
    var box = $("fileImportResult");
    if (box) {
      box.innerHTML = '<div class="style-section"><div class="fi-error">' + esc(msg) + "</div></div>";
      box.style.display = "block";
    }
  }

  function fiUpdateSummary() {
    var total = fiCourses.length;
    var selected = fiChecked.filter(function (x) { return x; }).length;
    var cnt = $("fiCount");
    if (cnt) { cnt.textContent = "共解析出 " + total + " 门，已选 " + selected + " 门"; }
    var btn = $("fileImportConfirm");
    if (btn) {
      btn.textContent = "导入 " + selected + " 门";
      btn.disabled = selected === 0;
    }
  }

  function fiRenderResult() {
    var box = $("fileImportResult");
    if (!box) { return; }
    var html = '<div class="style-section"><div class="form-row">' +
      '<div class="form-group"><div class="form-label">开学日期（第 1 周周一）</div>' +
      '<input class="form-input" id="fiStartDate" type="date" value="' + esc(fiStartDate) + '"></div>' +
      '<div class="form-group"><div class="form-label">总周数</div>' +
      '<input class="form-input" id="fiTotalWeeks" type="number" min="1" max="40" value="' + fiTotalWeeks + '"></div></div></div>';
    html += '<div class="style-section"><div class="fi-head"><div id="fiCount"></div>' +
      '<div class="fi-head-actions"><button class="fi-link" id="fiSelectAll">全选</button>' +
      '<button class="fi-link" id="fiSelectNone">全不选</button></div></div>';
    html += '<div class="file-import-list">';
    fiCourses.forEach(function (c, i) {
      var dayOpts = "";
      for (var d = 1; d <= 7; d++) {
        dayOpts += '<option value="' + d + '"' + (c.day === d ? " selected" : "") + ">" + dayName(d) + "</option>";
      }
      html += '<div class="fi-item" data-idx="' + i + '">' +
        '<label class="fi-check"><input type="checkbox" data-check="' + i + '"' + (fiChecked[i] ? " checked" : "") + "></label>" +
        '<div class="fi-fields">' +
        '<input class="form-input" data-field="name" value="' + esc(c.name) + '" placeholder="课程名">' +
        '<div class="fi-row"><select class="form-input fi-day" data-field="day">' + dayOpts + "</select>" +
        '<input class="form-input fi-slim" type="number" min="1" max="' + S.settings.periods.length + '" data-field="start" value="' + c.start + '">' +
        '<span class="fi-dash">—</span>' +
        '<input class="form-input fi-slim" type="number" min="1" max="' + S.settings.periods.length + '" data-field="end" value="' + c.end + '"></div>' +
        '<input class="form-input" data-field="weeks" value="' + esc(c.weeks.join(",")) + '" placeholder="周次，如 1-8,10-16">' +
        '<div class="fi-row"><input class="form-input" data-field="location" value="' + esc(c.location || "") + '" placeholder="地点">' +
        '<input class="form-input" data-field="teacher" value="' + esc(c.teacher || "") + '" placeholder="教师"></div>' +
        "</div></div>";
    });
    html += '</div><label class="check-row"><input type="checkbox" id="fiReplaceAll"' + (fiReplaceAll ? " checked" : "") + '><span>先清空原有课程再导入</span></label>' +
      '<button class="btn" id="fileImportConfirm" style="margin-top:12px"></button></div>';
    box.innerHTML = html;
    box.style.display = "block";

    var fiStartEl = $("fiStartDate");
    if (fiStartEl) {
      fiStartEl.addEventListener("change", function () { fiStartDate = this.value; });
    }
    var fiWeeksEl = $("fiTotalWeeks");
    if (fiWeeksEl) {
      fiWeeksEl.addEventListener("input", function () { fiTotalWeeks = parseInt(this.value, 10) || fiTotalWeeks; });
    }
    box.querySelectorAll("[data-check]").forEach(function (cb) {
      cb.addEventListener("change", function () {
        var idx = parseInt(cb.dataset.check, 10);
        fiChecked[idx] = cb.checked;
        var item = cb.closest(".fi-item");
        if (item) { item.classList.toggle("off", !cb.checked); }
        fiUpdateSummary();
      });
    });
    box.querySelectorAll("[data-field]").forEach(function (input) {
      input.addEventListener("change", function () {
        var item = input.closest(".fi-item");
        var idx = parseInt(item.dataset.idx, 10);
        var c = fiCourses[idx];
        if (!c) { return; }
        var field = input.dataset.field;
        if (field === "day" || field === "start" || field === "end") {
          c[field] = parseInt(input.value, 10) || 0;
        } else if (field === "weeks") {
          c.weeks = fiParseWeeks(input.value);
        } else {
          c[field] = String(input.value || "").trim();
        }
      });
    });
    $("fiSelectAll").addEventListener("click", function () {
      fiChecked = fiCourses.map(function () { return true; });
      fiRenderResult();
    });
    $("fiSelectNone").addEventListener("click", function () {
      fiChecked = fiCourses.map(function () { return false; });
      fiRenderResult();
    });
    $("fiReplaceAll").addEventListener("change", function () { fiReplaceAll = this.checked; });
    $("fileImportConfirm").addEventListener("click", fiConfirmImport);
    fiUpdateSummary();
  }

  function fiTimeFromMin(minutes) {
    var m = ((parseInt(minutes, 10) % 1440) + 1440) % 1440;
    var h = Math.floor(m / 60);
    var mm = m % 60;
    return (h < 10 ? "0" : "") + h + ":" + (mm < 10 ? "0" : "") + mm;
  }

  function fiExtendPeriods(target) {
    var periods = S.settings.periods;
    var last = periods[periods.length - 1] || { start: "08:00", end: "08:45" };
    var dur = Math.max(5, timeToMin(last.end) - timeToMin(last.start));
    var cursor = timeToMin(last.end);
    while (periods.length < target && periods.length < 30) {
      var st = cursor + 5;
      var en = st + dur;
      periods.push({ start: fiTimeFromMin(st), end: fiTimeFromMin(en) });
      cursor = en;
    }
  }

  function fiConfirmImport() {
    var startEl = $("fiStartDate");
    var weeksEl = $("fiTotalWeeks");
    var startDate = startEl ? String(startEl.value || "") : String(fiStartDate || S.settings.startDate || "");
    if (!isBackupDate(startDate) || Store.parseDate(startDate).getDay() !== 1) {
      toast("请选择第一周的周一");
      return { added: 0, merged: 0, skipped: 0, invalid: 0 };
    }
    var weeksVal = weeksEl ? parseInt(weeksEl.value, 10) : parseInt(fiTotalWeeks || S.settings.totalWeeks, 10);
    if (isNaN(weeksVal) || weeksVal < 1 || weeksVal > 40) {
      toast("总周数需在 1-40 之间");
      return { added: 0, merged: 0, skipped: 0, invalid: 0 };
    }
    fiStartDate = startDate;
    fiTotalWeeks = weeksVal;
    var invalid = [];
    var selected = 0;
    var selectedCourses = [];
    fiCourses.forEach(function (c, i) {
      if (!fiChecked[i]) { return; }
      selected += 1;
      selectedCourses.push({ c: c, i: i });
    });
    if (!selected) { toast("请先勾选要导入的课程"); return { added: 0, merged: 0, skipped: 0, invalid: 0 }; }

    var maxWeek = weeksVal, maxEnd = 0;
    var incoming = [];
    selectedCourses.forEach(function (item) {
      var c = item.c;
      var name = String(c.name || "").trim();
      var start = parseInt(c.start, 10);
      var end = parseInt(c.end, 10);
      var day = parseInt(c.day, 10);
      if (!name || !(day >= 1 && day <= 7) || !(start >= 1) || !(end >= start) || end > 30) {
        invalid.push(item.i);
        return;
      }
      var keptWeeks = (Array.isArray(c.weeks) ? c.weeks.slice() : []).filter(function (w) { return Number.isInteger(w) && w >= 1 && w <= 40; });
      if (!keptWeeks.length || keptWeeks.length !== c.weeks.length) { invalid.push(item.i); return; }
      keptWeeks.forEach(function (w) { maxWeek = Math.max(maxWeek, w); });
      maxEnd = Math.max(maxEnd, end);
      incoming.push({
        name: name,
        teacher: String(c.teacher || "").trim(),
        location: String(c.location || "").trim(),
        day: day,
        start: start,
        end: end,
        weeks: keptWeeks,
        color: c.color,
        colorAuto: c.colorAuto
      });
    });

    invalid.forEach(function (i) {
      var item = document.querySelector('.fi-item[data-idx="' + i + '"]');
      if (item) { item.classList.add("invalid"); }
    });

    if (!incoming.length || (fiReplaceAll && invalid.length)) {
      toast("课程校验未通过，原课表已保留");
      return {added:0, merged:0, skipped:0, invalid:invalid.length};
    }
    if (S.settings.startDate !== startDate) { S.settings.weekOffset = 0; }
    S.settings.startDate = startDate;
    S.settings.totalWeeks = fiReplaceAll ? maxWeek : Math.max(maxWeek, S.settings.totalWeeks);
    if (maxWeek > weeksVal) { toast("已将学期延长至 " + maxWeek + " 周"); }
    fiExtendPeriods(maxEnd);
    var result = mergeCoursesInto(incoming, { replaceAll: fiReplaceAll });
    result.invalid = invalid.length;
    result.total = S.courses.length;
    if (!result.added && !result.merged) {
      toast(invalid.length ? "所选课程校验未通过，请检查课程名、星期与节次" : "没有可导入的课程");
      return result;
    }
    if (!Store.save(S)) { return; }
    viewWeek = Store.currentWeek(S);
    renderAll();
    closeTopSheet();
    var msg = "新增 " + result.added + " 门，合并 " + result.merged + " 门（周次已合并），跳过重复 " + result.skipped + " 门";
    if (invalid.length) { msg += "，忽略非法 " + invalid.length + " 门"; }
    toast(msg);
    return result;
  }

  window.__parseTableForTest = function (rows, totalWeeks) {
    return parseTableCourses(rows, totalWeeks || S.settings.totalWeeks, S.settings.periods);
  };
  window.__parseHtmlForTest = function (text) {
    return parseHtmlCourses(text, S.settings.totalWeeks, S.settings.periods);
  };
  window.__importHtmlForTest = function (text) {
    var parsed = parseHtmlCourses(text, S.settings.totalWeeks, S.settings.periods);
    fiCourses = parsed;
    fiChecked = parsed.map(function () { return true; });
    fiConfirmImport();
    return {
      parsed: parsed.length,
      courses: S.courses.map(function (c) {
        return { id: c.id, name: c.name, teacher: c.teacher, location: c.location,
          day: c.day, start: c.start, end: c.end, weeks: c.weeks, color: c.color };
      }),
      domCount: document.querySelectorAll("#ttGrid .g-course").length
    };
  };
  window.__htmlToRowsForTest = fiHtmlRows;
  window.__parseCsvForTest = fiCsvRows;
  window.__parseWeeksForTest = function (text, totalWeeks) {
    return fiParseWeeks(text, totalWeeks || S.settings.totalWeeks);
  };
  window.__fiConfirmForTest = function (list, replaceAll) {
    fiCourses = (list || []).slice();
    fiChecked = fiCourses.map(function () { return true; });
    fiReplaceAll = replaceAll === true;
    return fiConfirmImport();
  };
  window.__fiLoadCoursesForTest = fiLoadCourses;
  window.__deleteCourseForTest = function (id) {
    return deleteCourseById(id);
  };
  window.__grabForTest = function (html) {
    var courses = parseHtmlCourses(String(html || ""), S.settings.totalWeeks, S.settings.periods);
    if (!courses.length) {
      toast("未识别到课表，请确认停留在课表页面后重试");
      return 0;
    }
    fiLoadCourses(courses);
    return courses.length;
  };

  function isBackupDate(v) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || ""));
    if (!m) { return false; }
    var d = new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10));
    return d.getFullYear() === parseInt(m[1], 10) &&
      d.getMonth() === parseInt(m[2], 10) - 1 &&
      d.getDate() === parseInt(m[3], 10);
  }

  function sanitizeBackupPeriods(arr) {
    if (!Array.isArray(arr) || !arr.length) { return null; }
    var out = [];
    for (var i = 0; i < arr.length; i++) {
      var p = arr[i];
      if (!p || !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(p.start || "")) ||
          !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(p.end || ""))) {
        return null;
      }
      out.push({ start: p.start, end: p.end });
    }
    return out;
  }

  function sanitizeBackupCourses(rawCourses, maxPeriods) {
    var out = [];
    var skipped = 0;
    var palette = (window.Store && Store.PALETTE) ? Store.PALETTE : ["#4F7CF7"];
    rawCourses.forEach(function (c) {
      if (!c || typeof c !== "object") { skipped += 1; return; }
      var name = typeof c.name === "string" ? c.name.trim() : "";
      if (!name) { skipped += 1; return; }
      var day = parseInt(c.day, 10);
      var start = parseInt(c.start, 10);
      var end = parseInt(c.end, 10);
      if (!(day >= 1 && day <= 7) || !(start >= 1 && end <= maxPeriods) || start > end) {
        skipped += 1;
        return;
      }
      var weeks = [];
      if (Array.isArray(c.weeks)) {
        c.weeks.forEach(function (w) {
          var n = parseInt(w, 10);
          if (isFinite(n) && n > 0) { weeks.push(n); }
        });
      }
      weeks = Array.from(new Set(weeks)).sort(function (a, b) { return a - b; });
      if (!weeks.length) { skipped += 1; return; }
      var color = (typeof c.color === "string" && /^#[0-9A-Fa-f]{6}$/.test(c.color))
        ? c.color : palette[out.length % palette.length];
      var examDate = isBackupDate(c.examDate) ? String(c.examDate) : "";
      var examTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(String(c.examTime || "")) ? String(c.examTime) : "";
      out.push({
        id: (typeof c.id === "string" && c.id) ? c.id : Store.uid(),
        name: name,
        teacher: typeof c.teacher === "string" ? c.teacher : "",
        location: typeof c.location === "string" ? c.location : "",
        color: color,
        colorAuto: c.colorAuto === true,
        hasExam: c.hasExam === true,
        examDate: examDate,
        examTime: examTime,
        examRoom: typeof c.examRoom === "string" ? c.examRoom.slice(0, 40) : "",
        examSeat: typeof c.examSeat === "string" ? c.examSeat.slice(0, 20) : "",
        day: day,
        start: start,
        end: end,
        weeks: weeks
      });
    });
    return { courses: out, skipped: skipped };
  }

  function applyBackup(prep) {
    S.courses = prep.courses;
    if (prep.mode === "full") {
      if (prep.periods && prep.periods.length) { S.settings.periods = prep.periods; }
      if (prep.semesterName != null) { S.settings.semesterName = prep.semesterName; }
      if (prep.startDate) { S.settings.startDate = prep.startDate; }
      if (prep.totalWeeks) { S.settings.totalWeeks = prep.totalWeeks; }
      if (prep.weekOffset != null) { S.settings.weekOffset = prep.weekOffset; }
    }
    viewWeek = Math.min(Math.max(1, viewWeek), S.settings.totalWeeks);
    if (!Store.save(S, true)) { return; }
    applyTheme();
    renderAll();
    closeTopSheet();
    var msg = "已恢复 " + prep.courses.length + " 门课程";
    if (prep.periods) { msg += "；作息已同步为备份的 " + prep.periods.length + " 节"; }
    if (prep.skipped) { msg += "；已跳过 " + prep.skipped + " 条非法课程"; }
    toast(msg);
  }

  function openBackupSheet() {
    renderBackupBody();
    openSheet("sheet-backup");
  }

  function renderBackupBody() {
    var body = $("backupBody");
    if (!body) { return; }
    var exportText = JSON.stringify(S, null, 2);
    var html = "";
    html += '<div class="style-section"><div class="style-section-title">导出</div>' +
      '<textarea class="my-json" id="backupExport" readonly>' + esc(exportText) + '</textarea>' +
      '<div class="image-actions" style="margin-top:8px">' +
      '<button class="image-btn" id="backupCopy">复制文本</button>' +
      '<button class="image-btn" id="backupShare">分享为文件</button></div>' +
      '<div class="form-tip">导出的文件含你的课程与作息，请自行保管，App 不上传任何数据。</div></div>';

    html += '<div class="style-section"><div class="style-section-title">恢复</div>' +
      '<textarea class="my-json" id="backupImport" placeholder="粘贴备份 JSON"></textarea>' +
      '<div class="image-actions" style="margin-top:8px">' +
      '<button class="image-btn" id="backupPaste">粘贴并恢复</button></div>' +
      '<div style="margin-top:10px">' +
      '<label class="check-row"><input type="radio" name="backupMode" value="courses" checked><span>仅恢复课程</span></label>' +
      '<label class="check-row"><input type="radio" name="backupMode" value="full"><span>完整恢复（课程 + 作息 + 学期）</span></label>' +
      '</div>' +
      '<button class="btn" id="backupRun">执行恢复</button>' +
      '<div class="form-tip">恢复前需二次点击确认；外观设置、背景图与日历开关不会被覆盖。</div></div>';

    body.innerHTML = html;

    var history = Store.historyList();
    if (history.length) {
      var box = document.createElement("div");
      box.className = "style-section";
      box.innerHTML = '<div class="style-section-title">自动备份 · 最近 5 次课程或学期修改</div>';
      history.forEach(function (entry) {
        var btn = document.createElement("button");
        btn.className = "image-btn snapshot";
        btn.textContent = new Date(entry.time).toLocaleString() + " · " + entry.courses.length + " 条 · 恢复";
        btn.onclick = function () {
          if (window.confirm("恢复此时的课程、学期和作息？当前课表将自动备份。")) {
            applyBackup(Object.assign({}, entry.settings, {mode:"full",courses:entry.courses,skipped:0}));
          }
        };
        box.appendChild(btn);
      });
      body.insertBefore(box, body.firstChild);
    }
    $("backupCopy").addEventListener("click", function () {
      var text = JSON.stringify(S, null, 2);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { toast("已复制备份文本"); }, function () {
          toast("复制失败，请长按文本框手动复制");
        });
      } else {
        toast("复制失败，请长按文本框手动复制");
      }
    });

    $("backupShare").addEventListener("click", function () {
      if (!window.AndroidApp || typeof AndroidApp.shareCourseFile !== "function") {
        toast("当前环境不支持分享");
        return;
      }
      var d = new Date();
      var name = "小猫课程表-备份-" + d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()) + ".json";
      try {
        AndroidApp.shareCourseFile(name, JSON.stringify(S));
      } catch (e) {
        toast("分享失败：" + e.message);
      }
    });

    $("backupPaste").addEventListener("click", function () {
      if (navigator.clipboard && navigator.clipboard.readText) {
        navigator.clipboard.readText().then(function (text) {
          $("backupImport").value = text;
          toast("已粘贴，请检查后点击执行恢复");
        }, function () {
          toast("无法读取剪贴板，请长按文本框手动粘贴");
        });
      } else {
        toast("无法读取剪贴板，请长按文本框手动粘贴");
      }
    });

    var pendingBackup = null;
    $("backupRun").addEventListener("click", function () {
      var text = String($("backupImport").value || "").trim();
      if (!text) { toast("请先粘贴备份 JSON"); return; }
      var obj;
      try { obj = JSON.parse(text); } catch (e) { toast("内容不是有效的 JSON"); return; }
      if (!obj || !Array.isArray(obj.courses)) { toast("缺少课程数据，可能不是备份文件"); return; }

      var modeEl = document.querySelector('input[name="backupMode"]:checked');
      var mode = modeEl ? modeEl.value : "courses";
      var periods = (mode === "full" && obj.settings && obj.settings.periods)
        ? sanitizeBackupPeriods(obj.settings.periods) : null;
      var maxPeriods = periods ? periods.length : S.settings.periods.length;
      var res = sanitizeBackupCourses(obj.courses, maxPeriods);
      if (!res.courses.length) { toast("没有可恢复的课程"); return; }

      var prep = { mode: mode, courses: res.courses, skipped: res.skipped, periods: periods,
        semesterName: null, startDate: "", totalWeeks: 0, weekOffset: null };
      if (mode === "full" && obj.settings) {
        if (typeof obj.settings.semesterName === "string") { prep.semesterName = obj.settings.semesterName.slice(0, 40); }
        if (isBackupDate(obj.settings.startDate)) { prep.startDate = obj.settings.startDate; }
        var tw = parseInt(obj.settings.totalWeeks, 10);
        if (isFinite(tw)) { prep.totalWeeks = Math.min(40, Math.max(1, tw)); }
        var wo = parseInt(obj.settings.weekOffset, 10);
        if (isFinite(wo)) { prep.weekOffset = Math.min(40, Math.max(-40, wo)); }
      }

      if (pendingBackup && Date.now() - pendingBackup.at < 3000) {
        var ready = pendingBackup.prep;
        pendingBackup = null;
        applyBackup(ready);
        return;
      }
      pendingBackup = { at: Date.now(), prep: prep };
      toast("再次点击确认恢复（3 秒内有效）");
    });
  }

  function openMyStyleSheet() {
    renderMyStyleBody();
    openSheet("sheet-my-style");
  }

  function animateStyleEntrance() {
    if (prefersReducedMotion()) { return; }
    var body = $("styleBody");
    if (!body) { return; }
    var groups = Array.prototype.filter.call(body.children, function (el) {
      return el.classList && (el.classList.contains("style-group") || el.classList.contains("style-section"));
    });
    groups.slice(0, 8).forEach(function (el, i) {
      el.classList.add("anim-in");
      el.style.animationDelay = Math.min(i * 25, 200) + "ms";
    });
    var cards = body.querySelectorAll(".theme-card");
    Array.prototype.slice.call(cards, 0, 12).forEach(function (card, i) {
      card.classList.add("theme-card-in");
      card.style.animationDelay = (i * 20) + "ms";
    });
  }

  function openStyleSheet() {
    var dark = isDarkNow();
    var sk = S.settings.skin || "grad";
    var allowAccent = sk === "pixel" || sk === "clean";
    var scrollTop = $("styleBody") ? $("styleBody").scrollTop : 0;
    var html = "";

    html += styleGroupOpen("look", "外观", true);
    html += '<div class="style-section"><div class="style-section-title">特色主题</div><div class="theme-presets" id="themePresets">';
    THEME_PRESETS.forEach(function (t, i) {
      var presets = BG_PRESETS[t.bg] || BG_PRESETS["default"];
      var grad = dark ? presets.dark : presets.light;
      var preview = grad ? ("background:" + grad + ";") : "background:var(--card-2);";
      var active = (S.settings.bgTheme === t.bg && S.settings.bgPattern === t.pattern && (S.settings.bgDeco || "none") === (t.deco || "none") && (S.settings.skin || "grad") === (t.skin || "grad")) ? " active" : "";
      var dotColor = t.skin === "pixel" ? "#3ECF8E" : (t.skin === "clean" ? "#111111" : "#4A5A7A");
      html += '<button class="theme-card' + active + '" data-idx="' + i + '">' +
        '<div class="theme-preview" style="' + preview + '"><span class="theme-dot" style="background:' + dotColor + ';"></span></div>' +
        '<div class="theme-name">' + esc(t.name) + "</div></button>";
    });
    html += "</div></div>";

    if (allowAccent) {
      html += '<div class="style-section"><div class="style-section-title">主题色</div><div class="accent-grid" id="accentGrid">';
      ACCENTS.forEach(function (c) {
        html += '<button class="accent-cell' + (S.settings.accent === c.hex ? " active" : "") + '" data-color="' + c.hex + '">' +
          '<span class="accent-dot" style="background:' + c.hex + ';"></span>' +
          '<span class="accent-name">' + esc(c.name) + "</span></button>";
      });
      html += "</div>";
      html += '<div class="accent-custom-row"><input type="color" class="accent-custom" id="accentCustomInput" value="' + esc(S.settings.accent) + '" title="自定义主题色">' +
        '<span class="accent-custom-label">自定义</span></div>';
      html += "</div>";
    }

    var themeMode = S.settings.theme || "auto";
    html += '<div class="style-section"><div class="style-section-title">深色模式</div><div class="seg theme-slider" data-key="theme"><span class="seg-thumb" aria-hidden="true"></span>' +
      '<button data-val="auto" class="' + (themeMode === "auto" ? "active" : "") + '">跟随系统</button>' +
      '<button data-val="light" class="' + (themeMode === "light" ? "active" : "") + '">浅色</button>' +
      '<button data-val="dark" class="' + (themeMode === "dark" ? "active" : "") + '">深色</button>' +
      '<button data-val="timed" class="' + (themeMode === "timed" ? "active" : "") + '">定时</button></div>';
    if (themeMode === "timed") {
      html += '<div class="form-row" style="margin-top:10px">' +
        '<div class="form-group"><div class="form-label">深色开始</div><input type="time" class="form-input" id="darkStartInput" value="' + esc(S.settings.darkStart || "19:00") + '"></div>' +
        '<div class="form-group"><div class="form-label">深色结束</div><input type="time" class="form-input" id="darkEndInput" value="' + esc(S.settings.darkEnd || "07:00") + '"></div></div>';
      html += '<div class="form-tip">跨午夜也支持（如 19:00–07:00）。</div>';
    }
    html += "</div>";
    var themeAnimOpts = [["ink", "水墨点染"], ["erode", "噪声侵蚀"], ["circle", "圆形扩散"], ["fade", "淡入淡出"], ["random", "随机"], ["off", "关闭"]];
    var curThemeAnim = S.settings.themeAnim || "ink";
    html += '<div class="style-section"><div class="style-section-title">主题切换动画</div><div class="seg theme-slider" data-key="themeAnim"><span class="seg-thumb" aria-hidden="true"></span>';
    themeAnimOpts.forEach(function (o) {
      html += '<button data-val="' + o[0] + '" class="' + (curThemeAnim === o[0] ? "active" : "") + '">' + o[1] + "</button>";
    });
    html += "</div></div>";
    html += '<div class="style-section"><div class="style-section-title">过渡动画</div>' +
      '<label class="check-row"><input type="checkbox" class="style-check" data-key="animations" ' + (S.settings.animations !== false ? "checked" : "") + '><span>启用界面过渡动画</span></label></div>';
    html += '<div class="style-section"><div class="style-section-title">时段明暗</div>' +
      '<label class="check-row"><input type="checkbox" class="style-check" data-key="periodTint" ' + (S.settings.periodTint === true ? "checked" : "") + '><span>按上午/晚间调整课程底色</span></label>' +
      '<div class="form-tip">上午略亮、晚间略暗，便于区分时段；文字颜色由下方单独设置。</div></div>';
    var globalTextColor = getGlobalCourseTextColor();
    html += '<div class="style-section"><div class="style-section-title">课程块文字颜色</div>' +
      styleSegRow("文字颜色", "courseTextColor", [["auto", "自动反色"], ["#1B2430", "深色字"], ["#FFFFFF", "白字"]]) +
      '<div class="accent-custom-row"><input type="color" class="accent-custom" id="courseTextColorCustom" value="' + esc(globalTextColor || "#1B2430") + '" title="自定义课程块文字颜色">' +
      '<span class="accent-custom-label">自定义颜色</span></div>' +
      '<div class="form-tip">「自动反色」按每块底色自动选深字或白字（推荐）；选深色、白字或自定义后，所有课程块的文字统一使用该颜色。</div></div>';
    html += styleGroupClose();
    html += styleGroupOpen("bg", "背景", false);

    if (allowAccent) {
      html += '<div class="style-section"><div class="style-section-title">课表背景</div><div class="bg-options" id="bgOptions">';
      Object.keys(BG_PRESETS).forEach(function (key) {
        var p = BG_PRESETS[key];
        var grad = dark ? p.dark : p.light;
        var style = grad ? ("background:" + grad + ";") : "background:var(--card-2);";
        html += '<button class="bg-cell' + (S.settings.bgTheme === key ? " active" : "") + '" data-key="' + key + '">' +
          '<div class="bg-preview" style="' + style + '"></div><div class="bg-name">' + esc(p.name) + "</div></button>";
      });
      html += "</div></div>";
    }

    if (allowAccent) {
      html += '<div class="style-section"><div class="style-section-title">背景图案</div><div class="pattern-options" id="patternOptions">';
      Object.keys(PATTERNS).forEach(function (key) {
        var p = PATTERNS[key];
        var previewCss = p.css ? p.css.replace(/var\(--pattern-ink\)/g, "rgba(128,140,170,0.35)") : "";
        var style = "background-color:var(--card-2);" + previewCss;
        html += '<button class="pattern-cell' + (S.settings.bgPattern === key ? " active" : "") + '" data-key="' + key + '">' +
          '<div class="pattern-preview" style="' + style + '"></div><div class="pattern-name">' + esc(p.name) + "</div></button>";
      });
      html += "</div>";
      html += '<div class="slider-row"><span class="slbl">图案浓淡</span><input type="range" id="patOpacity" min="0" max="100" step="2" value="' + (S.settings.patternOpacity == null ? 100 : S.settings.patternOpacity) + '"><span class="sval" id="patOpacityVal">' + (S.settings.patternOpacity == null ? 100 : S.settings.patternOpacity) + "%</span></div>";
      html += "</div>";
    }

    html += '<div class="style-section"><div class="style-section-title">背景图像</div>';
    html += '<div class="image-box">' +
      '<div class="image-thumb" id="bgThumb" style="' + (S.settings.bgImage ? "background-image:url(&quot;" + S.settings.bgImage + "&quot;);" : "") + '"></div>' +
      '<div class="image-actions">' +
      '<button class="image-btn" id="bgPickBtn">' + (S.settings.bgImage ? "更换图片" : "选择图片") + "</button>" +
      (S.settings.bgImage ? '<button class="image-btn ghost" id="bgRemoveBtn">移除图片</button>' : "") +
      "</div></div>";
    html += '<input type="file" id="bgFileInput" accept="image/*" style="display:none">';
    if (S.settings.bgImage) {
      html += '<button class="btn" id="bgAdjustBtn" style="margin-top:12px">调整背景（预览实时效果）</button>';
      html += '<div class="form-tip">进入调整模式后可上拉底部窗口，实时调整三色、不透明度、饱和度、亮度、模糊与图片位置大小。</div>';
    } else {
      html += '<div class="form-tip">选择图片后，可进入调整模式实时预览课表背景效果。</div>';
    }
    html += "</div>";

    html += styleGroupClose();
    html += styleGroupOpen("layout", "布局与密度", true);
    html += '<div class="style-section"><div class="style-section-title">显示效果</div>';
    html += styleSegRow("课程块圆角", "blockRadius", [["s", "直角"], ["m", "圆润"], ["l", "大圆角"]]);
    html += styleSegRow("课表高度", "fitMode", [["fit", "一页展示"], ["free", "自由滚动"]]);
    var fitIsFree = (S.settings.fitMode || "fit") === "free";
    html += '<div class="' + (fitIsFree ? "" : "hidden") + '">' + styleSegRow("内容密度", "rowDensity", [["compact", "紧凑"], ["normal", "标准"], ["cozy", "宽松"]]) + "</div>";
    if (fitIsFree) {
      html += '<div class="form-tip">自由滚动模式下可上下滑动查看完整课表，内容密度控制行高与字号。</div>';
    }
    html += styleSegRow("行距", "lineHeightScale", [["compact", "紧凑"], ["normal", "标准"], ["loose", "宽松"]]);
    html += styleSegRow("字重", "fontWeight", [["normal", "常规"], ["medium", "标准"], ["bold", "加粗"]]);
    html += styleSegRow("今天强调", "todayStyle", [["none", "无"], ["bg", "底色"], ["border", "描边"], ["bold", "加粗"]]);
    html += '<label class="check-row"><input type="checkbox" class="style-check" data-key="showEndTime" ' + (S.settings.showEndTime !== false ? "checked" : "") + '><span>时间列显示结束时间</span></label>';
    html += '<label class="check-row"><input type="checkbox" class="style-check" data-key="showGridLines" ' + (S.settings.showGridLines === true ? "checked" : "") + '><span>显示课表格线</span></label>';
    html += '<label class="check-row"><input type="checkbox" class="style-check" data-key="focusMode" ' + (S.settings.focusMode === true ? "checked" : "") + '><span>专注模式（只看今天）</span></label>';
    html += '<label class="check-row"><input type="checkbox" class="style-check" data-key="vacationMode" ' + (S.settings.vacationMode === true ? "checked" : "") + '><span>假期模式（本周无课）</span></label>';
    html += '<label class="check-row"><input type="checkbox" class="style-check" data-key="examMode" ' + (S.settings.examMode === true ? "checked" : "") + '><span>考试周模式（只显示有考试的课）</span></label>';
    html += "</div>";
    html += styleGroupClose();
    html += styleGroupOpen("misc", "内容与其他", false);

    var opPct = Math.round((S.settings.courseOpacity == null ? 0.8 : S.settings.courseOpacity) * 100);
    html += '<div class="style-section"><div class="style-section-title">课程块内容</div>' +
      '<label class="check-row"><input type="checkbox" id="showLocChk" ' + (S.settings.showLocation !== false ? "checked" : "") + '><span>显示上课地点</span></label>' +
      '<label class="check-row"><input type="checkbox" id="showTeacherChk" ' + (S.settings.showTeacher !== false ? "checked" : "") + '><span>显示教师名称</span></label>' +
      '<label class="check-row"><input type="checkbox" class="style-check" data-key="showEmptyHint" ' + (S.settings.showEmptyHint !== false ? "checked" : "") + '><span>显示空课表提示</span></label></div>';

    html += '<div class="style-section"><div class="style-section-title">课程框</div>';
    html += '<div class="slider-row"><span class="slbl" style="width:auto;flex:1">课程框透明度</span>' +
      '<span class="sval" id="courseOpacityVal">' + opPct + "%</span></div>";
    html += '<input type="range" class="mp-range" id="courseOpacityRange" min="60" max="100" step="5" value="' + opPct + '">';
    html += '<div class="form-tip">仅调整课程块底色透明度，文字保持清晰；范围 60%~100%，默认 80%。</div></div>';

    html += '<div class="style-section"><div class="style-section-title">今日页昵称</div>' +
      '<input class="form-input" id="styleNickname" maxlength="12" placeholder="例如：小明（留空则不显示）" value="' + esc(S.settings.nickname) + '">' +
      '<div class="form-tip">设置后今日页会显示「早上好，xxx」的问候，仅保存在本机。</div></div>';

    html += '<div class="style-section"><button class="btn btn-secondary" id="openMyStyleBtn">我的风格（预设 / 导入导出）</button></div>';
    html += '<div class="style-section"><button class="btn" id="resetAppearanceBtn" style="background:var(--danger-weak);color:var(--danger)">恢复默认外观</button>' +
      '<div class="form-tip">仅重置外观相关设置，不影响课程、作息、昵称与日历同步。</div></div>';
    html += styleGroupClose();

    $("styleBody").innerHTML = html;
    $("styleBody").scrollTop = scrollTop;
    animateStyleEntrance();
    var panelThemeSeg = $("styleBody").querySelector('.seg[data-key="theme"]');
    if (panelThemeSeg) {
      updateThemeThumb(false, panelThemeSeg);
      bindSegSlider(panelThemeSeg, {
        valueAttr: "val",
        key: "theme",
        kind: "theme",
        afterApply: function () {
          renderAll();
          openStyleSheet();
        }
      });
    }
    $("styleBody").querySelectorAll(".seg.theme-slider[data-key]").forEach(function (seg) {
      if (seg === panelThemeSeg) { return; }
      updateThemeThumb(false, seg);
      var k = seg.dataset.key;
      if (k === "fitMode") {
        bindSegSlider(seg, { valueAttr: "val", key: "fitMode", kind: "fitMode" });
      } else {
        bindSegSlider(seg, { valueAttr: "val", key: k, kind: "immediate" });
      }
    });

    $("themePresets").querySelectorAll(".theme-card").forEach(function (card) {
      card.addEventListener("click", function () {
        var t = THEME_PRESETS[parseInt(card.dataset.idx, 10)];
        if (!t) { return; }
        S.settings.bgTheme = t.bg;
        S.settings.bgPattern = t.pattern;
        S.settings.bgDeco = t.deco || "none";
        S.settings.skin = t.skin || "grad";
        S.settings.patternOpacity = t.pOp;
        if (!Store.save(S)) { return; }
        applyAppearance(isDarkNow());
        renderAll();
        openStyleSheet();
      });
    });

    var accentGridEl = $("accentGrid");
    if (accentGridEl) {
      accentGridEl.querySelectorAll(".accent-cell").forEach(function (btn) {
        btn.addEventListener("click", function () {
          S.settings.accent = btn.dataset.color;
          if (!Store.save(S)) { return; }
          applyAppearance(isDarkNow());
          accentGridEl.querySelectorAll(".accent-cell").forEach(function (b) { b.classList.remove("active"); });
          btn.classList.add("active");
          var custom = $("accentCustomInput");
          if (custom) { custom.value = S.settings.accent; }
        });
      });
    }

    var accentCustomEl = $("accentCustomInput");
    if (accentCustomEl) {
      accentCustomEl.addEventListener("input", function () {
        var v = String(this.value || "").toLowerCase();
        if (!/^#[0-9a-f]{6}$/.test(v)) { return; }
        S.settings.accent = v;
        if (!Store.save(S)) { return; }
        applyAppearance(isDarkNow());
        if (accentGridEl) {
          accentGridEl.querySelectorAll(".accent-cell").forEach(function (b) { b.classList.remove("active"); });
        }
      });
    }

    var bgOptionsEl = $("bgOptions");
    var courseTextSeg = $("styleBody").querySelector('.seg[data-key="courseTextColor"]');
    var courseTextCustom = $("courseTextColorCustom");
    if (courseTextSeg && courseTextCustom) {
      courseTextSeg.querySelectorAll("button").forEach(function (btn) {
        btn.addEventListener("click", function () {
          courseTextCustom.value = String(btn.dataset.val).toUpperCase() === "AUTO" ? "#1B2430" : String(btn.dataset.val).toUpperCase();
        });
      });
      courseTextCustom.addEventListener("input", function () {
        var v = String(this.value || "").toUpperCase();
        if (!/^#[0-9A-F]{6}$/.test(v)) { return; }
        S.settings.courseTextColor = v;
        if (!Store.save(S)) { return; }
        renderAll();
        courseTextSeg.querySelectorAll("button").forEach(function (b) {
          b.classList.toggle("active", String(b.dataset.val).toUpperCase() === v);
        });
        updateThemeThumb(false, courseTextSeg);
      });
    }
    if (bgOptionsEl) {
      bgOptionsEl.querySelectorAll(".bg-cell").forEach(function (btn) {
        btn.addEventListener("click", function () {
          S.settings.bgTheme = btn.dataset.key;
          if (!Store.save(S)) { return; }
          applyAppearance(isDarkNow());
          bgOptionsEl.querySelectorAll(".bg-cell").forEach(function (b) { b.classList.remove("active"); });
          btn.classList.add("active");
        });
      });
    }

    var po = $("patternOptions");
    if (po) {
      po.querySelectorAll(".pattern-cell").forEach(function (btn) {
        btn.addEventListener("click", function () {
          S.settings.bgPattern = btn.dataset.key;
          if (!Store.save(S)) { return; }
          applyAppearance(isDarkNow());
          po.querySelectorAll(".pattern-cell").forEach(function (b) { b.classList.remove("active"); });
          btn.classList.add("active");
        });
      });
    }

    var op = $("patOpacity");
    if (op) {
      op.addEventListener("input", function () {
        S.settings.patternOpacity = parseInt(this.value, 10) || 0;
        var pv = $("patOpacityVal");
        if (pv) { pv.textContent = S.settings.patternOpacity + "%"; }
        if (!Store.save(S)) { return; }
        applyAppearance(isDarkNow());
      });
    }

    var opRange = $("courseOpacityRange");
    if (opRange) {
      var paintCourseOpacity = function () {
        var min = parseInt(opRange.min, 10);
        var max = parseInt(opRange.max, 10);
        var v = parseInt(opRange.value, 10);
        var p = max > min ? ((v - min) / (max - min)) * 100 : 0;
        opRange.style.backgroundImage = "linear-gradient(to right, var(--brand) 0%, var(--brand) " + p +
          "%, var(--card-2) " + p + "%, var(--card-2) 100%)";
      };
      paintCourseOpacity();
      opRange.addEventListener("input", function () {
        var pct = parseInt(opRange.value, 10) || 80;
        S.settings.courseOpacity = pct / 100;
        var val = $("courseOpacityVal");
        if (val) { val.textContent = pct + "%"; }
        paintCourseOpacity();
        renderAll();
      });
      opRange.addEventListener("change", function () {
        if (!Store.save(S)) { return; }
      });
    }

    $("bgPickBtn").addEventListener("click", function () {
      var input = $("bgFileInput");
      if (input) { input.click(); }
    });

    $("bgFileInput").addEventListener("change", function () {
      var file = this.files && this.files[0];
      if (!file) { return; }
      toast("正在处理图片…");
      compressImage(file, function (dataUrl) {
        S.settings.bgImage = dataUrl;
        if (!Store.save(S)) { return; }
        applyAppearance(isDarkNow());
        renderStyleSheetRefresh();
        toast("背景图片已设置");
      });
    });

    var removeBtn = $("bgRemoveBtn");
    if (removeBtn) {
      removeBtn.addEventListener("click", function () {
        S.settings.bgImage = "";
        if (!Store.save(S)) { return; }
        applyAppearance(isDarkNow());
        renderStyleSheetRefresh();
        toast("已移除背景图片");
      });
    }

    var adjustBtn = $("bgAdjustBtn");
    if (adjustBtn) {
      adjustBtn.addEventListener("click", function () {
        enterBgAdjust();
      });
    }

    $("showLocChk").addEventListener("change", function () {
      S.settings.showLocation = this.checked;
      if (!Store.save(S)) { return; }
      renderAll();
    });

    $("showTeacherChk").addEventListener("change", function () {
      S.settings.showTeacher = this.checked;
      if (!Store.save(S)) { return; }
      renderAll();
    });

    $("styleBody").querySelectorAll(".seg[data-key]").forEach(function (seg) {
      if (seg.classList.contains("theme-slider") || seg.dataset.key === "theme") { return; }
      seg.querySelectorAll("button").forEach(function (btn) {
        btn.addEventListener("click", function (e) {
          var key = seg.dataset.key;
          var update = function () {
            S.settings[key] = btn.dataset.val;
            if (!Store.save(S)) { return; }
            if (key === "theme") { applyTheme(); } else { applyAppearance(isDarkNow()); }
            seg.querySelectorAll("button").forEach(function (b) { b.classList.remove("active"); });
            btn.classList.add("active");
            renderAll();
            if (key === "fitMode" || key === "theme") {
              openStyleSheet();
            }
          };
          if (key === "theme") {
            runThemeTransition(e.clientX, e.clientY, update);
          } else {
            update();
          }
        });
      });
    });

    ["darkStartInput", "darkEndInput"].forEach(function (id) {
      var inp = $(id);
      if (!inp) { return; }
      inp.addEventListener("change", function () {
        var v = String(inp.value || "");
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) { return; }
        if (id === "darkStartInput") { S.settings.darkStart = v; }
        else { S.settings.darkEnd = v; }
        if (!Store.save(S)) { return; }
        applyTheme();
      });
    });

    $("styleNickname").addEventListener("input", function () {
      S.settings.nickname = this.value.slice(0, 12);
      if (!Store.save(S)) { return; }
      renderToday();
    });

    $("styleBody").querySelectorAll(".style-check").forEach(function (chk) {
      chk.addEventListener("change", function () {
        var key = chk.dataset.key;
        S.settings[key] = chk.checked;
        if (!Store.save(S)) { return; }
        if (key === "animations" || key === "periodTint") { applyTheme(); }
        if (key === "vacationMode" && chk.checked) {
          toast("假期模式会隐藏课程，数据不会删除");
        }
        if (key === "examMode" && chk.checked) {
          toast("仅隐藏显示，不会删除课程");
        }
        renderAll();
      });
    });

    $("styleBody").querySelectorAll(".style-group-head").forEach(function (head) {
      head.addEventListener("click", function () {
        var group = head.closest(".style-group");
        if (!group) { return; }
        var openNow = !group.classList.contains("open");
        group.classList.toggle("open", openNow);
        var arrow = head.querySelector(".style-group-arrow");
        if (arrow) { arrow.textContent = openNow ? "▾" : "▸"; }
        var st = styleGroupsState();
        st[group.dataset.group] = openNow;
        try { localStorage.setItem("ct.style.groups", JSON.stringify(st)); } catch (e) { }
      });
    });

    $("openMyStyleBtn").addEventListener("click", openMyStyleSheet);

    var resetArmedAt = 0;
    $("resetAppearanceBtn").addEventListener("click", function () {
      var now = Date.now();
      if (now - resetArmedAt > 3000) {
        resetArmedAt = now;
        toast("再次点击确认恢复默认外观");
        return;
      }
      resetArmedAt = 0;
      resetAppearance();
    });

    openSheet("sheet-style");
  }

  function renderStyleSheetRefresh() {
    var current = $("styleBody").scrollTop;
    openStyleSheet();
    $("styleBody").scrollTop = current;
  }

  // ============ 更新日志 ============
  function openChangelog() {
    var LOG = [
      { v: "v1.1.0", d: "2027-01-01", items: [
        "新增学期管理、课程统计、冲突提示、单次调课与停课、桌面组件",
        "新增最近五次课表自动备份、系统日历提醒和减少动效选项",
        "修复手动校周日期、导入覆盖和周数截断问题"
      ] },
      { v: "v1.0.3", d: "2026-12-22", items: [
        "个性化 → 外观新增「课程块文字颜色」：自动反色、深色字、白字或自定义",
        "手动文字颜色全课表统一，切换深浅主题也保持；可随时切回自动反色"
      ] },
      { v: "v1.0.2", d: "2026-12-22", items: [
        "修复课表配色：同名课程统一同色、不同课名自动避撞",
        "旧数据一次性修复同名多色/撞色，浅色块改用高对比深色字"
      ] },
      { v: "v1.0.1", d: "2026-12-21", items: [
        "关于页新增「反馈与建议」：GitHub Issues / GitHub Discussions / QQ 群 1108707735 / 复制诊断信息"
      ] },
      { v: "v1.0.0", d: "2026-12-21", items: [
        "正式版 1.0.0 发布：东北大学秦皇岛分校教务登录页手机适配（viewport + 移动端样式）",
        "开源发布：GitHub · CatTimetable（MIT）"
      ] },
      { v: "v0.17.63", d: "2026-12-16", items: [
        "深色主题+背景图：暗化蒙层 .55→.78，卡片透明度 .08→.13，文字/卡片不再发灰"
      ] },
      { v: "v0.17.62", d: "2026-12-16", items: [
        "修周切换动画中再滑被吞：pointerdown 先立刻收尾当前过渡再开始新的滑动"
      ] },
      { v: "v0.17.61", d: "2026-12-16", items: [
        "周切换松手缓动放缓：.2s cubic-bezier(.2,.7,.3,1) → .28s cubic-bezier(.25,.46,.45,.94)，松手帧强制 layout 2→1"
      ] },
      { v: "v0.17.60", d: "2026-12-16", items: [
        "修深色主题+自定义背景图：给 .app-bg 加暗化蒙层（深色且有图时才生效），文字/卡片不再像透明"
      ] },
      { v: "v0.17.59", d: "2026-12-16", items: [
        "周切换恢复旧周与新周同步滑动：撤销 0.17.43 的旧层隐藏减层，旧 grid/head 与新 preview 同时同缓动滑出/滑入"
      ] },
      { v: "v0.17.58", d: "2026-12-16", items: [
        "导课/分享方框更实：背景改为 --card 25% + --bg 75% 混色（grad 浅色约 93% 不透明）"
      ] },
      { v: "v0.17.53-revert", d: "2026-12-16", items: [
        "回滚到 0.17.53：撤销 0.17.54–0.17.57 的方框透明度调整（恢复不透明）"
      ] },
      { v: "v0.17.57", d: "2026-12-16", items: [
        "导课/分享下拉方框不透明度 90%→80%"
      ] },
      { v: "v0.17.56", d: "2026-12-16", items: [
        "导课/分享下拉方框透明度 85%→90%"
      ] },
      { v: "v0.17.55", d: "2026-12-16", items: [
        "导课/分享下拉方框透明度 70%→85%"
      ] },
      { v: "v0.17.54", d: "2026-12-16", items: [
        "导课/分享下拉菜单方框透明度 70%"
      ] },
      { v: "v0.17.53", d: "2026-12-16", items: [
        "导课/分享水滴动画时间缩减到 1/3（.30→.10s）"
      ] },
      { v: "v0.17.52", d: "2026-12-16", items: [
        "普通安卓底栏滑块边界再加深一档（径向 30%、内晕 15%）"
      ] },
      { v: "v0.17.51", d: "2026-12-16", items: [
        "普通安卓底栏滑块边界再加深一档（径向 25%、内晕 12%）"
      ] },
      { v: "v0.17.50", d: "2026-12-16", items: [
        "导课/分享水滴动画提速（.46→.30s）；普通安卓滑块边界略加深；鸿蒙滑块边界深度 → 1/3"
      ] },
      { v: "v0.17.49", d: "2026-12-16", items: [
        "导课/分享下拉菜单新增「水滴」入场动画：从按键处滴落、向外扩散成圆角方块菜单"
      ] },
      { v: "v0.17.48", d: "2026-12-16", items: [
        "修初次进入 我的 时深色模式 seg 滑块不显示：页面 active 后再 updateThemeThumb(false) 重算几何"
      ] },
      { v: "v0.17.47", d: "2026-12-16", items: [
        "鸿蒙底栏滑块边界再调浅（专用覆盖：径向 8%、内晕 4%、白 rim .65）"
      ] },
      { v: "v0.17.46", d: "2026-12-16", items: [
        "修方向锁滑块拖不动：忽略来自按钮冒泡的 lostpointercapture，只有 seg 自己的捕获丢失才取消拖拽"
      ] },
      { v: "v0.17.45", d: "2026-12-16", items: [
        "我的/个性化 seg 小按键行：加方向锁 + touch-action:pan-y，上下滑不再被拦截或误选"
      ] },
      { v: "v0.17.44", d: "2026-12-16", items: [
        "底栏滑块胶囊边界调浅（径向 26→16%、内晕 14→8%，白 rim 提亮）"
      ] },
      { v: "v0.17.43", d: "2026-12-16", items: [
        "周切换再优化：松手只让新周 preview 滑入（旧层立即隐藏，4 层→2 层）；transitionend 后收尾延后一帧（不再同步强制 layout）"
      ] },
      { v: "v0.17.42", d: "2026-12-16", items: [
        "修复鸿蒙底栏点击切页动画：撤销鸿蒙专用 page 转场覆盖（0.12s 无淡入淡出），恢复 .18s pageOut*/pageIn*（含 opacity）"
      ] },
      { v: "v0.17.41", d: "2026-12-16", items: [
        "修周切换收尾向右扯：preview ghost 被 .tt-grid 的 min-width:100% 撑到 366（列宽45.7）→ 收尾回 354 列宽44 造成横向跳动；给 ghost 设 minWidth:0"
      ] },
      { v: "v0.17.40", d: "2026-12-16", items: [
        "周切换收尾改为 transitionend 触发（600ms 兜底），不再用固定 220ms 定时器；撤销 0.17.39 的鸿蒙 simpleSwipe 实验"
      ] },
      { v: "v0.17.39", d: "2026-12-16", items: [
        "鸿蒙周切换简化实验：去掉相邻周 ghost 预览，拖动轻微跟手，松手直接切周"
      ] },
      { v: "v0.17.38", d: "2026-12-16", items: [
        "周切换收尾：overflow-x:clip 消除横向回流；preview 节点直接 adopt 为 #ttGrid/#ttHead，不再搬子节点"
      ] },
      { v: "v0.17.37", d: "2026-12-16", items: [
        "周切换收尾不再重建课表：复用预览阶段生成的目标周真实 DOM 节点；修复切换结束时的卡顿与宽度跳动"
      ] },
      { v: "v0.17.36", d: "2026-12-16", items: [
        "课表周切换性能优化：预览只渲染一次；松手提交复用预览层，动画结束后再渲染新周"
      ] },
      { v: "v0.17.35", d: "2026-12-16", items: [
        "鸿蒙专项动效优化：鸿蒙设备降级高耗动画（停背景漂移、去掉毛玻璃/图标阴影、课程入场与面板入场取消、页面转场纯 transform 缩短、重主题动画改 fade）、will-change 收敛"
      ] },
      { v: "v0.17.34", d: "2026-12-16", items: [
        "全动画性能审计与优化：无限动画可暂停、一次性动画 will-change、位移统一 translate3d、reduced-motion 补全"
      ] },
      { v: "v0.17.33", d: "2026-12-16", items: [
        "修复：主题切换动画按键在像素风下换行成两行 → 改为一行六等分自适应"
      ] },
      { v: "v0.17.31-revert", d: "2026-12-16", items: [
        "回滚到 0.17.31 的拖动行为（撤销 0.17.32 的拖动优化）"
      ] },
      { v: "v0.17.31", d: "2026-12-14", items: [
        "底栏滑块卡顿优化：拖动期间轻量切页（跳过整页重渲染），松手后再渲染一次；tab 字号改 scale 减少 reflow"
      ] },
      { v: "v0.17.30", d: "2026-12-14", items: [
        "底栏滑块动画性能优化：去 backdrop-filter、精简阴影、缓存 tab rect、pointermove rAF 合并、will-change 仅滑动时"
      ] },
      { v: "v0.17.29", d: "2026-12-14", items: [
        "底栏滑块改为玻璃/水晶质感：中心透明、边缘淡渐变色、白色高光 rim、backdrop 毛玻璃 + 柔和阴影"
      ] },
      { v: "v0.17.28", d: "2026-12-14", items: [
        "底栏滑块：入场从长按位置由小到大/由浅到深展开（WAAPI）；外观改为中心透明、边缘渐变、边界最深 + 外阴影"
      ] },
      { v: "v0.17.27", d: "2026-12-14", items: [
        "底栏滑动胶囊加入场/退场动画：从点击点由小到大/浅到深展开；松手后缩向选中按键中心并淡出"
      ] },
      { v: "v0.17.26", d: "2026-12-14", items: [
        "底栏长按滑动：胶囊改为独立元素实时跟手左右移动，仅滑动时显示、松手隐藏"
      ] },
      { v: "v0.17.25", d: "2026-12-14", items: [
        "底栏选中图标粗细回调为比未选中略粗（按皮肤）；拖动胶囊改为两端半圆的圆边矩形+阴影"
      ] },
      { v: "v0.17.24", d: "2026-12-14", items: [
        "底栏选中态加强：图标加粗放大、文字加重、颜色对比加强；按住滑动时选中项显示胶囊底"
      ] },
      { v: "v0.17.23", d: "2026-12-14", items: [
        "移除底部适配诊断入口（问题已修复）"
      ] },
      { v: "v0.17.22", d: "2026-12-14", items: [
        "修复底部导航栏 inset 单位换算（物理px ÷ devicePixelRatio 才是 CSS px）——底栏不再被顶高"
      ] },
      { v: "v0.17.21", d: "2026-12-14", items: [
        "新增底部适配诊断（我的页）：显示机型、导航栏 inset、屏幕/窗口尺寸等数值"
      ] },
      { v: "v0.17.20", d: "2026-12-14", items: [
        "底栏支持按住左右滑动切换页面（滑到哪个按键切到对应页面）"
      ] },
      { v: "v0.17.19", d: "2026-12-14", items: [
        "个性化所有小按键行（圆角/高度/密度/行距/字重/今天强调/主题切换动画）加入深色模式同款滑块+拖动动画；滑块动画加强（0.3s 过冲回弹、品牌色光晕、落位弹一下）"
      ] },
      { v: "v0.17.18", d: "2026-12-14", items: [
        "修复：再次点击当前 Tab 不再重渲染（课程淡入动画不会重播）"
      ] },
      { v: "v0.17.17", d: "2026-12-14", items: [
        "修复底部黑渐变：关闭状态的 sheet 阴影泄漏（只在 .show 时给阴影 + visibility:hidden）"
      ] },
      { v: "v0.17.16", d: "2026-12-14", items: [
        "个性化面板的深色模式小按键也支持滑块+按住拖动、松手切换；底部导航栏透明+去对比度黑带，页面背景延伸到底部（布局高度不变）"
      ] },
      { v: "v0.17.15", d: "2026-12-14", items: [
        "修复深色模式切换时滑块左右滑动动画被主题转场快照盖住：先滑滑块(0.22s)，再播主题切换动画"
      ] },
      { v: "v0.17.14", d: "2026-12-14", items: [
        "主题切换动画：水墨点染/噪声侵蚀/圆形扩散/淡入淡出，可在个性化里选择（随机/关闭），用 View Transition 实现"
      ] },
      { v: "v0.17.13", d: "2026-12-14", items: [
        "课表页分享按钮改为按钮下方下拉小窗（分享课表图片/分享课程文件）；导课/分享下拉窗升级为自按钮起点由小变大多帧展开动画"
      ] },
      { v: "v0.17.12", d: "2026-12-14", items: [
        "每周一自动同步日历：开关文案等长且不换行（不再改变行高）；开关滑块改用 transform 左右滑动，点击原地更新不再整页重渲染；该行不再整行缩放"
      ] },
      { v: "v0.17.11", d: "2026-12-14", items: [
        "去除点击波浪（ripple）动画；我的页补回教务系统导课入口"
      ] },
      { v: "v0.17.10", d: "2026-12-14", items: [
        "我的-深色模式：小按键按住可左右拖动、滑块实时跟手、松手才切换；去掉整行水波/字重跳动的其它动画"
      ] },
      { v: "v0.17.9", d: "2026-12-14", items: [
        "我的-深色模式：点小选项时改为高亮滑块左右滑动（不再整行缩放）"
      ] },
      { v: "v0.17.8", d: "2026-12-14", items: [
        "左右滑动改为纯滑动：拖动/松手滑入时不再重播课程块淡入（courseIn 仅普通渲染时播放）"
      ] },
      { v: "v0.17.7", d: "2026-12-14", items: [
        "周切换手势升级：拖动时相邻周预览跟随（轮播式），松手后从当前位置无缝续接滑入"
      ] },
      { v: "v0.17.6", d: "2026-12-14", items: [
        "修复周切换动画：旧课表残影未显示（定位/裁剪）——旧周与新周并排滑动，日期头同步"
      ] },
      { v: "v0.17.5", d: "2026-12-14", items: [
        "动画：周切换跟手滑动+滑出滑入、页面切换过渡、按钮按压/水波/选中弹跳、个性化入场；优化动画性能"
      ] },
      { v: "v0.17.4", d: "2026-12-14", items: [
        "交互动效：导课下拉展开、按钮按压、Tab 弹跳、课程块淡入/按压、Toast 进出场；支持减少动画偏好"
      ] },
      { v: "v0.17.3", d: "2026-12-14", items: [
        "课表导课按钮改为下拉小窗：教务系统导课 / 文件导入课表；恢复 0.13.9 教务导课系统"
      ] },
      { v: "v0.17.0", d: "2026-12-14", items: [
        "退回 0.17.0：移除 0.13.9 教务导课系统（高校列表、自定义网址、树维导入、模拟导入）"
      ] },
      { v: "v0.17.2", d: "2026-12-14", items: [
        "教务导课系统回退到 0.13.9 版本（高校列表+搜索、自定义网址、树维自动导入、模拟导入）"
      ] },
      { v: "v0.17.0", d: "2026-12-14", items: [
        "回退到 0.17.0：移除教务导课系统（全国高校列表、自定义网址、树维导入）"
      ] },
      { v: "v0.17.1", d: "2026-12-14", items: [
        "重新加入教务导课系统：全国高校列表+搜索、自定义网址、树维 eams 自动导入（东北大学秦皇岛分校置顶）、页面抓取"
      ] },
      { v: "v0.17.0", d: "2026-12-14", items: [
        "彻底移除教务系统导入（含 eams 自动导入与页面抓取），保留从文件导入课表"
      ] },
      { v: "v0.16.27", d: "2026-12-14", items: [
        "eams 导入改为驱动页面自身 searchTable 取数并抓取渲染后的 DOM，失败再回退旧脚本"
      ] },
      { v: "v0.16.26", d: "2026-12-14", items: [
        "eams 自动导入改为先导航到我的课表页再注入脚本（正确的页面上下文/Referer）"
      ] },
      { v: "v0.16.25", d: "2026-12-14", items: [
        "eams 课表请求改为模仿页面表单提交：不带 ajax 参数、带 showPrintAndExport=1、project.id 从 dataQuery 获取、startWeek 默认空"
      ] },
      { v: "v0.16.24", d: "2026-12-14", items: [
        "eams 未识别到课表时提供保存原始响应（eams-raw.html）与结构诊断"
      ] },
      { v: "v0.16.23", d: "2026-12-14", items: [
        "eams 入口改为先 GET 无参页面并枚举多个 ids，按组合探测可用请求"
      ] },
      { v: "v0.16.22", d: "2026-12-14", items: [
        "eams 自动导入失败后自动跳到我的课表页并引导用『抓取本页课表』"
      ] },
      { v: "v0.16.21", d: "2026-12-14", items: [
        "eams 课表请求：POST 前初始化 semester.id、多组参数重试、报错带 300 字响应摘录"
      ] },
      { v: "v0.16.20", d: "2026-12-14", items: [
        "修复 eams 课表请求参数：补 project.id=1、startWeek=1"
      ] },
      { v: "v0.16.19", d: "2026-12-14", items: [
        "eams 导入：放宽 HTML 降级判定并在失败时输出响应诊断摘要"
      ] },
      { v: "v0.16.18", d: "2026-12-14", items: [
        "eams 导入新增降级：无 TaskActivity 时按 HTML 课表表格解析（复用文件导入解析器）"
      ] },
      { v: "v0.16.17", d: "2026-12-14", items: [
        "回退树维 eams 适配器到 0.16.0 可用版本；文件导入增加开学日期与总周数"
      ] },
      { v: "v0.16.16", d: "2026-12-14", items: [
        "修复开学日期推断（第1/第2学期等写法）",
        "修复总周数自动调整（不再强制 16/30，只扩大不缩小）",
        "eams 导入失败信息带阶段与响应证据"
      ] },
      { v: "v0.16.15", d: "2026-12-14", items: [
        "表头行移出滚动区：背景与课表一致且不再露出滚动内容，高度保持 44px"
      ] },
      { v: "v0.16.14", d: "2026-12-14", items: [
        "表头复刻整屏背景并固定对齐；有背景图/图案时表头改磨砂"
      ] },
      { v: "v0.16.12", d: "2026-12-14", items: [
        "回退表头透明度，恢复 0.16.12 的不透明表头（versionCode 100）"
      ] },
      { v: "v0.16.13", d: "2026-12-14", items: [
        "周一~周日表头与左上角表头恢复透明，与课表背景连成一片（滚动时内容会透出）"
      ] },
      { v: "v0.16.12", d: "2026-12-14", items: [
        "表头行改为不透明页面基色：滚动时遮挡课程块，高度不变"
      ] },
      { v: "v0.16.11", d: "2026-12-14", items: [
        "课表页顶部栏透明：与课表背景连成一体，去掉下边框（今日/我的页不变）"
      ] },
      { v: "v0.16.10", d: "2026-12-14", items: [
        "底栏背景透明：与课表背景连成一体，仅保留按键，去掉上边界线"
      ] },
      { v: "v0.16.4", d: "2026-12-14", items: [
        "修复 CSV/TSV「节次」列为区间（9-10、9~10、第9-10节）时未拆分 start/end"
      ] },
      {
        v: "v0.16.3", d: "2026-12-12", items: [
          "抓取页增加课表结构校验：成绩单/公告页不再被误识别为课表",
          "修复全角括号教师切分与 CSV 节次区间（9-10）未拆分"
        ]
      },
      {
        v: "v0.16.2", d: "2026-12-12", items: [
          "扩展导入解析，按 600 例语料（eams100 + 文件500）收敛：eams 保留校区括号、文件导入剥离末尾校区括号，按形态探测 9 类格式"
        ]
      },
      {
        v: "v0.16.1", d: "2026-12-12", items: [
          "修复 eams 自动导入：地点括号被误删、学期列表回退、HTML 实体解码"
        ]
      },
      {
        v: "v0.16.0", d: "2026-12-12", items: [
          "新增教务适配器架构（eams/manual 等）",
          "新增手动抓取当前课表页导入（支持任意学校）"
        ]
      },
      {
        v: "v0.15.4", d: "2026-12-12", items: [
          "移除像素风装饰图案（星星/小人/蘑菇/旗子/砖块）"
        ]
      },
      {
        v: "v0.15.3", d: "2026-12-12", items: [
          "修复像素风装饰遮挡课表文字与底栏（装饰改到内容层之下，并避让底栏）"
        ]
      },
      {
        v: "v0.15.2", d: "2026-12-12", items: [
          "修正课程框透明度说明文案（默认 80%）"
        ]
      },
      {
        v: "v0.15.1", d: "2026-12-12", items: [
          "移除显示大小功能（固定标准字号）",
          "修复课程块圆角设置被皮肤样式覆盖"
        ]
      },
      {
        v: "v0.15.0", d: "2026-12-12", items: [
          "解析器通过 1000+ 例随机语料回归（教师/地点清洗、括号后缀、多节连堂）",
          "极简风底栏与顶栏周数对齐基础风样式"
        ]
      },
      {
        v: "v0.14.9", d: "2026-12-12", items: [
          "修复 dash 格式单周周次识别：10周/1—10周不再被当作地点"
        ]
      },
      {
        v: "v0.14.8", d: "2026-12-12", items: [
          "解析器增强：学分噪声剔除、全角括号、波浪号/至字周次区间、BOM 处理；corpus4 42/42"
        ]
      },
      {
        v: "v0.14.7", d: "2026-12-12", items: [
          "解析器增加括号/斜杠/键值对/自闭合换行等格式适配，并用留出集校验"
        ]
      },
      {
        v: "v0.14.6", d: "2026-12-12", items: [
          "文件导入解析器支持 120 例格式语料回归（空格/短横线/中文节次/无课程号/CSV 列映射）"
        ]
      },
      {
        v: "v0.14.5", d: "2026-12-12", items: [
          "删除课程改为即时删除 + 4 秒撤销，不再使用 confirm()",
          "导入统一去重合并，避免重复课程重叠：按课程名/星期/节次重叠合并周次，教师地点覆盖非空项"
        ]
      },
      {
        v: "v0.14.4", d: "2026-12-12", items: [
          "修复文件导入丢课与周次丢失：去重键含教师/地点、周次表达式增强、自动扩展总周数与节次",
          "文件导入支持更多教务系统导出格式，20 例语料回归 20/20"
        ]
      },
      {
        v: "v0.14.3", d: "2026-12-12", items: [
          "修复教务系统导出的 .xls(HTML) 课表无法导入：支持 .xls、内容嗅探、合并单元格展开、eams 单元格格式解析"
        ]
      },
      {
        v: "v0.14.2", d: "2026-12-12", items: [
          "导课按钮改为下拉菜单（教务系统导入 / 从文件导入课表）"
        ]
      },
      {
        v: "v0.14.1", d: "2026-12-12", items: [
          "修复文件导入列表型未读取结束节：支持开始节/结束节分列与第 X-Y 节区间，并做节次范围截断"
        ]
      },
      {
        v: "v0.14.0", d: "2026-12-12", items: [
          "新增从文件导入课表（HTML/CSV/XLSX），支持自动解析、校对后导入与重复跳过"
        ]
      },
      {
        v: "v0.13.9", d: "2026-12-12", items: [
          "背景图像放大上限提升到 400%，步长改为 10%"
        ]
      },
      {
        v: "v0.13.8", d: "2026-12-12", items: [
          "修复每次点击都弹授权：通知权限只申请一次、开关先置后同步、区分永久拒绝",
          "开启自动同步时先保存开关状态再执行同步；仅日历权限缺失时回滚，其它同步失败保持开启"
        ]
      },
      {
        v: "v0.13.7", d: "2026-12-12", items: [
          "主题色预设扩充为 12 个命名配色（含宝石蓝、琥珀绿等），4 列网格展示，保留自定义取色器"
        ]
      },
      {
        v: "v0.13.6", d: "2026-12-12", items: [
          "修复像素风/极简风主题色与课表背景被 !important 覆盖：主色内联生效，背景预设可覆盖皮肤默认背景",
          "基础风仍保持 CSS 固定渐变，切回时清除内联背景与主色"
        ]
      },
      {
        v: "v0.13.5", d: "2026-12-12", items: [
          "修复基础风下背景图案分区未隐藏、以及相关绑定缺失判断导致的报错",
          "主题色、课表背景、背景图案的渲染与事件绑定均按皮肤显隐并判空"
        ]
      },
      {
        v: "v0.13.4", d: "2026-12-12", items: [
          "按皮肤显示个性化选项：基础风隐藏主题色/课表背景/背景图案；像素风与极简风可自由改色",
          "像素风与极简风的主题色即时作用于按钮、今天方块与选中态；切回基础风自动恢复固定灰蓝"
        ]
      },
      {
        v: "v0.13.3", d: "2026-12-12", items: [
          "修复背景图案/背景图像在基础风与极简风下被强制隐藏的问题；装饰物仍保持隐藏"
        ]
      },
      {
        v: "v0.13.2", d: "2026-12-12", items: [
          "移除主题色自定义，主色随皮肤固定（基础风灰蓝 / 像素风亮绿 / 极简风近黑）",
          "风格预设与导入导出不再包含主题色字段，旧数据中的自定义颜色自动忽略"
        ]
      },
      {
        v: "v0.13.1", d: "2026-12-12", items: [
          "今日页无课文案修正：今天有考试时显示「今天没有课，但有 N 场考试」",
          "考试卡片区分「今天考试」与「下一场考试」：优先显示今天未结束的考试，多场时提示今天还有 N 场；今天考试全结束且无未来考试时不显示卡片"
        ]
      },
      {
        v: "v0.13.0", d: "2026-12-12", items: [
          "新增「备份与恢复」：我的页入口，可复制/分享完整数据 JSON，粘贴备份恢复课程与学期",
          "恢复支持仅课程 / 完整恢复（课程+作息+学期）两种模式，逐条校验并跳过非法课程，二次确认后写入"
        ]
      },
      {
        v: "v0.12.1", d: "2026-12-12", items: [
          "修复勾选「这门课有考试」后输入框不展开：考试开关监听移出颜色格子回调，只绑定一次"
        ]
      },
      {
        v: "v0.12.0", d: "2026-12-12", items: [
          "今日页顶部新增「下一场考试」倒计时卡片：课程、日期时间、考场座位，按天/小时倒计时，红/橙/灰三档配色"
        ]
      },
      {
        v: "v0.11.0", d: "2026-12-12", items: [
          "课程新增考试信息：日期/时间/考场/座位，编辑面板可填；课表右上角红点、今日页「今日考试」标签、详情页考试行与倒计时",
          "新增考试周模式：只显示有考试的课程，顶部显示「考试周」，无考试时提示「本周没有考试安排」；仅隐藏显示不删数据"
        ]
      },
      {
        v: "v0.10.0", d: "2026-12-12", items: [
          "新增时段明暗：上午课程底色略亮 6%、晚间略暗 6%（按起始节判断，今日页与详情页同步）",
          "新增字重三档：常规 / 标准 / 加粗，作用于课程名、节次号与时间文字"
        ]
      },
      {
        v: "v0.9.0", d: "2026-12-12", items: [
          "新增专注模式：课表只显示今天一列（周末也显示），周切换仍可用",
          "新增加假模式：隐藏课程块并显示「假期中 · 本周无课」提示卡，可直接关闭；假日模式优先于专注模式"
        ]
      },
      {
        v: "v0.8.0", d: "2026-12-12", items: [
          "新增 5 个内置风格预设：极简白 / 纸感 / 夜墨 / 像素糖果 / 清爽蓝（仅套用外观字段）",
          "新增「我的风格」：保存当前外观、应用、二次确认删除（上限 20 条）",
          "新增风格导入导出：JSON 文本复制、分享为文件、粘贴导入（白名单校验，忽略非法项）"
        ]
      },
      {
        v: "v0.7.0", d: "2026-12-12", items: [
          "课程颜色支持任意取色，并可开启「按课程名自动配色」（同名同色、跨设备稳定）",
          "深色模式新增「定时」档：默认 19:00–07:00，支持跨午夜；每分钟与回到前台自动重判"
        ]
      },
      {
        v: "v0.6.0", d: "2026-12-12", items: [
          "个性化面板改为四组可折叠（外观/背景/布局与密度/内容与其他），展开状态本地记忆",
          "新增 6 项外观开关：课表格线、时间列结束时间、空课表提示、今天强调方式、过渡动画、课程行距",
          "新增「恢复默认外观」（3 秒内二次点击确认），仅重置外观字段，不影响课程与作息"
        ]
      },
      {
        v: "v0.5.0", d: "2026-12-12", items: [
          "仅保留「基础风 / 像素风 / 极简风」三套皮肤，移除其余 9 套以缩减体积",
          "关于页小猫头像重新压缩（约 275KB → 92KB）"
        ]
      },
      {
        v: "v0.4.9", d: "2026-12-12", items: [
          "版本号命名规则改为 0.x.y（内测期），正式版将达到 1.0.0",
          "锚点改为首次方向锁定：本次拖动内不翻转，只能伸缩回原位",
          "上滑锚定底部（start 最小到 1、最多回到 baseStart）；下滑锚定顶部（end 最大到总节数、最多回到 baseEnd）"
        ]
      },
      {
        v: "v0.4.8", d: "2026-12-12", items: [
          "修复点击占位块不进入加课：改为 click 事件打开面板，避免同一次点击被遮罩立即关闭",
          "遮罩关闭增加 300ms 打开保护；拖拽结束后 250ms 内抑制 click，避免误开面板"
        ]
      },
      {
        v: "v0.4.7", d: "2026-12-12", items: [
          "占位块长按阈值调整为 0.3s；点击判定加入「按下时长 <300ms 且位移 <10px」双条件",
          "明确锚点语义：上滑底部(baseEnd)固定、起始节变小；下滑顶部(baseStart)固定、结束节变大"
        ]
      },
      {
        v: "v0.4.6", d: "2026-12-12", items: [
          "占位块拖动改为双向生长：向上拖减小起始节、向下拖增大结束节，任一方向都能加高，往回拖可缩回",
          "调节基准改为 baseStart/baseEnd，浮动提示显示「第 X–Y 节」"
        ]
      },
      {
        v: "v0.4.5", d: "2026-12-12", items: [
          "修复长按红块无反应：＋ 改为纯视觉层（pointer-events:none），触摸统一由占位块接收",
          "点击占位块（位移 <10px）打开加课；按住 250ms 或纵向拖动进入调节模式，行为恢复"
        ]
      },
      {
        v: "v0.4.4", d: "2026-12-12", items: [
          "占位块调节手感：按住 250ms 或直接纵向拖动 >10px 即进入调节，方块颜色明显变深",
          "拖动改为调节态专属计算（半行高一节），松手恢复浅粉；中心 ＋ 在调节态自动变淡"
        ]
      },
      {
        v: "v0.4.3", d: "2026-12-12", items: [
          "移除占位块右侧的 ↑↓ 调节胶囊，仅保留拖拽调节节数（按下后直接上下拖动）",
          "中央 ＋ 保持居中，点 ＋ 仍打开添加课程并预填起止节次"
        ]
      },
      {
        v: "v0.4.2", d: "2026-12-12", items: [
          "修复占位块拖拽无反应：取消长按门槛，按下后直接上下拖即可进入调节模式",
          "拖拽判定改为方向优先（纵向 ≥6px 才生效），步进灵敏度提升为半行高（约 22~24px 一节）"
        ]
      },
      {
        v: "v0.4.1", d: "2026-12-12", items: [
          "占位块拖动改为全屏范围：长按 300ms 后可移到屏幕任意位置上下拉动调节节数",
          "调节模式显示浮动提示「第 X–Y 节」，拖拽期间锁定课表滚动，首次进入给出操作提示"
        ]
      },
      {
        v: "v0.4.0", d: "2026-12-12", items: [
          "课表空白区交互调整：点击空白格出现粉红占位块，可点 ↑↓ 或长按上下拖动调节节数",
          "占位块中间 ＋ 打开添加课程并预填起始/结束节次；切换周/标签或点击非格子区域自动取消"
        ]
      },
      {
        v: "v0.3.9", d: "2026-12-12", items: [
          "补齐简化：7 套彩色风格的装饰图层（#bgDecor）一并隐藏，避免旧装饰残留",
          "7 套皮肤预设的 pattern 与 deco 改为 none，点击预设不会重新开启图案/装饰；像素风保持 grid+pixels"
        ]
      },
      {
        v: "v0.3.8", d: "2026-12-12", items: [
          "简化 7 套彩色风格（可爱粉/樱花/薄荷/暖阳/海洋/星空/圣诞）：每套只保留一个角落装饰与主色识别点",
          "去除叠加背景纹理、彩色底栏/顶栏饰带、卡片粗描边与阴影、按钮渐变；按钮与今天方块统一为主色纯色",
          "前 5 套（基础风/简约风/极简风/像素风/简约蓝）保持不变"
        ]
      },
      {
        v: "v0.3.7", d: "2026-12-12", items: [
          "默认作息改为 45 分钟制 12 节（第 11 节 20:25-21:10、第 12 节 21:15-22:00）",
          "课表左侧节次列在开始时间下方新增结束时间，三行结构更直观"
        ]
      },
      {
        v: "v0.3.6", d: "2026-12-12", items: [
          "默认作息时间调整为 12 节（含第 11 节 21:00-21:00、第 12 节 21:10-22:00），老用户自定义作息保持不变",
          "作息时间说明与恢复默认提示同步为 12 节"
        ]
      },
      {
        v: "v0.3.5", d: "2026-12-12", items: [
          "去掉课表格子分隔线：全皮肤 .g-cell 边框移除，课表区域不再有细线",
          "像素风整页像素网格背景保留（属于背景纹理，不是格子线）；节次列右侧加 2px 透明间距"
        ]
      },
      {
        v: "v0.3.4", d: "2026-12-12", items: [
          "默认去除课表背景图案：老用户一次性迁移为无图案（迁移只执行一次，之后手动选图案不受影响）",
          "基础风 / 简约风 / 极简风强制隐藏背景图案层，避免残留网格",
          "版本号调整为 0.3.4（versionCode 17）"
        ]
      },
      {
        v: "v0.1.7", d: "2026-12-12", items: [
          "修复课程框默认不透明度未生效：一次性迁移旧数据（缺失或 70% 提升为 80%，仅执行一次）",
          "课程块内文字/数字强制 100% 不透明并加入轻微文字阴影，提升半透明底色上的清晰度"
        ]
      },
      {
        v: "v0.1.6", d: "2026-12-12", items: [
          "12 套皮肤第二轮风格强化：每套都有新的识别点与装饰（基础风四段渐变、简约风硬黑白、极简更空、像素像素网格、可爱粉爱心四角、樱花 8 瓣、薄荷三叶、暖阳三光、海洋波纹四泡、星空 9 星+星座、圣诞 6 饰、简约蓝加深）",
          "课程框默认不透明度改为 80%（60%~100% 可调），框内文字与数字恒定 100% 不透明"
        ]
      },
      {
        v: "v0.1.5", d: "2026-12-12", items: [
          "五套皮肤风格强化：极简更空、像素更块、樱花更满、星空更密、圣诞更浓",
          "像素风圆角归零 + 2px 硬边框 + 硬投影与像素装饰；樱花/星空/圣诞新增多组装饰与背景纹理",
          "所有强化均在各自皮肤作用域内，其它皮肤观感不变"
        ]
      },
      {
        v: "v0.1.4", d: "2026-12-12", items: [
          "全部皮肤的表头行（周一到周日）改为透明，不再遮挡背景渐变",
          "课程框透明度下限调整为 60%（默认仍 70%），旧数据低于 60% 自动按 60% 处理",
          "课程块内地点与教师文字恒定 100% 不透明，数字与文字更清晰"
        ]
      },
      {
        v: "v0.1.3", d: "2026-12-12", items: [
          "「渐变风」更名为「基础风」并置顶，设为默认皮肤；表头行改为透明，渐变背景不再被遮挡",
          "新增「课程框透明度」设置（默认 70%）：只改变课程块底色透明度，文字保持清晰",
          "老用户已选择的皮肤保持不变"
        ]
      },
      {
        v: "v0.1.2", d: "2026-12-12", items: [
          "新增「渐变风」皮肤：舒适渐变背景 + 半透明卡片与按钮，浅色/深色双套",
          "移除「暗夜霓虹」皮肤，老用户自动回落到默认简约蓝",
          "皮肤列表顺序调整：简约风 / 极简风 / 像素风 / 渐变风 / 简约蓝 / 可爱粉 / 樱花风 / 薄荷风 / 暖阳风 / 海洋风 / 星空风 / 圣诞风"
        ]
      },
      {
        v: "v0.1.1", d: "2026-12-12", items: [
          "新增「极简风」皮肤：近黑细线图标、透明顶栏、发丝网格与纯文字底部导航，无彩色点缀",
          "皮肤总数增至 12 套，默认皮肤仍为简约蓝，老用户不受影响"
        ]
      },
      {
        v: "v0.1.0", d: "2026-12-12", items: [
          "「更多」面板重构为三段式：周数滑块 + 修改当前周 / 课表卡片 / 4×2 功能网格",
          "新增手动校周：settings.weekOffset（-40~40），顶部当前周、启动补跑与日历同步自动跟随，可一键恢复自动",
          "周数滑块拖动即时切换查看周；功能格新增夜间模式循环切换与关于入口"
        ]
      },
      {
        v: "v0.0.9", d: "2026-12-12", items: [
          "课表页顶部改为精简工具行：左侧紧凑周信息，右侧「＋ / 导课 / 分享 / 更多」四个图标按钮",
          "新增分享：课表图片（截取课表区域）与课程文件（JSON 备份），经 content:// 分享",
          "新增「更多」面板：周数步进与设为当前周、学期/作息/个性化/导课/清除登录/已添加课程快捷入口"
        ]
      },
      {
        v: "v0.0.8", d: "2026-12-12", items: [
          "课表页顶部精简为单行：移除学期标题与副标题，＋ 按钮并入周导航行最右端",
          "顶部少一行后课表可视区域变高，fit 模式下课程行高自动增大",
          "布局诊断浮层入口改为长按周标签（1.5 秒）"
        ]
      },
      {
        v: "v0.0.7", d: "2026-12-12", items: [
          "修复课程块内地点/课程名中的数字被拆行：连续数字字母串（如「高数(2)」「教203」）锁定为不可断整体",
          "课程名与多行地点改为按词断行（overflow-wrap: break-word），不再逐字符 break-all 折行"
        ]
      },
      {
        v: "v0.0.6", d: "2026-12-12", items: [
          "日程架构重构：创建并复用独立的「小猫课程表」日历（自建账户 + 空壳同步适配器），课程事件只写入该日历，可在系统日历中单独勾选与着色",
          "每周一 01:00 自动同步本周课程（非精确闹钟，开机 / 修改时间或时区后自动重排，App 启动时若本周未同步会立即补跑）",
          "我的页开关改为「每周一凌晨自动同步日历」，开启时立即同步一次；课程增删改不再即时写日历",
          "同步失败会发送通知提醒（Android 13+ 需授予通知权限）；清理仅作用于专属日历，避免误删其他日程"
        ]
      },
      {
        v: "v0.0.5", d: "2026-12-12", items: [
          "新增：添加/编辑课程时可勾选「加入系统日历」，按周次写入手机日历",
          "我的页新增「默认课程加入日历」开关：开启后当前全部课程及之后新增课程自动同步到系统日历",
          "首次使用会请求日历读写权限，日程保存在系统默认日历账户"
        ]
      },
      {
        v: "v0.0.4", d: "2026-12-11", items: [
          "应用更名「小猫课程表」",
          "全新小猫照片应用图标（自适应图标 / 圆形裁剪头像）",
          "关于页新增小猫头像"
        ]
      },
      {
        v: "v0.0.3", d: "2026-12-10", items: [
          "全新 QQ 装扮式深度换肤：11 套特色主题，每套独立 Tab/功能图标、卡片框架与挂件",
          "新增「简约风」黑白极简主题",
          "教务学校扩充至 243 所（含大专/高职），新增「通过网址进入」置顶入口，东北大学秦皇岛分校固定第二行",
          "深色模式修复：真正跟随系统深浅色实时切换",
          "「显示效果」：课程块圆角、内容密度可调；新增课表高度「一页展示 / 自由滚动」双模式（自由滚动时内容密度三档生效、可上下滑动）",
          "背景图像：完整显示不裁剪，支持缩小至 20%，面板半透明实时预览"
        ]
      },
      {
        v: "v0.0.2", d: "2026-12-09", items: [
          "特色主题 10 套：可爱粉 / 樱花 / 薄荷 / 暖阳 / 海洋 / 星空 / 像素 / 圣诞等",
          "背景图像调整模式：三色 / 饱和度 / 亮度 / 不透明度 / 模糊、位置与大小，上拉面板实时预览",
          "课程块显示教师，地点自首个数字换行，同名不同老师自动配色区分",
          "网格自适应一屏展示，地点/教师显示开关"
        ]
      },
      {
        v: "v0.0.1", d: "2026-12-08", items: [
          "教务系统导入：东北大学秦皇岛分校树维 EAMS 自动解析（TaskActivity）",
          "高校选择页与搜索、113 所高校入口、学期选择与去重导入、模拟导入演示",
          "我的页个性化：背景 / 图形 / 字号 / 昵称，深色模式"
        ]
      },
      {
        v: "v0.0.0", d: "2026-12-07", items: [
          "初版上线：周课表网格、课程增删改、周次/单双周切换",
          "今日课程页、作息时间设置、本地存储"
        ]
      }
    ];
    var html = "";
    LOG.forEach(function (item) {
      html += '<div class="log-version"><span class="log-ver">' + esc(item.v) + '</span><span class="log-date">' + esc(item.d) + "</span></div>";
      item.items.forEach(function (t) {
        html += '<div class="log-item">' + esc(t) + "</div>";
      });
    });
    $("changelogBody").innerHTML = html;
    openSheet("sheet-changelog");
  }

  // ============ 关于 ============
  function openAbout() {
    var html = "";
    html += '<div class="about-hero">' +
      '<img class="about-logo" src="img/cat-avatar.png" alt="小猫课程表">' +
      '<div class="about-name">小猫课程表</div>' +
      '<div class="about-ver">版本 1.1.0</div>' +
      "</div>";
    html += '<div class="about-card">' +
      '<div class="about-row"><span>制作人</span><b>鹤唱曦凄</b></div>' +
      '<div class="about-row"><span>版本号</span><b>v1.1.0（versionCode 187）</b></div>' +
      '<div class="about-row"><span>数据存储</span><b>纯本地 · 无需联网</b></div>' +
      '<div class="about-row"><span>特色主题</span><b>3 套深度换肤</b></div>' +
      '<div class="about-row"><span>文件导入</span><b>HTML / CSV / XLSX</b></div>' +
      '<div class="about-row"><span>课表能力</span><b>周次 / 单双周 / 一屏展示</b></div>' +
      "</div>";
    html += '<div class="about-desc">小猫课程表——一款本地优先的课程表应用：支持从文件导入课表、周课表管理、作息时间自定义、深色模式与 3 套特色换肤。所有课表数据仅保存在本机。</div>';
    html += '<div class="about-card fb-card">' +
      '<div class="fb-title">反馈与建议</div>' +
      '<div class="fb-sub">遇到 Bug 或有建议？欢迎通过下面任一渠道告诉我。反馈里请别写学号、密码等隐私。</div>' +
      '<button type="button" class="fb-item" id="fbIssues"><span class="fb-txt"><b>GitHub Issues</b><small>报 Bug / 提功能建议（需要 GitHub 账号）</small></span><span class="fb-arrow">›</span></button>' +
      '<button type="button" class="fb-item" id="fbDiscussions"><span class="fb-txt"><b>GitHub Discussions</b><small>使用交流 · 提问 · 经验分享</small></span><span class="fb-arrow">›</span></button>' +
      '<button type="button" class="fb-item" id="fbQQ"><span class="fb-txt"><b>QQ 群 1108707735</b><small>点击复制群号，去 QQ 里搜索加群</small></span><span class="fb-arrow">⧉</span></button>' +
      '<button type="button" class="fb-item" id="fbDiag"><span class="fb-txt"><b>复制诊断信息</b><small>版本 / 机型 / 系统 / WebView / 屏幕，贴进反馈里</small></span><span class="fb-arrow">⧉</span></button>' +
      '</div>';
    html += '<div class="credit-text">制作人：鹤唱曦凄</div>';
    $("aboutBody").innerHTML = html;
    openSheet("sheet-about");
    var fbIssues = $("fbIssues");
    if (fbIssues) { fbIssues.addEventListener("click", function () { openExternalUrl("https://github.com/hechangxiqi/CatTimetable/issues/new/choose"); }); }
    var fbDisc = $("fbDiscussions");
    if (fbDisc) { fbDisc.addEventListener("click", function () { openExternalUrl("https://github.com/hechangxiqi/CatTimetable/discussions"); }); }
    var fbQQ = $("fbQQ");
    if (fbQQ) { fbQQ.addEventListener("click", function () { copyPlainText("1108707735", "群号已复制，去 QQ 里搜索加群"); }); }
    var fbDiag = $("fbDiag");
    if (fbDiag) { fbDiag.addEventListener("click", function () { copyPlainText(buildDiagnosticsText(), "诊断信息已复制，粘贴到反馈里即可"); }); }
  }

  // ============ 反馈相关 ============
  function openExternalUrl(url) {
    try {
      if (window.AndroidApp && typeof window.AndroidApp.openUrl === "function") {
        window.AndroidApp.openUrl(url);
        return;
      }
    } catch (e) { }
    try {
      var w = window.open(url, "_blank");
      if (!w) { location.href = url; }
    } catch (e2) {
      try { location.href = url; } catch (e3) { }
    }
  }

  function copyPlainText(text, okMsg) {
    var done = function () { try { toast(okMsg); } catch (e) { } };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () { copyPlainTextFallback(text, done); });
        return;
      }
    } catch (e) { }
    copyPlainTextFallback(text, done);
  }

  function copyPlainTextFallback(text, done) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      if (ok) { done(); } else { try { toast("复制失败，请手动复制"); } catch (e) { } }
    } catch (e) { try { toast("复制失败，请手动复制"); } catch (e2) { } }
  }

  function buildDiagnosticsText() {
    var ver = "1.1.0";
    try { if (window.AndroidApp && window.AndroidApp.getVersion) { ver = window.AndroidApp.getVersion(); } } catch (e) { }
    var info = {};
    try {
      if (window.AndroidApp && typeof window.AndroidApp.getDeviceInfo === "function") {
        info = JSON.parse(window.AndroidApp.getDeviceInfo() || "{}") || {};
      }
    } catch (e2) { info = {}; }
    var ua = navigator.userAgent || "";
    var lines = [];
    lines.push("小猫课程表 " + ver);
    if (info.model || info.manufacturer) {
      lines.push("设备: " + [info.manufacturer, info.model].filter(Boolean).join(" ") + (info.release ? " · Android " + info.release + " (SDK " + info.sdkInt + ")" : ""));
    } else {
      lines.push("设备: " + ua);
    }
    if (info.webview) { lines.push("WebView: " + info.webview); }
    lines.push("屏幕: " + window.innerWidth + "x" + window.innerHeight + " @ " + (window.devicePixelRatio || 1) + "x");
    lines.push("系统: data-os=" + (document.documentElement.dataset.os || "android") + " · theme=" + (document.documentElement.dataset.theme || "") + " · skin=" + (document.documentElement.dataset.skin || ""));
    lines.push("周次: 查看第 " + viewWeek + " 周 / 当前第 " + Store.currentWeek(S) + " 周");
    lines.push("UA: " + ua);
    return lines.join("\n");
  }

  // ============ 背景调整模式 ============
  var bgAdjusting = false;

  var ADJUST_ITEMS = [
    { key: "bgTintR", label: "红色", def: 100, min: 50, max: 150, step: 2, suffix: "%" },
    { key: "bgTintG", label: "绿色", def: 100, min: 50, max: 150, step: 2, suffix: "%" },
    { key: "bgTintB", label: "蓝色", def: 100, min: 50, max: 150, step: 2, suffix: "%" },
    { key: "bgSat", label: "饱和度", def: 100, min: 0, max: 200, step: 5, suffix: "%" },
    { key: "bgBright", label: "亮度", def: 100, min: 50, max: 150, step: 2, suffix: "%" },
    { key: "bgImageOpacity", label: "不透明度", def: 34, min: 0, max: 100, step: 2, suffix: "%" },
    { key: "bgImageBlur", label: "模糊", def: 0, min: 0, max: 20, step: 1, suffix: "px" },
    { key: "bgPosX", label: "横向位置", def: 0, min: -50, max: 50, step: 2, suffix: "%" },
    { key: "bgPosY", label: "纵向位置", def: 0, min: -50, max: 50, step: 2, suffix: "%" },
    { key: "bgScale", label: "大小", def: 100, min: 20, max: 400, step: 10, suffix: "%" }
  ];

  function adjustItem(key) {
    for (var i = 0; i < ADJUST_ITEMS.length; i++) {
      if (ADJUST_ITEMS[i].key === key) { return ADJUST_ITEMS[i]; }
    }
    return null;
  }

  function adjustSliderHtml(key) {
    var item = adjustItem(key);
    if (!item) { return ""; }
    var val = S.settings[key] == null ? item.def : S.settings[key];
    return '<div class="slider-row"><span class="slbl">' + item.label + "</span>" +
      '<input type="range" id="adj_' + key + '" data-key="' + key + '" min="' + item.min + '" max="' + item.max +
      '" step="' + item.step + '" value="' + val + '">' +
      '<span class="sval" id="adjv_' + key + '">' + val + item.suffix + "</span></div>";
  }

  function buildAdjuster() {
    var html = '<div class="ba-sheet">' +
      '<button class="ba-handle" id="baHandle"><span class="ba-grip"></span>' +
      '<span class="ba-hint" id="baHint">上拉调整 · 实时预览课表</span></button>' +
      '<div class="ba-body">';
    html += '<div class="ba-title">三色调整</div>';
    html += adjustSliderHtml("bgTintR") + adjustSliderHtml("bgTintG") + adjustSliderHtml("bgTintB");
    html += '<div class="ba-title">画面</div>';
    html += adjustSliderHtml("bgSat") + adjustSliderHtml("bgBright") + adjustSliderHtml("bgImageOpacity") + adjustSliderHtml("bgImageBlur");
    html += '<div class="ba-title">位置与大小</div>';
    html += adjustSliderHtml("bgPosX") + adjustSliderHtml("bgPosY") + adjustSliderHtml("bgScale");
    html += '<div class="ba-actions">' +
      '<button class="btn btn-secondary" id="baReset" style="margin-top:0">恢复默认</button>' +
      '<button class="btn" id="baDone" style="margin-top:0">完成</button></div>';
    html += "</div></div>";

    var el = $("bgAdjuster");
    el.innerHTML = html;

    var handle = $("baHandle");
    var touchY0 = null;
    var lastTouchAt = 0;
    handle.addEventListener("touchstart", function (e) {
      touchY0 = e.touches[0].clientY;
    });
    handle.addEventListener("touchend", function (e) {
      lastTouchAt = Date.now();
      if (touchY0 === null) { return; }
      var dy = e.changedTouches[0].clientY - touchY0;
      touchY0 = null;
      if (Math.abs(dy) < 12) {
        el.classList.toggle("expanded");
      } else if (dy < 0) {
        el.classList.add("expanded");
      } else {
        el.classList.remove("expanded");
      }
      updateAdjustHint();
    });
    handle.addEventListener("click", function () {
      if (Date.now() - lastTouchAt < 500) { return; }
      el.classList.toggle("expanded");
      updateAdjustHint();
    });

    el.querySelectorAll('input[type="range"]').forEach(function (input) {
      input.addEventListener("input", function () {
        var key = input.dataset.key;
        var item = adjustItem(key);
        var v = parseInt(input.value, 10);
        S.settings[key] = v;
        var label = $("adjv_" + key);
        if (label && item) { label.textContent = v + item.suffix; }
        if (!Store.save(S)) { return; }
        applyAppearance(isDarkNow());
      });
    });

    $("baDone").addEventListener("click", exitBgAdjust);
    $("baReset").addEventListener("click", function () {
      ADJUST_ITEMS.forEach(function (item) {
        S.settings[item.key] = item.def;
      });
      if (!Store.save(S)) { return; }
      applyAppearance(isDarkNow());
      var wasExpanded = el.classList.contains("expanded");
      buildAdjuster();
      if (wasExpanded) { $("bgAdjuster").classList.add("expanded"); }
      updateAdjustHint();
    });

    updateAdjustHint();
  }

  function updateAdjustHint() {
    var el = $("bgAdjuster");
    var hint = $("baHint");
    if (!el || !hint) { return; }
    hint.textContent = el.classList.contains("expanded") ? "下滑收起面板" : "上拉调整 · 实时预览课表";
  }

  function enterBgAdjust() {
    if (!S.settings.bgImage) {
      toast("请先选择背景图片");
      return;
    }
    closeAllSheets();
    setTab("timetable");
    bgAdjusting = true;
    buildAdjuster();
    var el = $("bgAdjuster");
    el.classList.add("show");
    setTimeout(function () { el.classList.add("expanded"); updateAdjustHint(); }, 60);
  }

  function exitBgAdjust() {
    bgAdjusting = false;
    var el = $("bgAdjuster");
    if (el) {
      el.classList.remove("expanded");
      el.classList.remove("show");
    }
    if (!Store.save(S)) { return; }
    toast("背景调整已保存");
  }

  function compressImage(file, cb) {
    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () {
        var max = 1280;
        var w = img.width;
        var h = img.height;
        if (w > max || h > max) {
          var scale = Math.min(max / w, max / h);
          w = Math.round(w * scale);
          h = Math.round(h * scale);
        }
        var canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        var ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        var dataUrl = "";
        try {
          dataUrl = canvas.toDataURL("image/jpeg", 0.72);
        } catch (e) {
          dataUrl = String(reader.result || "");
        }
        if (dataUrl.length > 3.5 * 1024 * 1024) {
          dataUrl = canvas.toDataURL("image/jpeg", 0.5);
        }
        cb(dataUrl);
      };
      img.onerror = function () { toast("无法读取该图片"); };
      img.src = String(reader.result || "");
    };
    reader.onerror = function () { toast("无法读取该图片"); };
    reader.readAsDataURL(file);
  }

  // ============ 教务导入 ============
  function handleImportResult(json) {
    var data;
    try { data = JSON.parse(json); } catch (e) { toast("导入数据解析失败"); return; }
    if (!data || !Array.isArray(data.courses) || !data.courses.length) {
      toast("没有解析到课程");
      return;
    }
    importData = data;
    openImportSheet(data);
  }

  function guessSemesterStart(name) {
    var now = new Date();
    var m = /(\d{4})-(\d{4})/.exec(name || "");
    var isFall = /秋/.test(name || "");
    var year = m ? parseInt(m[1], 10) : now.getFullYear();
    var guess;
    if (isFall) {
      guess = new Date(year, 8, 1);
    } else {
      guess = new Date(year + 1, 1, 23);
    }
    return Store.fmtDateISO(Store.mondayOf(guess));
  }

  function padPeriods(n) {
    n = Math.max(1, Math.min(40, n || 10));
    var list = Store.defaultPeriods();
    while (list.length < n) {
      var last = list[list.length - 1];
      list.push({ start: addMinutes(last.end, 10), end: addMinutes(last.start, 60) });
    }
    return list.slice(0, n);
  }

  function buildImportColorMap(courses) {
    return Store.buildCourseColorMap(courses);
  }

  function openImportSheet(data) {
    var maxWeek = 16;
    data.courses.forEach(function (c) {
      (c.weeks || []).forEach(function (w) { if (w > maxWeek) { maxWeek = w; } });
    });
    maxWeek = Math.min(40, Math.max(16, maxWeek));
    var suggestStart = guessSemesterStart(data.semesterName);
    var colorMap = buildImportColorMap(data.courses.concat(S.courses));

    var names = {};
    data.courses.forEach(function (c) { names[c.name] = true; });
    var nameCount = Object.keys(names).length;

    var html = '<div class="import-summary">从「' + esc(data.semesterName || "当前学期") + "」解析到 " +
      data.courses.length + " 条课程记录（" + nameCount + " 门课）<br>请确认学期信息后点击底部按钮导入。</div>";

    html += '<div class="section-title">课程预览</div><div class="import-list">';
    data.courses.slice(0, 80).forEach(function (c) {
      var color = colorMap[Store.colorNameKey(c.name)] || Store.colorForName(c.name);
      html += '<div class="import-item"><span class="dot" style="background:' + color + ';"></span>' +
        '<span class="nm">' + esc(c.name) + "</span>" +
        '<span class="meta">' + dayName(c.day) + " 第" + c.start + "-" + c.end + "节<br>" + esc(weeksSummary(c.weeks)) + "</span></div>";
    });
    html += "</div>";

    html += '<div class="section-title">导入选项</div>';
    html += '<label class="check-row"><input type="checkbox" id="importPeriods" checked><span>应用作息时间（' + (data.unitCount || 10) + " 节，覆盖当前自定义时间）</span></label>";
    html += '<div class="form-row">' +
      '<div class="form-group"><div class="form-label">开学日期（第 1 周周一）</div>' +
      '<input class="form-input" id="importStart" type="date" value="' + suggestStart + '"></div>' +
      '<div class="form-group"><div class="form-label">总周数</div>' +
      '<input class="form-input" id="importWeeks" type="number" min="1" max="40" value="' + maxWeek + '"></div></div>';

    html += '<div class="form-label" style="margin-top:14px">合并方式</div><div class="radio-cards" id="importMerge">' +
      '<button class="radio-card active" data-mode="append">追加导入<small>保留现有课程并去重</small></button>' +
      '<button class="radio-card" data-mode="replace">覆盖全部<small>清空后导入新课程</small></button></div>';

    html += '<button class="btn" id="importConfirm">立即导入</button>';

    $("importBody").innerHTML = html;

    $("importMerge").querySelectorAll(".radio-card").forEach(function (card) {
      card.addEventListener("click", function () {
        $("importMerge").querySelectorAll(".radio-card").forEach(function (c) { c.classList.remove("active"); });
        card.classList.add("active");
      });
    });

    $("importConfirm").addEventListener("click", function () {
      var start = $("importStart").value;
      var weeks = parseInt($("importWeeks").value, 10);
      if (!isBackupDate(start) || Store.parseDate(start).getDay() !== 1) { toast("请选择第一周的周一"); return; }
      if (isNaN(weeks) || weeks < 1 || weeks > 40) { toast("总周数需在 1-40 之间"); return; }
      var mode = $("importMerge").querySelector(".radio-card.active").dataset.mode;

      if (data.courses.some(function (c) {
        return !Array.isArray(c.weeks) || c.weeks.some(function (w) { return !Number.isInteger(w) || w < 1 || w > weeks; });
      })) { toast("部分课程超出学期范围，请调整总周数"); return; }
      var periods = $("importPeriods").checked ? padPeriods(data.unitCount || 10) : S.settings.periods;
      var imported = data.courses.map(function (c) {
        var name = String(c.name || "").trim();
        var teacher = String(c.teacher || "");
        var colorKey = Store.colorNameKey(name);
        return {
          id: Store.uid(),
          name: name,
          teacher: teacher,
          location: String(c.location || ""),
          color: colorMap[colorKey] || Store.colorForName(name),
          day: c.day,
          start: Number(c.start),
          end: Number(c.end),
          weeks: (c.weeks || []).filter(function (w) { return Number.isInteger(w) && w >= 1 && w <= weeks; })
        };
      }).filter(function (c) { return c.name && c.weeks.length && Number.isInteger(c.day) && c.day >= 1 && c.day <= 7 &&
        Number.isInteger(c.start) && Number.isInteger(c.end) && c.start >= 1 && c.end >= c.start && c.end <= periods.length; });
      if (!imported.length || imported.length !== data.courses.length) { toast("有课程超出节次或周次，请调整后重试"); return; }
      if (S.settings.startDate !== start) { S.settings.weekOffset = 0; }
      S.settings.periods = periods;
      S.settings.startDate = start;
      S.settings.totalWeeks = mode === "replace" ? weeks : Math.max(weeks, S.settings.totalWeeks);
      if (data.semesterName) { S.settings.semesterName = data.semesterName; }
      if (mode === "replace") {
        S.courses = imported;
      } else {
        var beforeCount = S.courses.length;
        var keys = new Set(S.courses.map(Store.courseKey));
        imported.forEach(function (c) {
          if (!keys.has(Store.courseKey(c))) {
            S.courses.push(c);
            keys.add(Store.courseKey(c));
          }
        });
      }
      viewWeek = Store.currentWeek(S);

      if (!Store.save(S)) { return; }
      closeTopSheet();
      setTab("timetable");
      renderAll();
      toast("导入成功，写入 " + (mode === "replace" ? imported.length : S.courses.length - beforeCount) + " 条课程");
    });

    closeAllSheets();
    openSheet("sheet-import");
  }

  // ============ 系统日历 ============
  var pendingCalendarCb = null;

  function calendarSupported() {
    return !!(window.AndroidApp && typeof AndroidApp.setAutoSync === "function");
  }

  window.__onCalendarPermissionResult = function (granted) {
    var cb = pendingCalendarCb;
    pendingCalendarCb = null;
    if (cb) { cb(!!granted); }
  };

  function withCalendarPermission(cb) {
    if (!calendarSupported()) {
      toast("当前环境不支持系统日历");
      return;
    }
    if (AndroidApp.hasCalendarPermission()) {
      cb(true);
      return;
    }
    var state = "";
    try {
      if (typeof AndroidApp.getCalendarPermissionState === "function") {
        state = String(AndroidApp.getCalendarPermissionState() || "");
      }
    } catch (e) { }
    if (state === "blocked") {
      toast("日历权限已被永久拒绝，请到系统设置里开启");
      if (cb) { cb(false); }
      return;
    }
    pendingCalendarCb = cb;
    AndroidApp.requestCalendarPermission();
  }

  function calendarMsg(res) {
    res = String(res || "");
    if (res.indexOf("ok:") === 0) {
      return "已同步本周 " + res.slice(3) + " 个日程到「小猫课程表」日历";
    }
    if (res === "no_calendar") { return "无法创建「小猫课程表」日历，请检查系统日历"; }
    if (res === "no_permission") { return "未获得日历读写权限，请重试并允许"; }
    if (res === "no_data") { return "暂无课程数据，开启后将在每周一自动同步"; }
    return "日历同步失败：" + res;
  }

  function setAutoSync(enabled) {
    try {
      return AndroidApp.setAutoSync(enabled);
    } catch (e) {
      return "error:" + e.message;
    }
  }

  // ============ Android 集成 ============
  window.setNavInset = function (px) {
    px = Math.max(0, parseInt(px, 10) || 0);
    var dpr = window.devicePixelRatio || 1;
    document.documentElement.style.setProperty("--nav-inset", (px / dpr) + "px");
  };

  window.TimetableApp = {
    onImportResult: handleImportResult
  };

  window.__onSystemThemeChanged = function () {
    if ((S.settings.theme || "auto") === "auto") {
      applyTheme();
    }
  };

  window.__onAndroidBack = function () {
    if (bgAdjusting) {
      exitBgAdjust();
      return true;
    }
    if (sheetStack.length) {
      closeTopSheet();
      return true;
    }
    if (currentTab !== "timetable") {
      setTab("timetable");
      return true;
    }
    var cw = Store.currentWeek(S);
    if (viewWeek !== cw) {
      viewWeek = cw;
      renderTimetable();
      return true;
    }
    return false;
  };

  window.__androidReady = function () { };

  init();
})();
