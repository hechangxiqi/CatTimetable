(function () {
  "use strict";
  var key = "ct.semesters.v1";
  function stats(courses) {
    var slots = new Map(), clashes = new Set(), count = 0, hours = 0;
    courses.forEach(function (c) {
      c.weeks.forEach(function (w) {
        count++;
        for (var n = c.start; n <= c.end; n++) {
          hours++;
          var slot = [w,c.day,n].join("/");
          if (slots.has(slot)) {
            clashes.add("第 " + w + " 周 · 周" + Store.WEEK_CHARS[c.day % 7] + " · " + slots.get(slot) + " / " + c.name);
          }
          slots.set(slot,c.name);
        }
      });
    });
    return { count:count, hours:hours, conflicts:Array.from(clashes) };
  }
  function show(state, refresh) {
    var body = document.getElementById("toolsBody"), cfg = state.settings;
    var list;
    try {
      list = JSON.parse(localStorage.getItem(key) || "[]");
      if (!Array.isArray(list)) { throw Error(); }
    } catch (e) { body.textContent = "无法读取学期存档，已暂停写入"; return; }
    body.innerHTML = "";
    function add(tag, text, cls) {
      var el = document.createElement(tag);
      el.className = cls || "";
      el.textContent = text;
      body.appendChild(el);
      return el;
    }
    function action(text, fn) { add("button",text,"image-btn snapshot").onclick = fn; }
    function write(next) {
      try { localStorage.setItem(key,JSON.stringify(next)); return true; }
      catch (e) { alert("无法保存学期，请检查存储空间"); return false; }
    }
    function redraw() { refresh(); show(state,refresh); }
    var result = stats(state.courses);
    add("h3", cfg.semesterName);
    add("p", new Set(state.courses.map(function (c) { return c.name; })).size + " 门课 · " + result.count + " 次课 · " + result.hours + " 节");
    add("h4", result.conflicts.length ? "时间冲突 · " + result.conflicts.length : "未发现时间冲突");
    result.conflicts.forEach(function (x) { add("p",x); });
    add("h4","本机学期存档");
    add("p","切换前自动存档当前课表。存档仅保存在本机，请另行导出重要学期。","form-tip");
    function switchTo(item, index) {
      if (!confirm("切换至「" + item.settings.semesterName + "」？开启自动同步时将按所选范围更新目标日历。")) { return; }
      var next = list.slice();
      next.unshift(Store.snapshot(state));
      if (!write(next)) { return; }
      Object.assign(cfg,item.settings);
      state.courses = item.courses;
      if (!Store.save(state)) { write(list); return; }
      if (index >= 0) { next.splice(index+1,1); write(next); }
      redraw();
    }
    action("新建空白学期",function () {
      var name = prompt("新学期名称",Store.academicSemesterName(new Date()));
      if (!name || !name.trim()) { return; }
      var item = Store.snapshot(state);
      item.settings.semesterName = name.trim().slice(0,50);
      item.settings.weekOffset = 0;
      item.settings.startDate = Store.fmtDateISO(Store.mondayOf(new Date()));
      item.courses = [];
      switchTo(item,-1);
    });
    list.forEach(function (item,i) {
      action("切换 · " + item.settings.semesterName + " · " + item.settings.startDate + " · " + item.courses.length + " 条",function () { switchTo(item,i); });
      action("删除此存档",function () {
        if (confirm("永久删除「" + item.settings.semesterName + "」存档？")) {
          list.splice(i,1); write(list); redraw();
        }
      });
    });
    add("h4","系统日历课前提醒");
    add("p","与「日历同步与导出」共用提醒设置。实际通知由日历应用发送。","form-tip");
    var select = add("select","","form-input");
    [0,5,10,15,20,30,60].forEach(function (n) {
      select.add(new Option(n ? "提前 " + n + " 分钟" : "关闭", n, false, n === (cfg.reminder || 0)));
    });
    select.onchange = function () { cfg.reminder = Number(select.value); Store.save(state); redraw(); };
    action("减少动效 · " + (cfg.reduceMotion ? "已开启" : "已关闭"),function () {
      cfg.reduceMotion = !cfg.reduceMotion; Store.save(state); redraw();
    });
  }
  window.TimetableTools = {show:show, stats:stats};
})();
