# 医联分角色工作台 · 现状调研

[功能索引](../README.md)  /  **现状调研** → [需求规格](b_spec.md) → [实施方案](c_plan.md) → [任务清单](d_tasks.md) → [测试报告](e_test-report.md) → [审查报告](f_review.md)

## 为什么要重新分配图表

原来的「会诊工作台」把本人的资料放在跨院排名和平台趋势旁边。医生能看到其他医院的成员人数，却无法从首页确认自己调阅过几份病历。医院管理员登录后直接进入审批队列，TA 默认进入协作成员，两个角色都缺少符合职责的统计入口。

在本次修改前，[工作台服务](../../server/hospital-server/src/main/java/com/medilink/server/modules/workspace/service/WorkspaceOverviewService.java)按运行环境决定是否汇总全平台数据。本机启用 `local` 时，登录医生也可以取得全平台汇总。只调整菜单可见性无法限制接口返回范围。

## 可以复用什么

| 现有能力 | 可复用的依据 | 本次用途 |
| --- | --- | --- |
| 医生资料与共享 | 资料归属、文件共享发起人和转诊授权发起人都有账号标识 | 按本人统计资料、发起共享与状态 |
| 成功调阅历史 | [转诊流程](../001-cpabe-referral/b_spec.md)在成功打开后才留历史，同一人重复打开同版同码只留一条 | 由云端返回本人调阅总数，避免把列表首屏行数当成总数 |
| 医院名册与任职 | [成员查询](../../server/hospital-server/src/main/resources/mappers/privacy/MlAppointmentRequestMapper.xml)覆盖本院现有及曾获批成员，当前有效任职包含成组的医院与科室 | 区分名册人数与在岗人数，避免把兼任医生的外院科室算到本院 |
| 管理员审批 | 申请记录有医院、类型、提交时间、决定时间和结果 | 本院申请与办理趋势、审批构成、已生效变更 |
| 桌面工作台 | [图表](../../desktop-client/src/components/dashboard-chart/index.vue)、[排名条](../../desktop-client/src/views/dashboard/MetricRanking.vue)和[分段切换](../../desktop-client/src/components/segmented-tabs/index.vue)已支持主题与尺寸调整 | 共用一个页面，为每种身份选择对应指标 |

本轮沿用已有业务记录，统计不改变任职、分享或调阅权限。角色范围和验收条件见[需求规格](b_spec.md)。
