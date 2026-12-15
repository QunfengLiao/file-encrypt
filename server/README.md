# server：MediLink 服务端

基于 **Spring Boot 2.2.5** 的网盘服务端（工程名 `medilink`）。负责用户/属性管理、文件存储与分片上传、分享链接与访问策略、回收站、异步事件流，以及 CP-ABE 的系统初始化和用户密钥签发。服务端只存储与分发密文，**不解密任何用户文件**。

方案二的[院端服务](server/src/main/java/com/medilink/server/modules/privacy/service/ArchiveService.java)和[医疗云服务](privacy-cloud/src/main/java/com/medilink/cloud/ArchiveCloudController.java)各自提供 `POST /privacy/archive`。院端负责账号、有效任职、医学字典、患者签名核验和密钥签发，云端只接收内部服务调用。单份授权用 `MATCH`。范围授权用 `SCREEN`，院端按患者、归档截止时间和当前版本确定候选，云端逐份匹配。两者都逐份执行 `TRANSFORM` 和 `RELEASE`。部署需同时更新两库结构和 Java 11 密码工具。参见[接口与数据流](../specs/002-kpabe-archive/c_plan.md)及[本机启动](../LOCAL-RUN.md#archive)。

启动入口：`com.medilink.server.MediLinkServerLauncher`（`server/src/main/java`）。

---

## 1. 技术栈

| 类别 | 技术 |
| --- | --- |
| 基础框架 | Spring Boot 2.2.5、Spring Cloud Hoxton.SR3、Spring Cloud Alibaba 2.2.1 |
| ORM | MyBatis-Plus 3.3.2（MySQL 8） |
| 缓存 | Redis + Caffeine（cache 模块） |
| 消息 | Spring Cloud Stream + RocketMQ（stream 模块） |
| 分布式锁 | lock-redis 模块 |
| 布隆过滤器 | bloom-filter-local 模块 |
| 存储 | storage-engine 抽象，默认本地磁盘，可切换 OSS / FastDFS |
| 文档 | Swagger2 + swagger-bootstrap-ui（`/doc.html`） |
| 代码生成 | MapStruct、Lombok |
| 安全 | JWT（jjwt）、ID 加密传输（IdUtil）、CORS 过滤器 |

---

## 2. 工程结构

`server` 是一个 Maven 多模块工程：

```
server/
├── pom.xml                    # 父 POM（聚合 framework + server）
├── framework/                 # 自研框架层（medilink-framework）
│   ├── core/                  # 常量、统一响应 R、ID 加解密、工具类
│   ├── web/                   # CORS、全局异常、HTTP 日志、CPABE 树序列化、校验器
│   ├── orm/mybatis-plus/      # MyBatis-Plus 配置
│   ├── cache/                 # cache-core / cache-caffeine / cache-redis
│   ├── schedule/              # 定时任务
│   ├── storage-engine/        # 存储引擎抽象 + storage-engine-local（本地磁盘）
│   ├── bloom-filter/          # 布隆过滤器（local）
│   ├── lock/                  # 分布式锁（lock-core / lock-local / lock-redis）
│   ├── stream/                # RocketMQ 事件流（stream-core / stream-rocketmq）
│   └── swagger2/              # 接口文档配置
├── server/                    # 业务模块（medilink-server，最终可执行 jar）
│   └── src/main/
│       ├── resources/application.yaml   # 全局配置
│       ├── resources/mappers/           # MyBatis XML
│       └── java/com/medilink/server/
│           ├── MediLinkServerLauncher.java
│           ├── common/                  # 注解、切面、缓存、拦截器、事件、定时任务、工具类
│           └── modules/                 # 业务模块
│               ├── user/      # 用户 + admin（属性管理）
│               ├── file/      # 文件管理
│               ├── recycle/   # 回收站
│               ├── share/     # 分享
│               ├── cpabe/     # CP-ABE 接口
│               └── log/       # 错误日志
└── data/                      # 运行期数据目录（见 §6）
```

---

## 3. 业务模块

### 3.1 用户 / 管理员（`modules/user`）
- 登录、登出、查询当前用户信息（含属性列表）、校验/修改密码、重置密码
- 搜索历史查询
- 属性字典查询
- **admin**：注册用户、用户列表 / 编辑（分配属性）/ 删除 / 重置密码、属性新增（单个 / 批量）/ 删除

### 3.2 文件（`modules/file`）
- 文件列表（按父目录 + 类型筛选）、创建文件夹、重命名、批量删除
- 上传：单文件、**分片上传**（`file/chunk-upload`）、查询已传分片、**合并**（`file/merge`）、**秒传**（`file/sec-upload`，MD5 identifier 去重）
- 下载、预览、文件夹树、面包屑、转移、复制、搜索
- 特殊目录：加密文件统一存放于 `parent_id = -10` 的目录

### 3.3 回收站（`modules/recycle`）
- 回收站列表、批量还原、彻底删除（通过 RocketMQ 异步物理删除）

### 3.4 分享（`modules/share`）
- 创建分享（保存访问策略字符串与**策略树 JSON**、有效期）、取消分享、分享列表
- 策略 → 树状图（`/strategy2tree`）、根据分享查询树状图（`/treemap`）
- 分享详情 / 简单详情（简单详情走布隆过滤器快速拦截）
- 下一级文件列表、保存至我的网盘、分享文件下载
- 分享给我的文件（`/share/toMe`）

### 3.5 CPABE（`modules/cpabe`）
- `GET /cpabe/getPK`：下发公钥
- `GET /cpabe/getSK`：下载当前用户私钥（SK 文件，已用用户密码 AES 加密）
- `POST /cpabe/saveCipher`：保存文件密文 CT
- `GET /cpabe/getCipher`：获取密文 CT
- `GET /cpabe/getStrategy`：查询分享的访问策略树

### 3.6 日志（`modules/log`）
- 错误日志表（`ml_error_log`），通过异步事件落库

### 3.7 分角色工作台（`modules/workspace`）

- `GET /workspace/overview` 要求登录，由服务端查当前账号的角色和医院。医生返回 `personal`，医院管理员返回 `hospital`，仅 TA 返回 `platform`。三者均禁止缓存。
- 仅个人工作台通过已有的云端受信通道查询成功调阅份数。更新时先部署支持 `OPEN_COUNT` 的云端，再更新院端和客户端。无需改表。
- [统计字段、数据来源与兼容性](../specs/004-role-dashboard/c_plan.md) · [本地验证](../specs/004-role-dashboard/e_test-report.md)

---

## 4. 环境依赖

| 依赖 | 说明 |
| --- | --- |
| JDK 8 / Maven 3.x | 构建运行 |
| MySQL 8 | 库 `medilink`（执行 `server/fileEncryptSystem.sql` 或根目录同名脚本初始化） |
| Redis | 默认 `127.0.0.1:6379`，database 1 |
| RocketMQ | 默认 Namesrv `127.0.0.1:9876`（Spring Cloud Stream binder） |

> 代码中 `pom.xml` 默认启用 Redis 缓存 / Redis 锁 / RocketMQ 流；若不需要可注释相应依赖并关闭对应自动配置。

---

## 5. 构建与运行

### 5.1 初始化数据库

```bash
mysql -uroot -p < fileEncryptSystem.sql
```

### 5.2 构建

```bash
cd server
mvn clean package -DskipTests
```

产物：`server/target/medilink-server.jar`。

### 5.3 运行

```bash
java -jar server/target/medilink-server.jar
```

启动成功日志：

```
MediLink server started at: http://127.0.0.1:8082
MediLink server's doc started at: http://127.0.0.1:8082/doc.html
MediLink server has started successfully!
```

> 运行目录需要 `data/` 可写（用于生成/读写 CP-ABE 密钥与密文）。

---

## 6. 运行期数据目录（`data/`）

服务启动后自动在 `user.dir/data` 下维护以下数据：

| 路径 | 说明 |
| --- | --- |
| `data/CPABEConfig/group.properties` | JPBC Type A 配对参数（随仓库提供） |
| `data/pk.properties` | CP-ABE 公钥（AES 加密存储） |
| `data/msk.properties` | CP-ABE 主私钥（AES 加密存储，**请妥善保管**） |
| `data/SK/<userId>.properties` | 各用户私钥（用各自密码 AES 加密） |
| `data/CT/<fileId>.properties` | 各文件的 CP-ABE 密文 |

物理文件由本地存储引擎存放于用户主目录 `~/medilink`（`framework/core` 的 `FileUtils.generateDefaultStoreFileRealPath()`），可通过配置 `medilink.storage.engine.local.root-file-path` / `root-file-chunk-path` 修改；分片存于 `~/medilink/chunks`（过期分片由定时任务清理）。

---

## 7. 关键配置（`server/src/main/resources/application.yaml`）

| 配置 | 默认 | 说明 |
| --- | --- | --- |
| `server.port` | `8082` | 服务端口 |
| `spring.datasource.username/password/url` | 用户名 `root`、环境变量 `MEDILINK_DB_PASSWORD`、`jdbc:mysql://127.0.0.1:3306/medilink` |
| `spring.redis.host/database` | `127.0.0.1` / `1` | Redis |
| `spring.cloud.stream.rocketmq.binder.name-server` | `127.0.0.1:9876` | RocketMQ Namesrv |
| `spring.servlet.multipart` | 最大 3072MB | 上传大小上限 |
| `medilink.server.share-prefix` | `127.0.0.1:8080/share/` | 分享链接前缀 |
| `medilink.bloom.filter.local.items` | `SHARE_SIMPLE_DETAIL` | 分享简单详情布隆过滤器（预期 1 千万、fpp 0.01） |
| `swagger2.show` | `true` | 接口文档开关 |
| `logging.file` | `${user.home}/logs/medilink-server/...` | 运行日志 |

---

## 8. 核心机制说明

### 8.1 CP-ABE 初始化与密钥签发
- 启动时 `SystemInitializer` 检查 `pk/msk` 是否存在，不存在则用 `data/CPABEConfig/group.properties` 生成公钥与主私钥（`CPABEUtil.initCPABE`）。
- 管理员创建 / 编辑用户分配属性后，服务端 `CPABEUtil.keygen` 按用户属性生成 SK，并用**用户密码 AES-128 加密**后落盘 `data/SK/<userId>.properties`。
- 客户端登录时下载 SK 并在本地用密码解锁，因此服务端无法独立解密。

### 8.2 文件去重与分片
- 上传前客户端计算文件 MD5 作为 `identifier`，先调 `/file/sec-upload` 尝试秒传（同 identifier 命中则直接建立用户文件记录）。
- 大文件走 `simple-uploader` 分片：分片记录在 `ml_file_chunk`，全部传完后调 `/file/merge` 合并并清理过期分片。

### 8.3 异步事件流（RocketMQ）
- 事件模型：`common/event`（发布）→ `common/stream`（Spring Cloud Stream binding，Topic 如 `deleteFileTopic` / `fileRestoreTopic` / `physicalDeleteFileTopic` / `userSearchTopic` / `errorLogTopic`）→ `common/listenner`（处理）。
- 典型场景：删除/还原/物理删除文件、写入搜索历史、记录错误日志，均通过异步消息解耦。

### 8.4 缓存与布隆过滤器
- 用户信息、分享详情等热点数据走 Redis 缓存（`modules/user/service/cache`、`modules/share/service/cache`）。
- 分享简单详情接口先经布隆过滤器快速拦截不存在的分享，减少无效 DB 查询；启动时与定时任务会重建布隆过滤器（`RebuildShareSimpleDetailBloomFilterTask`）。

### 8.5 安全
- 除 `@LoginIgnore` / `@AdminLoginIgnore` 标记的接口外，统一由切面校验 JWT（`CommonLoginAspect` / `AdminLoginAspect`）。
- 分享相关接口通过 `ShareCodeAspect` 校验分享码 / 分享链接上下文（`ShareIdUtil`）。
- 对外传输的 ID（fileId / userId / shareId）均由 `IdUtil` 加密混淆。

---

## 9. API 一览（前缀 `http://127.0.0.1:8082`）

| 模块 | 方法/路径 | 说明 |
| --- | --- | --- |
| user | POST `/user/login` | 登录（返回 JWT） |
| user | GET `/user/` | 当前用户信息（含属性、根目录 ID） |
| user | GET `/user/checkDefaultPassword` | 是否默认密码 |
| user | POST `/user/exit` / `/user/password/reset` / `/user/password/change` / `/user/password/changeDefault` | 登出 / 重置 / 修改 / 修改默认密码 |
| user | GET `/user/attribute/list` | 属性字典分页 |
| admin | POST `/admin/register` | 注册用户 |
| admin | GET `/admin/user/list` · POST `/admin/user/edit` · GET `/admin/user/delete` · GET `/admin/user/reset/password` | 用户管理 |
| admin | POST `/admin/attribute/add` · POST `/admin/attribute/add/batch` · GET `/admin/attribute/delete` | 属性管理 |
| file | GET `/files` | 文件列表 |
| file | POST `/file/folder` · PUT `/file` · DELETE `/file` | 新建文件夹 / 重命名 / 删除 |
| file | POST `/file/upload` · POST `/file/chunk-upload` · GET `/file/chunk-upload` · POST `/file/merge` · POST `/file/sec-upload` | 上传体系 |
| file | GET `/file/download` · GET `/file/preview` | 下载 / 预览 |
| file | GET `/file/folder/tree` · GET `/file/breadcrumbs` · POST `/file/transfer` · POST `/file/copy` · GET `/file/search` | 树 / 面包屑 / 转移 / 复制 / 搜索 |
| recycle | GET `/recycles` · PUT `/recycle/restore` · DELETE `/recycle` | 回收站 |
| share | POST `/share` · DELETE `/share` · GET `/shares` · GET `/share/toMe` | 分享创建/取消/我的分享/分享给我 |
| share | GET `/share` · GET `/share/simple` · GET `/share/file/list` · POST `/share/save` · GET `/share/file/download` | 详情/子文件/保存/下载 |
| share | GET `/strategy2tree` · GET `/treemap` | 策略转树 / 树状图 |
| cpabe | GET `/cpabe/getPK` · GET `/cpabe/getSK` | 公钥 / 私钥下载 |
| cpabe | POST `/cpabe/saveCipher` · GET `/cpabe/getCipher` | 密文存取 |
| cpabe | GET `/cpabe/getStrategy` | 分享策略查询 |

> 完整参数与返回值见 `http://127.0.0.1:8082/doc.html`。

---

## 10. 常见问题

**Q1：启动报 RocketMQ 连接失败？**
需先启动 RocketMQ Namesrv（及 Broker，默认 `127.0.0.1:9876`），或注释 `stream` 相关依赖与 `@EnableBinding(PanChannels.class)`。

**Q2：数据库连接失败？**
确认已执行 `fileEncryptSystem.sql` 创建库 `medilink`，并修改 `application.yaml` 中的账号密码。

**Q3：`data/` 目录下的密钥能否删除？**
`pk/msk` 一旦生成不要删除（删除会导致所有用户 SK 与密文无法解密）；若要全新初始化，请同时清空 `data/SK` 与 `data/CT`。

**Q4：如何修改分享链接域名？**
修改 `application.yaml` 的 `medilink.server.share-prefix`。
