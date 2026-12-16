package com.medilink.server.modules.share.vo;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.medilink.web.serializer.IdEncryptSerializer;
import io.swagger.annotations.ApiModel;
import io.swagger.annotations.ApiModelProperty;
import lombok.Data;

import java.io.Serializable;

@ApiModel(value = "创建分享链接的返回实体对象")
@Data
public class MlShareUrlVO implements Serializable {

    private static final long serialVersionUID = 3468789641541361147L;

    @JsonSerialize(using = IdEncryptSerializer.class)
    @ApiModelProperty("分享链接的ID")
    private Long shareId;

    @ApiModelProperty("分享链接的策略")
    private String shareStrategy;

    @ApiModelProperty("分享链接的URL")
    private String shareUrl;

    @ApiModelProperty("分享链接的状态")
    private Integer shareStatus;

}
