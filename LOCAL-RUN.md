# 本地运行

在 Windows PowerShell 中，从仓库根目录执行：

```powershell
cd D:\04_code\file-encrypt
.\scripts\start-local.ps1
```

脚本依次启动独立 MySQL、Redis、RocketMQ、云端密文服务、院端 Spring Boot、Vite 和 Electron。后端冷启动约需 1–2 分钟。重复执行会复用本脚本已启动的进程，端口冲突时会报告错误。

在 OpenIDEA 的运行配置中，展开 **npm**，选择 **desktop-client: npm run medilink:local**，即可运行同一个启动脚本并打开桌面客户端。也可以在仓库根目录执行 `npm.cmd --prefix .\desktop-client run medilink:local`。

`PrivacyCloudApplication` 是云端密文服务的 Java 入口。启动脚本为它传入云端数据库密码、院端与云端之间的服务令牌及加密工具路径。直接运行这个主类时，缺少 `MEDILINK_S1_SERVICE_TOKEN` 会导致 Spring 创建 `cloudPackages` 失败。

| 入口 | 地址 |
| --- | --- |
| 桌面客户端 | 脚本自动打开的 MediLink 窗口 |
| 前端开发页面 | http://localhost:3000 |
| 后端接口文档 | http://127.0.0.1:8082/doc.html |
| 医疗云服务 | http://127.0.0.1:8083，托管两类密文，处理转诊预检、归档匹配和部分解密 |
| 独立 MySQL | 127.0.0.1:13306，院端库 `medilink_local`，云端库 `medilink_cloud` |
| 独立 Redis | 127.0.0.1:16379，DB 1。端口不可绑定时用 26379，实际端口见启动输出和 `.local/idea-local.properties` |
| RocketMQ NameServer / Broker | 19876 / 11911（原端口被 Windows 占用时选 21911） |

浏览器可用于界面开发。登录后的本地密钥初始化、下载和加解密依赖 Electron，请使用桌面窗口体验完整流程。

## 测试账号

已配置「发起方医院」和「接收方医院」的本机实例，可在 `.local/medical-demo/referral-example/测试账号.md` 查看两院转诊测试账号和示例病历编号。

首次启动自动创建 27 个医疗协作账号，初始密码为 `MediLinkLocal123!`（以 `.local/local-secrets.json` 的 `demoPassword` 为准）。以下账号适合演示：

| 账号 | 角色 | 属性 |
| --- | --- | --- |
| `medadmin` | 陆宁，平台管理员 | 管理身份与属性，不自动获得临床资料解密权限 |
| `drchen01` | 陈明，主治医师 | 云州市中心医院 · 心血管内科 |
| `drwang01` | 王静，主任医师 | 海川大学附属第一医院 · 心血管内科 |
| `drli01` | 李远，副主任医师 | 青岚区人民医院 · 神经内科，用于跨科室拒绝验证 |
| `drdu01` | 杜晓，住院医师 | 滨江市妇幼保健院 · 呼吸与危重症医学科，授权待审核 |

账号密码使用项目的盐值和哈希算法生成。FAME 私钥使用同一密码加密，并在登录时按当前属性重新签发。初始化器只在 `local` profile 下运行。旧演示账号 `testuser / testuser1` 分别迁移为 `drchen01 / drwang01`，保留原 ID、密码、文件和共享；已迁移账号不因重启重置。旧教育属性迁移为科室及职称，新建姓名、医院、协作角色及授权状态等属性。

转诊和归档共用 `crypto/cli/target/medilink-abe.jar`，使用独立的 JDK 11 或更高版本。启动脚本从当前 `javac` 查找 JDK，也可以在运行 `start-local.ps1 -Build` 前设置 `MEDILINK_S1_JAVA_HOME`。平台账号（`medadmin` 或本机两院演示的 `yilianta`）登录后先进入「平台工作台」，可查看全平台协作统计。在「协作成员 → 添加成员」选择「医院管理员」并绑定一家医院。医院管理员登录后先进入「医院工作台」，在「任职审批 → 待处理」审批本院申请，可在「已办理」查看结果，在「本院成员 → 办理任职」办理入岗或离岗。医院批准后 TA 服务自动签发，医生登录进入「会诊工作台」查看本人统计，Electron 在登录或调阅时同步私钥，也可在「我的任职与权限」手动同步。签发程序可通过 `medilink.s1.jar` 指定。受信目录 `.local/crypto/scheme-one/` 保存本地 TA 参数和已签发版本，随现有密钥资料备份。

本机两院演示中，`yilianfaqi` 负责发起方医院，`yilianjieshou` 负责接收方医院。例如，`yilianzhao` 提交的接收方医院转岗申请，由 `yilianjieshou` 办理。

方案一发布由本机 Electron 加密，院端签名，再把密文传给云端。演示的两个服务各用自己的 JVM 和数据库账号。云端账号的查询、插入和更新权限限于 `medilink_cloud`。院端按来源医院保存签名凭据，备份时同时保留 `.local/crypto/scheme-one/`、两库和云端密文目录。

