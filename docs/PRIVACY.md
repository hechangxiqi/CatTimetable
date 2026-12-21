# 隐私说明（Privacy）

CatTimetable（小猫课程表）是一个**本地优先**的课表工具。它没有自己的账号体系、没有服务器、没有广告、没有统计 SDK，也不会上传你的课表或教务账号。

## 数据存在哪里

- **课表 / 设置**：全部保存在本机 WebView 的 `localStorage`（`ct.state.v1` 等）。
- **教务登录态**：只保存在本机 WebView 的 Cookie 中。可在「我的 → 清除教务登录状态」清除。
- **图片 / 文件**：只在你主动选择时读取；分享或导出使用系统分享面板，由你决定发给谁。
- 「备份与恢复」导出的 JSON 由你自行保存或分享；App 不会把它发给任何服务器。

## 联网做什么

App 只在两种情况下使用网络：

1. 打开你选择的教务系统地址（例如东北大学秦皇岛分校的 `http://jwxt.neuq.edu.cn/eams/localLogin.action`），由你在其中登录并导入课表；
2. 教务系统页面本身加载它自己的静态资源。

**没有**向任何第三方统计 / 广告 / 崩溃收集服务发送数据。校徽、页面等来自学校教务系统，版权归学校。

> 少数高校的教务系统是 `http://`（明文 HTTP）的，因此 manifest 里开启了 `usesCleartextTraffic`；登录凭据只发送给你填写的教务系统本身。

## 申请的系统权限及用途

| 权限 | 用途 |
|---|---|
| `INTERNET`、`ACCESS_NETWORK_STATE` | 打开教务系统页面并导入课表；检查网络状态 |
| `READ_CALENDAR`、`WRITE_CALENDAR` | 仅在开启「每周一凌晨自动同步日历」后，写入/更新你自己系统日历里的课程事件 |
| `AUTHENTICATE_ACCOUNTS`、`GET_ACCOUNTS`、`READ_SYNC_SETTINGS`、`WRITE_SYNC_SETTINGS` | 在系统中建立一个 **本地自建** 的「小猫课程表」日历账户（空壳同步适配器），让课程只写进独立的日历，方便单独勾选/着色 |
| `RECEIVE_BOOT_COMPLETED` | 开机后重新安排「每周一 01:00」的日历同步 |
| `POST_NOTIFICATIONS` | Android 13+：显示日历同步失败等提示通知（可选） |

日历权限只有在开启对应功能时才会申请；可随时在系统设置里收回。

## 第三方

- 树维 EAMS 课表解析思路参考了开源项目 `shiguang_warehouse`（MIT）的 NEUQ 适配逻辑（见 `app/assets/import/neuq.js` 文件头）。
- 其余 UI、图标（自绘 SVG）均为本项目原创；不包含第三方统计或广告 SDK。

## 免责

本项目不是东北大学秦皇岛分校官方产品。教务系统接口与数据归学校所有，使用本工具时请遵守学校相关规定。
