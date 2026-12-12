# 医联桌面端 · 界面重构 · 实施方案

[功能索引](../README.md)  /  [现状调研](a_research.md) → [需求规格](b_spec.md) → **实施方案** → [任务清单](d_tasks.md) → [测试报告](e_test-report.md) → [审查报告](f_review.md)

**实施方式**　在 `feat/ui-redesign` 按任务验证并保留结果。完成样板后先交给用户体验，再将已确认的交互推广至其他页面。整体验收只做合并准备，提交、合并与推送均需另行授权。

## 技术选择与改动范围

| 层次 | 决定 | 落地方向 |
| --- | --- | --- |
| 客户端 | 保留 Vue 3、JavaScript、Vue Router、Pinia、Vite 和 Electron | 沿用路由、状态和桌面桥接。沿用 Element Plus 2.9.7 及现有按需导入配置 |
| 样式 | 保留 Element Plus 和 CSS | [样式入口](../../desktop-client/src/assets/main.css)只管理导入。拆为 `tokens.css`、`element-theme.css`、`layout.css`，清除重复覆盖与未使用的 `.sidebar-note`、`.privacy-note`、`.security-intro`、`.workflow-list` 等旧规则 |
| 图标 | 引入 [Lucide Vue](https://lucide.dev/guide/vue/getting-started) 的 `@lucide/vue` | 业务图标按名导入，统一描边 1.75。保留 Element Plus 控件自带的日历、关闭、下拉箭头等内部图标，避免依赖其内部 DOM |
| 动效 | CSS 管微反馈和 Element Plus 自带的弹层过渡，Vue `Transition` 只做路由淡入淡出 | [Motion for Vue](https://motion.dev/docs/vue) 管弹簧、进出场和共享布局。应用根部设置 `<MotionConfig reduced-motion="user">`，与 CSS `prefers-reduced-motion` 配合，减少动态效果时直接切换。禁止同一元素叠加多套动画 |

### 样板视觉规格

- **离线字体与表面**　通过 Fontsource 随包提供 Inter 与 Noto Sans SC 的 WOFF2，中文按字符范围分片加载，保留开源许可，无 CDN。主色 `#247b63`，中性浅底、白色卡片、双层微阴影。常规文字 14 px，控件 36 px。按下缩至 0.985，时长 120 ms。
- **控件**　弱化表格边线，表头分层留白，悬停与选中行使用不同深浅的青绿。分段按钮用胶囊轨道，菜单、选择器与气泡统一内距、投影、焦点和悬停。弹窗、消息确认框用 6 px 背景磨砂和半透遮罩，180–220 ms 轻缩放淡入。仅覆盖原有动画，避免双重闪烁。
- **连续反馈**　选中栏从透明、下移 16 px、缩放 0.94 弹至原位。导航、分类及双轨分段选中底块按组使用各自的 `layoutId`。表格及其测量祖先不参与位移动画。
- **先开窗再加载**　共享转诊病历、查看策略、办理任职和申请任职变更均先显示紧凑占位，再读取必要数据。加载期禁止提交，失败可重试。重开隔离上一轮响应，关闭后不复活，真实提交与解密阶段继续遵守原有保护。

## 组件替换清单

样板阶段先在通用框架接入 `PageHeading`。推广阶段将分段切换、悬浮批量栏与业务状态提取成可复用的展示组件。

| 现在的实现 | 目标实现 | 调用点与职责 |
| --- | --- | --- |
| 普通页、工作台、访问控制和管理首页各写一份标题 | **新增 `PageHeading`**，路径 `page-heading/index.vue` | [AppMain](../../desktop-client/src/components/app-main/index.vue)、[工作台](../../desktop-client/src/views/dashboard/index.vue)、[访问控制](../../desktop-client/src/views/security/index.vue)、[管理首页](../../desktop-client/src/views/admin/home-page/index.vue)共用标题和右侧操作位。标题仍由 `workspacePageTitle` 提供，工作台保留日期及刷新。每页只出现一个主标题 |
| [文件类型函数](../../desktop-client/src/utils/common/index.js)返回 Font Awesome 类名，页面渲染 `i` 标签 | **新增 `FileTypeIcon`**，路径 `file-type-icon/index.vue` | [文件表格](../../desktop-client/src/components/file-table/index.vue)和[回收站](../../desktop-client/src/views/list-page/recycle/index.vue)传入 `fileType`。覆盖文件夹、压缩包、文档、图片、音视频、代码和未知类型。保留现有点击与预览规则 |
| 共享状态纯文本、审批和授权状态各自写 `el-tag` | **新增 `StatusBadge`**，路径 `status-badge/index.vue` | [已发病历](../../desktop-client/src/components/referral/SentReports.vue)、[任职记录](../../desktop-client/src/components/appointments/AppointmentHistory.vue)、[协作成员](../../desktop-client/src/views/admin/users/index.vue)共用 `el-tag` 外观。页面传入文案和语义色，组件不推断审批、密钥或授权状态。保留「已通过 · 待签发」等完整文案 |
| [导航](../../desktop-client/src/components/navbar/index.vue)和各页混用全局图标、字符串 `icon` 与局部导入 | **换为 Lucide 组件引用** | 统一如 `FolderOpen`、`Search`、`RefreshCw`、`Share2`、`Trash2`。图标按钮保留可访问名称。先迁完所有调用方，再撤掉入口中的业务图标全量注册；确认引用归零后移除 Font Awesome |
| [文件按钮组](../../desktop-client/src/components/file-button-group/index.vue)追加一行操作 | **底部悬浮选择栏** | 复用文件按钮和选择状态，脱离文档流，保留普通工具栏，不用隐藏或销毁上传器。按工作区宽度居中，窄屏收纳，取消、翻页时退出 |
| 共享、任职及工作台各自定义切换按钮 | [SegmentedTabs](../../desktop-client/src/components/segmented-tabs/index.vue) | 用独立的 `layoutId` 控制每组滑块，支持待办数量。保留原来的单选语义和键盘导航 |
| 勾选后顶部按钮变化 | [SelectionBar](../../desktop-client/src/components/collection-table/SelectionBar.vue) | 资料库与分类、文件收发、回收站、协作成员及属性字典共用悬浮外壳。各页传入自己的操作，通用表格处理清空勾选、翻页和焦点返回 |
| 各页面单独设置表头、操作栏、分页尺寸 | **保留 [CollectionTable](../../desktop-client/src/components/collection-table/index.vue)，集中调整样式** | 继续使用 `el-table`、`el-pagination`。保留全量排序后分页、服务端页码、[转诊游标](../../desktop-client/src/components/referral/useReportPages.js)、紧凑列表与末页恢复。行操作无需悬停也可用 |
| 分散的按钮、输入框、标签页和对话框样式 | **沿用原控件，统一主题和布局类** | `el-button`、`el-input`、`el-select`、`el-radio-group`、`el-dialog`、`ElMessageBox` 继续负责交互。给挂载到 `body` 的弹窗显式加公共类，统一标题、滚动区和页脚。保留焦点、Esc、遮罩、忙碌锁和关闭清理规则。无需为每个控件再套一层 Vue 组件 |

## 验证列表稳定性

把断言加入[列表回归](../../scripts/test-collection-ui.mjs)。1366×768、1920×1080、1024×768 和 390×844 分别验证，额外检查 900–1150 px 区间。列表入场仅改变透明度，避免 `CollectionTable.measure()` 在测量 `getBoundingClientRect().top` 时读到过渡位移。
