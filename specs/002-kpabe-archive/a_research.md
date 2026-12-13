# 方案二 · 病历归档与授权调阅 · 现状调研

[功能索引](../README.md)  /  **现状调研** → [需求规格](b_spec.md) → [实施方案](c_plan.md) → [任务清单](d_tasks.md) → [测试报告](e_test-report.md) → [审查报告](f_review.md)

<a id="tracks"></a>
## 医联的两类病历共享

医生日常接诊时知道报告的医学属性，却往往无法预知患者下一次去哪里就诊。医联将「病例资料库」默认打开在「归档病历」，保留「普通文件」供原有文件操作使用。用户按业务目的选择入口。

| 业务 | 加密与授权时机 | 调阅方式 |
| --- | --- | --- |
| 上传病历 | 医生按医学属性完成本地加密，患者之后选择接诊人、病历版本、医学条件和期限 | 患者本人或接诊医生在有效期内按授权标识 CID 调阅 |
| 共享转诊病历 | 医生已明确目标医院、科室和职称，按方案一 CP-ABE 发布 | 接诊医生凭码调阅，由任职私钥参与预检与恢复 |
| 普通文件 | 沿用原有文件管理和 FAME 分享 | 接收方通过文件共享入口下载 |

## 2026-12-13 的设计修订

早期设计由一把范围密钥检索整个目录，未来新增的同类病历自动纳入。现行研究原型采用患者事后签名授权。医联以此为准，每份授权限定一名调阅人、一个版本、一项策略和一个截止时刻。申请发生在签名前，患者可以拒绝，医生申请时无法浏览患者的档案。

原型用测试数据模拟可信登记和通信。医联通过已有账号、院端任职、患者签名密钥、双服务与独立数据库实现登记和调阅。形式化分析以及独立原型的配对计数不直接用于认定医联的实测结果。当前证据见[测试报告](e_test-report.md)。

- [方案一的转诊规则](../001-cpabe-referral/b_spec.md)及[角色工作台](../004-role-dashboard/b_spec.md)
- [院端归档服务](../../server/server/src/main/java/com/medilink/server/modules/privacy/service/ArchiveService.java)与[医疗云](../../server/privacy-cloud/src/main/java/com/medilink/cloud/ArchiveCloudController.java)
- [桌面业务页面](../../desktop-client/src/views/archive/index.vue)和[密码协议](../../crypto-cli/scheme-one/src/main/java/com/medilink/s2/ArchiveCrypto.java)
