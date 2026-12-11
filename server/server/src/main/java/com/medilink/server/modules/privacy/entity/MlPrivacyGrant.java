package com.medilink.server.modules.privacy.entity;

import com.baomidou.mybatisplus.annotation.*;
import java.time.LocalDateTime;
import lombok.Data;

@Data
@TableName("ml_privacy_grant")
public class MlPrivacyGrant {
    @TableId(type = IdType.AUTO)
    private Long id;

    private Long recordId, ownerUserId;
    private String shareCode,
            requestRef,
            requestHash,
            policyFp,
            policyMetaJson,
            manifestHash,
            status;
    private LocalDateTime createdAt, publishedAt, expiresAt;
    @TableField(exist = false)
    private int versionNo, available;
    @TableField(exist = false)
    private String sourceOrgRef, contentHash;
}