在 Electron 的「病例资料库 → 共享转诊病历」选本机附件，填写患者号和来源报告号，再选择接诊医院、科室及允许调阅的具体职称。发布后可从「发起的共享」复制编号或查看策略树。接诊医生进入「接收的共享」，粘贴编号或调阅链接打开原件，也可从本人的成功历史重新打开。桌面的「文件共享」标签用于旧 FAME 分享。[任务清单](specs/001-cpabe-referral/d_tasks.md#tasks)

全部机构、医生、患者与文档为虚构数据。完整清单与验证流程见 [MEDICAL-DEMO.md](MEDICAL-DEMO.md)。首次填充案例资料执行：

```powershell
.\scripts\seed-medical-demo.ps1
```

此脚本生成并上传 54 组案例、242 份原始文件及 54 份加密共享副本。可重复运行，按账号、文件夹和文件名复用现有数据；不会清空资料库。需要 Node.js 18+ 和带 `reportlab`、`Pillow` 的 Python（可用 `-Python` 指定路径）。账号登录会替换其现有会话，验证完成后重新登录客户端即可。

原始 `fileEncryptSystem.sql` 含历史账号哈希和其他机器的文件路径。本地脚本仅向空的独立库导入表结构，随后创建上述测试数据，不导入历史记录。已有的系统 MySQL（3306）及仓库内的原始密钥数据保持不变。

<a id="archive"></a>
## 方案二 · 病例资料库

从 v1.0.0 升级时，先备份两库、密文、服务端密钥和客户端密钥目录。使用 v1.1.0 代码，在仓库根目录运行 `.\scripts\stop-local.ps1`。待脚本管理的旧服务退出后运行 `.\scripts\start-local.ps1 -Build`。启动脚本会升级院端与云端表，构建两种方案共用的 Java 11 密码工具，并启动开发版桌面。

若使用下载的安装版，首次改用 `.\scripts\start-local.ps1 -Build -NoDesktop`，后续用 `.\scripts\start-local.ps1 -NoDesktop`，再打开安装版。该脚本也会尝试启动开发服务器。若 Windows 保留了端口 3000，Vite 可能报 `EACCES`。请先确认院端 8082 和医疗云 8083 已就绪，安装版从包内加载页面，无需 Vite。

1. TA 在「协作成员 → 添加成员」选择「患者」，为患者创建独立账号。在「属性字典」核对所需医学属性。演示时可使用已有的科室，自定义医学属性名须以「医学·」开头。
2. 归档医生登录桌面端，打开「病例资料库 → 归档病历 → 上传病历」，选择任职医院，填写患者账号、报告号、版本和医学属性，选择一份不超过 8 MB 的合成报告。为接诊医生和归档医生预先办理有效任职。
3. 患者登录「我的病历」，点击「本人调阅」签署一天的自阅授权。点击某一版本的「授权」，填写接诊医生账号，选择条件和期限并签署，即可主动授权。
4. 也可由接诊医生在「授权调阅 → 申请调阅」输入患者账号、条件和期限。患者在「授权管理 → 审核申请」核对信息，选择单份报告或按条件授权，核对归档截止时间后签署，也可直接拒绝。
5. 要一次调阅多份报告，患者在「主动授权」或「审核申请」中选择「按条件筛选多份报告」。核对医学条件、归档截止时间、预览清单和授权期限后签署。后续归档的报告不会自动加入。
6. 接诊医生在「授权调阅」中对范围授权点击「筛选报告」，从清单逐份「解密查看」。若清单过期，点击「重新筛选」。单份授权仍可直接点击「解密查看」。核验成功后可预览或另存原件。患者撤销该授权后，医生不能再用它打开病历。其他有效授权继续可用。已交付的副本不受撤销影响。

更正报告须以新版本归档。范围筛选只接受当前有效版本。若更正版晚于截止时间，原授权不再列出该报告。升级前缺少可信归档时间的旧格式病历仍按单份调阅。原有文件与文件夹从「病例资料库 → 普通文件」进入。详细限制与复现命令见[测试报告](specs/002-kpabe-archive/e_test-report.md)。

## 常用命令

```powershell
# 停止本脚本管理的进程，保留数据
.\scripts\stop-local.ps1

# 重新构建后端并启动；修改后端代码后先停止旧进程
.\scripts\stop-local.ps1
.\scripts\start-local.ps1 -Build

# 仅启动后台服务和前端开发服务器
.\scripts\start-local.ps1 -NoDesktop

# 登录、上传下载及 AES/CP-ABE 验证
node .\scripts\smoke-local.mjs

# 策略树、前端错误提示与完整跨用户分享回归
node --test .\scripts\test-share-client.mjs
node .\scripts\smoke-share.mjs

# 方案一发布、按条件复用、撤销及重新发布
node --test .\scripts\test-privacy-publish.mjs

# 三个真实医生页面与交付前状态核验，使用项目已有的桌面测试环境
$env:MEDILINK_PLAYWRIGHT_PATH = (Resolve-Path '.local/ui-check/node_modules/playwright').Path
node --test .\scripts\test-privacy-referral.mjs
```

自检使用三个测试账号，会使这些账号原有登录会话失效；完成后可重新登录桌面端。测试上传文件会移入回收站。自检验证匹配属性的用户可恢复文件，属性不匹配的用户无法恢复加密密钥。

`smoke-share.mjs` 通过真实 HTTP 接口和桌面端 Java 桥接方法，验证原文件上传、密文分片上传、CT 保存、分享创建、接收列表、下载与解密。覆盖 OR、嵌套 AND/OR、三属性 AND、单属性文本策略及错误路径，并比较恢复文件的字节。报告保存于 `.local/smoke-share/<运行编号>/report.json`；测试分享会取消，上传文件会移入回收站。该脚本不执行桌面窗口鼠标操作。

## 本地工具与配置

依赖：JDK 8、JDK 11 或更高版本、Maven 3.x、Node 22/npm、MySQL 8 Windows 二进制文件、Windows Redis。脚本会复用本机工具，首次运行记录路径至 `.local/tools.json`。它优先识别当前机器的 `D:\develop_tools` 安装目录，也可在首次运行前用环境变量指定可执行文件：

```powershell
$env:MEDILINK_JAVA = 'C:\tools\jdk8\bin\java.exe'
$env:MEDILINK_MAVEN = 'C:\tools\maven\bin\mvn.cmd'
$env:MEDILINK_MYSQLD = 'C:\tools\mysql\bin\mysqld.exe'
$env:MEDILINK_REDIS = 'C:\tools\redis\redis-server.exe'
$env:MEDILINK_NODE = 'C:\tools\nodejs\node.exe'
```

已有 `.local/tools.json` 时直接编辑其中的路径。Maven 使用 `scripts/maven-settings.xml`，避免依赖本机已有镜像及编译 profile。构建脚本将仓库 `crypto/fame/lab` 中的两个 JPBC 2.0.0 JAR 安装到本地 Maven 仓库，然后构建算法并更新 `desktop-client/electron/res/CPABE.jar`，再构建后端。单独构建双方案工具可运行 `.\scripts\build-abe.ps1`。旧命令 `.\scripts\build-scheme-one.ps1` 仍可使用。改动密码程序后重新构建并重启使用它的进程。

RocketMQ 4.9.8 从 [Apache 官方下载目录](https://downloads.apache.org/rocketmq/4.9.8/) 获取，并校验 SHA512；解压在 `.local/tools`。

所有本次运行数据集中在已被 Git 忽略的 `.local/`：

| 路径 | 内容 |
| --- | --- |
| `local-secrets.json` | 本机数据库密码、测试账号密码、JWT 签名和 ID 编码配置 |
| `privacy-cloud-secrets.json` | 启动时生成的云库密码和院端／云端服务间凭据 |
| `privacy-cloud/objects/` | 云端验证后落盘的密文，对象名由共享码和密文摘要计算 |
| `mysql/`、`redis/`、`rocketmq/` | 基础服务数据 |
| `crypto/` | 本地环境公钥、主密钥、用户私钥和 CP-ABE 密文 |
| `files/`、`chunks/` | 上传文件及分片 |
| `client/`、`downloads/` | 桌面配置、客户端密钥和下载文件 |
| `logs/` | 构建及各进程日志 |
| `processes.json` | 本脚本管理的进程 ID 和启动时间 |

后端本地配置位于 `server/hospital-server/src/main/resources/application-local.yaml`。独立库使用随机密码，通过启动脚本的环境变量传入；不要直接用默认 profile 连接本地测试库。

## 已有安装迁移

本地启动脚本会检查项目专用 MySQL（13306），把原有的 11 张表复制到 `medilink_local`。复制在一致性快照中完成，最后一次性切换到新表名。原库、已有账号的密码、资料路径和分享记录均保留。有多个候选库时，在启动命令中加 `-PreviousDatabase <原库名>` 指定来源。已有完整目标库时直接使用它。

桌面端使用 `~/.medilink` 存放密钥。本地脚本会把项目专用客户端目录中已有的密钥复制到新目录。独立桌面安装可执行 `.\scripts\import-client-keys.ps1 -SourceDirectory <原密钥目录>`；目标中已存在的文件优先。当前用户手册和文件共享 API 使用同一套加密与解密流程。

保留院端数据目录下的 `scheme-two`、院端与云端数据库，以及患者原设备上受系统密钥保护的 `~/.medilink/scheme-two/patients`。首次签署后患者账号绑定签名公钥。当前没有自助换钥功能，复制加密文件到另一台电脑或重置登录密码不能恢复签名能力。

新本地实例会在 `.local/local-secrets.json` 生成部署密钥。升级已有实例时保留原 JWT 签名值和 ID 编码向量，分别配置 `MEDILINK_JWT_KEY` 和 `MEDILINK_ID_VECTOR`（原有 16 字节值），以继续验证已签发的令牌和分享链接。独立运行服务时，同时设置 `MEDILINK_DB_PASSWORD`。IDEA 配置使用启动脚本生成的本机属性文件。这些配置和私钥只保存在部署环境中。

分享详情的文件列表字段为 `mlUserFileVOList`。对接客户端读取该字段即可获取文件列表。
