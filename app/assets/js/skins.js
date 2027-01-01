(function (global) {
  "use strict";

  var LINE = {
    sync: '<path d="M20.5 10a8.5 8.5 0 00-14.3-4L3.5 9M3.5 4v5h5M3.5 14a8.5 8.5 0 0014.3 4l2.7-3m0 5v-5h-5"/>',
    bell: '<path d="M6 10a6 6 0 0112 0c0 3 1 5 2 6v1H4v-1c1-1 2-3 2-6zM10 20a2.5 2.5 0 004 0"/>',
    device: '<rect x="5.5" y="2.5" width="13" height="19" rx="3"/><path d="M10.5 18.5h3"/>',
    cloud: '<path d="M7 18h10a4.5 4.5 0 00.5-9A6.5 6.5 0 005 10a4 4 0 002 8Z"/>',
    tabTimetable: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 9.5h17M8 3.5v3M16 3.5v3"/><path d="M7 13h3M14 13h3M7 16.6h3M14 16.6h3"/>',
    tabToday: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    tabMe: '<circle cx="12" cy="8" r="3.6"/><path d="M4.8 19.4c1.2-3.2 4-4.8 7.2-4.8s6 1.6 7.2 4.8"/>',
    add: '<path d="M12 5v14M5 12h14"/>',
    semester: '<rect x="4" y="4.5" width="16" height="15" rx="2.5"/><path d="M4 9h16M8.5 3v3M15.5 3v3"/>',
    periods: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/><path d="M12 4.8v.4M12 18.8v.4M4.8 12h.4M18.8 12h.4"/>',
    import: '<path d="M12 4v11m0 0l-4-4m4 4l4-4"/><path d="M5 19.5h14"/>',
    clear: '<rect x="5.5" y="10.5" width="13" height="9" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 017 0v2.5"/>',
    style: '<path d="M12 3.5a8.5 8.5 0 100 17c1.2 0 2-.9 2-2 0-.6-.2-1-.5-1.4-.3-.4-.5-.8-.5-1.3 0-1 .8-1.8 1.8-1.8h1.4a4.3 4.3 0 004.3-4.3C20.5 6 16.7 3.5 12 3.5z"/><circle cx="7.8" cy="10.2" r="1.15" fill="currentColor" stroke="none"/><circle cx="11.4" cy="7.4" r="1.15" fill="currentColor" stroke="none"/><circle cx="15.5" cy="9" r="1.15" fill="currentColor" stroke="none"/>',
    theme: '<path d="M20 13.5A8 8 0 1110.5 4a6.5 6.5 0 009.5 9.5z"/>',
    mock: '<path d="M9 3.5h6M10.5 3.5v6L5.8 17a2.4 2.4 0 002.1 3.5h8.2a2.4 2.4 0 002.1-3.5L13.5 9.5v-6"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 7.6v.2"/>'
  };
  var PIXEL = {
    sync: '<path d="M4 5v5h5M4 10l5-5h8v2h2v2h1m0 10v-5h-5m5 0l-5 5H7v-2H5v-2H4"/>',
    bell: '<path d="M4 17v-3h2V8h2V5h8v3h2v6h2v3H4zm6 3h4"/>',
    device: '<path d="M6 3h12v18H6zm4 15h4"/>',
    cloud: '<path d="M3 17v-6h3V8h3V5h6v3h2v3h4v6z"/>',
    tabTimetable: '<path d="M5 5h14v15H5z"/><path d="M5 10h14M8 3v3M15 3v3"/><path d="M8 13h2M12 13h2M16 13h1M8 17h2M12 17h2"/>',
    tabToday: '<path d="M9 4h6v2h3v3h2v6h-2v3h-3v2H9v-2H6v-3H4V9h2V6h3z"/><path d="M12 8v4h3"/>',
    tabMe: '<path d="M9 5h6v5H9z"/><path d="M5 20v-5h14v5"/>',
    add: '<path d="M11 4v7H4v2h7v7h2v-7h7v-2h-7V4z"/>',
    semester: '<path d="M4 5h16v15H4z"/><path d="M4 10h16M8 3v3M15 3v3M7 13h4M7 17h6"/>',
    periods: '<path d="M9 3h6v3h3v3h3v8h-3v3h-3v3H9v-3H6v-3H3V9h3V6h3z"/><path d="M12 8v5h3"/>',
    import: '<path d="M11 3h2v9h3l-4 4-4-4h3z"/><path d="M4 19h16v2H4z"/>',
    clear: '<path d="M7 11h10v9H7z"/><path d="M9 11V8h6v3"/><path d="M12 14v3"/>',
    style: '<path d="M4 6h11v11H4z"/><path d="M15 9h3v8h-3M18 18h2v2h-2z"/><path d="M7 9h2v2H7zM11 9h2v2h-2zM7 13h2v2H7z"/>',
    theme: '<path d="M18 14v3h-3v2H9v-2H6v-3H4V9h2V6h3V4h3v2h3v2h3v6z"/><path d="M18 5h2v2h-2z"/>',
    mock: '<path d="M9 3h6v2h-2v5l4 7v3H7v-3l4-7V5H9z"/>',
    info: '<path d="M9 4h6v2h3v3h2v6h-2v3h-3v2H9v-2H6v-3H4V9h2V6h3z"/><path d="M11 10h2v5h-2zM11 8h2"/>'
  };
  var CFG = {
    grad: { stroke: 1.7, cap: "round", join: "round" },
    pixel: { stroke: 2.6, cap: "butt", join: "miter", geo: "pixel" },
    clean: { stroke: 1.6, cap: "round", join: "round" }
  };


  var current = "grad";

  var ALIAS = {
    book: "semester",
    clock: "periods",
    download: "import",
    lock: "clear",
    palette: "style",
    moon: "theme",
    flask: "mock"
  };

  function icon(name, size) {
    var cfg = CFG[current] || CFG.grad;
    var geo = cfg.geo === "pixel" ? PIXEL : LINE;
    var key = name;
    if (!(geo[key] || LINE[key])) { key = ALIAS[name] || name; }
    var inner = geo[key] || LINE[key] || "";
    var s = size || 22;
    var attrs = 'viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="' + cfg.stroke + '" stroke-linecap="' + cfg.cap + '" stroke-linejoin="' + cfg.join + '"';
    return "<svg " + attrs + ">" + inner + "</svg>";
  }

  function apply(id) {
    if (!CFG[id]) { id = "grad"; }
    current = id;
    document.documentElement.setAttribute("data-skin", id);
    try { console.log("SKIN_APPLY:" + id); } catch (e) { }

    var tt = document.getElementById("tabIconTimetable");
    if (tt) { tt.innerHTML = icon("tabTimetable", 22); }
    var td = document.getElementById("tabIconToday");
    if (td) { td.innerHTML = icon("tabToday", 22); }
    var tm = document.getElementById("tabIconMe");
    if (tm) { tm.innerHTML = icon("tabMe", 22); }

    var addBtn = document.getElementById("btnAddCourse");
    if (addBtn) {
      addBtn.innerHTML = icon("add", 20);
    }

  }

  global.Skin = {
    apply: apply,
    icon: icon,
    current: function () { return current; }
  };
})(window);
