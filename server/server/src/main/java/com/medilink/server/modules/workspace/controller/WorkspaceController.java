package com.medilink.server.modules.workspace.controller;

import com.medilink.core.response.R;
import com.medilink.server.modules.workspace.service.WorkspaceOverviewService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** Subject to CommonLoginAspect, including in the local demo. */
@RestController
public class WorkspaceController {
    private final WorkspaceOverviewService service;

    public WorkspaceController(WorkspaceOverviewService service) {
        this.service = service;
    }

    @GetMapping("workspace/overview")
    public R<WorkspaceOverviewService.Overview> overview() {
        return R.data(service.getOverview());
    }
}
