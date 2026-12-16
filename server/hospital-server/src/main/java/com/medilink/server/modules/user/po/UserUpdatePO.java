package com.medilink.server.modules.user.po;

import io.swagger.annotations.ApiModel;
import io.swagger.annotations.ApiModelProperty;
import lombok.Data;

import javax.validation.constraints.NotBlank;
import javax.validation.constraints.AssertTrue;
import javax.validation.constraints.Pattern;
import java.io.Serializable;
import java.util.List;

/**
 * 注册用户参数实体对象
 */
@Data
@ApiModel(value = "用户注册参数")
public class UserUpdatePO implements Serializable {

    private static final long serialVersionUID = -5521427813609988931L;

    @ApiModelProperty(value = "用户id", required = true)
    @NotBlank(message = "用户id不能为空")
    private String userid;

    @ApiModelProperty(value = "用户名", required = true)
    @NotBlank(message = "用户名不能为空")
    @Pattern(regexp = "^[0-9A-Za-z]{6,16}$", message = "请输入6-16位只包含数字和字母的用户名")
    private String username;

//    @ApiModelProperty(value = "密码", required = true)
//    @NotBlank(message = "密码不能为空")
//    @Length(min = 8, max = 16, message = "请输入8-16位的密码")
//    private String password;

    @ApiModelProperty(value = "属性")
    private String role;

    @ApiModelProperty(value = "属性id", required = true)
    private List<String> attributeID;

    @AssertTrue(message = "患者不分配任职属性，其他成员至少选择一个属性")
    public boolean isValidAttributes() {
        return attributeID != null && ("patient".equals(role) == attributeID.isEmpty());
    }
}
