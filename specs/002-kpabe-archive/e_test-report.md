# 方案二 · 病历归档与授权调阅 · 测试报告

[功能索引](../README.md)  /  [现状调研](a_research.md) → [需求规格](b_spec.md) → [实施方案](c_plan.md) → [任务清单](d_tasks.md) → **测试报告** → [审查报告](f_review.md)

<a id="range-check"></a>
## 2026-12-15 发布前复核

Windows 本机运行院端、医疗云和两库，使用两家模拟医院、临时账号与合成病历。下列结果按[验收标准](b_spec.md#acceptance)记录。

| 场景 | 实测结果 |
| --- | --- |
| [范围授权](../../scripts/medical-demo/archive-range.mjs) | 8 份报告中有 4 份候选，命中心电图第 2 版与截止时刻归档的心脏超声。两份报告的来源医院不同，文件名和内容均与原件一致。 |
| 状态变更 | 没有符合条件的报告时返回空清单。部分解密后撤销会阻止交付，另一份授权仍可用。截止后归档第 3 版，旧清单无法打开第 2 版，重新筛选只剩超声。 |
| [单份授权](../../scripts/test-archive.mjs) | 复测原件恢复、8 MiB 上限、拒绝、授权到期、任职失效和重复审批。 |
| [Electron 交互](../../scripts/medical-demo/archive-ui.mjs) | 开发版与本机打包后的 Windows 客户端均通过。患者本人可自阅。对单份和多份分别操作患者主动授权及医生申请后患者审批。两个接收人均能打开获准的报告，另存原件与上传内容逐字节一致。 |
| [数据库升级](../../scripts/test-privacy-schema.ps1) | 独立 MySQL 实例 7 组检查通过，覆盖旧单份记录、授权和密文链接保留，重复执行不扩大授权。 |
| [安装版检查](../../desktop-client/tests/packaged.electron.mjs) | 本机打包版通过登录页加载和刷新、归档接口检查、文件加解密及转诊报告摘要。另用包内 Java 和 JAR 运行方案二协议测试，确认签名、转换及正文恢复。 |

复测时 Windows 保留了端口 3000，开发版临时将测试窗口的请求转到本机 Vite 端口 15173。安装版直接加载包内页面。院端和医疗云使用 8082 与 8083，服务端构建跳过 Maven 单元测试。本机结果不涵盖跨主机部署或其他操作系统与双服务的完整联调。

### 复测安装版

先按[本地运行说明](../../LOCAL-RUN.md#archive)启动同版本的院端和医疗云，准备演示账号。按[构建说明](../../desktop-client/README.md#desktop-release)打包，准备 Playwright 或设置 `MEDILINK_PLAYWRIGHT_PATH`。在仓库根目录执行以下示例，安装路径可替换为实际的客户端可执行文件。保持两轮桌面测试串行。

```powershell
$env:MEDILINK_PACKAGED_EXE = (Resolve-Path 'desktop-client/dist-electron/win-unpacked/MediLink.exe').Path
try {
    node --test desktop-client/tests/packaged.electron.mjs
    $env:MEDILINK_ARCHIVE_UI = '1'
    Remove-Item Env:MEDILINK_ARCHIVE_RANGE -ErrorAction SilentlyContinue
    node --test scripts/test-archive.mjs
    $env:MEDILINK_ARCHIVE_RANGE = '1'
    node --test scripts/test-archive.mjs
} finally {
    Remove-Item Env:MEDILINK_ARCHIVE_RANGE, Env:MEDILINK_ARCHIVE_UI, Env:MEDILINK_PACKAGED_EXE -ErrorAction SilentlyContinue
}
```

## 2026-12-14 范围授权与单份调阅复测

在 Windows 本机启动院端、医疗云、密码程序和 Electron，使用两家模拟医院及临时账号。两次归档截止时间相同的签署分别走申请审批、主动授权。两条路径都从 8 份合成报告中选出心电图第 2 版和恰在截止时刻归档的心脏超声。另一名患者、旧版和两份晚归档的报告不进入候选。胃镜和冠脉造影不满足医学条件。两份文件逐字节恢复。

部分解密后撤销会阻止该授权交付，另一份授权仍有效。清单生成后归档心电图第 3 版，原清单的第 2 版调阅被拒绝，重新筛选仅得到超声报告。另测空清单。两种模式的桌面实测均通过，单份授权还复测了 8 MiB 原件、授权过期和任职失效。迁移测试覆盖保留既有授权、密文链接及重复执行。原有转诊、普通共享和旧密文下载检查通过。

沿用下节的本机环境。以下命令在仓库根目录分次执行，各轮使用临时用户，结束后清理本次新增记录。计时输出仅在设置相应环境变量时生成，请选择新的输出目录。范围计时的每个规模有 2 份命中，预热 1 轮、正式计时 10 轮。调阅单份时交替处理两个版本，每个版本预热 1 次、实测 10 次。

```powershell
$dest = Join-Path $env:TEMP ('medilink-check-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Path $dest | Out-Null
$env:MEDILINK_SINGLE_REPORT = Join-Path $dest 'single_timings.csv'
node --test scripts/test-archive.mjs
Remove-Item Env:MEDILINK_SINGLE_REPORT
$env:MEDILINK_ARCHIVE_RANGE = '1'
$env:MEDILINK_SCOPE_REPORT = Join-Path $dest 'range_timings.csv'
node --test scripts/test-archive.mjs
Remove-Item Env:MEDILINK_SCOPE_REPORT
$env:MEDILINK_ARCHIVE_UI = '1'
node --test scripts/test-archive.mjs
Remove-Item Env:MEDILINK_ARCHIVE_RANGE
node --test scripts/test-archive.mjs
Remove-Item Env:MEDILINK_ARCHIVE_UI
```

范围截图见本机 `.local/ui-preview/archive-range/`。场景和逐字节断言见[范围测试](../../scripts/medical-demo/archive-range.mjs)及[桌面测试](../../scripts/medical-demo/archive-ui.mjs)。此轮未测多机网络及多副本部署。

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
