/**
 * 树维 EAMS 教务系统课表导入适配器（东北大学秦皇岛分校优先）
 * - 由 ImportActivity 在用户登录后的教务页面上下文中注入执行
 * - 通过同源 fetch 读取课表 TaskActivity 脚本并解析
 * - 解析思路参考开源项目 shiguang_warehouse (MIT) 的 NEUQ 适配逻辑
 */
(function () {
    var BASE = String(window.__EAMS_BASE || "http://jwxt.neuq.edu.cn").replace(/\/+$/, "");

    function bridgeCall(name, args) {
        try {
            if (window.ImportBridge && typeof window.ImportBridge[name] === "function") {
                return window.ImportBridge[name].apply(window.ImportBridge, args || []);
            }
        } catch (e) {
            console.error("bridge error", name, e);
        }
    }
    function toast(msg) { bridgeCall("toast", [String(msg)]); }
    function fail(msg) { bridgeCall("onError", [String(msg)]); }
    function done(json) { bridgeCall("onResult", [json]); }
    function cancel() { bridgeCall("onCancel", []); }

    var semesterResolver = null;
    window.__eamsSemesterResult = function (idx) {
        if (semesterResolver) {
            var r = semesterResolver;
            semesterResolver = null;
            r(idx);
        }
    };
    function pickSemester(names, defaultIndex) {
        return new Promise(function (resolve) {
            semesterResolver = resolve;
            bridgeCall("pickSemester", [JSON.stringify(names), defaultIndex]);
        });
    }

    async function requestText(url, options) {
        var opt = { credentials: "include", method: "GET", headers: {} };
        if (options) {
            for (var k in options) { opt[k] = options[k]; }
        }
        opt.headers = Object.assign({}, opt.headers);
        var ctrl = new AbortController();
        var timer = setTimeout(function () { ctrl.abort(); }, 20000);
        opt.signal = ctrl.signal;
        try {
            var res = await fetch(url, opt);
            var text = await res.text();
            return { status: res.status, url: res.url || url, text: text };
        } catch (e) {
            if (e && e.name === "AbortError") {
                throw new Error("请求教务系统超时，请检查网络（校外访问可能需要 VPN）");
            }
            throw new Error("网络连接失败，请确认能正常打开教务系统页面");
        } finally {
            clearTimeout(timer);
        }
    }

    function parseEntryParams(html) {
        var idsMatch = html.match(/bg\.form\.addInput\(form,\s*"ids",\s*"(\d+)"\)/);
        var tagMatch = html.match(/id="(semesterBar\d+Semester)"/);
        var currentId = "";
        var selMatch = html.match(/<select[^>]*id="semesterBar\d+Semester"[^>]*>([\s\S]*?)<\/select>/i);
        if (selMatch) {
            var optMatch = selMatch[1].match(/<option[^>]*value="([^"]*)"[^>]*selected[^>]*>/i) ||
                selMatch[1].match(/<option[^>]*selected[^>]*value="([^"]*)"[^>]*>/i);
            if (optMatch) { currentId = optMatch[1]; }
            if (!currentId) {
                var first = selMatch[1].match(/<option[^>]*value="([^"]*)"/i);
                if (first) { currentId = first[1]; }
            }
        }
        return {
            ids: idsMatch ? idsMatch[1] : "",
            tagId: tagMatch ? tagMatch[1] : "",
            currentId: currentId
        };
    }

    async function fetchEntry() {
        var resp = await requestText(BASE + "/eams/courseTableForStd.action?&sf_request_type=ajax", {
            method: "GET",
            headers: { "x-requested-with": "XMLHttpRequest" }
        });
        var html = resp.text || "";
        if (/authserver|casLoginForm/i.test(html) || /id="loginForm"/i.test(html) || !/bg\.form\.addInput/.test(html)) {
            throw new Error("尚未登录或登录已失效，请先在页面中完成登录再导入");
        }
        return parseEntryParams(html);
    }

    function parseSemesterResponse(rawText) {
        var text = String(rawText || "").trim();
        var list = [];
        var seen = {};
        var re = /\{[^{}]*\}/g;
        var m;
        while ((m = re.exec(text)) !== null) {
            var chunk = m[0];
            var idm = chunk.match(/["']?id["']?\s*:\s*["']?(\d+)["']?/);
            var namem = chunk.match(/["']?name["']?\s*:\s*["']([^"']*)["']/);
            if (!idm || !namem) { continue; }
            if (seen[idm[1]]) { continue; }
            seen[idm[1]] = true;
            var yearm = chunk.match(/["']?schoolYear["']?\s*:\s*["']([^"']*)["']/);
            var display = ((yearm ? yearm[1] + " " : "") + namem[1]).trim();
            if (!/学期/.test(display)) { display += "学期"; }
            list.push({ id: idm[1], name: display });
        }
        return list;
    }

    async function fetchSemesters(tagId) {
        var resp = await requestText(BASE + "/eams/dataQuery.action?sf_request_type=ajax", {
            method: "POST",
            headers: {
                "content-type": "application/x-www-form-urlencoded; charset=UTF-8",
                "x-requested-with": "XMLHttpRequest"
            },
            body: "tagId=" + encodeURIComponent(tagId) + "&dataType=semesterCalendar"
        });
        return parseSemesterResponse(resp.text);
    }

    async function fetchCourseTable(ids, semesterId) {
        var body = [
            "ignoreHead=1",
            "setting.kind=std",
            "startWeek=",
            "semester.id=" + encodeURIComponent(semesterId),
            "ids=" + encodeURIComponent(ids)
        ].join("&");
        var resp = await requestText(BASE + "/eams/courseTableForStd!courseTable.action?sf_request_type=ajax", {
            method: "POST",
            headers: {
                "content-type": "application/x-www-form-urlencoded; charset=UTF-8",
                "x-requested-with": "XMLHttpRequest"
            },
            body: body
        });
        return resp.text || "";
    }

    function splitJsArgs(argsText) {
        var args = [];
        var curr = "";
        var inQuote = "";
        var escaped = false;
        for (var i = 0; i < argsText.length; i++) {
            var ch = argsText.charAt(i);
            if (escaped) { curr += ch; escaped = false; continue; }
            if (ch === "\\") { curr += ch; escaped = true; continue; }
            if (inQuote) { curr += ch; if (ch === inQuote) { inQuote = ""; } continue; }
            if (ch === '"' || ch === "'") { curr += ch; inQuote = ch; continue; }
            if (ch === ",") { args.push(curr.trim()); curr = ""; continue; }
            curr += ch;
        }
        if (curr.trim() || argsText.charAt(argsText.length - 1) === ",") { args.push(curr.trim()); }
        return args;
    }

    function unquote(token) {
        var t = String(token == null ? "" : token).trim();
        if (!t || t === "null" || t === "undefined") { return ""; }
        if ((t.charAt(0) === '"' && t.charAt(t.length - 1) === '"') ||
            (t.charAt(0) === "'" && t.charAt(t.length - 1) === "'")) {
            t = t.slice(1, -1);
            t = t.replace(/\\(["'\\])/g, "$1");
        }
        return t;
    }

    function findClosingParen(text, openIndex) {
        var depth = 0;
        var inQuote = "";
        var escaped = false;
        for (var i = openIndex; i < text.length; i++) {
            var ch = text.charAt(i);
            if (escaped) { escaped = false; continue; }
            if (ch === "\\") { escaped = true; continue; }
            if (inQuote) { if (ch === inQuote) { inQuote = ""; } continue; }
            if (ch === '"' || ch === "'") { inQuote = ch; continue; }
            if (ch === "(") { depth++; }
            else if (ch === ")") {
                depth--;
                if (depth === 0) { return i; }
            }
        }
        return -1;
    }

    function buildTeacherTable(text) {
        var table = {};
        var whole = String(text || "");
        var re = /actTeachers\[(\d+)\]([\s\S]*?)(?=actTeachers\[|new\s+TaskActivity|$)/g;
        var m;
        while ((m = re.exec(whole)) !== null) {
            var idx = parseInt(m[1], 10);
            if (table[idx] != null) { continue; }
            var win = m[2];
            var nm = win.match(/["']?name["']?\s*[:=]\s*["']([^"']*)["']/);
            if (nm && nm[1] && nm[1].trim()) {
                table[idx] = nm[1].trim();
            }
        }
        return table;
    }

    function resolveTeacher(teacherTable, text, callStart, raw) {
        var t = String(raw || "").trim();
        if (t === "null" || t === "undefined" || !t) { return ""; }
        if (t.charAt(0) === '"' || t.charAt(0) === "'") { return unquote(t).trim(); }
        var idxMatch = t.match(/actTeachers\[(\d+)\]/);
        if (idxMatch && teacherTable) {
            var name = teacherTable[parseInt(idxMatch[1], 10)];
            if (name) { return name; }
        }
        var start = Math.max(0, callStart - 8000);
        var seg = text.slice(start, callStart);
        var last = null;
        var m;
        var reN = /["']?name["']?\s*[:=]\s*["']([^"']*)["']/g;
        while ((m = reN.exec(seg)) !== null) {
            if (m[1] && m[1].trim()) { last = m[1].trim(); }
        }
        return last || "";
    }

    function resolveName(text, callStart, raw) {
        var t = String(raw || "").trim();
        if (t.charAt(0) === '"' || t.charAt(0) === "'") { return unquote(t); }
        var suffix = "";
        var plusMatch = t.match(/\+\s*["']([^"']+)["']\s*$/);
        if (plusMatch) { suffix = plusMatch[1]; }
        var start = Math.max(0, callStart - 5000);
        var seg = text.slice(start, callStart);
        var re = /["']?courseName["']?\s*=\s*["']([^"']*)["']/g;
        var m;
        var val = null;
        while ((m = re.exec(seg)) !== null) { val = m[1]; }
        if (val) { return val + (suffix ? "(" + suffix + ")" : ""); }
        return unquote(t);
    }

    function cleanCourseName(name) {
        var original = String(name == null ? "" : name).trim();
        var s = original;
        var prev;
        do {
            prev = s;
            s = s.replace(/[（(]\s*[A-Za-z0-9._\-\s]*\s*[)）]\s*$/, "").trim();
        } while (s && s !== prev);
        return s || original;
    }

    function mergeContiguous(courses) {
        var list = courses.filter(function (c) {
            return c && c.name && c.day >= 1 && c.start >= 1 && c.end >= 1;
        });
        list.sort(function (a, b) {
            var ak = [a.name, a.teacher, a.location, a.day, a.weeks.join(",")].join("|");
            var bk = [b.name, b.teacher, b.location, b.day, b.weeks.join(",")].join("|");
            if (ak < bk) { return -1; }
            if (ak > bk) { return 1; }
            return a.start - b.start;
        });
        var merged = [];
        for (var i = 0; i < list.length; i++) {
            var item = list[i];
            var prev = merged[merged.length - 1];
            var same = prev && prev.name === item.name && prev.teacher === item.teacher &&
                prev.location === item.location && prev.day === item.day &&
                prev.weeks.join(",") === item.weeks.join(",");
            if (same && prev.end + 1 === item.start) {
                prev.end = item.end;
            } else {
                merged.push(item);
            }
        }
        return merged;
    }

    function parseTaskActivities(text, unitCount) {
        var starts = [];
        var re = /new\s+TaskActivity\s*\(/g;
        var m;
        while ((m = re.exec(text)) !== null) {
            var openIdx = m.index + m[0].length - 1;
            var closeIdx = findClosingParen(text, openIdx);
            if (closeIdx < 0) { continue; }
            starts.push({ callStart: m.index, argsStart: openIdx + 1, argsEnd: closeIdx, end: closeIdx + 1 });
        }
        var courses = [];
        var teacherTable = buildTeacherTable(text);
        for (var i = 0; i < starts.length; i++) {
            var cur = starts[i];
            var nextStart = (i + 1 < starts.length) ? starts[i + 1].callStart : text.length;
            var args = splitJsArgs(text.slice(cur.argsStart, cur.argsEnd));
            if (args.length < 7) { continue; }
            var name = cleanCourseName(resolveName(text, cur.callStart, args[3]));
            if (!name) { continue; }
            var teacher = resolveTeacher(teacherTable, text, cur.callStart, args[1]);
            var location = unquote(args[5]).replace(/^\(+/, "").replace(/\)+$/, "").trim();
            var bitmap = unquote(args[6]);
            var weeks = [];
            for (var w = 1; w < bitmap.length; w++) {
                if (bitmap.charAt(w) === "1") { weeks.push(w); }
            }
            var tail = text.slice(cur.end, nextStart);
            var indexRe = /index\s*=\s*(\d+)\s*\*\s*unitCount\s*\+\s*(\d+)/g;
            var im;
            var day = -1;
            var sections = [];
            while ((im = indexRe.exec(tail)) !== null) {
                day = parseInt(im[1], 10) + 1;
                sections.push(parseInt(im[2], 10) + 1);
            }
            if (day === -1 || sections.length === 0) { continue; }
            sections.sort(function (a, b) { return a - b; });
            courses.push({
                name: name,
                teacher: teacher,
                location: location,
                day: day,
                start: sections[0],
                end: sections[sections.length - 1],
                weeks: weeks
            });
        }
        return mergeContiguous(courses);
    }

    async function run() {
        toast("正在读取课表参数…");
        var entry = await fetchEntry();
        if (!entry.ids || !entry.tagId) {
            throw new Error("未能识别学号或学期组件，请确认已登录并进入教务系统首页");
        }
        toast("正在获取学期列表…");
        var semesters = await fetchSemesters(entry.tagId);
        if (!semesters.length) {
            throw new Error("未获取到学期列表，可能登录已失效，请重新登录");
        }
        var defaultIndex = -1;
        for (var i = 0; i < semesters.length; i++) {
            if (semesters[i].id === entry.currentId) { defaultIndex = i; break; }
        }
        if (defaultIndex < 0) { defaultIndex = semesters.length - 1; }
        var names = semesters.map(function (s) { return s.name; });
        var choice = await pickSemester(names, defaultIndex);
        if (choice === null || choice === undefined || choice < 0) {
            cancel();
            return;
        }
        var semester = semesters[choice];
        toast("正在下载课表…");
        var html = await fetchCourseTable(entry.ids, semester.id);
        var unitMatch = html.match(/var\s+unitCount\s*=\s*(\d+)/);
        var unitCount = unitMatch ? parseInt(unitMatch[1], 10) : 10;
        var courses = parseTaskActivities(html, unitCount);
        if (!courses.length) {
            var dbg = "响应长度 " + html.length + "，" + (/new\s+TaskActivity/.test(html) ? "包含" : "不含") + " TaskActivity";
            throw new Error("未能解析到课程（" + dbg + "）。可能该学期无课或教务系统格式有变。");
        }
        done(JSON.stringify({
            courses: courses,
            unitCount: unitCount,
            semesterName: semester.name,
            semesterId: semester.id
        }));
    }

    (async function bootstrap() {
        try {
            await run();
        } catch (e) {
            fail(e && e.message ? e.message : String(e));
        }
    })();
})();
