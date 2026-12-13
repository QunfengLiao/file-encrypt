package com.medilink.server.modules.privacy.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.medilink.core.response.R;
import com.medilink.server.common.utils.UserIdUtil;
import com.medilink.server.modules.privacy.service.ArchiveService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import javax.servlet.http.HttpServletResponse;

@RestController
@RequiredArgsConstructor
public class ArchiveController {
    private final ArchiveService service;

    @PostMapping("/privacy/archive")
    public R<JsonNode> archive(@RequestBody ObjectNode request, @RequestHeader("Authorization") String login,
                               HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-store");
        return R.data(service.handle(UserIdUtil.get(), login, request));
    }
}
