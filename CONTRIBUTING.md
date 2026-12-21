# 参与贡献

欢迎提 Issue / PR，尤其是：新的树维 EAMS 学校适配、其它高校教务系统解析器、UI 细节改进。

反馈渠道：GitHub Issues（[报 Bug](https://github.com/hechangxiqi/CatTimetable/issues/new?template=bug_report.yml) / [提建议](https://github.com/hechangxiqi/CatTimetable/issues/new?template=feature_request.yml)）、
[Discussions](https://github.com/hechangxiqi/CatTimetable/discussions)、QQ 群 1108707735。详见 [docs/FEEDBACK.md](docs/FEEDBACK.md)。

## 本地跑起来

1. 前端资源全部在 `app/assets/`（原生 HTML/CSS/JS，不需要打包工具）。
2. 解析器 / 周次 / 语料测试：

   ```bash
   npm install
   npm test
   ```

3. 构建 APK 见 [README](README.md#构建-apk)。

## PR 约定

- 改 UI 时请顺手在手机（或 Edge / Chrome 的手机仿真）里看看深色模式与窄屏。
- 不要提交 `keys/`、`build/`、`node_modules/` 或任何密码、学号、真实课表截图。
- 新增解析器样例请放到 `tests/corpus/`（脱敏后的 HTML/JSON），并让 `npm test` 覆盖。
- 涉及教务系统抓取逻辑的改动，尽量不要依赖登录凭据 / 个人数据。

## 安全

如果发现可能泄露隐私或凭据的问题，请直接开一个 issue 说明（不要附上真实账号）。
