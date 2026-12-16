# 医联分角色工作台 · 实施方案

[功能索引](../README.md)  /  [现状调研](a_research.md) → [需求规格](b_spec.md) → **实施方案** → [任务清单](d_tasks.md) → [测试报告](e_test-report.md) → [审查报告](f_review.md)

## 访问路径

[路由](../../desktop-client/src/router/index.js)把医生带到 `/dashboard`，医院管理员和 TA 带到 `/admin/dashboard`。三者复用[工作台](../../desktop-client/src/views/dashboard/index.vue)。医院的 `/admin/home` 仍是任职审批，TA 访问这一旧地址仍跳到 `/admin/user`。

1. 客户端通过[工作台 API](../../desktop-client/src/api/workspace/index.js)调用 `GET /workspace/overview`。请求无需角色、医院或用户参数。[控制器](../../server/hospital-server/src/main/java/com/medilink/server/modules/workspace/controller/WorkspaceController.java)从登录上下文读取用户标识，设置 `Cache-Control: no-store`。
2. [统计服务](../../server/hospital-server/src/main/java/com/medilink/server/modules/workspace/service/WorkspaceOverviewService.java)在院端只读事务内查询 `ml_user.role`。仅 `user`、`hospital_admin`、`admin` 分别进入 `personal`、`hospital`、`platform`。未知角色、无绑定或绑定多家医院的医院管理员均拒绝访问。全平台汇总由 TA 角色授权，在各运行配置下规则一致。
3. 返回 `scope`、`asOf`、`totals`、`trend` 和相应图表序列。沿用 `networkAvailable`，仅平台为真。医生不返回医院和科室分布数据，医院不返回临床资料或共享汇总。客户端按当前角色校验 `scope` 后渲染。
4. 仅医生另取本人资料目录，过滤文件夹和加密副本后按更新时间倒序展示前三份。管理员无须加载个人资料、共享列表或调阅明细。

## 指标的来源

| 统计 | 数据与规则 |
| --- | --- |
| 资料数量与构成 | `ml_user_file` 关联 `ml_file`，过滤回收站、文件夹与加密副本。医生限定本人。按文件类型分组，趋势按资料创建日汇总 |
| 发起的共享 | `ml_share.create_user` 与已发布的 `ml_privacy_grant.owner_user_id` 分别统计为 `fileShares`、`reportShares`。合计为 `shares`，状态分为有效、到期、撤销和资料失效。文件共享按现存记录计，转诊排除未确认发布的预留码 |
| 接收的文件共享 | `received` 取本人的 `ml_share_to` 与现存 `ml_share` 关联数。工作台只读，旧文件共享在接收列表补登记的邀请会在下一次刷新时计入 |
| 已调阅病历 | `opened` 统计云端本人方案一成功调阅历史。唯一维度为主体、共享码和报告版本，保留成功历史的计数，即使共享后来失效 |
| 本院名册与在岗 | `doctors` 复用[名册条件](../../server/hospital-server/src/main/resources/mappers/privacy/MlAppointmentRequestMapper.xml)查询本院账号属性或曾在本院获批的医生。`onDuty` 和科室分布取 `ml_key_version` 中方案一有效且未过期的医生任职，以 MySQL 8 的 `JSON_TABLE` 从同一组提取医院和科室，按科室及全院分别去重 |
| 审批与变更 | `ml_appointment_request.hospital` 限定绑定医院。`pending`、`approved`、`rejected` 按状态计数，`handled` 合计通过和驳回。仅通过记录计入 `entry`、`transfer`、`leave`、`renew`。新增按提交日、办理按决定日汇总 |
| 平台分布 | 沿用账号属性归属，每个协作账号计一人。多医院或多科室属性各取名称排序首项，缺失归入「未配置」，不增加医院和科室总数。医院分布可切换成员数、原始资料数或有效共享数 |

趋势按上海自然日生成含当天的连续 30 天，空日补零。文件与文件共享沿用本地时间，任职与转诊的 UTC 时间换算后归日。页面切换 7 天与 30 天时复用同一份响应。

## 调阅统计与部署

仅个人分支在院端事务结束后由 [GrantService](../../server/hospital-server/src/main/java/com/medilink/server/modules/privacy/service/GrantService.java)取得本人最新密钥版本对应的匿名标识，调用已认证的 [CloudPackages](../../server/privacy-cloud/src/main/java/com/medilink/cloud/CloudPackages.java)。内部 `POST /privacy/packages` 增加 `OPEN_COUNT`，对 `ml_cloud_open_history` 按主体和 `CPABE_S1` 计数，只返回数字。无版本时计零，云端调用失败时保留院端指标，调阅数标记为未知。

按云端、院端、桌面端顺序更新。无建表、数据迁移、密码算法或 IPC 改动。需要回退界面时保留服务端的身份限制，旧客户端无法识别新增图表时优先关闭统计入口，避免重新开放旧的跨院查询。
