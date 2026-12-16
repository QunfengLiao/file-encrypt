package com.medilink.server.modules.user.admin.VO;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.medilink.server.modules.user.vo.UserAttributeVO;
import com.medilink.web.serializer.Date2StringSerializer;
import com.medilink.web.serializer.IdEncryptSerializer;
import io.swagger.annotations.ApiModel;
import io.swagger.annotations.ApiModelProperty;
import lombok.Data;

import java.io.Serializable;
import java.util.Date;
import java.util.List;

@ApiModel(value = "用户基本信息实体")
@Data
public class UserInfoVO implements Serializable {

    private static final long serialVersionUID = 831556981609248699L;

    @ApiModelProperty("用户ID")
    @JsonSerialize(using = IdEncryptSerializer.class)
    private Long userId;

    @ApiModelProperty("是否为当前登录管理员")
    private boolean currentUser;

    @ApiModelProperty("用户名称")
    private String username;

    @ApiModelProperty("用户角色")
    private String role;

    @ApiModelProperty("创建时间")
    @JsonSerialize(using = Date2StringSerializer.class)
    private Date createTime;

    @ApiModelProperty("更新时间")
    @JsonSerialize(using = Date2StringSerializer.class)
    private Date updateTime;

    @ApiModelProperty("用户属性集")
    private List<UserAttributeVO> attributes;
}
