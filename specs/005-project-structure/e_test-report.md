# 工程结构重构 · 测试报告

[功能索引](../README.md) · 上一篇 [任务清单](d_tasks.md) · 下一篇 [审查报告](f_review.md)

2026-12-16 在 Windows 本机验证。基线为 `52cdaad`，使用本机演示数据与合成文件。构建与测试分开执行。

| 验收项 | 结果 |
| --- | --- |
| 服务端构建 | JDK 8 在干净源码目录执行 `mvn -f server/pom.xml clean package -DskipTests` 通过，生成两个服务 JAR、15 份 Mapper XML 和 3 个 MapStruct 转换实现 |
| 密码工程 | 安装 JPBC 后，JDK 11 聚合构建通过。JDK 17 执行 `mvn -f crypto/pom.xml -pl cli -am clean package` 通过，原构建脚本入口也通过 |
| 组件测试 | 本地布隆过滤器、Caffeine、Redis 缓存、本地锁、Redis 锁和定时任务共 10 项通过。Redis 测试使用独立的空闲 15 号库，结束后核对本次写入的两项缓存已清理 |
| 本地启动 | `.\scripts\start-local.ps1 -Build -NoDesktop` 通过。16379 不可绑定，回退到 26379。再次启动复用相同 7 个进程，测试结束后已按脚本停止 |
| 客户端 | Vite 构建通过。策略编辑、文本与密文、共享、分角色工作台、记住登录和等待动画共 39 项通过 |
| 旧版文件分享 | [本地冒烟](../../scripts/smoke-local.mjs)、[分享回归](../../scripts/smoke-share.mjs)、[已有密文下载](../../scripts/test-cipher-download.mjs) 均通过。跨用户文件内容一致，条件不符时未输出明文 |
| 密码协议 | [方案一](../../scripts/test-scheme-one.mjs)和[方案二](../../scripts/test-scheme-two.mjs)合跑 8 项通过，含旧版转诊私钥和密文。另用旧工具生成归档并签发授权，新工具完成调阅和正文校验 |
| 转诊 | [报告](../../scripts/test-privacy-records.mjs)、[换钥](../../scripts/test-privacy-keys.mjs)、[发布](../../scripts/test-privacy-publish.mjs)和[桌面调阅](../../scripts/test-privacy-referral.mjs)共 6 项通过，覆盖同码调阅、审批、调岗、撤销与作废 |
| 归档 | [归档回归](../../scripts/test-archive.mjs)分别验证单份和范围授权，每种方式都执行接口和 Electron 两条路径 |
| Windows 桌面包 | `npm run dist -- --dir` 解压签名工具时受系统符号链接权限限制。仅本次用 `electron-builder --publish never --dir --config.win.signAndEditExecutable=false` 构建，随后[随包运行测试](../../desktop-client/tests/packaged.electron.mjs)通过 |

## 复验说明

转诊和归档的旧包回归分别设置 `MEDILINK_S1_BASELINE_JAR` 和 `MEDILINK_S2_BASELINE_JAR` 指向基线可执行 JAR。归档脚本用 `MEDILINK_ARCHIVE_RANGE=1` 启用范围授权，用 `MEDILINK_ARCHIVE_UI=1` 启用桌面流程。桌面测试需要本地 Electron 和 Playwright。

未执行全部历史业务 JUnit 用例、跨主机部署、Windows 正式安装器、macOS 或 Linux 打包。
