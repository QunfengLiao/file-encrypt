# 方案一 · 跨院转诊与会诊 · 任务清单

[功能索引](../README.md)  /  [现状调研](a_research.md) → [需求规格](b_spec.md) → [实施方案](c_plan.md) → **任务清单** → [测试报告](e_test-report.md) → [审查报告](f_review.md)

<a id="tasks"></a>
## 任务清单与完成进度

**截至 2026-12-12，T01–T10 共 10 项任务已完成本机验收。** T01–T09 已于 2026-12-11 在 `feat/cpabe_design` 按本机双服务口径验收，八个核心 HTTP 路径已接通。T10 已接通院端任职申请接口，并使用同一套本机双服务验证审批、密钥签发和调阅。远程部署另行安排。[接口清单](c_plan.md#contracts)

- [x] **T01　业务流程与可操作 PRD。** 本次复跑浏览器验收，16 组全部通过。可实际操作逐项勾选职称、发起人回看策略树、凭码调阅、同码复核、撤销和报告作废。原型内模拟 TA 与云端配对。[打开 PRD](../../docs/directed-referral-prd.html) · [原型验收](../../scripts/test-directed-referral-prd.cjs)
- [x] **T02　方案一真实加密与解密。** 本分支已用独立密码程序实测。勾选主治医师和主任医师时，两人从同一份密文分别恢复了与原件逐字节一致的文件。同院同科的副主任医师和住院医师均无法打开。每个候选组云端预检 2 次配对，部分解密 4 次，医生端 0 次。旧版三行密文也已通过兼容测试。[密码验收](../../scripts/test-scheme-one.mjs)
- [x] **T03　建表与旧库升级。** 已交付可信侧 3 张新表、云端 2 张新表。本次在临时 MySQL 8.0.37 实例复跑 4 组验收，覆盖空库安装、带数据升级、重复执行及异常结构，核对了旧表的测试数据、ID 和自增序号。[初始化脚本](../../scripts/initialize-local-schema.ps1) · [迁移验收](../../scripts/test-privacy-schema.ps1)
- [x] **T04　报告登记与作废。** 本分支已实测已登录医生通过 `POST /privacy/records` 登记及作废本人报告。四次并发登记返回同一 ID，冲突内容被拒绝，作废后可登记更正版。作废后拦截该版本全部共享码，见 T07 在线核验。[报告接口](../../server/hospital-server/src/main/java/com/medilink/server/modules/privacy/controller/ClinicalRecordController.java) · [HTTP 验收](../../scripts/test-privacy-records.mjs)
- [x] **T05　岗位变更与医生换钥。** 已用独立测试医生在真实桌面验收。管理员结束精神科兼任后，TA 停用 K3，医生同步到只含睡眠医学科任职的 K4。K4 无法打开原精神科密文，打开睡眠医学科报告后与原件逐字节一致。桌面单独保存受系统保护的 `.s1.sk`。[换钥设计](c_plan.md#keys) · [实测脚本](../../scripts/test-privacy-keys.mjs)
- [x] **T06　发布病历、生成共享码与撤销。** 已在真实 Electron、院端、独立云端和 MySQL 上发布两份合成附件，解开云端密文后逐字节一致。同一报告按相同条件重发沿用原码和原期限。上传后中断时可信侧拒绝放行，桌面端用原密文补确认。仅发起人能回看当时的策略树并撤销，撤销或到期后确认重发取得新码。[发布设计](c_plan.md#publish) · [发布验收](../../scripts/test-privacy-publish.mjs)
- [x] **T07　按码调阅、交付前核验与个人历史。** 两名合格医生使用同码和各自私钥还原附件，未勾选的职称在预检阶段结束。两轮之间停用旧钥会阻止交付。个人历史只接收已放行会话的成功回执，同一个人的重复回执只保留一行。[调阅接口](../../server/privacy-cloud/src/main/java/com/medilink/cloud/CloudReadController.java) · [实测脚本](../../scripts/test-privacy-referral.mjs)
- [x] **T08　接通 Electron 的三个医生页面。** 发起医生从「会诊资料库」选本机原件并勾选具体职称，在「发起的共享」复制链接、回看策略树或撤销。接诊者从「接收的共享」凭编号、链接或本人历史打开病历并下载原始附件。已用独立账号从三个页面操作并核对下载内容。[桌面流程](../../desktop-client/src/components/referral) · [页面实测](../../scripts/test-privacy-referral.mjs)
- [x] **T09　全流程联调与兼容验收。** 已用四个独立账号完成跨院发布、家属携码场景、两名合格医生同码复核和未选职称拒绝。调岗、撤销、到期和报告作废均在预检通过后阻止交付，失败尝试未新增成功历史。旧 FAME 分享的下载、解密及不匹配时的拒绝也已复验。[桌面端到端验收](../../scripts/test-privacy-referral.mjs) · [既有 PDF 验收](../../scripts/test-cipher-download.mjs)

- [x] **T10　入岗办理、医生申请、医院审批与结果反馈。** 医院办理入岗，医生提交转岗或离岗申请，医院可主动办理离岗。通过后自动调用 T05 的 TA 服务。[业务流程](b_spec.md#staffing) · [审批数据流](c_plan.md#appointment-approval)

## 验收记录

[本机双服务与调阅耗时](e_test-report.md#t09) · [任职审批](e_test-report.md#t10) · [数据库迁移](e_test-report.md#tests)
