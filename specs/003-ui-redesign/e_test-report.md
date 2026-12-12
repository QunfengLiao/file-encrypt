# 医联桌面端 · 界面重构 · 测试报告

[功能索引](../README.md)  /  [现状调研](a_research.md) → [需求规格](b_spec.md) → [实施方案](c_plan.md) → [任务清单](d_tasks.md) → **测试报告** → [审查报告](f_review.md)

以下为 2026-12-12 分阶段验收记录。不同轮次的构建体积、交互耗时与覆盖范围分别保留。文档迁移未重新执行这些业务用例。

## UI-05 首次样板实测（2026-12-12）

**首次样板交付时**　工作分支为 `feat/ui-redesign`，基线为 `2a0a69c`。当时已暂停后续任务，等待本机体验。原有后端、数据库、HTTP 契约、密码程序、Electron IPC 和普通上传的 10 秒等待保持原样。

| 窗口 | 基线单选后下移 | 样板表头纵坐标 | 勾选、取消、翻页最大位移 |
| --- | ---: | ---: | ---: |
| 1366 × 768 | 57 px | 228 px | 0 px |
| 1920 × 1080 | 57 px | 242 px | 0 px |
| 1024 × 768 | 97 px | 228 px | 0 px |
| 390 × 844 | 177 px | 287 px | 0 px |
| 900 / 901 / 1150 × 768 | 未测 | 281 / 228 / 228 px | 0 px |

- **UI-00 ～ UI-02**　`.local/ui-review/ui-v2-sample/` 保留 `before-*.png`、`size-before.json` 和 `size-after.json`。Vite 构建产物从 4,922,674 B 增至 8,619,827 B，逐文件 gzip 合计从 2,861,221 B 增至 7,110,380 B。Inter 与 Noto Sans SC 离线 WOFF2 合计 4,709,808 B，按字符范围加载。JS 与 CSS 原始合计减少 70,593 B，gzip 合计增加 39,212 B。移除了 Font Awesome 和业务图标全局注册，Element Plus 仍自带内部图标。样板页面未请求外部资源。
- **UI-03 ～ UI-04**　按动画帧采样表头位置。导航、分类和双轨页签可见滑动。选中后滚动视口让出一行高度，当前页条数保持不变。键盘可用空格勾选、Tab 遍历操作、Enter 展开窄屏菜单、Esc 取消选择，焦点回到复选框。已验证减少动态效果及 1920 × 1080 下 12 + 8 条分页、列恢复和互动空态。
- **UI-05**　在 Electron 33.4.9 中模拟字典与任职接口各延迟 1 秒。点击到骨架挂载，1366 宽为 8.6 ms，390 宽为 7.3 ms。这是本轮 DOM 挂载时间，不包含窗口动画、接口完成或加密耗时。已验证加载禁用、旧响应隔离、错误重试、改密焦点、删除确认取消、两类策略回看和医生及医院任职弹窗。
- **验证范围**　构建、37 项独立测试、5 项浏览器测试、3 项 Electron 样板复测和离线 PRD 一致性检查通过。界面测试使用虚构数据和本机模拟响应，未向实际病历库发布数据。浏览器和桌面结果分别见 `browser.log` 和 `electron-suite.log`，16 张桌面与窄屏实测图位于 `electron/`。该目录及日志均在上述本机样板目录下，不进入 Git。

**待本人确认**　在实际 Electron 进入「会诊资料库」，依次体验侧栏切页、单选/多选/取消、窄屏「更多」、共享转诊病历、右上角修改密码和删除确认。删除确认可点「取消」。确认视觉与动效后才推广。

## UI-05 反馈复测（2026-12-12）

- **可读性与工牌**　收发共享两种页签、任职页签在默认主题下选中文字为 `#17654f`。滑块在整组文字后方移动。工牌已验证正反切换、键盘操作、双任职独立翻转、离岗不显示和动态切换系统减少动效。
- **底栏与设置**　验证医生、医院和 TA 入口分离，切换四种主题色、重载保留、窄屏收起侧栏、关于页与键盘打开设置。下载目录在独立 Electron 配置中用模拟目录选择器验证原 IPC 写入和重开读取，没有修改用户实际下载目录。
- **实测**　构建、离线 PRD 一致性、37 项独立测试、6 项浏览器测试和 4 项 Electron 测试通过。七种窗口的表头最大位移仍为 0 px。最后一次单独跑 Electron，在 1366 与 390 宽下点击到共享弹窗骨架挂载分别为 11.1 和 7.5 ms。测试使用虚构数据，不向院端提交病历。
- **保存**　`.local/ui-review/ui-v2-sample/feedback/` 中保留 24 张桌面和窄屏截图、`browser.log`、`electron.log` 以及构建和单测记录。构建产物总计 8,630,539 B，逐文件 gzip 合计 7,114,386 B，相对首次样板分别增加 10,712 B 和 4,006 B。详细统计见 `size.json`。

## UI-05 导航、日夜模式和本院公告复测（2026-12-12）

