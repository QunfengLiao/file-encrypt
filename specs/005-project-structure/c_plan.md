# 工程结构重构 · 实施方案

[功能索引](../README.md) · 上一篇 [需求规格](b_spec.md) · 下一篇 [任务清单](d_tasks.md)

## 目录对照

| 原位置 | 当前位置 | 维护内容 |
| --- | --- | --- |
| `server/framework/core`、`web` | [common](../../server/common/pom.xml) | 两个服务共用的类型、工具、Web 与子进程通信 |
| `server/server`、其余框架适配器 | [hospital-server](../../server/hospital-server/pom.xml) | 业务、存储、缓存、锁、消息、定时任务和配置。生成器放在测试源码中 |
| `server/privacy-cloud` | [privacy-cloud](../../server/privacy-cloud/pom.xml) | 独立的云端应用，只依赖公共库和自身需要的组件 |
| `crypto-cli` 下的旧版工具与 JPBC | [fame](../../crypto/fame/pom.xml) | 旧版文件分享和 `CPABE.jar` |
| `crypto-cli/scheme-one` 下的配对库 | [vendor/miracl-core](../../crypto/vendor/miracl-core/pom.xml) | 保留既有第三方源码、许可证和声明，单独产出 Maven 构件 |
| 同一目录下的公共运算 | [abe-core](../../crypto/abe-core/pom.xml) | 编解码和共用群运算 |
| 转诊与归档实现 | [cpabe](../../crypto/cpabe/pom.xml)、[kpabe](../../crypto/kpabe/pom.xml) | 两个模块分别依赖公共层，互不引用 |
| 原密码入口 | [AbeCli](../../crypto/cli/src/main/java/com/medilink/cli/AbeCli.java) | 处理逐行 JSON，按角色和方法分发 |

## 构建与接入

从仓库根目录执行 `.\scripts\start-local.ps1 -Build -NoDesktop` 进行双服务联调。[构建脚本](../../scripts/build-local.ps1) 安装随仓库提供的 JPBC 依赖，使用 JDK 8 编译 FAME 和服务端。[双方案脚本](../../scripts/build-abe.ps1) 使用 JDK 11 或更高版本生成 `crypto/cli/target/medilink-abe.jar`。原 [build-scheme-one.ps1](../../scripts/build-scheme-one.ps1) 仍可调用。桌面打包命令见[客户端说明](../../desktop-client/README.md)。

IDEA 重新加载 [server/pom.xml](../../server/pom.xml) 与 [crypto/pom.xml](../../crypto/pom.xml)。院端调试配置使用 `medilink-hospital-server`，工作目录仍为 `server/`。服务端使用 JDK 8，双方案模块使用 JDK 11 或更高版本。启动脚本优先绑定本机 Redis 的 16379 端口，无法绑定时尝试 26379，实际端口写入本地 IDEA 配置。

外部部署如自行指定密码包路径，需将院端 `medilink.s1.jar`、云端 `MEDILINK_S1_JAR` 指向实际的双方案 JAR。保留已有的 `.local/crypto/scheme-one/`、客户端私钥和密文目录。无需重建数据库或重新签发历史私钥。
