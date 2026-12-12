# 方案一 · 跨院转诊与会诊 · 实施方案

[功能索引](../README.md)  /  [现状调研](a_research.md) → [需求规格](b_spec.md) → **实施方案** → [任务清单](d_tasks.md) → [测试报告](e_test-report.md) → [审查报告](f_review.md)

第一版要跑通一次真实的跨院调阅。县人民医院张医生为王先生选择“市一院 · 精神科”，勾选主治医师和主任医师，把病历加密一次。王先生就诊时出示共享码。赵医生是主治医师，输入编号并点一次「调阅病历」即可在本机打开原件。刘主任用同一个编号和自己的私钥复核。[业务流程](b_spec.md) · [可操作原型](../../docs/directed-referral-prd.html)

## 各端职责

| 位置 | 职责 |
| --- | --- |
| 医院管理员 | 核实本院医生的医院、科室和职称。办理本院入岗与离岗，批准或驳回医生申请并反馈结果。 |
| 院端可信授权机构（TA） | 根据医院已核实的全部有效任职签发、换发或撤销医生个人属性私钥。主密钥、任职和签发均留在可信侧。医生调阅时同步当前版本。 |
| 两院医生的桌面客户端 | 同一个客户端既能发起也能接诊。发起端在本机取得原件、设置访问条件、加密并签署版本记录。接诊端使用自己的私钥生成令牌、核验云端结果并打开病历。私钥、每次请求的盲化因子和恢复出的 AES 密钥均由本机保管。 |
| 医疗云（CSP） | 一台云服务器即可承担第一版的转诊 API、密文存储和外包计算。它管理共享码、版本、状态及调阅记录，通过独立计算进程执行配对。云端使用经过认证的账号标识。现版兼管发钥和明文属性的服务、数据库及密钥目录应与这台云服务器隔离。 |
| 患者 | 从张医生处取得编号，在诊室向本次接诊医生出示。编号只用来找到病历。转诊过程中，患者无需安装密码客户端，也无须持有医生私钥。 |

## 接口、数据和信任关系

