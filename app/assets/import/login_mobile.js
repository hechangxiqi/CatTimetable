/**
 * CatTimetable - 教务系统登录页手机适配
 *
 * 由 ImportActivity.onPageFinished 注入（仅 EAMS 的登录页）。
 * 树维 EAMS 的 localLogin 页面没有 viewport meta，CSS 是桌面固定宽度
 * （body min-width:1260px / login-box 450px），手机上只能看到左上角。
 * 这里补 viewport 并用一段移动端 CSS 覆盖桌面宽度；不碰页面原有的
 * 登录 JS（密码 SHA1、表单提交等）。
 * 幂等：重复注入只会保留一份 style / 一个 viewport meta。
 */
(function () {
  try {
    var head = document.head || document.getElementsByTagName("head")[0] || document.documentElement;
    if (!document.querySelector('meta[name="viewport"]')) {
      var m = document.createElement("meta");
      m.name = "viewport";
      m.content = "width=device-width, initial-scale=1";
      head.appendChild(m);
    }
    if (document.getElementById("ct-mobile-fix")) { return "ok"; }
    var st = document.createElement("style");
    st.id = "ct-mobile-fix";
    st.textContent = [
      "html, body { min-width: 0 !important; width: 100% !important; height: auto !important; min-height: 100%; }",
      "body { overflow-x: hidden !important; background-size: cover !important; background-position: top center !important; }",
      ".grid, .login-bg, .login-box { width: 100% !important; float: none !important; }",
      ".logo { box-sizing: border-box !important; height: auto !important; padding: 16px 16px 10px !important; display: flex !important; align-items: center !important; }",
      ".logo img { height: 46px !important; width: auto !important; max-width: 34vw !important; }",
      ".logo-name { margin-left: 0 !important; padding-left: 10px !important; line-height: 1.35 !important; }",
      ".chinese { font-size: 17px !important; }",
      ".english { font-size: 11px !important; }",
      ".login-box { padding-top: 10px !important; }",
      ".login-box-bg { width: auto !important; max-width: 348px !important; margin: 0 auto !important; padding: 16px 16px 12px !important; box-sizing: border-box !important; }",
      ".login-table td { padding: 5px 0 !important; }",
      ".login-table input, .login-table button { height: 46px !important; font-size: 16px !important; box-sizing: border-box !important; }",
      ".login-table .login { font-size: 18px !important; }",
      ".login-table input.submit { line-height: 46px !important; }",
      ".login-table a { display: inline-block; padding: 6px 0; }",
      ".version span { margin-left: 6px !important; }",
      ".version .english1 { margin-left: 24px !important; }",
      ".browser { display: none !important; }",
      ".footer { position: static !important; height: auto !important; line-height: 1.5 !important; padding: 12px 0 !important; background: none !important; }"
    ].join("\n");
    head.appendChild(st);
    return "ok";
  } catch (e) {
    return "err:" + (e && e.message ? e.message : e);
  }
})();
