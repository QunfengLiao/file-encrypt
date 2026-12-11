package com.medilink.server.modules.privacy.po;

import javax.validation.constraints.Min;
import javax.validation.constraints.NotNull;
import javax.validation.constraints.Pattern;
import javax.validation.constraints.Size;
import lombok.Data;

@Data
public class ClinicalRecordPO {
    public enum Operation { IMPORT, INVALIDATE }

    @NotNull
    private Operation op;
    private String recordId;
    private String hospitalId;
    @Size(max = 64)
    private String patientNo;
    @Size(max = 64)
    private String sourceRecordNo;
    @Min(1)
    private Integer versionNo;
    @Pattern(regexp = "[0-9a-f]{64}", message = "原件摘要须为小写 SHA-256")
    private String contentHash;
    @Size(max = 64)
    private String sourceObjectRef;
}
