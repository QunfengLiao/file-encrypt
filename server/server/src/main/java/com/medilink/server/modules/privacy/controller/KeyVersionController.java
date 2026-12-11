package com.medilink.server.modules.privacy.controller;

import com.medilink.core.response.R;
import com.medilink.server.common.utils.UserIdUtil;
import com.medilink.server.modules.privacy.po.KeyVersionPO;
import com.medilink.server.modules.privacy.service.KeyVersionService;
import com.medilink.server.modules.privacy.vo.KeyVersionVO;
import javax.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

@RestController
@RequiredArgsConstructor
public class KeyVersionController {
    private final KeyVersionService service;

    @PostMapping("privacy/keys")
    public R<KeyVersionVO> keys(@Validated @RequestBody KeyVersionPO input, HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-store");
        return R.data(service.handle(input, UserIdUtil.get()));
    }
}
