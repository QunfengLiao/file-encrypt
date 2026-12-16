# 方案一 · 跨院转诊与会诊 · 现状调研

[功能索引](../README.md)  /  **现状调研** → [需求规格](b_spec.md) → [实施方案](c_plan.md) → [任务清单](d_tasks.md) → [测试报告](e_test-report.md) → [审查报告](f_review.md)

本页记录方案一接入前的 FAME 文件共享流程。下表的“现版”指当时的文件共享功能，转诊接入后的行为见[需求规格](b_spec.md)和[本机验收记录](e_test-report.md)。

## 既有能力与转诊需求的差距

| 现有基础 | 接入方案一时的改动 |
| --- | --- |
| 「会诊资料库」已有选文件、编辑策略和安全共享。现版共享会先下载资料库里的原件，在桌面加密后以原文件名上传，部分策略操作还会向服务端发送表达式。 | 首版从本机或受信的院内资料库取原件。一次勾选的附件在本机组成一份病历包，原文件名放在包内。Electron 在本机编译策略并加密，密文用中性对象名上传。历史云盘中已有的原件需另行认定存储边界。 [现版共享调用](../../desktop-client/src/components/buttons/share-button/index.vue) |
| 现版服务端保存明文策略和策略树。创建分享时逐个匹配用户，打开「接收的共享」时还会扫描已有分享，补写受邀记录。 | 新增独立的转诊记录和按号查询接口。发起时无需列出医生，接收列表从当前医生自己的成功调阅记录读取。旧分享仍由 FAME 接口和原有密钥读取。 [现版共享服务](../../server/hospital-server/src/main/java/com/medilink/server/modules/share/service/impl/ShareServiceImpl.java) |
| Electron 已能通过逐行 JSON 调 Java 工具。现版工具运行 FAME，业务原型在浏览器中模拟方案一的配对。论文工作区已有基于 MIRACL Core、BLS12-381 和 AES-GCM 的功能核验代码。 | 复用桌面桥接方式和已核验的算法，为方案一单独标记协议及参数版本。首版建议把 JDK 11 密码程序独立打包，Spring Boot 可沿用 Java 8。论文基线见论文工作区的 `06_实验与图表/方案一_AESGCM直接密钥恢复核验/README.md`。 [桌面密码调用](../../desktop-client/electron/controller/CPABEController.js) |

## 哪些操作需要立即返回结果

原系统将删除与恢复事件、物理文件清理、搜索历史和错误日志交给 RocketMQ。报告登记和作废使用可信库本地事务。发布者需要立即知道能否交付共享码，因此 T06 通过同步 HTTP 核对云端包后确认发布。撤销先在院端生效，云端通知超时会返回可重试的结果。[原消息通道](../../server/hospital-server/src/main/java/com/medilink/server/common/stream/channel/PanChannels.java)

## 兼容范围

旧分享保留原来的邀请、读取和私钥文件。新转诊按共享码定位，调阅者用本人有效任职对应的私钥。两条流程沿用同一桌面客户端，具体分流规则见[兼容方案](c_plan.md#baseline)。
