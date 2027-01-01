(function () {
  "use strict";

  var seq = 0, current = 0, active = null, closePicker = null;
  var $ = function (id) { return document.getElementById(id); };
  var fields = {name:"calName", room:"calRoom", teacher:"calTeacher", exams:"calExams"};
  var ranges = ["week", "fortnight", "term"];

  function receive(id, json) {
    if (!active || active.id !== id) return;
    var cb = active.callback;
    active = null;
    var result;
    try { result = JSON.parse(json); }
    catch (e) { result = {error:"日历返回异常，请重试"}; }
    cb(result);
  }

  // Also handle the combined labels supplied by the older Android bridge.
  function displayTarget(item) {
    var label = String(item.label || "").trim(), hint = String(item.accountHint || "");
    var legacy = /^(.*?)\s*·\s*(\d{5,})$/.exec(label);
    if (legacy) { label = legacy[1].trim(); hint = legacy[2]; }
    var provider = item.provider || (item.google ? "Google 日历" : /xiaomi|miui/i.test(label) ? "小米日历" : "系统日历");
    if (!label || /^(?:@string\/|calendar[_.-]?display[_.-]?name|com\.)|�|^\d{5,}$/i.test(label)) label = provider;
    if (/^\d{5,}$/.test(hint)) hint = "尾号 " + hint.slice(-4);
    if (hint.indexOf("@") > 0) {
      var parts = hint.split("@");
      hint = parts[0].slice(0,2) + "•••@" + parts[1];
    }
    var detail = [label === provider ? "" : provider, hint, item.syncing === false ? "系统同步未开启" : ""];
    return {key:item.key, label:label, hint:detail.filter(Boolean).join(" · ") || "账户日历", syncing:item.syncing};
  }

  function show(state, askPermission, renderMe, toast, ui) {
    var api = window.AndroidApp;
    var form = $("sheet-calendar"), target = $("calTarget"), auto = $("calAuto");
    var initial = Store.calendarData(state), cfg = initial.calendar;
    var token = current = ++seq, loaded = false, locked = false, picker = "";
    var supported = api && typeof api.calendarTask === "function";
    var canList = supported && api.hasCalendarPermission();
    var resolvingTarget = canList && cfg.target !== "local";
    var reminder = $("calReminder"), segments = $("calRanges");
    var minutes = [0,5,10,15,20,30,60], range = cfg.range;
    var items = [], messageTimer, successTimer, spinTimer, feedbackUntil = 0;
    var buttons = segments.querySelectorAll("button");
    active = null;
    $("calBody").scrollTop = 0;
    $("calMessage").textContent = "";
    $("calSave").textContent = "保存设置";
    $("calSyncLabel").textContent = "立即同步";
    $("calSync").removeAttribute("aria-busy");
    ui.groups($("calBody"));

    function message(text, error) {
      clearTimeout(messageTimer);
      $("calMessage").classList.toggle("cal-error", !!error);
      $("calMessage").textContent = text;
      if (text) messageTimer = setTimeout(function () {
        if (current === token) $("calMessage").textContent = "";
      }, error ? 4200 : 2300);
    }
    function resetButtons() {
      clearTimeout(successTimer);
      feedbackUntil = 0;
      $("calSave").textContent = "保存设置";
      $("calSyncLabel").textContent = "立即同步";
      $("calSync").removeAttribute("aria-busy");
    }
    function done(manual, label) {
      resetButtons();
      feedbackUntil = Date.now() + 1100;
      $(manual ? "calSyncLabel" : "calSave").textContent = label;
      successTimer = setTimeout(function () { if (current === token) resetButtons(); }, 1800);
    }
    function task(action, data, cb, manual) {
      if (locked) return;
      if (!supported) { message("请在新版 Android 应用中使用此功能",true); return; }
      locked = true;
      var id = ++seq;
      // Fast operations go directly to a stable result without dimming the sheet.
      spinTimer = setTimeout(function () {
        if (current !== token) return;
        if (action === "sync") {
          if (manual) $("calSync").setAttribute("aria-busy","true");
          $(manual ? "calSyncLabel" : "calSave").textContent = "同步中…";
        } else if (action === "list") $("calRefresh").textContent = "正在查找…";
      }, 180);
      active = {id:id, action:action, callback:function (result) {
        clearTimeout(spinTimer);
        locked = false;
        if (action === "sync") resetButtons();
        if (action === "list") {
          resolvingTarget = false;
          $("calRefresh").textContent = loaded ? "刷新列表" : "查找账户日历";
          if (result.error) hints();
        }
        if (result.error) {
          if (picker) pickHint(result.error, true);
          else { status(); message(result.error, true); }
          return;
        }
        cb(result);
      }};
      try { api.calendarTask(id,action,data); }
      catch (e) { receive(id,'{"error":"日历服务不可用，请重试"}'); }
    }
    function allowed(fn) {
      if (locked) return;
      function denied() {
        var t = "请在系统设置中允许日历读写。仍可直接导出 ICS。";
        if (picker) pickHint(t,true); else message(t,true);
      }
      if (!supported) { denied(); return; }
      locked = true;
      askPermission(function (ok) {
        if (current !== token) return;
        locked = false;
        if (!form.classList.contains("show")) return;
        if (ok) fn(); else denied();
      });
    }
    function selected() { return items.find(function (it) { return it.key === target.value; }); }
    function status() {
      var stored = {}, choice = selected();
      try { stored = JSON.parse(api.calendarStatus(target.value)) || {}; } catch (e) {}
      if (!choice && resolvingTarget) {
        $("calTargetTitle").textContent = "正在读取日历…";
        $("calLast").textContent = "";
        return;
      }
      $("calTargetTitle").textContent = choice ? choice.label : "原日历不可用";
      var last = choice && choice.key === "local" ? "仅保存在本机" : (choice ? choice.hint : "点此重新选择");
      if (stored.time && choice) {
        var d = new Date(stored.time), today = Store.fmtDateISO(new Date());
        var date = (Store.fmtDateISO(d) === today ? "今天" : Store.fmtDateISO(d).slice(5)) + " " + d.toTimeString().slice(0,5);
        last = date + (stored.clear ? " · 已清理 " + stored.changed + " 条" : " · 已同步 " + stored.count + " 条");
      }
      if (choice && stored.time && choice.key !== "local") last = choice.hint + " · " + last;
      $("calLast").textContent = stored.error && choice ? "上次同步失败 · 请重试" : last;
    }
    function remindText(m) { return Number(m) ? m + " 分钟" : "不提醒"; }
    function hasEdits() {
      var saved = Store.calendarData(state);
      return saved.calendar.target !== target.value || saved.calendar.range !== range ||
        saved.calendarAutoSync !== auto.checked || saved.reminder !== Number(reminder.value) ||
        Object.keys(fields).some(function (k) { return saved.calendar[k] !== $(fields[k]).checked; });
    }
    function hints() {
      $("calDirty").hidden = !hasEdits();
      var choice = selected(), note = "";
      if (!choice) note = resolvingTarget ? "" : "原日历不可用，请检查账户和权限或切换日历。";
      else if (choice.key !== "local") {
        note = choice.syncing === false ? "此账户未开启系统同步，请检查账户设置。" : "日程可能同步到云端，并对共享该日历的人可见。";
      }
      if (state.settings.vacationMode) note += "假期模式暂停课程同步，仍可导出。";
      $("calPrivacy").hidden = !note;
      $("calPrivacy").classList.toggle("warn", !choice && !resolvingTarget);
      $("calPrivacy").textContent = note;
      $("calReminderText").textContent = remindText(reminder.value);
      $("calExamTip").hidden = !$("calExams").checked;
      $("calExamTip").textContent = (range === "term" ? "含学期外已登记的考试。" : "") +
        "考试按 2 小时安排。仅填日期时为全天，不附提醒。未填日期的考试会跳过。";
      var start = Store.mondayOf(range === "term" ? Store.weekStart(state,1) : new Date());
      var days = range === "term" ? state.settings.totalWeeks*7 : range === "week" ? 7 : 14;
      var end = Store.addDays(start,days-1);
      var cross = start.getFullYear() !== end.getFullYear();
      function format(d) { return Store.fmtDateISO(d).slice(cross ? 0 : 5).replace(/-/g,"."); }
      $("calDates").textContent = format(start) + " – " + format(end);
      status();
    }
    function changed() {
      if (!locked) resetButtons();
      message("");
      hints();
    }
    function setRange(val) {
      range = val;
      buttons.forEach(function (b) {
        b.classList.toggle("active", b.value === range);
        b.setAttribute("aria-pressed", String(b.value === range));
      });
      changed();
    }
    function pickHint(text, error) {
      $("calPickHint").textContent = text;
      $("calPickHint").classList.toggle("warn",!!error);
    }
    function option(label, sub, on, pick) {
      var row = document.createElement("label");
      row.className = "check-row";
      var radio = document.createElement("input");
      radio.type = "radio";
      radio.name = "calendarChoice";
      radio.checked = on;
      var text = document.createElement("span");
      text.textContent = label;
      if (sub) {
        var hint = document.createElement("span");
        hint.className = "form-tip";
        hint.textContent = sub;
        text.appendChild(hint);
      }
      radio.onclick = function () { pick(); ui.close(); changed(); };
      row.appendChild(radio);
      row.appendChild(text);
      $("calChoices").appendChild(row);
    }
    function drawPicker() {
      var account = picker === "target";
      $("calPickTitle").textContent = account ? "选择日历" : "提前提醒";
      $("calChoices").textContent = "";
      $("calRefresh").hidden = !account;
      $("calRefresh").textContent = loaded ? "刷新列表" : "查找账户日历";
      if (account) {
        items.forEach(function (it) {
          option(it.label, it.hint, it.key === target.value,
            function () { target.value = it.key; });
        });
        pickHint(loaded ? "未找到所需日历？请检查系统账户和写入权限。" :
          "授权后可选择手机上的 Google、小米等账户日历。");
      } else {
        minutes.forEach(function (m) {
          option(remindText(m), "", m === Number(reminder.value), function () { reminder.value = String(m); });
        });
        pickHint("提醒由日历应用发送，请在系统设置中允许通知。");
      }
    }
    function openPicker(kind) {
      if (locked && (!active || active.action !== "list")) return;
      picker = kind;
      message("");
      drawPicker();
      $("calPickBody").scrollTop = 0;
      ui.open();
      form.setAttribute("inert","");
      var trigger = kind === "target" ? target : reminder;
      closePicker = function () {
        picker = "";
        form.removeAttribute("inert");
        trigger.focus({preventScroll:true});
      };
      var focus = $("calChoices").querySelector("input:checked") || $("calChoices").querySelector("input");
      if (focus) {
        focus.focus({preventScroll:true});
        if (focus.offsetTop > $("calPickBody").clientHeight - focus.offsetHeight) {
          $("calPickBody").scrollTop = focus.offsetTop - focus.offsetHeight;
        }
      }
    }
    function fill(list) {
      items = [{key:"local", label:"小猫课程表", hint:"本地日历 · 仅此设备"}].concat(list.map(displayTarget));
      if (picker === "target") drawPicker();
      hints();
    }
    function refresh() {
      task("list","",function (data) {
        loaded = true;
        fill(data.targets || []);
      });
    }
    function draft() {
      var data = Store.calendarData(state);
      data.calendar.target = target.value;
      data.calendar.range = range;
      Object.keys(fields).forEach(function (key) { data.calendar[key] = $(fields[key]).checked; });
      data.reminder = Number(reminder.value);
      data.calendarAutoSync = auto.checked;
      return data;
    }
    function persist(data) {
      state.settings.calendar = data.calendar;
      state.settings.calendarAutoSync = data.calendarAutoSync;
      state.settings.reminder = data.reminder;
      if (!Store.save(state,false,true)) { message("未能保存日历设置",true); return false; }
      renderMe();
      hints();
      return true;
    }
    function apply(manual) {
      if (locked || (Date.now() < feedbackUntil && lastManual === manual)) return;
      lastManual = manual;
      resetButtons();
      message("");
      var data = draft(), choice = selected(), prev = state.settings.calendar;
      var dirty = hasEdits();
      if (!manual && !dirty) { done(false,"已保存"); return; }
      if (!manual && !auto.checked) {
        if (!supported) { message("请在 Android 应用中保存日历设置",true); return; }
        if (persist(data)) done(false,"已保存");
        return;
      }
      if (!choice) { message("目标不可用，请切换日历",true); return; }
      var note = "";
      if (choice.key !== "local") note = "将所选信息写入「" + choice.label + " · " + choice.hint + "」，可能同步至云端及共享成员。";
      if (prev.target !== choice.key) note += "旧日历中的日程会保留。";
      if (ranges.indexOf(range) < ranges.indexOf(prev.range) || (prev.exams && !data.calendar.exams)) {
        note += "本周起不再符合范围的本机同步日程将移除。";
      }
      if (note && !window.confirm(note + "继续吗？")) return;
      allowed(function () {
        if (dirty && !persist(data)) return;
        task("sync",choice.key,function (result) {
          status();
          if (!hasEdits()) done(manual,manual ? (result.changed ? "已同步" : "已是最新") : "已保存");
          var info = result.changed ? "已同步 " + result.count + " 条，变更 " + result.changed + " 条" :
            result.count ? result.count + " 条日程均已是最新" : "所选范围暂无日程";
          if (choice.key !== "local") info += "，云端进度以账户日历为准";
          if (!form.classList.contains("show")) toast(info);
          else if (!manual || result.changed || !result.count || choice.key !== "local") message(info);
        }, manual);
      });
    }
    var lastManual;
    target.value = cfg.target;
    auto.checked = initial.calendarAutoSync;
    Object.keys(fields).forEach(function (key) { $(fields[key]).checked = cfg[key]; });
    if (minutes.indexOf(initial.reminder) < 0) minutes.push(initial.reminder);
    reminder.value = String(initial.reminder);
    fill([]);
    setRange(range);
    segments.pickRange = setRange;
    if (!segments.boundCalendar) {
      segments.boundCalendar = true;
      ui.bind(segments,{valueAttr:"range",onSelect:function (val) { segments.pickRange(val); }});
      window.addEventListener("resize",function () { if (form.classList.contains("show")) ui.align(false,segments); });
    }
    ui.align(false,segments);
    form.onchange = changed;
    target.onclick = function () { openPicker("target"); };
    reminder.onclick = function () { openPicker("reminder"); };
    $("calShade").onclick = ui.close;
    $("calRefresh").onclick = function () { allowed(refresh); };
    $("calSync").onclick = function () { apply(true); };
    $("calSave").onclick = function () { apply(false); };
    $("calExport").onclick = function () {
      task("export", JSON.stringify(draft()), function () { message("ICS 文件已保存"); });
    };
    $("calClear").onclick = function () {
      if (locked) return;
      var choice = selected();
      if (!choice) { message("请先选择可用日历",true); return; }
      var disable = state.settings.calendarAutoSync && state.settings.calendar.target === choice.key;
      if (!window.confirm("清除「" + choice.label + " · " + choice.hint + "」中本机标记的小猫日程（含历史）？"
        + (disable ? "同时关闭自动同步。" : "") + "此操作无法撤销。")) return;
      allowed(function () {
        if (disable) {
          var data = Store.calendarData(state);
          data.calendarAutoSync = false;
          if (!persist(data)) return;
          auto.checked = false;
          hints();
        }
        task("clear",choice.key,function (result) {
          status();
          message("已清理 " + result.changed + " 条。无本机标记的旧日程保留。");
        });
      });
    };
    if (canList) refresh();
  }

  window.CalendarPanel = {show:show, receive:receive, pickerClosed:function () {
    if (closePicker) { closePicker(); closePicker = null; }
  }};
})();
