# 医联桌面端 · 界面重构 · 现状调研

[功能索引](../README.md)  /  **现状调研** → [需求规格](b_spec.md) → [实施方案](c_plan.md) → [任务清单](d_tasks.md) → [测试报告](e_test-report.md) → [审查报告](f_review.md)

**重构启动时的基线**　`main` 与 `release/cpabe-s1` 均指向 `2a0a69c`。现行交互见[客户端设计](../../desktop-client/DESIGN.md)。UI-05 样板及反馈调整后，按用户确认继续 UI-06、UI-07 和 UI-09。UI-08 暂缓。

## 依赖与入口

按基线的[依赖锁文件](../../desktop-client/package-lock.json)和[应用入口](../../desktop-client/src/main.js)盘点，`src` 中共有 80 个 Vue 文件，49 个使用 `el-*` 标签，19 个含 `el-dialog`。这些是源码文件数，包含未接入路由的文件。

## 资料库的两个问题

- 选中第一项后，批量操作占用了第二行。旧工具栏从 72 px 增高到 129 px，表头和首行随之下移 57 px。
- 发布表单等待接口返回后才开窗，用户难以判断点击是否生效。关闭、重开时还要处理上一轮响应。

对应的交互要求和验收标准见[资料库样板](b_spec.md#sample)。

## 交互参考

交互参考 Moect 的[批量工具栏](https://github.com/mofan6/Moect/blob/main/frontend/components/ui/session-list.tsx)和[对话框](https://github.com/mofan6/Moect/blob/main/frontend/components/ui/dialog.tsx)。独立实现，保留品牌、访问树、工牌正面、互动空状态、等待插画、普通上传 10 秒等待和确认语义。
