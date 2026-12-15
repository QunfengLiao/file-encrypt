# 面向跨机构远程会诊的访问策略隐藏文件共享系统设计与实现

前端品牌为 **医联 MediLink**，围绕跨机构远程会诊重新组织为会诊工作台、病例资料库、接收与发起的共享、访问控制和机构管理空间。界面参考 Linear 的导航层级与工作台布局，采用医疗青绿色、浅色背景和统一表格样式。设计与运行说明见 [前端设计说明](desktop-client/DESIGN.md)。

**v1.1.0 新增 KP-ABE 病历归档与授权调阅。** 医生在「病例资料库 → 归档病历」按 TA 医学字典加密归档。患者可以自阅、主动授权，或审核医生的申请。授权既可指定一份报告，也可按医学条件和归档截止时间覆盖多家医院的历史报告。医生从匹配清单中逐份打开，截止后新增的报告不会自动加入。参见[本机操作说明](LOCAL-RUN.md#archive)、[需求规格](specs/002-kpabe-archive/b_spec.md)和[端到端验收](specs/002-kpabe-archive/e_test-report.md)。

原有两种共享入口继续保留。「文件共享」使用原有 FAME 模块，服务端保存该模块的明文策略。「转诊病历」使用方案一的部分策略隐藏 CP-ABE，接诊医生凭码调阅，云端只处理公开策略结构、密文和盲化令牌。下文的网盘架构及 FAME 算法章节描述「文件共享」链路。[转诊需求](specs/001-cpabe-referral/b_spec.md) · [任务与验收](specs/001-cpabe-referral/d_tasks.md#tasks)

[功能文档索引与编写约定](specs/README.md) · [双轨界定](specs/002-kpabe-archive/a_research.md#tracks) · [前端重构](specs/003-ui-redesign/c_plan.md) · [分角色工作台](specs/004-role-dashboard/b_spec.md) · [转诊交互原型](docs/directed-referral-prd.html)

> Windows 本地启动、测试账号和旧数据迁移步骤见 [LOCAL-RUN.md](LOCAL-RUN.md)。

「普通文件」保留原有网盘功能。用户创建加密分享时在客户端加密文件，接收方依据属性策略解密。各模块的信任边界分别见对应方案说明。

网盘文件共享基于 **FAME (Fast Attribute-based Message Encryption)** 算法实现，采用"**对称加密 + 属性加密**"的混合加密方案，兼顾了大型文件的加密效率与细粒度的访问控制。

---

## 1. 项目组成

整个仓库由三个子模块构成：

| 模块 | 目录 | 说明 |
| --- | --- | --- |
| **加密命令行工具** | `crypto-cli/` | FAME 算法的 Java 实现（基于 JPBC），以"命令行 JSON-RPC"形式打包成 `CPABE.jar`，供客户端调用（加解密、文件 AES 加解密） |
| **客户端** | `desktop-client/` | Electron + Vue 3 + Vite 桌面端（也支持浏览器模式）。负责本地密钥管理、文件 AES 加密、CP-ABE 加解密、策略树可视化构建、上传下载与网盘管理 |
| **服务端** | `server/` | Spring Boot 2.2.5 后端（medilink）。负责用户/属性管理、文件存储、分片上传、分享链接、回收站、消息流与缓存等，同时承担系统初始化（生成主私钥/公钥）与用户密钥签发 |

此外，仓库根目录还包含数据库初始化脚本 `fileEncryptSystem.sql`（MySQL 8，库名 `medilink`）。

---

## 2. 系统架构

```
┌────────────────────────────────────────────────────────────┐
│                       desktop-client                       │
│   Electron 主进程 (main.js)                                  │
│   ├── CPABEController ──spawn──> CPABE.jar (FAME 算法)       │
│   │       ├── 文件 AES-128 加解密（随机密钥）                    │
│   │       └── 密钥 / 策略树的 CP-ABE 加解密                    │
│   ├── fileController / configController / syncController     │
│   └── Vue 3 渲染进程（Vite，端口 3000）                       │
└───────────────┬────────────────────────────────────────────┘
                │ HTTP / JWT (Authorization 头)
┌───────────────▼────────────────────────────────────────────┐
│                           server                           │
│   Spring Boot 2.2.5  (端口 8082, 文档 /doc.html)            │
│   ├── modules/user    用户/管理员、属性管理                   │
│   ├── modules/file    文件列表/上传(分片+秒传)/下载/预览/转移   │
│   ├── modules/share   分享链接、访问策略树、转发分享            │
│   ├── modules/cpabe   PK/SK 签发、密文 CT 存取、策略查询       │
│   ├── modules/recycle 回收站                                  │
│   └── framework       存储引擎、Redis 缓存、RocketMQ 流、      │
│                       BloomFilter、分布式锁、MyBatis-Plus、    │
│                       Swagger2 等自研组件                     │
└───┬───────────────┬───────────────┬─────────────────────────┘
    │               │               │
    ▼               ▼               ▼
 MySQL 8 (medilink)   Redis 1         RocketMQ 127.0.0.1:9876
    │               │               │
 文件实体/用户/    缓存(用户信息、    异步事件（文件物理删除、
 属性/分享/分片     分享简单详情等)   错误日志、搜索历史等)
```

---

## 3. 核心特性

- **真正的属性加密网盘**：文件在客户端加密，密钥用访问策略树做 CP-ABE 加密；服务器仅存储密文。
- **细粒度访问控制**：分享时用可视化树或文本表达式（如 `(医院:海川大学附属第一医院 and 科室:心血管内科) and 职称:主任医师`）定义访问策略，只有属性满足策略的用户才能解密。
- **混合加密**：文件本体使用 AES-128-CBC（随机密钥）加密，随机密钥再交给 CP-ABE 加密，兼顾效率与安全。
- **密钥与用户绑定**：服务端为每个用户按其属性集合签发私钥 SK，并用**用户密码 AES 加密后存储**；解密时在客户端本地用密码解锁 SK，服务器无法在不知道密码的情况下解密。
- **系统自动初始化**：服务端首次启动时自动生成配对参数（Type A）、主私钥 `msk` 与公钥 `pk`（`data/` 目录）。
- **完善的网盘能力**：分片上传（simple-uploader）、MD5 秒传去重、断点续传、回收站、文件预览（代码/Office/音视频/图片）、复制/移动/重命名/批量删除、全文搜索与搜索历史。
- **基础设施完善**：RocketMQ 异步事件流、Redis 缓存、布隆过滤器（分享简单详情快速拦截）、本地存储引擎可平滑替换 OSS/FastDFS、Swagger2 接口文档。

---

## 4. 安全模型与加解密流程

系统涉及的密钥材料：

| 名称 | 说明 | 存储位置 |
| --- | --- | --- |
| `group.properties` | JPBC Type A 配对参数 | 服务端 `data/CPABEConfig/` |
| `msk` 主私钥 | 系统最高机密，用于签发用户 SK | 服务端 `data/msk.properties`（AES 加密存储） |
| `pk` 公钥 | 全局公开，用于加密 | 服务端下发 / 客户端本地 `~/.medilink/pk.properties` |
| `SK` 用户私钥 | 由用户的属性集合签发，**用用户密码 AES 加密** | 服务端 `data/SK/<userId>.properties`，登录时下载到客户端 `~/.medilink/<username>.sk` |
| `CT` 密文 | 对随机密钥做 CP-ABE 加密的产物 | 服务端 `data/CT/<fileId>.properties` |
| 随机密钥 secret | 加密文件本体的 AES-128 密钥 | 仅存在于客户端内存，加密后即销毁 |

### 4.1 系统初始化（Setup）

服务端启动时（`SystemInitializer`）调用 `CPABEUtil.initCPABE`：加载 Type A 配对参数，生成随机 `g、h` 与秘密指数 `a₁、a₂、b₁、b₂、d₁、d₂、d₃`，导出公钥 `pk = (h, H₁, H₂, T₁, T₂)` 与主私钥 `msk`。已存在时跳过。

### 4.2 用户注册与密钥签发（KeyGen）

管理员创建/编辑用户并分配属性后，服务端调用 `CPABEUtil.keygen`：根据用户的属性集合生成 `SK = (sk_0, sk_{属性}, sk_π)`，随后用**用户密码**对 SK 文件做 AES-128 加密落盘。登录时客户端调用 `/cpabe/getSK` 下载，并在本地用密码解锁。

### 4.3 文件加密与上传

1. 用户选择文件，构建访问策略树（或直接采用分享策略）；
2. 客户端生成随机密钥 `secret`，用 AES-128-CBC 加密文件得到 `*.ct`；
3. 客户端用公钥 `pk` 和策略树对 `secret` 做 CP-ABE 加密，得到密文 `CT`；
4. 加密文件上传到特殊目录（`parentId = -10`），`CT` 通过 `/cpabe/saveCipher` 上传。

### 4.4 文件分享

1. 用户选择文件与访问策略（可视化策略树或文本表达式，支持 7 天 / 30 天 / 永久）；
2. 客户端将文件下载到本地 → 用该策略加密（AES + CP-ABE）→ 重新上传密文 → 调用 `/share` 生成分享链接；
3. 策略树以 JSON 形式存储于分享记录中（`share_strategy_tree`），并同步生成可读字符串 `share_strategy` 与树状图数据（`/strategy2tree`）。

### 4.5 解密下载

1. 接收方打开分享链接，下载密文文件与 `CT`；
2. 客户端读取策略树与用户属性，本地用密码解锁 SK；
3. 若用户属性满足策略（`Util.minSatisfiedAttributeSet`），CP-ABE 解密出 `secret`，再用 `secret` AES 解密文件本体。

> 整个过程密文之外的内容都不落盘到服务器，服务器在缺少用户密码与私钥的前提下无法解密任何文件。

---

## 5. 技术栈

| 端 | 技术 |
| --- | --- |
| **加密命令行工具** | Java 8、JPBC 2.0.0（Type A 配对）、Gson、Maven Assembly 打包 |
| **客户端** | Electron 33、Vue 3、Vite 6、Element Plus、Pinia、Vue Router、Axios、simple-uploader.js（分片上传）、spark-md5 / MD5（秒传）、ECharts（策略树可视化） |
| **服务端** | Spring Boot 2.2.5、Spring Cloud Stream + RocketMQ、MyBatis-Plus 3.3.2、MySQL 8、Redis、Swagger2、MapStruct、Lombok、自研框架组件（core/web/orm/cache/schedule/storage-engine/bloom-filter/lock/stream） |
| **安全** | FAME（CP-ABE）、AES-128-CBC/PKCS5Padding、SHA-256、JWT（jjwt）、ID 加密传输（IdUtil） |

---

## 6. 目录结构

```
file-encrypt/
├── README.md                 # 本文件
├── fileEncryptSystem.sql     # MySQL 初始化脚本（库 medilink）
├── crypto-cli/               # FAME CP-ABE 算法实现（Java）
│   ├── pom.xml
│   └── src/main/java/com/example/
│       ├── Main.java         # JSON-RPC 入口 + encrypt/decrypt/encryptFile/decryptFile
│       ├── Util.java         # 树→LSSS 转换、AES 工具、哈希映射
│       ├── Tree.java / Node.java / LSSS.java
│       └── Main_BSW.java     # BSW 方案参考实现（备份）
├── desktop-client/           # Electron + Vue3 客户端（见其 README）
└── server/                   # Spring Boot 服务端（见其 README）
```

---

## 7. 快速开始

### 7.1 环境依赖

| 依赖 | 版本要求 |
| --- | --- |
| JDK | 8+（客户端需将 `java` 加入 PATH 以运行 CPABE.jar） |
| Node.js / npm | Node 16+（构建客户端） |
| Maven | 3.x（构建服务端与 CPABE） |
| MySQL | 8.x |
| Redis | 任意较新版本 |
| RocketMQ | 4.x，Namesrv 默认 `127.0.0.1:9876` |

### 7.2 初始化数据库

```bash
mysql -uroot -p < fileEncryptSystem.sql
```

两个同名 SQL 文件均只包含 11 张业务表的结构。全新本地实例由启动脚本建表并创建虚构医疗账号，旧实例按原 ID 复制到新库。

### 7.3 启动服务端

```bash
cd server
mvn clean package -DskipTests          # 聚合构建 framework + server
java -jar server/target/medilink-server.jar
```

启动成功后：
- 服务端口：`8082`
- 接口文档：`http://127.0.0.1:8082/doc.html`

> 请先确认 MySQL、Redis、RocketMQ 已启动，并配置数据库连接以及部署密钥（见 LOCAL-RUN.md）。

### 7.4 启动客户端

浏览器模式（需要先启动服务端）：

```bash
cd desktop-client
npm install
npm run dev        # Vite 开发服务器，端口 3000
```

开发模式的 Electron 加载 `http://localhost:3000`。

```bash
# 终端 1
npm run dev
# 终端 2
npm start
```

从 [GitHub Releases](https://github.com/QunfengLiao/file-encrypt/releases) 下载 Windows、macOS 或 Linux 客户端。安装版内置页面和 Java 运行时，仍需启动[院端和云端服务](LOCAL-RUN.md)。构建步骤见[桌面端说明](desktop-client/README.md#desktop-release)。

---

## 8. 配置说明（服务端 `application.yaml`）

| 配置项 | 默认值 | 说明 |
| --- | --- | --- |
| `server.port` | `8082` | 服务端口 |
| `spring.datasource` | 用户名 `root`，密码来自 `MEDILINK_DB_PASSWORD` | MySQL 连接（库 `medilink`） |
| `spring.redis` | `127.0.0.1:6379` db 1 | Redis |
| `spring.cloud.stream.rocketmq.binder.name-server` | `127.0.0.1:9876` | RocketMQ Namesrv |
| `medilink.server.share-prefix` | `127.0.0.1:8080/share/` | 分享链接前缀（按需修改为真实域名） |
| `com.medilink.bloom.filter.local` | — | 分享简单详情布隆过滤器参数 |
| `swagger2.show` | `true` | 是否开放接口文档 |

客户端访问地址硬编码于 `desktop-client/src/utils/common/index.js` 的 `getUrlPrefix()`（默认 `http://127.0.0.1:8082`），如服务端不在本机请同步修改。

---

## 9. 数据库表一览（库 `medilink`）

| 表 | 说明 |
| --- | --- |
| `ml_user` | 用户（用户名唯一、盐值 + 哈希密码、角色 admin/user） |
| `ml_attribute` | 系统属性字典（属性名 + 属性值，如 医院/云州市中心医院、科室/心血管内科） |
| `ml_user_attribute` | 用户与属性的关联 |
| `ml_file` | 物理文件信息（真实路径、大小、类型、MD5 identifier、是否加密） |
| `ml_file_chunk` | 文件分片信息（分片路径、编号、过期时间） |
| `ml_user_file` | 用户文件目录项（树形，parent_id，文件夹/文件类型，删除标识） |
| `ml_share` | 分享记录（策略字符串、策略树 JSON、有效期、链接、状态） |
| `ml_share_file` | 分享与文件的关联 |
| `ml_share_to` | 分享的目标接收用户 |
| `ml_user_search_history` | 用户搜索历史 |
| `ml_error_log` | 错误日志（异步写入） |

---

## 10. 接口文档与调试

- 服务端启动后访问 `http://127.0.0.1:8082/doc.html` 查看全部接口（swagger-bootstrap-ui）。
- 主要模块：用户/管理员、文件、回收站、分享、CPABE。
- 客户端 Electron 打开开发者工具（`win.webContents.openDevTools()`）可查看主进程日志与 CPABE.jar 的调用日志。

---

## 11. 常见问题（FAQ）

**Q1：启动服务端提示数据库连接失败？**
请先执行 `fileEncryptSystem.sql`，并确认 `application.yaml` 中 MySQL 账号密码正确。

**Q2：客户端登录后无法加解密（提示 Java 进程错误）？**
客户端依赖 `java` 命令运行 `desktop-client/electron/res/CPABE.jar`，请确认本机已安装 JDK 8+ 且 `java` 在 PATH 中，`electron/res/` 下存在 `CPABE.jar` 与 `pairingParameters.properties`。

**Q3：CPABE.jar 如何重新构建？**
```bash
cd crypto-cli
mvn clean package
# 产物：target/CPABE-1.0-SNAPSHOT-jar-with-dependencies.jar
# 从当前目录复制到 ../desktop-client/electron/res/CPABE.jar
```

**Q4：加密文件列表在哪里？**
加密上传的文件统一存放在用户根目录下名为 `全部文件` 之下的特殊目录（数据库 `parent_id = -10`），客户端"分享"流程即基于该目录的密文。

**Q5：更换服务端地址后客户端如何生效？**
修改 `desktop-client/src/utils/common/index.js` 中 `getUrlPrefix()` 的返回值。

---

## 12. License

> 本仓库用于学习与研究目的，使用前请自行确认相关组件的开源许可（JPBC、FAME 等）。
