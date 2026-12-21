"use strict";

const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.dirname(__dirname);
const neuqPath = path.join(ROOT, "app", "assets", "import", "neuq.js");
const mockPath = path.join(ROOT, "app", "assets", "import", "mock_eams.html");

function extractMockScript() {
  const html = fs.readFileSync(mockPath, "utf8");
  const m = html.match(/<script>([\s\S]*?)<\/script>/);
  if (!m) throw new Error("mock script not found");
  return m[1];
}

async function run() {
  global.window = global;
  global.__EAMS_BASE = "http://mock.local";
  global.ImportBridge = {
    toast() { },
    onError(msg) { global.__result = { error: msg }; },
    onCancel() { global.__result = { cancelled: true }; },
    onResult(json) {
      try {
        global.__result = { data: JSON.parse(json) };
      } catch (e) {
        global.__result = { error: "invalid json" };
      }
    },
    pickSemester(namesJson, defaultIndex) {
      const names = JSON.parse(namesJson);
      global.__pickedNames = names;
      global.__pickedDefault = defaultIndex;
      setTimeout(() => window.__eamsSemesterResult(0), 20);
    }
  };

  eval(extractMockScript());

  const code = fs.readFileSync(neuqPath, "utf8");
  eval(code);

  const started = Date.now();
  while (!global.__result && Date.now() - started < 5000) {
    await new Promise((r) => setTimeout(r, 50));
  }
  if (!global.__result) throw new Error("timeout waiting result");
  if (global.__result.error) throw new Error("import error: " + global.__result.error);

  const data = global.__result.data;
  const courses = data.courses;
  let failed = 0;
  function check(name, cond, extra) {
    if (cond) {
      console.log("PASS " + name);
    } else {
      failed++;
      console.log("FAIL " + name + (extra ? " => " + extra : ""));
    }
  }

  check("semester picked names", Array.isArray(global.__pickedNames) && global.__pickedNames.length === 3, JSON.stringify(global.__pickedNames));
  check("default semester index", global.__pickedDefault === 0, String(global.__pickedDefault));
  check("course count", courses.length === 8, "got " + courses.length);
  check("semester name", data.semesterName === "2026-2027 秋季学期", data.semesterName);
  check("unitCount", data.unitCount === 10, String(data.unitCount));

  const math = courses.find((c) => c.name === "高等数学");
  check("math exists & name cleaned", !!math);
  if (math) {
    check("math teacher resolved", math.teacher === "王强", math.teacher);
    check("math location", math.location === "工学馆201", math.location);
    check("math day/period", math.day === 1 && math.start === 1 && math.end === 2, JSON.stringify([math.day, math.start, math.end]));
    check("math weeks 1-16", math.weeks.length === 16 && math.weeks[0] === 1 && math.weeks[15] === 16, math.weeks.join(","));
  }

  const eng = courses.find((c) => c.name === "大学英语");
  check("english teacher", !!eng && eng.teacher === "李敏", eng && eng.teacher);
  check("english day", !!eng && eng.day === 3 && eng.start === 3 && eng.end === 4, eng && JSON.stringify([eng.day, eng.start, eng.end]));

  const phy = courses.find((c) => c.name === "大学物理实验");
  check("physics weeks 1-8", !!phy && phy.weeks.length === 8, phy && phy.weeks.join(","));
  check("physics day/period", !!phy && phy.day === 4 && phy.start === 9 && phy.end === 10, phy && JSON.stringify([phy.day, phy.start, phy.end]));

  const politics = courses.find((c) => c.name === "思想道德与法治");
  check("politics name cleaned (fullwidth code)", !!politics && politics.name === "思想道德与法治", politics && politics.name);

  const dstruct = courses.find((c) => c.name === "数据结构");
  check("data structure name cleaned (ascii code)", !!dstruct && dstruct.name === "数据结构", dstruct && dstruct.name);
  check("politics teacher", !!politics && politics.teacher === "孙丽", politics && politics.teacher);
  check("politics day/period", !!politics && politics.day === 1 && politics.start === 9 && politics.end === 10, politics && JSON.stringify([politics.day, politics.start, politics.end]));

  const computer = courses.find((c) => c.name === "大学计算机基础");
  check("computer day/period", !!computer && computer.day === 6 && computer.start === 3 && computer.end === 4, computer && JSON.stringify([computer.day, computer.start, computer.end]));
  check("computer weeks 1-8", !!computer && computer.weeks.length === 8, computer && computer.weeks.join(","));

  const sports = courses.filter((c) => c.name === "体育");
  check("two separate sports entries", sports.length === 2, "got " + sports.length);
  const sportA = sports.find((c) => c.teacher === "刘洋");
  const sportB = sports.find((c) => c.teacher === "李强");
  check("sport A teacher/period", !!sportA && sportA.day === 5 && sportA.start === 9 && sportA.end === 10, sportA && JSON.stringify([sportA.day, sportA.start, sportA.end]));
  check("sport B teacher/period", !!sportB && sportB.day === 6 && sportB.start === 5 && sportB.end === 6, sportB && JSON.stringify([sportB.day, sportB.start, sportB.end]));

  const multiName = courses.find((c) => /[、,，]/.test(c.teacher || ""));
  check("no merged multi-teacher strings", !multiName, multiName && multiName.teacher);

  if (failed) {
    console.log("\n" + failed + " check(s) failed");
    process.exit(1);
  }
  console.log("\nAll parser checks passed");
}

run().catch((e) => {
  console.error("TEST ERROR:", e);
  process.exit(1);
});
