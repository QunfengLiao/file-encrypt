package com.medilink.server.modules.privacy.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import java.util.Date;
import lombok.Data;

@Data
@TableName("ml_key_version")
public class MlKeyVersion {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long userId;
    private String subjectRef;
    private long keyNo;
    private String paramsId;
    private String status;
    private String keyMetaJson;
    private Date issuedAt;
}
