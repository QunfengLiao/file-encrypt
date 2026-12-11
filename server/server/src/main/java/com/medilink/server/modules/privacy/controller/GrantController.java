package com.medilink.server.modules.privacy.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.medilink.core.response.R;
import com.medilink.server.common.annotation.LoginIgnore;
import com.medilink.server.common.utils.UserIdUtil;
import com.medilink.server.modules.privacy.po.GrantPO;
import com.medilink.server.modules.privacy.service.GrantService;
import com.medilink.server.modules.privacy.service.ReaderAccess;
import com.medilink.web.privacy.PrivacyPeer;
import lombok.RequiredArgsConstructor;
import javax.servlet.http.HttpServletResponse;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

@RestController
@RequiredArgsConstructor
public class GrantController {
    private final GrantService service;
    private final ReaderAccess readers;

    @PostMapping(value = "/privacy/grants", params = {"!service","!reader"})
    public R<JsonNode> grants(@Validated @RequestBody GrantPO input, HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-store");
        return R.data(service.handle(input, UserIdUtil.get()));
    }

    @LoginIgnore
    @PostMapping(value = "/privacy/grants", params = "service=CHECK")
    public R<JsonNode> check(
            @RequestHeader(value = PrivacyPeer.HEADER, required = false) String credential,
            @RequestBody JsonNode input) {
        return R.data(service.check(credential, input));
    }

    @PostMapping(value = "/privacy/grants", params = {"reader","!service"})
    public R<JsonNode> reader(@RequestHeader("Authorization") String login, @RequestBody JsonNode input,
                              HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-store");
        return R.data(readers.issue(UserIdUtil.get(), login, input));
    }
}
