package com.medilink.server.modules.share.vo;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.medilink.web.serializer.Date2StringSerializer;
import com.medilink.web.serializer.IdEncryptSerializer;
import io.swagger.annotations.ApiModel;
import io.swagger.annotations.ApiModelProperty;
import lombok.Data;

import java.io.Serializable;
import java.util.Date;

@ApiModel("分享链接列表结果实体对象")
@Data
public class MlShareUrlListVO implements Serializable {

    private static final long serialVersionUID = -5301645564554502650L;

    @ApiModelProperty("分享的ID")
    @JsonSerialize(using = IdEncryptSerializer.class)
    private Long shareId;

    @ApiModelProperty("分享的策略")
    private String shareStrategy;

    @ApiModelProperty("分享的URL")
    private String shareUrl;

    @ApiModelProperty("分享的状态")
    private Integer shareStatus;

    @ApiModelProperty("分享的过期类型")
    private Integer shareDayType;

    @ApiModelProperty("分享的过期时间")
    @JsonSerialize(using = Date2StringSerializer.class)
    private Date shareEndTime;

    @ApiModelProperty("分享的创建人")
    private String createUser;

    @ApiModelProperty("分享的创建时间")
    @JsonSerialize(using = Date2StringSerializer.class)
    private Date createTime;

    @ApiModelProperty("分享的文件ID")
    @JsonSerialize(using = IdEncryptSerializer.class)
    private Long fileId;

    @ApiModelProperty("分享的文件名")
    private String fileName;

    @ApiModelProperty("分享的文件类型")
    private Integer fileType;
}
