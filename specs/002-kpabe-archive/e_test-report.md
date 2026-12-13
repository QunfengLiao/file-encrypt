# 方案二 · 病历归档与授权调阅 · 测试报告

[功能索引](../README.md)  /  [现状调研](a_research.md) → [需求规格](b_spec.md) → [实施方案](c_plan.md) → [任务清单](d_tasks.md) → **测试报告** → [审查报告](f_review.md)

## 2026-12-13 本机验收

在 Windows 上从 `main` 的 `378c894` 创建 `feat/kpabe_design`。使用本地院端、医疗云、两个 MySQL 库、Redis、RocketMQ、Vite 和 Electron。测试仅使用合成病历。演示步骤见[本地运行](../../LOCAL-RUN.md#archive)，已知限制见[审查记录](f_review.md)。

## 验收对照

| [标准](b_spec.md#acceptance) | 实测结果 | 证据 |
| --- | --- | --- |
| 1 · 单次加密 | 同一来源同一版本不能重复归档。新增授权、本人调阅和撤销后，云库正文密文的 SHA-256 未变。 | [双服务测试](../../scripts/test-archive.mjs) |
| 2 · 患者授权 | 医生申请后由患者选定版本签署，患者也可直接指定医生。待确认记录不含版本标识和授权凭据。拒绝、重复审批、换用另一把签名密钥、到期、离岗和交付前撤销均阻止相应操作。其他授权仍可用。 | [双服务测试](../../scripts/test-archive.mjs) |
| 3 · 恢复原件 | 实际 Electron 运行中，患者和两名医生分别打开同一份报告。另存的原件逐字节一致。另用双服务测试完整恢复 8 MiB 随机文件，客户端拒绝多一个字节的输入。匹配和客户端操作报告 0 个配对项，云端转换为 3 个。 | [桌面交互](../../scripts/medical-demo/archive-ui.mjs) · [密码测试](../../scripts/test-scheme-two.mjs) |
| 4 · 隔离与拒绝 | 第二名患者看不到原患者的档案，无法签署、拒绝或撤销其授权。管理员不能进入归档业务。接收人、版本或条件不符，证明或密文被改动，挑战重复使用等场景均无法完成相应步骤。 | [双服务测试](../../scripts/test-archive.mjs) · [密码测试](../../scripts/test-scheme-two.mjs) |
| 5 · 云端可见范围 | 检查云库实际密文头，未见测试患者账号、报告号、原文件名或测试医学属性。检查云侧密码程序输入，未见测试属性、明文策略或客户端私钥字段。 | [双服务测试](../../scripts/test-archive.mjs) · [密码测试](../../scripts/test-scheme-two.mjs) |
| 6 · 兼容 | 双院转诊、旧版私钥和三行密文、原有 FAME 分享、已有 PDF 下载、普通文件分页及数据库迁移通过。 | [转诊](../../scripts/test-privacy-referral.mjs) · [数据库](../../scripts/test-privacy-schema.ps1) · [列表](../../scripts/test-collection-ui.mjs) |

## 复现

在仓库根目录使用 PowerShell。按[本地运行说明](../../LOCAL-RUN.md)准备演示账号和医疗数据。密码工具需要 JDK 11 或更高版本。浏览器与桌面测试需要 Playwright，若客户端依赖未提供该模块，设置 `MEDILINK_PLAYWRIGHT_PATH` 指向本机模块目录。浏览器测试可用 `MEDILINK_CHROME_PATH` 指定 Chrome 可执行文件。涉及同一演示账号的联调脚本应依次运行，登录会替换旧会话。

```powershell
.\scripts\stop-local.ps1
.\scripts\start-local.ps1 -Build -NoDesktop
npm.cmd --prefix .\desktop-client run build
.\scripts\test-privacy-schema.ps1
node --test scripts/test-policy-builder.mjs scripts/test-policy-text-and-cipher.mjs scripts/test-share-client.mjs scripts/test-scheme-two.mjs
node --test scripts/test-archive.mjs
$env:MEDILINK_ARCHIVE_UI = '1'
try { node --test scripts/test-archive.mjs } finally { Remove-Item Env:MEDILINK_ARCHIVE_UI }
node --test scripts/test-collection-ui.mjs
node --test scripts/test-privacy-referral.mjs
node scripts/smoke-local.mjs
node scripts/smoke-share.mjs
node scripts/test-cipher-download.mjs
```

- 院端、云端、密码工具和前端构建通过。后端 Maven 打包使用 `-DskipTests`，未跑 Maven 单元测试。
- 四份策略、分享与方案二密码脚本合计 19 项通过。归档接口和 Electron 模式分别 1 项通过。桌面模式用临时用户目录，替换系统文件对话框的路径选择，保留真实加密、签名、预览、文件读写和双服务通信。
- 界面回归 10 项通过，方案一双院转诊和文件入口 2 项通过。原有本地自检、分享自检和旧密文下载通过。旧密文下载依赖已有演示分享。
- 数据库测试覆盖空库、已有库、重复安装、保留旧数据和不兼容结构时停止升级。院端共 11 张旧表和 7 张扩展表，云端 3 张表。两份院端结构脚本校验值一致。
- 方案一跨版本用例首次因缺少基线参数跳过。指定本机留存的旧版 JAR 后单独重跑，7 项全部通过，无跳过项。以下路径为此次验收使用的本机基线，未随代码提交。

```powershell
$env:MEDILINK_S1_BASELINE_JAR = (Resolve-Path '.local/cipher-verification/s1-three-row-baseline.jar').Path
try { node --test scripts/test-scheme-one.mjs } finally { Remove-Item Env:MEDILINK_S1_BASELINE_JAR }
```
