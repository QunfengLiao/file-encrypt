package com.medilink.server.modules.workspace.controller;

import com.medilink.core.response.R;
import com.medilink.server.common.utils.UserIdUtil;
import com.medilink.server.modules.privacy.service.GrantService;
import com.medilink.server.modules.workspace.service.WorkspaceOverviewService;
import javax.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class WorkspaceController {
    private final WorkspaceOverviewService service;
    private final GrantService grants;

    @GetMapping("workspace/overview")
    public R<WorkspaceOverviewService.Overview> overview(HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-store");
        long actor = UserIdUtil.get();
        WorkspaceOverviewService.Overview overview = service.getOverview(actor);
        // 院端只读事务结束后再查询云端，避免等待时占用数据库连接。
        if ("personal".equals(overview.getScope())) {
            overview.getTotals().put("opened", grants.openedCount(actor));
        }
        return R.data(overview);
    }
}