- **接口。** Spring Boot 按 `/privacy` 下的八个核心路径接入。登录后的客户端提交共享码，后续云端操作绑定当前会话、共享记录和版本，并检查记录状态。医生客户端核验预检结果。[接口清单](#contracts)
- **策略。** 发起人至少勾选一个具体职称。医院、科室和职称须由同一项任职满足。多选职称取并集。可信侧按勾选的集合去重共享码，发起人可在「查看策略」回看当时的选择。旧原型已发共享按其发布时保存的范围读取。
- **记录。** 可信侧保存发起人、共享条件和有效状态。云端按共享码保存密文对象、密文头和签名清单。医生在本地核验并打开成功后提交回执，个人历史用“主体标识、共享码、版本”去重，从历史再次调阅时重新核验。
- **版本可信。** 首版建议由发起医院签署版本清单，并在受信的院端登记当前有效版本和撤销状态。签名凭据与 ABE 私钥分开管理。云端可转交清单，接诊端以预先信任的院端公钥验签，并向院端登记服务核对当前版本。共享码绑定在清单中。患者误带另一份有效编号时，还需在院端核对本次就诊的患者标识，接入挂号系统前可在诊室人工核对。
- **并发和撤销。** 每次调阅独立保存候选组合、盲化因子和临时输出。核验失败即终止，成功记录只在病历打开后写入。发起人撤销后停止后续查询、外包计算与下载，返回解密材料前再核对状态。已经交付的解密材料和已保存的明文无法远程收回。医生调岗后需重新核验属性并签发私钥，旧私钥对历史密文的效力另按密钥版本和撤销策略处理。
- **存量兼容。** 通过记录类型、协议及密钥版本分流新转诊和旧分享。客户端只为已识别的版本调用对应引擎，核验失败即终止。旧 FAME 密钥与密文保留在原有环境。新增表、Mapper 和迁移脚本同步更新两份结构 SQL，分别验证空库、已有数据和重复执行。 [数据库初始化入口](../../scripts/initialize-local-schema.ps1)

### 指定职称如何进入密文

TA 按一项经核实的任职签发医院、科室和一个实际职称。同一医生有多项任职时，分别取对应私钥。发起端为本次勾选的每个职称生成一行，职称行共享第三个 AND 条件的秘密份额，并各自绑定所选的具体属性值。医院行、科室行和任一匹配职称行即可恢复原件。一份报告只有一份加密正文。

密码程序的 `client/encrypt` 条件参数是 `[医院, 科室, 职称1, ...]`。单选沿用三元素格式，多选按值去重后随机排列职称行。密文头前两行固定为医院和科室，从索引 2 起的各行都只公开名称「职称」。多选时 `cloud/precheck` 和 `cloud/transform` 均传 `[header, token, titleRow]`。客户端对每项任职逐行预检，通过后沿用同一行，换新的盲化因子请求部分解密。旧三行密文仍可用原来的两个参数调阅。[密码流程验收](../../scripts/test-scheme-one.mjs)

## 业务入口与接口对照（2026-12-11）

本机包含三处业务入口。发起人在「会诊资料库」选择本机原件，在「发起的共享」查看编号、策略和状态。接诊医生在「接收的共享」输入编号或链接，用本人任职私钥打开报告和下载附件。两处共享页面均可切换到原有的「文件共享」。

| 入口 | 输入与结果 |
| --- | --- |
| JDK 11 密码程序 | `ta` 进程初始化和签发任职私钥。`client` 进程加密文件、生成两轮令牌、核验并打开正文。`cloud` 进程接收公开头、当轮令牌和选用的行号。各步通过逐行 JSON 交换 `id / method / params`。协议为 `CPABE_S1-BLS12381-v1`，每次初始化有独立的参数 ID。[密码程序](../../crypto-cli/scheme-one/src/main/java/com/medilink/s1/SchemeOneCli.java) |
| 可信端 `POST /privacy/records` | 已登录医生以 `op=IMPORT` 提交 `patientNo`、`sourceRecordNo`、`versionNo`、`contentHash`，可附 `sourceObjectRef`。单院任职自动选院，多院任职使用本人「医院」属性的加密 ID 作为 `hospitalId`。返回项目原有格式的加密记录 ID。本人以 `op=INVALIDATE` 和 `recordId` 作废来源报告的指定版本。[报告接口](../../server/server/src/main/java/com/medilink/server/modules/privacy/controller/ClinicalRecordController.java) |
| 可信端 `POST /privacy/keys` | 院端管理员用 `VIEW` 取本院任职，用 `CHANGE` 保存完整组合和编辑时的版本、状态。医生用 `SYNC` 领取本人的有效私钥。登录和「访问控制」都通过同一桌面入口保存当前版本。[换钥接口](../../server/server/src/main/java/com/medilink/server/modules/privacy/controller/KeyVersionController.java) · [桌面同步](../../desktop-client/src/api/privacy/keys.js) |
| 可信端 `POST /privacy/grants` | 发起人预留编号、签名、确认发布、查看本人的策略树或撤销。相同请求号可用于断线重试。并发的独立请求按报告版本与规范化条件去重。[院端接口](../../server/server/src/main/java/com/medilink/server/modules/privacy/controller/GrantController.java) |
| 云端 `POST /privacy/packages` | 云端核验单次发布的上传凭据、院端签名、密文长度及摘要，按共享码保存一份不可覆盖的包。院端可以查询就绪回执并通知撤销。[云端接口](../../server/privacy-cloud/src/main/java/com/medilink/cloud/CloudPackageController.java) · [桌面发布适配器](../../desktop-client/src/api/privacy/grants.js) |
| 云端 `POST /privacy/resolve`、`/privacy/precheck`、`/privacy/transform` | 用院端签发的短时凭据取得签名清单。医生本地逐候选核验，云端在交付前复核共享、报告版本和当前钥匙。[调阅接口](../../server/privacy-cloud/src/main/java/com/medilink/cloud/CloudReadController.java) |
| 云端 `POST /privacy/opens` | 打开成功后回执，云端按医生、共享码和版本合并历史。查看本人历史、重开和下载附件通过「接收的共享」操作。[接诊页面](../../desktop-client/src/components/referral/ReceivedReports.vue) |

## 数据库与数据流详细设计

A 医生加密一份报告，把共享码交给患者。A′ 医生输入共享码后，用自己的属性私钥调阅。这个过程需要持久保存五类数据：**医生使用哪版钥匙、共享哪版报告、谁按什么条件发布、密文放在哪里、谁已经成功打开过**。每类数据对应一张核心表。需要追溯管理操作的医院可以再启用一张审计表。

本文给出 Java 8、Spring Boot 2.2.5、MyBatis-Plus、MySQL 8 和 Electron 的详细设计。现有 FAME 业务沿用原有 11 张表。方案一使用 `CPABE_S1`，方案二预留 `KPABE_S2`。第 5 节标明接口实现进度，实测结果见[测试报告](e_test-report.md#tests)。

[表和部署](#model) · [密钥与报告](#keys) · [任职审批](#appointment-approval) · [共享和撤销](#publish) · [调阅与完整病例](#read) · [8 个接口](#contracts) · [方案二扩展](#kp) · [迁移与兼容](#baseline) · [建表 SQL](#ddl-trust) · [验证结果](e_test-report.md#tests)

<a id="model"></a>
## 1. 两个库、五张共享核心表和一张任职业务表

| 位置 | 表 | 每行表示什么 | 谁写、谁读 |
| --- | --- | --- | --- |
| `medilink_local` 可信侧 | `ml_key_version` | 一人、一套方案、一个授权范围内的一版私钥登记 | TA 登记、停用和签发；医生只同步本人的有效版本 |
| 同上 | `ml_clinical_record` | 一份来源报告在该方案下的一版内容 | 来源医院登记或作废；可信服务检查可用状态 |
| 同上 | `ml_privacy_grant` | 一位发起人对一个报告版本按一套条件建立的一次共享 | A 医生管理自己的共享；可信服务按码核验 |
| `medilink_local` 可信侧 | `ml_appointment_request` | 一名医生在一家医院的一次任职申请或经办记录 | 医生提交本人申请，医院处理本院事项，按审批关联版本查询签发结果 |
| `medilink_cloud` 医疗云 | `ml_cloud_package` | 一个中性共享码对应的一份已上传密文包 | CSP 写包、按码定位，执行外包计算 |
| 同上 | `ml_cloud_open_history` | 一位医生成功打开某共享版本的汇总记录 | 本地解密成功后回执，CSP 更新；当前医生查询自己的历史 |
| `medilink_local` 可选 | `ml_privacy_audit_log` | 一次发布、撤销、报告作废、换岗撤钥或在线放行事件 | 可信服务追加；本院获准人员审计。五张核心表可独立工作 |

TA 固定运行在用户自己的电脑上。演示时在同一台电脑分别登录医院管理员、A 医生和 A′ 医生。可信侧服务负责 `medilink_local`；云服务只访问 `medilink_cloud`。两库可以位于同一 MySQL 实例，使用不同账号授权。将云库迁到云服务器时，只调整云服务的数据源和对象存储配置。两个服务通过认证接口协作，各自提交本库事务。云服务账号也不应能读取可信库备份或旧系统中的明文属性。

**表之间怎样关联。** 可信库中的 `ml_privacy_grant.record_id` 对应 `ml_clinical_record.id`。两库之间以全平台唯一的随机 `share_code` 联系，传输时同时核对方案、版本号和清单摘要。调阅人用随机 `subject_ref` 标识。云端没有全院医生名单，也不保存患者号、病种、具体科室、原文件名、明文条件或策略指纹。密文大小、时间、公开的访问结构及请求次数仍然可见。

**Java 映射。** 上述各表均使用单列 `BIGINT id`。附录选择自增，对应 Java `Long` 和 `@TableId(type = IdType.AUTO)`；若项目统一由服务分配雪花 ID，则显式写入同一列。复合唯一索引用来表达业务规则。摘要用小写十六进制 `CHAR(64)`，随机标识和共享码用 `VARCHAR(64)`，时间用 UTC 的 `DATETIME`。JSON 作为明确类型的 DTO 序列化，MyBatis 可用类型处理器或自定义 Mapper；密文头为 `byte[]`。关联由服务在写入时校验。

<a id="keys"></a>
## 2. 登录、调岗与报告登记

**现版的任职入口。** 「添加成员」创建账号。院端管理员在「本院成员 → 办理任职」逐项确认医院、科室和具体职称，一项兼任对应一个完整组合。`key_meta_json` 保存这些组合，S1 医生密钥的 `scope_ref` 为 `DOCTOR`。院端读取经办人的 `ml_user.role` 和登记的「医院」属性。`hospital_admin` 必须绑定一家医院，办理范围由该医院决定。`admin` 用于平台账号和字典管理。其他医院核实的任职随新版本保留。TA 在本地事务中锁定医生的 `ml_user` 行，核对编辑时的版本号和状态，停用旧钥并按现任岗位登记下一版。重复保存同一变更沿用已登记的版本，过期编辑与当前任职冲突时提示刷新。医生最后一项任职结束时，只停用现有版本。

**签发与同步。** TA 使用持久化参数为每项任职分别签发私钥。同一版本的私钥包原子写入可信端 `scheme-one/keys/<subject_ref>/<key_no>.s1.sk`。服务核对方案、参数、主体、版本及任职后填入 `issued_at`。签发失败时，新版本等待补签，旧版已经停用。管理员重试或医生本人同步都可补签同一版本。首版分配随机 `subject_ref`，换钥沿用该标识。有效期由 `medilink.s1.validity-days` 配置，默认 365 天。到期后由管理员重新核对任职并换发。

桌面端在登录、手动同步及按码调阅时向 TA 领取本人当前有效版本，用 Electron 系统安全存储加密后保存为 `.medilink/scheme-one/<subject_ref>/<key_no>.s1.sk`。FAME 使用原有的 `.sk`。每次交付前，云端向院端复核这次调阅所用的密钥版本。已保存在医生设备上的副本无法远程擦除。

**与现有登录共存。** 现有登录方法仍为 FAME 生成私钥，Electron 仍把它下载到 `.medilink/<username>.sk`。方案一另调 TA 同步接口，使用独立参数和文件路径。退出或切换账号时清理当前会话的盲化因子和临时明文。旧 FAME 密文用旧引擎和已配套的密钥读取；不识别的协议或参数版本直接报错。[现有登录服务](../../server/server/src/main/java/com/medilink/server/modules/user/service/impl/UserServiceImpl.java) · [桌面端取钥](../../desktop-client/src/views/login/index.vue) · [原私钥路径](../../desktop-client/electron/controller/CPABEController.js)

**导入报告。** 医生可直接选本机文件，`source_object_ref` 允许为空。若医院已有可信资料库，可保存其对象引用。上传前只在院端计算 SHA-256；多附件按固定顺序对文件名、长度和各附件摘要编码，再计算包摘要。`content_hash` 用来检查本院文件内容重复，不作全局唯一键。同一字节可以属于不同报告。没有保存可信原件时，重新发布可再次选取本地文件，核对内容摘要后加密。

`patient_no` 采用平台内唯一分配给该患者的号码；同一患者的多份报告使用同一号码，报告表不能对 `patient_no` 加唯一约束。患者或家属出示码均可，无需接挂号系统。可信侧以“来源医院、院内报告号、版本号、方案”唯一登记。重传同一版本且患者与内容一致时复用原行；号码或内容冲突时拒绝覆盖。纠错时将原版 `available` 置 0，另建新版本。若同一来源版本在两种方案均已登记，报告作废按来源医院、报告号和版本号同时作用于两行；之后也不能把已作废的版本重新登记为可用。导入和作废在可信库内按上述来源键统一串行化，可使用 InnoDB 可重复读事务对该前缀索引执行 `SELECT … FOR UPDATE`，包含尚未插入的方案位置；死锁时重试整笔事务。

<a id="appointment-approval"></a>
### 医院审批与 TA 签发

**院端保存申请，TA 保存有效任职。** 院端在 `medilink_local.ml_appointment_request` 登记任职业务。一行对应一名医生在一家医院的一次入岗、转岗或离岗。沿用现有五张核心表处理发布和调阅。附录保留共享核心表的建表 SQL，任职表随[本地结构脚本](../../fileEncryptSystem.sql)增量安装。

| 申请记录 | 字段及用途 |
| --- | --- |
| 对象与来源 | 单列 `BIGINT id` 标识申请。`doctor_user_id`、`hospital`（医院字典名称）、`initiator_user_id` 和 `kind` 确定涉及的医生、医院、发起人和操作。`request_ref` 在同一发起人下唯一，重复提交返回同一条申请。医院办理入岗时先核实成员身份，已有账号沿用原用户 ID。 |
| 任职变更 | `from_department/from_title` 和 `to_department/to_title` 分别记录原、新任职。`expected_key_no` 与 `expected_status` 记录申请时的密钥版本和状态。入岗只有拟任职，离岗只有原任职。审批时复核字典和当事人的现任岗位。 |
| 决定与反馈 | 状态为 `PENDING`、`APPROVED` 或 `REJECTED`。记录经办或审批人、驳回原因、提交与决定时间（UTC `DATETIME`）。`result_key_no` 关联生效时的版本，`key_disabled` 标识最后一项任职停用。签发进度读取关联版本的 `issued_at`。 |

1. 医生只能为本人已有的本院任职提交转岗或离岗申请。待审批时只写申请记录。驳回时写入决定与原因，两者均不改动原任职或密钥。医院办理入岗或主动离岗时，经办人直接确认本院事项，两种入口共用同一套生效逻辑。
2. 院端核对经办人负责的医院，在同一可信库事务中锁定办理记录和医生。处理医生申请时核对待审状态和原任职，任职已变更时提示医院重新核对。医院直接办理入岗时，本院已核实的入岗记录是为已有账号新增本院任职的依据。每次只合并本记录涉及的任职，保留医生的其他任职。
3. 审批生效与 TA 的版本登记一同提交。从未签发过的医生登记 K1，调岗或离岗后仍有任职时撤销旧版并登记下一版，最后一项任职结束时只撤销。返岗后沿用原主体标识，递增版本号。重复处理同一申请返回已记录的结果。院端复用 TA 的撤销和版本登记逻辑，提交后直接调用签发服务。
4. 需要新钥时，医生可在审批结果中区分「待签发」和「已签发」。签发中断可补签已登记的同一版本，期间旧钥已停止在线放行。医生在登录或调阅时同步新钥。申请、审批意见和明文任职留在可信侧，云端沿用交付前的版本核验。发起人原有的密文策略及共享码继续对其他合格医生生效。

[医生与医院办理流程](b_spec.md#staffing) · [现有换钥服务](../../server/server/src/main/java/com/medilink/server/modules/privacy/service/KeyVersionService.java) · [T10 验收记录](e_test-report.md#t10)

<a id="publish"></a>
## 3. 发布、重复共享与撤销

1. **院端预留共享。** A 医生选择报告、医院和科室，逐项勾选获准职称，至少选一项。可信服务将所选条件转为稳定字典 ID，对职称去重、排序，将「医院 AND 科室 AND（所选职称任一项）」写入 `policy_meta_json` 并计算 `policy_fp`。勾选顺序不同仍是同一策略，增删任一职称即为另一策略。命中指纹时复核规范化策略。锁定报告行，核对所有者、可用状态及方案，按“发起人、方案、报告行、策略指纹”查询共享。
2. **判断是否已有有效码。** 有已发布、未到期的有效共享时，提示“这份病历已按相同条件共享过”，返回原码及原到期时间。新码由 `EMR-` 和从 32 个字符中随机选取的 26 位组成，按 5、5、5、5、6 分组。唯一索引处理碰撞。预留行的授权状态为 `ACTIVE`，此时 `published_at` 和 `manifest_hash` 均为空，界面显示「上传中」，可信端拒绝放行。列 `active_slot` 在占用时取 1，终态取 NULL，联合唯一索引确保同条件同时最多占一行。到期以可信时钟即时判定，释放槽位与后续预留在同一事务内完成。
3. **加密、上传、确认。** Electron 读取所选附件，按院内登记的摘要核对实际字节，把患者号、来源报告号、版本和带原名的附件一起打成 ZIP，在本机执行方案一加密。院端根据报告的来源医院签署清单，向已登录的发起人签发只适用于本次码和清单的上传凭据。CSP 核验凭据、来源医院公钥、清单签名和实际密文字节，将密文保存到中性对象名下，在云库登记 `READY`。院端向 CSP 查询就绪结果并验签，再在报告行锁内复核授权和可用状态，写入 `manifest_hash` 与 `published_at`。完成后才向患者展示可复制的共享码或链接。
4. **撤销与明确重发。** A 医生在「发起的共享」撤销一条记录。可信端先把其状态改为 `REVOKED`、槽位置空、记下时间，再通知 CSP 把对应包标为 `REVOKED`。通知失败可重试；可信端已生效的撤销足以阻止后续放行。过期处理为 `EXPIRED`，不会自动续期。撤销或到期后，A 医生明确再次共享才生成新码及新密文。原码和旧状态保留，同一份报告的其他有效码单独判定。

**断线和并发。** 客户端开始发布时固定 `requestRef`。院端把报告、规范化条件、期限和重发意图绑定到该请求。期限可选永久、7 天或 30 天。同一请求收到 `UPLOAD` 时，桌面端按请求号暂存加密结果，断线后用原密文整包重传。另一请求遇到同条件的预留返回 `IN_PROGRESS`。已发布时返回 `REUSED` 和原期限。本人用旧请求号重试终态记录返回 `TERMINAL`。新请求遇到终态返回 `NEEDS_REISSUE`，用户确认后携带最近失效的码 `previousCode` 再提交。未确认发布的预留默认 30 分钟到期，可通过 `medilink.s1.pending-minutes` 调整。即使对应云包已就绪，院端也会拒绝放行。

**发起人回看条件。** 「查看策略」按共享码从院端读取该次发布的策略快照，根节点为「同时满足」，依次展示医院、科室与「职称满足任一项」。撤销、到期后仍能查看当时的条件。返回树时校验当前账号是发起人。[院端共享接口](../../server/server/src/main/java/com/medilink/server/modules/privacy/controller/GrantController.java)

**签名清单。** 院端签署规范字节，覆盖 `scheme_type、params_id、share_code、version_no`、密文头与正文密文摘要、原始长度、方案核验分量或其经认证的摘要。`manifest_json` 只封装已签字节、签名和中性签名密钥标识，解析后按字段白名单验证；`manifest_hash` 对规范字节计算。CSP 可转交清单，医生端使用预置信任的院端公钥验签并对照可信端记录。清单、文件上传元数据、URL、日志和缓存都不能夹带原文件名、患者号、诊断、具体科室或策略指纹。

<a id="read"></a>
## 4. 按号调阅，以及同一份报告的一生

A′ 医生在「接收的共享」输入共享码，点一次「调阅病历」。CSP 按码找到 `READY` 包并核对可信侧已发布状态。客户端验签，锁定本次报告版本、清单摘要、参数版本及自己的密钥版本。CSP 用短时会话保存随机 `readRef`、已认证主体、上述标识、阶段和候选行摘要。会话有效期为 10 分钟，过期后重新定位。盲化因子只在客户端保留。

```mermaid
sequenceDiagram
    participant A as A 医生客户端
    participant T as 可信端（TA 与院端登记）
    participant C as 医疗云
    participant B as A′ 医生客户端
    A->>T: 登记报告，预留或复用共享码
    A->>C: 上传签名清单和密文
    A->>T: 确认就绪，向患者展示码
    B->>C: 输入患者或家属出示的码
    C-->>B: 密文头、清单和本次调阅号
    B->>C: 发送候选组的盲化预检令牌
    C-->>B: 每组两次配对，返回预检值
    B->>C: 本地通过后，发送同组的新解密令牌
    C->>T: 四次配对后，交付前核验最新状态
    T-->>C: 允许或拒绝
    C-->>B: 仅允许时返回密文和半解密结果
    B->>C: 本地核验并打开成功后提交回执
```

| 阶段 | 云端 | A′ 医生客户端 |
| --- | --- | --- |
| 外包预检 | 对指定行组的聚合盲化预检令牌执行 **2 次配对**，返回预检值。职称行号只对应本份密文，具体属性值留在可信侧。 | 对每项已核实的任职依次选取医院行、科室行与一个职称行，生成新的盲化令牌并对照可信版本核验。通过即停止尝试，候选用尽即结束。 |
| 外包部分解密 | 用同一候选行组的解密令牌执行 **4 次配对**。在交付前同步取得可信端对本次请求的放行决定 | 对本地预检通过的那组另取新盲化因子，生成解密令牌。整个过程使用方案一的 Type-III 非对称双线性群。 |
| 本地打开 | 仅在放行后返回正文密文及半解密结果；收到本地打开成功回执才写历史 | 核验返回值、去盲恢复群元素 `R`，由 `K = H₁(R,256)` 派生 AES 密钥，通过 AES-GCM 认证解密打开病历。本地 **0 次配对**。最终核验失败就终止并丢弃本次材料。 |

<a id="transactions"></a>
**放行口径。** 医疗云通过内部认证调用第 3 号接口。可信服务用一条查询读取已经提交的状态，立即作答。下式的命名参数由服务端从本次认证会话、已验签清单和调阅上下文取得，MyBatis Mapper 采用参数绑定。任何一项不符即拒绝。使用新的自动提交查询或 READ COMMITTED 读，不复用旧事务快照。可信端不可达时暂不发出解密材料。撤销先提交、之后才开始核验的请求会被拦住；已经获得放行的在途响应可能稍后送达。

```sql
SELECT g.id
FROM `ml_privacy_grant` AS g
JOIN `ml_clinical_record` AS r ON r.id = g.record_id AND r.scheme_type = g.scheme_type
JOIN `ml_key_version` AS k ON k.scheme_type = g.scheme_type
WHERE g.share_code = :code AND g.scheme_type = :scheme
  AND g.status = 'ACTIVE' AND g.published_at IS NOT NULL
  AND g.manifest_hash = :manifest AND (g.expires_at IS NULL OR g.expires_at > UTC_TIMESTAMP())
  AND r.available = 1 AND r.version_no = :version
  AND k.subject_ref = :subject AND k.scope_ref = :scope AND k.key_no = :keyNo
  AND k.params_id = :params AND k.status = 'VALID' AND k.issued_at IS NOT NULL
  AND k.expires_at > UTC_TIMESTAMP();
```

这是对**正常客户端发起的新在线调阅**的控制。调岗时立即停用旧版；下次调阅自动同步新钥，仍要通过新岗位对应的密码条件。云端不能单凭数据库里的当前版本号证明任意盲化令牌一定由该版私钥生成；修改客户端并持有旧钥的情形不属于这项在线检查的密码学保证。已交付的解密材料和已保存的明文也不能远程擦除。报告清单签名用于认证病历版本。

**成功回执。** 本地核验及 AES-GCM 通过后，桌面打开报告视图后按 `readRef` 确认打开。CSP 核对本次会话已放行，回执者与主体、共享码、版本一致，再以会话固定的服务端确认时间写入历史。唯一索引使多人复核各有一行，同人再次成功只更新最早与最晚时间。短时会话内可重发回执，重复写库用 `LEAST/GREATEST` 合并。会话已过期且无成功记录时须重新调阅。从历史行点击「查看病历」会重新核验。

### 单报告走查

以下编号是演示用短标识。患者 P0187 的报告 R52 第 1 版限定为市一院精神科，发起人勾选了主治医师和主任医师。A′ 医生兼任精神科、睡眠医学科，两项任职的职称均为主治医师。

| 操作 | 可信侧看到或改动的数据 | 云端看到或改动的数据 |
| --- | --- | --- |
| A 医生从电脑导入、发布 | 登记 P0187、R52、V1、原件摘要，来源对象可空；确认条件和签名摘要，发布码 C1 | C1、V1、协议参数、签名清单、密文、公开的属性名和结构。接收列表暂时无人。 |
| A 医生按同条件再点共享 | 命中同一条有效授权，原样返回 C1 和原期限 | 沿用同一个包；无需重新上传或生成邀请。 |
| 家属出示 C1，A′ 医生先试睡眠医学科、再试精神科 | 睡眠医学科任职试完两行均失败。精神科任职匹配其中一行，可信端在交付前核验 K3、V1 和 C1。 | 依本包的职称行顺序预检 3 或 4 次，每次 2 次配对，通过后仅执行一次部分解密（4 次配对）。公开请求携带行号和盲化令牌。成功后 A′ 医生有一行历史。 |
| 同科的另一名合格医生复核 | 使用这名医生自己的有效钥匙，码仍为 C1 | 仍取同一个包，分别记录两位医生的成功历史。 |
| 管理员结束 A′ 医生的精神科兼任 | TA 撤销 K3 并签发 K4。旧版在线检查失败；正常客户端改用 K4 后，新的岗位组合不满足原条件 | A′ 医生再次尝试没有新的成功时间；另一名合格医生仍可使用 C1。 |
| A 医生仅撤销 C1，再明确重发 | C1 保留为已撤销，新授权取得 C2。相同策略也不会复活 C1 | C1 即使尚未收到镜像通知也过不了在线检查；C2 对应独立的新包。 |
| 来源医院将错误报告 V1 置 0 | V1 关联的所有共享停止交付。更正的 V2 登记为新行，另行共享 | C2 也无法再调阅 V1；历史行保留。任何旧码均不会自动指向 V2。 |

<a id="contracts"></a>
## 5. 八个核心接口

八个 HTTP 路径均已接入。医生登录院端后取得限本次用途、有效期 10 分钟的随机凭据，桌面通过 `X-MediLink-Reader` 向云端出示。四个调阅接口复用该身份通道。云端向院端核验凭据时另用服务身份。

T10 使用院端业务入口 `POST /privacy/appointment-requests`，供医生提交、查询本人申请，供医院办理入岗、主动离岗或审批本院申请。服务端根据登录身份限定医生及医院范围。`MEMBERS` 分页查询本院成员，`ENROLL` 按完整账号关联已有医生或创建本院医生账号，首次入岗经办生效后才登记 K1。`CONTEXT` 读取可办理任职，`SUBMIT` 提交申请，`PROCESS` 由医院直接办理，`APPROVE` 或 `REJECT` 完成审批。`LIST` 分页返回历史记录，兼容既有的 `pendingOnly` 筛选。旧客户端的 `CHANGE` 在同一事务中按实际增减的岗位登记医院经办记录。医生端继续用下表的 `SYNC` 领取本人私钥。

医院的「任职审批」页使用同一路径的 `INBOX` 操作。院端按该医院管理员绑定的唯一医院统计待处理和已办理总数，返回 `pending`、`handled` 及当前页 `rows`，每页 20 条。`queue=PENDING` 按申请编号倒序列出待审批记录，`queue=HANDLED` 按办理时间倒序列出已批准和已驳回的记录。审批已通过但仍待签发的记录归入「已办理」，保留补签入口。

| # | 服务及路径 | 动作、输入与输出 |
| --- | --- | --- |
| 1 | 可信 `POST /privacy/keys` | 管理员用 `VIEW` 和成员的 `userId` 查看可管医院及其任职。`CHANGE` 提交该范围的完整任职列表、`expectedKeyNo` 和 `expectedStatus`，返回版本、状态及签发结果。医生用 `SYNC` 领取本人的当前有效私钥包，停用或到期时只返回状态。 |
| 2 | 可信 `POST /privacy/records` | `IMPORT` 登记患者号、报告号、版本、内容摘要及可空来源，返回记录 ID；`INVALIDATE` 由来源医院作废指定版本。 |
| 3 | 可信 `POST /privacy/grants` | `PREPARE` 预留或复用码，`SIGN` 签名，`CONFIRM` 确认发布。`REVOKE` 撤销，`mirrorSynced` 表示云端同步结果。`MINE` 支持搜索本人的共享码或取回策略树。医生通过 `?reader` 申请调阅或个人历史凭据。内部端点 `?service=CHECK` 以 `UPLOAD`、`READ`、`READER` 区分上传、包状态和在线医生核验。 |
| 4 | 云 `POST /privacy/packages` | `multipart/form-data` 的 `meta` 含公开头、签名清单及上传凭据，`cipher` 是中性命名的密文文件。重复上传同包返回原摘要。院端以 `STATUS` 核对就绪包、`REVOKE` 同步撤销、`OPENED` 查询当前列表中哪些码已有成功回执。[云端接口](../../server/privacy-cloud/src/main/java/com/medilink/cloud/CloudPackageController.java) |
| 5 | 云 `POST /privacy/resolve` | 提交 `shareCode`、`versionNo`、`manifestHash`。云端与院端核对后返回 `readRef`、密文头和签名清单。客户端使用院端单独提供的公钥及摘要验签。 |
| 6 | 云 `POST /privacy/precheck` | 提交 `readRef`、`attemptRef`、`titleRow` 和本轮聚合盲化令牌 `token`。云端返回 `value`，客户端逐候选核验。当前候选的相同请求可重试。 |
| 7 | 云 `POST /privacy/transform` | 对同一 `readRef`、`attemptRef` 和 `titleRow` 提交重新盲化的解密令牌。云端计算后再次查询院端。放行后以 `X-MediLink-Partial` 返回半解密值，以响应正文传输密文文件。 |
| 8 | 云 `POST /privacy/opens` | 桌面在本地打开报告后发 `ACK`，提交本次 `readRef`。`LIST` 使用个人历史凭据，支持 `query` 搜索编号，按 `beforeTime` 和 `beforeId` 翻页。重开历史记录会重新执行完整调阅。 |

<a id="kp"></a>
## 6. 方案二如何接入

| 可复用的数据 | KP-ABE 的具体用法 |
| --- | --- |
| `ml_key_version` | `key_meta_json` 记录受批的访问策略快照和授权范围。`scope_ref` 取独立的范围编号，同一人可同时持有多份范围钥匙，停用一份不影响其他份。按方案、范围、版本保存个人最终解密材料。 |
| `ml_clinical_record` | 复用平台患者号、来源报告、版本、内容摘要及作废规则。两套方案的发布可分别引用各自的记录行，原件来源可以相同。 |
| `ml_privacy_grant` | 对归档发布，`policy_meta_json` 存院端核实的归档属性配置，`policy_fp` 用于这次归档配置去重。日后授予患者或受托人的跨病历访问范围登记在密钥范围上，一个范围可以匹配多份历史密文。 |
| `ml_cloud_package` | `share_code` 可作中性的归档对象定位标识；`ct_header` 按 S2 格式保存全属性隐藏的头及加密定位材料，清单只含该方案允许公开的元数据。S1 中公开的属性名不能沿用到 S2。 |
| `ml_cloud_open_history` | 复用成功回执、按人分页及去重。界面入口可使用范围钥匙筛出可调阅清单，点开后才记成功。 |

接入方案二时需要实现其参数与密钥编解码、范围授权、隐藏属性定位/检索、云端转换材料登记及方案二自身的门控调阅接口。优先复用这五类记录；如果要把目录定位或转换材料做成可独立查询的索引，届时只增相应的方案专用存储。两套方案的引擎、参数、文件命名空间和验收用例分别维护；业务记录里的 `scheme_type` 与签名清单一致才准许路由。方案二新增授权范围时无需逐份重新加密已有归档。[双轨业务界定](../002-kpabe-archive/a_research.md#tracks) · [方案二调阅流程](../002-kpabe-archive/b_spec.md)

<a id="baseline"></a>
## 7. 旧表兼容和初始化脚本升级

原有 11 张表为 `ml_user`、`ml_attribute`、`ml_user_attribute`、`ml_file`、`ml_user_file`、`ml_file_chunk`、`ml_share`、`ml_share_file`、`ml_share_to`、`ml_error_log`、`ml_user_search_history`。沿用其字段、索引、ID、已有数据和 API 响应（含 `mlUserFileVOList`）。旧 FAME 分享仍走原下载、策略与邀请链路。方案一绕开旧 `share_strategy`、`share_strategy_tree` 和全用户匹配逻辑；身份证明与密码学授权各按相应接口处理。[根目录结构脚本](../../fileEncryptSystem.sql) · [服务端同版脚本](../../server/fileEncryptSystem.sql) · [旧分享服务](../../server/server/src/main/java/com/medilink/server/modules/share/service/impl/ShareServiceImpl.java)

本地初始化脚本已按可信库和云库分别安装核心表。可信侧结构随两份同版交付 SQL 提供，云侧结构单独保存。可选审计表保留给有审计需求的部署。[初始化脚本](../../scripts/initialize-local-schema.ps1) · [云端结构](../../scripts/schema/privacy-cloud.sql)

1. 脚本分别核对 11 张旧表、4 张可信扩展表（含任职申请表）和 2 张云扩展表。按库比较表名、字段、主键、唯一索引和检查约束。旧前缀迁移只复制原有的 11 张表，使用显式旧列名，保留 ID 和自增进度。
2. 空环境先建旧表，再按配置建可信和云扩展。已有库先核对旧结构，复用现有数据，仅建缺少的扩展。重复执行跳过结构已吻合的表，遇同名异构或不认识的表时报告位置、保留数据并停止相应升级。跨库逐段完成；中断后重跑从缺项继续。关闭可选审计时保留以前已有的审计表。
3. 扩展安装前先交付能识别新表集的初始化脚本。回退应用时关闭新业务入口，保留新版兼容初始化逻辑和新表；直接用旧的“精确 11 表”脚本启动扩展过的可信库会失败。生产接入前在副本上复核旧账号登录、旧分享详情和既有 FAME 密文逐字节恢复。[旧分享回归](../../scripts/smoke-share.mjs) · [旧密文下载核验](../../scripts/test-cipher-download.mjs)

<a id="ddl-trust"></a>
## 附录 A　可信库核心表

在 `medilink_local` 中执行。`live_slot` 和 `active_slot` 都是普通可空列，由服务与状态在同一条写操作中维护；有效行取 1，历史行取 NULL，MySQL 唯一索引允许多个 NULL。可空时间始终按业务状态解释，尤其注意发布和签发的就绪检查。示例选择 MySQL 8.0.16 及以上，以启用简单的 CHECK 约束。

```sql
CREATE TABLE `ml_key_version` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT NOT NULL,
  `subject_ref` VARCHAR(64) NOT NULL,
  `scheme_type` VARCHAR(16) NOT NULL,
  `scope_ref` VARCHAR(64) NOT NULL,
  `key_no` BIGINT NOT NULL,
  `params_id` VARCHAR(64) NOT NULL,
  `status` VARCHAR(12) NOT NULL,
  `live_slot` TINYINT NULL,
  `key_meta_json` JSON NOT NULL,
  `issued_at` DATETIME NULL,
  `expires_at` DATETIME NOT NULL,
  `revoked_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_key_user_no` (`scheme_type`,`user_id`,`key_no`),
  UNIQUE KEY `uk_key_subject_no` (`scheme_type`,`subject_ref`,`key_no`),
  UNIQUE KEY `uk_key_live_scope` (`scheme_type`,`user_id`,`scope_ref`,`live_slot`),
  CHECK ((`status` = 'VALID' AND (`live_slot` <=> 1))
      OR (`status` IN ('REVOKED','EXPIRED') AND `live_slot` IS NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `ml_clinical_record` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `scheme_type` VARCHAR(16) NOT NULL,
  `patient_no` VARCHAR(64) NOT NULL,
  `source_org_ref` VARCHAR(64) NOT NULL,
  `source_record_no` VARCHAR(64) NOT NULL,
  `version_no` INT UNSIGNED NOT NULL,
  `content_hash` CHAR(64) NOT NULL,
  `available` TINYINT NOT NULL DEFAULT 1,
  `owner_user_id` BIGINT NOT NULL,
  `source_object_ref` VARCHAR(64) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_record_version` (`source_org_ref`,`source_record_no`,`version_no`,`scheme_type`),
  KEY `ix_record_patient` (`patient_no`,`id`),
  KEY `ix_record_content` (`source_org_ref`,`content_hash`),
  CHECK (`available` IN (0,1) AND `version_no` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `ml_privacy_grant` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `scheme_type` VARCHAR(16) NOT NULL,
  `record_id` BIGINT NOT NULL,
  `owner_user_id` BIGINT NOT NULL,
  `share_code` VARCHAR(64) NOT NULL,
  `request_ref` VARCHAR(64) NOT NULL,
  `request_hash` CHAR(64) NOT NULL,
  `policy_fp` CHAR(64) NOT NULL,
  `policy_meta_json` JSON NOT NULL,
  `manifest_hash` CHAR(64) NULL,
  `status` VARCHAR(12) NOT NULL,
  `active_slot` TINYINT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `published_at` DATETIME NULL,
  `expires_at` DATETIME NULL,
  `revoked_at` DATETIME NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_grant_code` (`share_code`),
  UNIQUE KEY `uk_grant_request` (`scheme_type`,`owner_user_id`,`request_ref`),
  UNIQUE KEY `uk_grant_active` (`scheme_type`,`owner_user_id`,`record_id`,`policy_fp`,`active_slot`),
  KEY `ix_grant_owner` (`owner_user_id`,`scheme_type`,`id`),
  KEY `ix_grant_record` (`record_id`,`scheme_type`),
  CHECK ((`status` = 'ACTIVE' AND (`active_slot` <=> 1))
      OR (`status` IN ('REVOKED','EXPIRED') AND `active_slot` IS NULL)),
  CHECK ((`manifest_hash` IS NULL AND `published_at` IS NULL)
      OR (`manifest_hash` IS NOT NULL AND `published_at` IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
```

<a id="ddl-cloud"></a>
## 附录 B　云库核心表

在 `medilink_cloud` 中执行。`object_key` 是应用随机分配的密文对象名，存储根路径由部署配置提供。示例 `ct_header` 可保存群元素的序列化字节；业务标识和摘要仍为可读字符串。成功历史的共享码在全平台唯一，因此按“主体、码、版本”去重；写入时还要对照密文包的 `scheme_type`，防止协议串用。

```sql
CREATE TABLE `ml_cloud_package` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `scheme_type` VARCHAR(16) NOT NULL,
  `share_code` VARCHAR(64) NOT NULL,
  `version_no` INT UNSIGNED NOT NULL,
  `params_id` VARCHAR(64) NOT NULL,
  `object_key` VARCHAR(64) NOT NULL,
  `cipher_bytes` BIGINT UNSIGNED NOT NULL,
  `cipher_hash` CHAR(64) NOT NULL,
  `ct_header` MEDIUMBLOB NOT NULL,
  `manifest_json` JSON NOT NULL,
  `manifest_hash` CHAR(64) NOT NULL,
  `status` VARCHAR(12) NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_package_code` (`share_code`),
  UNIQUE KEY `uk_package_object` (`object_key`),
  CHECK (`status` IN ('READY','REVOKED') AND `version_no` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `ml_cloud_open_history` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `scheme_type` VARCHAR(16) NOT NULL,
  `subject_ref` VARCHAR(64) NOT NULL,
  `share_code` VARCHAR(64) NOT NULL,
  `version_no` INT UNSIGNED NOT NULL,
  `first_opened_at` DATETIME NOT NULL,
  `last_opened_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_open_subject_code_version` (`subject_ref`,`share_code`,`version_no`),
  KEY `ix_open_recent` (`subject_ref`,`scheme_type`,`last_opened_at`,`id`),
  KEY `ix_open_code_scheme` (`share_code`,`scheme_type`),
  CHECK (`last_opened_at` >= `first_opened_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
```

## 附录 C　可选的可信侧审计表

按需在 `medilink_local` 执行。`action` 取 `PUBLISH`、`REVOKE`、`INVALIDATE`、`KEY_CHANGE` 或 `RELEASE`。`event_ref` 是该事件的随机标识，重试沿用。`target_ref` 是中性业务引用。在线核验本身不依赖审计表。

```sql
CREATE TABLE `ml_privacy_audit_log` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `scheme_type` VARCHAR(16) NOT NULL,
  `event_ref` VARCHAR(64) NOT NULL,
  `actor_ref` VARCHAR(64) NOT NULL,
  `action` VARCHAR(16) NOT NULL,
  `target_ref` VARCHAR(64) NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_audit_event` (`event_ref`),
  KEY `ix_audit_target` (`scheme_type`,`target_ref`,`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
```
