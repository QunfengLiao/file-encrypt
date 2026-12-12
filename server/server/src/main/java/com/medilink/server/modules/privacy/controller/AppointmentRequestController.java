package com.medilink.server.modules.privacy.controller;

import com.medilink.core.response.R;
import com.medilink.server.common.utils.UserIdUtil;
import com.medilink.server.modules.privacy.po.AppointmentRequestPO;
import com.medilink.server.modules.privacy.service.AppointmentService;
import javax.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

@RestController
@RequiredArgsConstructor
public class AppointmentRequestController {
    private final AppointmentService service;

    @GetMapping("privacy/appointment-notices")
    public R<?> notices(@RequestParam(defaultValue = "1") int page, HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-store");
        return R.data(service.notices(UserIdUtil.get(), page));
    }

    @PostMapping("privacy/appointment-requests")
    public R<?> handle(@Validated @RequestBody AppointmentRequestPO input, HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-store");
        return R.data(service.handle(input, UserIdUtil.get()));
    }
}
