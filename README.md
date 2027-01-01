<div align="center">

# 🐱 CatTimetable · 小猫课程表

**无广告 · 免费 · 开源 · 本地优先**

为东北大学秦皇岛分校同学打造的 Android 课表：一键导入树维 EAMS 课表，简洁画风，功能齐全，本地优先。

[![License](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![Latest release](https://img.shields.io/github/v/release/hechangxiqi/CatTimetable)](https://github.com/hechangxiqi/CatTimetable/releases)
![Android](https://img.shields.io/badge/Android-6.0%2B-blue.svg)
![APK size](https://img.shields.io/badge/APK-~380%20KB-lightgrey.svg)

</div>

## 截图

<table>
<tr>
<td align="center"><img src="docs/screenshots/01-timetable-light.jpg" alt="课表（浅色）" width="250"></td>
<td align="center"><img src="docs/screenshots/02-today.jpg" alt="今日" width="250"></td>
<td align="center"><img src="docs/screenshots/03-me.jpg" alt="我的" width="250"></td>
</tr>
<tr>
<td align="center"><img src="docs/screenshots/04-style.jpg" alt="个性化" width="250"></td>
<td align="center"><img src="docs/screenshots/05-timetable-dark.jpg" alt="课表（深色）" width="250"></td>
<td align="center"><img src="docs/screenshots/06-eams-login.jpg" alt="东秦教务登录页（手机适配）" width="250"></td>
</tr>
</table>

> 截图使用演示数据。

## 为什么是 CatTimetable

- **无广告、无内购**：没有开屏、没有信息流、没有会员套路。
- **课表默认在本机**：没有账号、没有服务器、没有统计 SDK；课表存在本机 localStorage，备份用 JSON，说删就删。
- **东秦同学专属**：内置东北大学秦皇岛分校树维 EAMS 一键导课——登录教务 → 解析 → 预览 → 一键导入，不用手动敲一门门课。也收录了 243 所高校的教务入口，可填任意教务网址。
- **简洁画风**：3 套皮肤（基础渐变 / 像素 / 极简）、12 种主题色与任意取色、背景图 / 图案 / 装饰可随意调。
- **流畅轻量**：APK 约 410 KB，Android 6.0+ 可用；原生 WebView + 手写 HTML/CSS/JS，无第三方运行时依赖；连鸿蒙的动效也单独打磨过。
- **开源（MIT）**：代码就在 GitHub，欢迎 Issue / PR。

## 功能一览

### 课表
- 周课表网格：课程名 / 地点 / 教师分行显示，自动换行，颜色可自定义或按课程名自动配色
- 左右滑动切周、周次选择器、开学日期自动算当前周、手动校周（周偏移）、单周 / 双周 / 任意周多选
- 周数滑块、课程详情 / 新增 / 编辑 / 删除，点空白格添加
- 一屏展示（行高自适应）或自由滚动，三档行密度
- 今日高亮（底色 / 描边 / 加粗 / 无）、格线、时段明暗、字重、课程块圆角与不透明度
- 专注模式（只看今天）、假期模式

### 今日
- 今日课程时间线、当前课高亮、「下一节课还有 X 分钟」倒计时
- 下一场考试倒计时卡片、今日考试标记、昵称问候

### 教务系统导课（树维 EAMS）
- 内置 243 所高校的教务入口，搜索 / 按域名筛选 / 最近使用置顶；也可自定义任意教务网址
- 已适配树维 EAMS（东北大学秦皇岛分校已实测）：登录后点「开始导入」→ 选学期 → 预览 → 设置开学日期与总周数 → 立即导入
- 解析课程名、教师、教室、星期、节次、精确周次；自动去除课程编号，同名课程统一同色、不同课名自动避撞
- 登录页已对手机屏做适配（viewport + 移动端样式）
- 「模拟导入」可离线演示导入流程

### 从文件导入
- HTML / .xls（网页格式）/ CSV / TSV / TXT / XLSX；按内容自动识别表格型 / 列表型课表
- 导入前可校对：勾选课程、改课程名 / 星期 / 节次 / 周次 / 地点 / 教师
- XLSX 由 App 内置解析，无需联网

### 个性化
- 3 套皮肤：**基础风**（渐变 + 半透明卡片）、**像素风**、**极简风**
- 主题色：12 种预设 + 任意取色
- 背景：5 款渐变 / 7 种图案 / 装饰；自定义背景图（调色、饱和度、亮度、不透明度、模糊、位置、缩放）
- 圆角 / 行距 / 密度 / 字重 / 格线 / 结束时间 / 今天强调等开关
- 课程块文字颜色：自动反色 / 深色字 / 白字 / 自定义；手动选色后全课表统一，可随“我的风格”保存与导入
- 深色模式：跟随系统 / 浅色 / 深色 / 定时（默认 19:00–07:00）
- 外观预设、一键恢复默认

### 日历与分享
- 在「我的 → 日历同步与导出」选择本地日历，或点「切换」查找并选择手机上的 Google / 其他可写日历。可单次写入或开启课表变化后、每周一凌晨自动更新。
- 可按本周、本周及下周、整个学期导出 ICS。无需日历权限。详见 [日历使用说明](docs/CALENDAR.md)。
- 分享课表图片、分享课程文件（JSON 全量备份）
- 备份与恢复：复制文本 / 分享文件 / 粘贴 JSON 恢复

## 下载与安装

到 [Releases](https://github.com/hechangxiqi/CatTimetable/releases) 下载最新版：

- 下载最新正式版下的 APK 安装包
- 需要 **Android 6.0（API 23）及以上**
- 安装时如系统提示，请允许「安装未知来源应用」
- 首次启动会自带几门示例课程，可在「我的 → 学期设置」里改开学日期 / 周数，或直接删掉

## 东北大学秦皇岛分校 · 教务一键导课

1. 「我的 → 教务系统导课」（或课表右上角「导课」）→ 搜索「东北大学秦皇岛分校」→ 点击进入
2. 在 App 内嵌的教务登录页输入学号 / 密码（也支持「从统一身份认证登录」）
3. 登录成功进入教务首页后，点右上角「开始导入」
4. 选择学期 → 核对课程预览 → 设置开学日期（第 1 周周一）与总周数 → 立即导入

说明：

- 抓取基于树维 EAMS 的课表接口，解析 `TaskActivity` 里的教师 / 课程名 / 教室 / 周次位图 / 节次索引
- 校外访问可能需要校园网或 WebVPN；登录页打不开请先连校园网络
- 登录态以 Cookie 存在本机 WebView；可在「我的 → 清除教务登录状态」清除。App 不保存、不上传账号密码
- 其它学校：登录页可进入，自动导入适配目前是树维 EAMS 系；不支持的学校可返回 App 手动添加，或用「从文件导入课表」

## 隐私与权限

**没有账号、没有服务器、没有广告 / 统计 SDK。** 默认本机存储。选择账户日历后，系统可能将所选内容同步到云端。教务登录态只在本机 WebView Cookie。

| 权限 | 用途 |
|---|---|
| `INTERNET` / `ACCESS_NETWORK_STATE` | 访问你选择的教务系统页面 |
| `READ_CALENDAR` / `WRITE_CALENDAR` | 列出可写日历，按选择同步或清理应用标记的日程 |
| `AUTHENTICATE_ACCOUNTS` / `GET_ACCOUNTS` / `READ_SYNC_SETTINGS` / `WRITE_SYNC_SETTINGS` | 在系统中创建本地自建的「小猫课程表」日历账户（空壳同步适配器） |
| `RECEIVE_BOOT_COMPLETED` | 开机后重新安排每周一的日历同步 |
| `POST_NOTIFICATIONS` | Android 13+：同步失败等通知（可选） |

更详细的说明见 [docs/PRIVACY.md](docs/PRIVACY.md)。

## 反馈与建议

遇到 bug、有功能建议，或者想和其他同学交流怎么用？

- **GitHub Issues**：[报 Bug](https://github.com/hechangxiqi/CatTimetable/issues/new?template=bug_report.yml) · [提功能建议](https://github.com/hechangxiqi/CatTimetable/issues/new?template=feature_request.yml)
- **GitHub Discussions**：https://github.com/hechangxiqi/CatTimetable/discussions
- **QQ 群**：**1108707735**（在 QQ 里搜索群号加群）

App 内入口：**我的 → 关于 → 反馈与建议**（里面有「复制诊断信息」按钮，贴到反馈里就行）。
更多说明见 [docs/FEEDBACK.md](docs/FEEDBACK.md)。

<img src="docs/screenshots/07-about-feedback.jpg" alt="关于页的反馈与建议" width="260">

## 技术栈

- **界面 / 逻辑**：纯手写 HTML + CSS + JavaScript，跑在 Android WebView 里（`app/assets/`）
- **原生壳**：Java（`MainActivity` 的 WebView + JS Bridge、`ImportActivity` 教务登录 / 导入、系统日历同步适配器、ShareProvider）
- **构建**：不需要 Gradle！`build-apk.ps1` 直接调 `aapt2` / `javac` / `d8` / `zipalign` / `apksigner` 打包（Windows PowerShell）
- **测试**：Node.js + jsdom（`npm test`）

<details>
<summary>目录结构</summary>

```
app/
  AndroidManifest.xml
  src/com/coursekit/timetable/       Java 宿主：MainActivity / ImportActivity / 日历同步 / ShareProvider
  res/                               图标、主题、字符串
  assets/
    index.html                       主界面
    css/style.css, skins.css         样式与皮肤
    js/store.js, skins.js, app.js    本地存储、皮肤、全部 UI 逻辑
    import/neuq.js                   树维 EAMS 课表抓取解析适配器
    import/login_mobile.js           EAMS 登录页手机适配（注入 viewport + CSS）
    import/mock_eams.html            离线 Mock 教务系统
    data/universities.js             243 所高校教务入口数据
docs/
  PRIVACY.md  screenshots/
tests/        周次 / 导入解析语料测试（npm test）
tools/        test-import.js（解析器单测）、normalize_apk_paths.py、make_icons.py
build-apk.ps1 一键构建（需 JDK 17 + Android SDK 34 + build-tools 34.0.0）
```

</details>

### 构建 APK

需要：Windows PowerShell、JDK 17、Android SDK（`platforms/android-34`、`build-tools/34.0.0`）、Python 3（`normalize_apk_paths.py` 只需要标准库）。

```powershell
# 工具链根目录：下面要有 jdk\ 与 sdk\
$env:CAT_TIMETABLE_TOOLCHAIN = 'D:\android-toolchain'
# 签名密码（不要写进仓库）：keystore 不存在时脚本会用这两个密码创建一个
$env:CAT_TIMETABLE_KEYSTORE_PASS = '你的密码'
$env:CAT_TIMETABLE_KEY_PASS = '你的密码'
powershell -ExecutionPolicy Bypass -File .\build-apk.ps1
```

- 签名 keystore 默认在 `keys/timetable-release.jks`（可用 `CAT_TIMETABLE_KEYSTORE` 指定路径）；该目录已被 `.gitignore` 忽略
- 也支持 `ANDROID_HOME` / `ANDROID_SDK_ROOT`、`JAVA_HOME` 指向已有 SDK / JDK
- 产物：`build/CourseTimetable.apk`；`adb install -r build\CourseTimetable.apk`

### 测试

```bash
npm install
npm test
```

包含：导入解析器单测、周次计算测试（15 项）、20 份教务导出语料（EAMS / 正方 / 强智 / CSV 等）。

## 已知限制

- 自动导入目前只适配树维 EAMS 系教务系统；其它系统（正方 / 强智等）可以进入登录页，但暂不支持自动解析
- 高校教务地址来自公开信息整理，学校调整域名后可能失效；可用「自定义教务网址」或自行改 `app/assets/data/universities.js`
- 导入生成的是「单时段条目」：同一门课不同天 / 不同节次会生成多条（同名自动同色）
- 统一身份认证 / WebVPN 跳转场景未专门适配
- 「每周一 01:00 自动同步日历」是非精确闹钟；系统省电策略可能延迟
- 只在 Android 上测试（含 HarmonyOS 兼容模式）；没有 iOS / 纯血鸿蒙 NEXT 版本

## 更新日志

完整历史见 [CHANGELOG.md](CHANGELOG.md)。

**v1.2.2**
- 日历设置与「个性化」使用相同的折叠分组和单列勾选框，保存与同步按钮随页面滚动

**v1.2.1**
- 日历与提醒沿用应用内选择面板，小米日历显示中文，减少重复同步和页面闪动

**v1.2.0**
- 新增账户日历选择、同步范围、考试与信息选项、增量更新、手动清理和 ICS 导出

**v1.1.0**
- 新增多学期管理、自动备份、桌面组件和调课功能，修复校周和导入问题

**v1.0.3（2026-12-22）**
- 个性化 → 外观新增「课程块文字颜色」：自动反色 / 深色字 / 白字 / 自定义
- 手动选色后全课表所有课程块文字统一，切换深浅主题仍使用所选颜色；可随时切回自动
- 文字颜色会随“我的风格”保存、恢复与导入导出

**v1.0.2（2026-12-22）**
- 修复课表配色：同名课程统一同色，不同课名自动避撞；旧状态会一次性修正同名多色/撞色
- 浅色课程块改用高对比深色字，白字浅底看不清的问题一并修复

**v1.0.1（2026-12-21）**
- 关于页新增「反馈与建议」：GitHub Issues / GitHub Discussions / QQ 群 1108707735 / 一键复制诊断信息

**v1.0.0（2026-12-21）**
- 正式版 1.0.0 发布
- 东北大学秦皇岛分校教务登录页手机适配：注入 viewport + 移动端样式
- 开源发布到 GitHub（CatTimetable）

## 致谢

- 树维 EAMS 课表解析思路参考开源项目 `shiguang_warehouse`（MIT）的 NEUQ 适配逻辑 — 见 `app/assets/import/neuq.js` 文件头
- 感谢所有使用、反馈和建议的同学

## 许可

[MIT](LICENSE) © 2026 鹤唱曦凄 & CatTimetable contributors

## 免责声明

本项目是个人开源项目，**不是东北大学秦皇岛分校官方产品**，与学校及教务系统方无关。教务系统接口及数据归学校所有；使用本工具时请遵守学校规定，合理使用。

---

**English**: CatTimetable is a clean, ad-free, open-source Android timetable app made for students at Northeastern University at Qinhuangdao (NEUQ). It imports your EAMS timetable in one click, stores data locally by default (no account, no server, no analytics), and offers themes, dark mode, a today view, exam countdowns, HTML/CSV/XLSX file import, optional calendar sync, ICS export and JSON backups.
