# 医联分角色工作台 · 测试报告

[功能索引](../README.md)  /  [现状调研](a_research.md) → [需求规格](b_spec.md) → [实施方案](c_plan.md) → [任务清单](d_tasks.md) → **测试报告** → [审查报告](f_review.md)

**验证日期**　2026-12-13，构建从前一日晚间开始。基线为 `feat/ui-redesign` 上的 `2a0a69c` 加本次工作区改动。Windows 本机运行 MySQL 8、Redis、RocketMQ、院端 8082、云端 8083 和 Vite 3000。使用演示数据和测试账号。

## 实际结果

| 验证项 | 预期与实测 |
| --- | --- |
| 登录与范围 | [工作台接口测试](../../scripts/test-workspace.mjs) 2 项通过。未登录请求被拦截。医生附加平台角色、范围和用户编号仍收到个人数据，医院附加其他医院名仍只收到本院汇总。TA 的分组人数、资料量和有效共享数与各自合计一致 |
| 兼任与审批 | 同一医生在甲乙两院任不同科室。甲院完成入岗、驳回一次申请、再批准离岗，已办理增加 3 项，当天新增和办理均增加 3 项，待处理和在岗人数回到原值。乙院汇总不变 |
| 转诊实测 | [真实 Electron 联调](../../scripts/test-privacy-referral.mjs) 2 项通过。原码复用后发起人显示 1 项、已调阅 0 份。两名医生同码复核，各留一条历史。重复调阅的接收人显示已调阅 1 份、发起 0 项。撤销和到期后重新发布两次，再作废报告，发起方显示总计 3 项，有效 0、到期 1、已撤销 1、资料失效 1 |
| 界面回归 | [列表与工作台](../../scripts/test-collection-ui.mjs)及[任职与角色导航](../../scripts/test-security-ui.mjs)在浏览器通过 11 项。另在 Electron 通过 2 项工作台专项测试。界面专项用固定响应验证 1366 和 390 像素宽下的布局、三角色入口、趋势切换、主题、错配重试及管理端无个人列表请求 |
| 兼容性 | 成员管理、任职签发和转诊发布合计 7 项通过。登录、等待动画、策略和共享独立测试 37 项通过。基础冒烟、文件共享、旧密文下载均通过。前端和后端构建、离线原型同步检查通过 |

首次 Electron 专项运行中，医生页重载后等待公告内容超时。相同脚本单独复测通过，浏览器完整回归也通过。未确定超时原因。

## 复现入口

先按[本地运行说明](../../LOCAL-RUN.md)准备演示账号和依赖。在仓库根目录的 PowerShell 中执行。页面脚本需要可用的 Playwright 与 Chrome，可通过 `MEDILINK_PLAYWRIGHT_PATH` 和 `MEDILINK_CHROME_PATH` 指定本机路径。服务重建和真实联调会影响演示账号的现有会话。

```powershell
.\scripts\stop-local.ps1
.\scripts\start-local.ps1 -Build -NoDesktop
npm.cmd --prefix desktop-client run build
npm.cmd --prefix desktop-client run sync:prd -- --check
node --test desktop-client/tests/remembered-login.test.mjs desktop-client/tests/waiting-companion.test.mjs scripts/test-policy-builder.mjs scripts/test-policy-text-and-cipher.mjs scripts/test-share-client.mjs
node --test scripts/test-workspace.mjs
node --test --test-concurrency=1 scripts/test-collection-ui.mjs scripts/test-security-ui.mjs
$env:MEDILINK_UI_ELECTRON='1'
node --test --test-name-pattern='管理工作台|系统设置切换工作台' scripts/test-collection-ui.mjs
Remove-Item Env:MEDILINK_UI_ELECTRON
$env:MEDILINK_S1_ELECTRON_CHECK='1'
node --test --test-concurrency=1 scripts/test-privacy-referral.mjs
node --test --test-concurrency=1 scripts/test-privacy-keys.mjs scripts/test-privacy-publish.mjs scripts/test-member-ui.mjs
Remove-Item Env:MEDILINK_S1_ELECTRON_CHECK
node scripts/smoke-local.mjs
node scripts/smoke-share.mjs
node scripts/test-cipher-download.mjs
```

<a id="limits"></a>
## 验证边界

只实测本机双服务。未部署到其他主机，未做大规模数据压测或云端断网故障演练。工作台界面样例与运行日志保存在本机 `.local/ui-review/role-overview/`，不纳入版本库。