- **桌面交互**　构建、离线原型同步检查、37 项独立测试、7 项浏览器测试和 5 项 Electron 测试通过。覆盖切换日夜与减少动效、重载保留偏好、角色菜单、工作台图表换色、公告翻页和手动更新。在 390、900、901、1024、1150、1366 和 1920 像素宽的窗口勾选、取消及翻页，表头最大位移均为 0 px。
- **任职范围**　[院端实测](../../scripts/test-privacy-keys.mjs)使用本机双服务和临时医生。已核对未登录拒绝、同院医生互见入岗、跨院隔离、兼任、离岗、过期、无效页码、待审批不展示、公开字段及禁止缓存。原有任职审批和密钥流程未改动。
- **手动更新**　浏览器实际点击前没有 GitHub 请求，点击后发出一次匿名请求，返回 404，提示未找到可公开访问的正式版本。最新标签由测试接口模拟，未发布、下载或安装版本。
- **记录**　`.local/ui-review/ui-v2-sample/revision/` 保存截图、构建与回归日志及 `size.json`。本次 Vite 构建共 8,641,861 B，逐文件 gzip 合计 7,116,171 B，较上次反馈样板分别增加 11,322 B 和 1,785 B。

<a id="final"></a>
## UI-06、UI-07 与 UI-09 实测（2026-12-12）

- **医生工作区**　工作台与共享页复用分段切换。资料库、四类资料、收发文件共享和回收站统一使用底部批量栏。收发文件均可搜索文件名。传输面板显示进度及状态，鼠标悬停或键盘聚焦进度条可看详情。五类独立预览页面仅调整共同页头。
- **角色与账号**　医生工牌、审批结果和任职私钥保留各自状态。医院审批页移除重复的成员入口，窄屏的批准与驳回按钮可见。TA 成员、属性字典复用悬浮栏，1366 px 宽的成员表能完整显示管理按钮。登录、账号菜单、异常与管理表单适配日夜样式。390 px 实测可添加及移除成员属性，切换角色后可选所属医院，提交按钮在窗口内。
- **界面测试**　独立测试 37 项、浏览器 10 项、隔离 Electron 8 项、成员与改密 4 项均通过。角色用例追加窄屏成员表单检查后已单独复测。传输测试使用真实任务状态和模拟上传器，覆盖暂停、续传、重试、取消及进度提示。独立预览路由抽查了 iframe 页头，未逐类重测媒体播放。
- **响应与位移**　390、900、901、1024、1150、1366、1920 px 七种宽度下，浏览器和 Electron 资料库勾选、取消及翻页的表头最大位移均为 0 px。收发文件和回收站复测 1366 与 390 px。模拟接口延迟 1 秒，Electron 在 1366 和 390 px 窗口从点击共享至骨架挂载分别为 7.9 ms 和 7.2 ms。这两项只衡量界面响应。
- **本机双服务**　开启 Electron 检查，T05 至 T10 共 5 项通过。验证同院公告隔离、同条件复用原码、策略回看、撤销与作废、调岗拦截旧钥及离岗返岗。主治医师与主任医师从点击到显示原文分别为 2,360 ms、2,934 ms，两人下载的两份附件均与原件逐字节一致。旧 FAME 样本下载与四组新建文件共享回归通过，属性不匹配时未生成明文。
- **保存范围**　Vite 构建与离线 PRD 同步检查通过。构建共 223 个文件，合计 8,629,775 B，逐文件 gzip 合计 7,112,366 B，较上次 UI-05 样板分别减少 12,086 B 和 3,805 B。截图、日志和 `size.json` 存在 `.local/ui-review/ui-v2-final/`。测试使用本机演示账号及测试数据。UI-08 继续暂缓，未执行提交、合并或远程发布。

<a id="rerun"></a>
## 复测命令

### 可复用的测试入口

以下命令从仓库根目录的 PowerShell 执行，供实施阶段使用。先在已有脚本中补上新增断言，再记录结果。仅通过构建不能代替桌面回归。

**构建与独立检查**

```powershell
npm.cmd --prefix .\desktop-client run build
node --test .\desktop-client\tests\remembered-login.test.mjs .\desktop-client\tests\waiting-companion.test.mjs
node --test .\scripts\test-policy-builder.mjs .\scripts\test-policy-text-and-cipher.mjs .\scripts\test-share-client.mjs
```

**列表与身份界面**　启动本地 Vite，使用端口 3000。按本机配置设置 `MEDILINK_PLAYWRIGHT_PATH` 和 `MEDILINK_CHROME_PATH`。两组页面测试使用模拟数据。

```powershell
node --test --test-concurrency=1 .\scripts\test-collection-ui.mjs .\scripts\test-security-ui.mjs
```

**单独复测桌面交互**　以下命令使用临时桌面配置和模拟接口。只给测试进程固定像素比例，体验窗口沿用操作系统缩放。

```powershell
$env:MEDILINK_UI_ELECTRON = '1'
$env:MEDILINK_UI_SAMPLE_DIR = (New-Item -ItemType Directory -Force -Path .local/ui-review/ui-v2-final).FullName
node --test --test-name-pattern="资料库勾选|共享弹窗|导航与分段|系统设置|批量操作统一|资料传输能|登录和异常" .\scripts\test-collection-ui.mjs
Remove-Item Env:MEDILINK_UI_ELECTRON, Env:MEDILINK_UI_SAMPLE_DIR
```

**本机双服务与 Electron**　按[本地运行](../../LOCAL-RUN.md)和[方案一测试报告](../001-cpabe-referral/e_test-report.md)准备院端、云端、客户端、Java、演示账号和已有 FAME 分享。以下测试会登录演示账号，并可能创建测试成员、文件及共享。只在本地演示环境依次运行，记录跳过或缺少样本的项目。

```powershell
node --test .\scripts\test-member-ui.mjs
$env:MEDILINK_S1_ELECTRON_CHECK = '1'
node --test --test-concurrency=1 .\scripts\test-privacy-keys.mjs .\scripts\test-privacy-publish.mjs .\scripts\test-privacy-referral.mjs
node .\scripts\test-cipher-download.mjs
node .\scripts\smoke-share.mjs
```
