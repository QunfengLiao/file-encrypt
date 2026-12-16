# 医联 MediLink 功能文档

每个功能目录按文件名升序排列。第一次阅读从 `a_research.md` 开始，按页首导航依次阅读 **现状调研 → 需求规格 → 实施方案 → 任务清单 → 测试报告 → 审查报告**。

| 功能 | 当前进展 | 调研 | 需求 | 方案 | 任务 | 测试 | 审查 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `001-cpabe-referral`<br>方案一 · 跨院转诊与会诊 | T01–T10 已在本机双服务验收，跨主机待验 | [现状调研](001-cpabe-referral/a_research.md) | [需求规格](001-cpabe-referral/b_spec.md) | [实施方案](001-cpabe-referral/c_plan.md) | [任务清单](001-cpabe-referral/d_tasks.md) | [测试报告](001-cpabe-referral/e_test-report.md) | [审查报告](001-cpabe-referral/f_review.md) |
| `002-kpabe-archive`<br>方案二 · 病历归档与授权调阅 | S2-01–S2-11 本机通过，支持自阅、单份授权与跨院范围筛选 | [现状调研](002-kpabe-archive/a_research.md) | [需求规格](002-kpabe-archive/b_spec.md) | [实施方案](002-kpabe-archive/c_plan.md) | [任务清单](002-kpabe-archive/d_tasks.md) | [测试报告](002-kpabe-archive/e_test-report.md) | [审查报告](002-kpabe-archive/f_review.md) |
| `003-ui-redesign`<br>桌面端 · 界面重构 | 已有样板和多角色验收记录，UI-08 暂缓 | [现状调研](003-ui-redesign/a_research.md) | [需求规格](003-ui-redesign/b_spec.md) | [实施方案](003-ui-redesign/c_plan.md) | [任务清单](003-ui-redesign/d_tasks.md) | [测试报告](003-ui-redesign/e_test-report.md) | [审查报告](003-ui-redesign/f_review.md) |
| `004-role-dashboard`<br>工作台 · 分角色统计 | 医生、医院管理员和 TA 已通过本机双服务及界面验证 | [现状调研](004-role-dashboard/a_research.md) | [需求规格](004-role-dashboard/b_spec.md) | [实施方案](004-role-dashboard/c_plan.md) | [任务清单](004-role-dashboard/d_tasks.md) | [测试报告](004-role-dashboard/e_test-report.md) | [审查报告](004-role-dashboard/f_review.md) |
| `005-project-structure`<br>服务端与密码工程重构 | 本机双服务、旧密文和 Windows 免安装目录已验证 | [现状调研](005-project-structure/a_research.md) | [需求规格](005-project-structure/b_spec.md) | [实施方案](005-project-structure/c_plan.md) | [任务清单](005-project-structure/d_tasks.md) | [测试报告](005-project-structure/e_test-report.md) | [审查报告](005-project-structure/f_review.md) |

跨功能阅读可从[两种方案的业务界定](002-kpabe-archive/a_research.md#tracks)、[转诊数据库与数据流](001-cpabe-referral/c_plan.md#model)或[前端组件替换清单](003-ui-redesign/c_plan.md)开始。[转诊交互原型](../docs/directed-referral-prd.html)保留在原路径，供离线演示与同步脚本使用。

## 新功能如何建档

1. 先查上表。同一功能继续更新原目录。独立的新功能取下一个三位编号，目录名使用小写英文和短横线，例如 `006-feature-name/`。编号分配后保持不变。
2. 按下表的完整文件名建档，保留 `a_` 到 `f_` 的阅读顺序前缀，并在上表补充一行。各文件标题标明功能和文档用途，使用相对链接关联任务、测试和审查结果。
3. 从调研和需求开始，按进度更新。没有执行的测试写“未执行”，尚未开展的审查写“待审查”。完成验证后再勾选任务并同步进展。

| 文件（按阅读顺序） | 用途 | 应记录的内容 |
| --- | --- | --- |
| `a_research.md` | 现状调研 | 当前流程、代码入口、已有能力、问题与依据 |
| `b_spec.md` | 需求规格 | 用户与场景、目标、范围、业务规则、可验证的验收标准 |
| `c_plan.md` | 实施方案 | 方案选择与理由、复用组件、接口与数据流、兼容和回退 |
| `d_tasks.md` | 任务清单 | 任务编号、依赖、完成条件、进度及对应验证记录 |
| `e_test-report.md` | 测试报告 | 日期、版本、环境、命令、预期与实测结果、失败和未测项 |
| `f_review.md` | 审查报告 | 审查范围、问题及影响、证据、待决事项与复核结论 |

## 维护约定

- 同一主题原地修订，历史实测按日期和版本追加。共用设计只维护一份，其他功能通过链接引用。
- 项目与模块的 README、[本地运行](../LOCAL-RUN.md)、[医疗演示](../MEDICAL-DEMO.md)和[客户端设计](../desktop-client/DESIGN.md)保留在原位置。
- 截图、日志与临时产物放在仓库根目录的 `.local/`。文档中仅保留必要的复现步骤和脱敏结果，不写入口令、私钥或真实医疗资料。
