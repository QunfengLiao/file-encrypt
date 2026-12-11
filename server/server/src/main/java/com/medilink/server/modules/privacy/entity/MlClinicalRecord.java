package com.medilink.server.modules.privacy.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

@Data
@TableName("ml_clinical_record")
public class MlClinicalRecord {
    @TableId(type = IdType.AUTO)
    private Long id;
    private String schemeType;
    private String patientNo;
    private String sourceOrgRef;
    private String sourceRecordNo;
    private Integer versionNo;
    private String contentHash;
    private Integer available;
    private Long ownerUserId;
    private String sourceObjectRef;
}
