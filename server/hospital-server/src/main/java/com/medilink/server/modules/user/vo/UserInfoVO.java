package com.medilink.server.modules.user.vo;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.medilink.web.serializer.IdEncryptSerializer;
import io.swagger.annotations.ApiModel;
import io.swagger.annotations.ApiModelProperty;
import lombok.Data;

import java.io.Serializable;
import java.util.List;

@ApiModel(value = "用户基本信息实体")
@Data
public class UserInfoVO implements Serializable {

    private static final long serialVersionUID = 831556981609248699L;

    @ApiModelProperty("用户名称")
    private String username;

    @ApiModelProperty("用户角色")
    private String role;

    @ApiModelProperty("用户根目录的加密ID")
    // 放回的结果id应该是加密的
    @JsonSerialize(using = IdEncryptSerializer.class)
    private Long rootFileId;

    @ApiModelProperty("用户根目录名称")
    private String rootFilename;

    @ApiModelProperty("用户属性集")
    private List<UserAttributeVO> attributes;
}
