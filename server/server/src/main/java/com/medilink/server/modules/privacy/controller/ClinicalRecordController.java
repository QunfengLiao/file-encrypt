package com.medilink.server.modules.privacy.controller;

import com.medilink.core.response.R;
import com.medilink.server.common.utils.UserIdUtil;
import com.medilink.server.modules.privacy.po.ClinicalRecordPO;
import com.medilink.server.modules.privacy.service.ClinicalRecordService;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class ClinicalRecordController {
    private final ClinicalRecordService service;

    public ClinicalRecordController(ClinicalRecordService service) { this.service = service; }

    @PostMapping("privacy/records")
    public R<String> save(@Validated @RequestBody ClinicalRecordPO request) {
        return R.data(service.save(request, UserIdUtil.get()));
    }
}
