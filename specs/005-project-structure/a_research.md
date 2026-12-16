# 工程结构重构 · 现状调研

[功能索引](../README.md) · 下一篇 [需求规格](b_spec.md)

基线为 `52cdaad`。本次核对了 Maven 依赖、两套启动脚本、Electron 主进程、演示数据生成和桌面发布工作流。

- 服务端原有 27 份 POM，其中 24 份属于 `server/framework`。例如本地锁、Redis 锁和锁接口各有构建模块。这里大多是项目配置、接口和适配代码，底层库已有 Maven 依赖。
- `crypto-cli/scheme-one` 已同时承载 CP-ABE、KP-ABE、共用群运算和第三方 MIRACL Core 源码。归档实现要从方案一的包里导入共用运算。
- IDEA 会为旧模块创建空的编译输出目录。源码迁移、构建产物和运行数据需要分别处理。尤其要保留历史参数、旧私钥、密文文件及关联数据库。

实际使用场景见[跨院转诊](../001-cpabe-referral/b_spec.md)与[病历归档](../002-kpabe-archive/b_spec.md)。
