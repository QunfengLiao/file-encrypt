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
2. 桌面把文件名与原件合并后在本机加密。调用 `STORE` 时院端检查属性位置与版本，签署简短密文头。医疗云验证签名、摘要和密文长度，按版本保存密文。院端登记验签公钥和简短头摘要。
3. 接诊医生可用 `REQUEST` 提出条件，患者可用 `REJECT` 拒绝。患者主动授权直接从 `FORM` 开始。签署前校验医院签名、版本和摘要。签名内容包括患者、调阅人、病历版本、完整头摘要、策略、期限和随机数，审批时还包括申请编号。
4. 院端在 `AUTHORIZE` 时复查患者归属、双方签名、申请状态及策略，按 CID 发钥并保存独立登记材料。撤销使用 `REVOKE`，其他授权不受影响。患者和医生通过 `LIST` 查本人可见记录。

## 调阅

- `MATCH` 核验账号、会话、CID、版本和期限。云端核验 TA 签名，查询[三位置异或定位表](../../crypto-cli/scheme-one/src/main/java/com/medilink/s2/Locator.java)，求解[重构系数](../../crypto-cli/scheme-one/src/main/java/com/medilink/s2/Policy.java)，通过后生成一次性验证参数。院端将对应私钥同步至桌面主进程。
- `TRANSFORM` 消费验证参数，核验客户端的私钥知识证明，聚合分量，执行三个配对项和一次最终幂，返回简短密文头、部分解密结果和放行挑战。
- `RELEASE` 前客户端先核验医院签名和恢复结果，再签署本轮应答。云端消费挑战并验签，院端复核授权状态后转交正文密文。客户端校验长度、摘要和 AES-GCM 认证标签后才提供预览或另存。每轮挑战最多有效 60 秒，不超过授权截止时刻。

[密码程序](../../crypto-cli/scheme-one/src/main/java/com/medilink/s2/Reading.java)使用 Java 11、MIRACL BLS12-381 和 Ed25519。复用逐行 JSON 通道及现有 JAR 构建入口，方案二使用 `s2.` 命令和 `KPABE_S2-BLS12381-CID-v2` 协议标识。工程版采用规范化 JSON、毫秒时间戳和独立编码，未承诺直接读取 Python 研究原型的密文。应用回退时保留两库新增表、密文和密钥，旧版本的库表白名单需同步评估。
