package com.medilink.server.modules.privacy.service;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import javax.validation.constraints.Min;
import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;
import org.springframework.validation.annotation.Validated;

@Data
@Component
@Validated
@ConfigurationProperties("medilink.s1")
public class SchemeOneConfig {
    /** TA 管理员的不可变账号 ID 与可管理医院，由可信部署配置。 */
    private Map<Long,List<String>> adminHospitals = new HashMap<>();
    private String jar = "medilink-cpabe-s1.jar";
    @Min(1)
    private int validityDays = 365;
}
