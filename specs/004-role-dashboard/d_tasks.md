# 医联分角色工作台 · 任务清单

[功能索引](../README.md)  /  [现状调研](a_research.md) → [需求规格](b_spec.md) → [实施方案](c_plan.md) → **任务清单** → [测试报告](e_test-report.md) → [审查报告](f_review.md)

各项按依赖顺序列出。验收依据见[测试报告](e_test-report.md)，实现选择见[实施方案](c_plan.md)。

| 完成 | 编号 | 依赖 | 工作与完成条件 | 验证 |
| --- | --- | --- | --- | --- |
| [x] | WD-01 | 无 | 统计接口由登录身份决定范围。医生请求附加平台参数无效，医院管理员不能指定其他医院 | [角色与两院测试](../../scripts/test-workspace.mjs) |
| [x] | WD-02 | WD-01 | 医生只看个人数据。发起、接收和成功调阅各自统计，复用码与重复调阅不重复计数 | [转诊联调](../../scripts/test-privacy-referral.mjs) |
| [x] | WD-03 | WD-01 | 名册与在岗区分，按本院有效岗位汇总科室。审批和生效变更按医院归属 | [兼任、驳回和离岗](../../scripts/test-workspace.mjs) |
| [x] | WD-04 | WD-01 | 仅 TA 接收全平台分布，人数、资料量、有效共享数与分组合计一致 | [平台统计守恒](../../scripts/test-workspace.mjs) |
| [x] | WD-05 | WD-02 至 WD-04 | 复用图表并调整默认路由，保留审批、成员和属性字典入口，兼容窄屏与换色 | [工作台交互](../../scripts/test-collection-ui.mjs)、[角色导航](../../scripts/test-security-ui.mjs) |
| [x] | WD-06 | WD-05 | 运行本机双服务、浏览器与 Electron 回归，同步项目索引及角色说明 | [测试记录](e_test-report.md)、[审查结论](f_review.md) |

独立部署环境和大数据量压测尚未验证，见[验证边界](e_test-report.md#limits)。
