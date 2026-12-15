# 方案二 · 病历归档与授权调阅 · 实施方案

[功能索引](../README.md)  /  [现状调研](a_research.md) → [需求规格](b_spec.md) → **实施方案** → [任务清单](d_tasks.md) → [测试报告](e_test-report.md) → [审查报告](f_review.md)

## 服务与存储

| 所在位置 | 职责 |
| --- | --- |
| [Vue 客户端](../../desktop-client/src/views/archive/index.vue) | 展示患者档案、医生本人的归档、申请和授权。经 [API](../../desktop-client/src/api/privacy/archive.js) 获取业务数据，触发受信任的 Electron 操作。 |
| [Electron 主进程](../../desktop-client/electron/controller/ArchiveController.js) | 原生文件选择和另存、系统密钥保护、预览。通过[调阅流程](../../desktop-client/electron/controller/archiveFlow.js)连接院端与本地 Java 子进程，渲染层不接收签名私钥、最终解密私钥和正文密钥。 |
| [院端](../../server/server/src/main/java/com/medilink/server/modules/privacy/service/ArchiveService.java) | JWT 登录、任职与字典校验、病历版本登记、医院签名、患者授权核验、密钥签发及逐轮状态复核。沿用可信库，新增 `ml_archive_record`、`ml_archive_identity`、`ml_archive_consent`。 |
| [云端](../../server/privacy-cloud/src/main/java/com/medilink/cloud/ArchiveCloudController.java) | 只接收院端认证的服务请求。云库的 `ml_cloud_archive` 保存随机版本标识、密文头和加密正文。签名登记材料在匹配时由院端传入，挑战和重构结果按会话暂存。 |

两端均使用 `POST /privacy/archive`，院端接收客户端身份，云端接收内部服务身份。主密钥和医院签名密钥保存在可信侧独立的 `scheme-two` 目录。每个 CID 的签发结果单独保存，便于授权期内同步。患者首次签署时将验签公钥绑定到本人账号，签名私钥由 Electron safeStorage 加密保存在本机。换机后无法用一把新密钥直接覆盖已绑定身份。

## 归档和签署

1. 医生调用 `PREPARE`。院端校验在岗医院、患者和 TA 字典，为医院、报告号和版本分配随机标识。客户端只取得该版本需要的属性参数。
2. 桌面把文件名与原件合并后在本机加密。调用 `STORE` 时院端检查属性位置与版本，签署简短密文头。医疗云验证签名、摘要和密文长度，按版本保存密文。云端确认成功后，院端登记验签参数与可信归档时间 `archived_ms`。
3. 接诊医生用 `REQUEST` 提出医学条件和期限。患者可以 `REJECT` 拒绝，也可在审核时选择授权范围。患者主动授权时自行指定接诊医生、条件、范围和期限。两条路径均通过 `FORM` 取得待签内容。
4. [授权窗口](../../desktop-client/src/views/archive/ArchiveDialog.vue)按同类任选、不同类别同时满足的规则预览符合条件的报告。签署内容绑定患者、调阅人、医学条件、到期时刻和随机数，审批申请时还包括原申请编号。两种范围的差异如下。

| 授权范围 | 签署与签发 | 调阅首轮 |
| --- | --- | --- |
| 单份报告 | 签署指定版本 `rid` 与完整头摘要，校验该报告的医院签名。TA 使用该版本的登记材料和密文头。患者自阅也走此路径 | `MATCH` 仅匹配指定版本 |
| 按条件筛选多份报告 | 签署归档截止时间 `cutoff`。TA 按患者及医学条件签发，不读取单份密文头。预览清单不写入授权 | `SCREEN` 按当前有效版本重新筛选 |

院端在 `AUTHORIZE` 时复核患者身份、签名、调阅人、条件、期限和申请状态。[密码工具](../../crypto-cli/scheme-one/src/main/java/com/medilink/s2/ArchiveCrypto.java)按 CID 签发并保存登记材料。患者和医生通过 `LIST` 查询各自可见的记录。撤销操作 `REVOKE` 只影响对应授权。

## 范围筛选

1. 医生点击「筛选报告」。院端核对登录账号、有效任职、授权归属与期限。[候选查询](../../server/server/src/main/java/com/medilink/server/modules/privacy/service/ArchiveCatalog.java)按患者、医院和来源报告号分组，只接受已完成归档的最高版本，同时要求 `archived_ms <= cutoff_ms`。更正判断覆盖截止时间后的版本，避免旧版重新出现。
2. 院端将候选版本标识、归档时间、核验参数及签名登记材料交给医疗云。云端对每份密文单独查询[定位表](../../crypto-cli/scheme-one/src/main/java/com/medilink/s2/Locator.java)，独立求解[重构系数](../../crypto-cli/scheme-one/src/main/java/com/medilink/s2/Policy.java)。不同报告的属性不能拼在一起满足策略。每份命中报告获得独立挑战。
3. 院端再查有效版本，核对命中项的 CID、会话、头摘要与归档时间，补上来源医院、报告号和版本。没有命中时返回空清单。有命中时将对应授权的私钥同步到桌面主进程。
4. 主进程为每一项分配临时票据，绑定当前登录会话。医生选择一份报告后消费对应票据，其余项目仍可操作。重新筛选会替换上次的票据。票据超时、已使用或云端重启后需重新筛选。

## 逐份核验和交付

- 首轮使用单份的 `MATCH` 或范围的 `SCREEN`。云端核验 TA 签名和版本材料，匹配成功后返回一次性验证参数。范围授权只能从筛选结果中选取报告。
- `TRANSFORM` 消费验证参数，核验客户端的私钥知识证明，聚合分量，执行三个配对项和一次最终幂，返回简短密文头、部分解密结果和放行挑战。
- `RELEASE` 前客户端先核验医院签名和恢复结果，再签署本轮应答。云端消费挑战并验签，院端复核授权状态后转交正文密文。客户端校验长度、摘要和 AES-GCM 认证标签后才提供预览或另存。每轮挑战最多有效 60 秒，不超过授权到期时刻。

院端在转换与交付的云端调用前后复查授权。范围授权还会复查所选报告是否仍在当前候选集中。部分解密后发生撤销，或原版本已被更正，都会阻止后续在线交付。

## 数据升级与兼容

[结构升级脚本](../../scripts/initialize-local-schema.ps1)识别原单份授权表结构，给 `ml_archive_record` 加入可空的 `archived_ms`，给 `ml_archive_consent` 加入可空的 `cutoff_ms`。有效授权必须在 `rid` 与 `cutoff_ms` 之间二选一。保留旧授权、密文及原有版本标识，缺少可信归档时间的报告只能单份授权。云端继续使用原密文表。升级前备份两库、密文及相关密钥，并同时更新院端、云端、密码程序和桌面端。

[密码程序](../../crypto-cli/scheme-one/src/main/java/com/medilink/s2/Reading.java)使用 Java 11、MIRACL BLS12-381 和 Ed25519。复用逐行 JSON 通道及现有 JAR 构建入口，方案二使用 `s2.` 命令和 `KPABE_S2-BLS12381-CID-v2` 协议标识。工程版采用规范化 JSON、毫秒时间戳和独立编码，未承诺直接读取 Python 研究原型的密文。应用回退时保留两库新增表、密文和密钥，旧版本的库表白名单需同步评估。
