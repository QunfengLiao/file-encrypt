# 工程结构重构 · 审查报告

[功能索引](../README.md) · 上一篇 [测试报告](e_test-report.md)

## 本轮自查

- [R1](b_spec.md) 已核对云端 JAR，不含 Redis、RocketMQ、MyBatis 和院端应用依赖。院端 JAR 不含测试框架和代码生成器。5 份配置元数据的 18 个属性全部保留。
- [R2](b_spec.md) 已核对两个方案的源码引用。公共层不引用具体方案，方案之间没有导入对方的包。MIRACL Core 的 20 个 Java 文件与基线一致，许可证和声明随包保留。
- [R3](b_spec.md) 已执行[跨版本和双服务回归](e_test-report.md)。随桌面端提交的 FAME JAR 保留基线文件。实际重建包的所有类和资源均一致，只有 Maven 生成的构件属性文件不同。
- [R4](b_spec.md) 已更新启动和发布路径。旧源码树与新位置的本机私钥、构建缓存都在 Git 忽略范围。IDEA 的旧模块可能仍在已打开的窗口中，需要刷新 Maven 项目。

## 已解决的问题与复验边界

合并后，原锁测试会引入 RocketMQ 的自动配置。改为显式加载被测组件，缓存、锁和调度测试复用生产配置。重新执行 10 项测试均通过。当前 Windows Redis 不支持 `UNLINK`，Spring Integration 自动回退到 `DELETE`，锁测试通过。

这是本机自查。发布前仍需在对应平台运行[桌面工作流](../../.github/workflows/desktop-release.yml)，复验安装器和平台相关资源。
