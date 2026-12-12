package com.medilink.server.modules.privacy.service;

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
    private String jar = "medilink-cpabe-s1.jar";
    @Min(1)
    private int validityDays = 365;
}
