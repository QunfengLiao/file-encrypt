package com.medilink.server.modules.user.admin.PO;

import io.swagger.annotations.ApiModel;
import io.swagger.annotations.ApiModelProperty;
import lombok.Data;
import org.hibernate.validator.constraints.Length;

import javax.validation.constraints.NotBlank;
import javax.validation.constraints.Pattern;
import java.io.Serializable;

/**
 * 注册用户参数实体对象
 */
@Data
@ApiModel(value = "属性增加实体")
public class AttributePO {
    @ApiModelProperty(value = "属性名称", required = true)
    @NotBlank(message = "属性名称不能为空")
    @Length(min = 1, max = 16, message = "请输入1-16位属性名称")
    private String attributeName;

    @ApiModelProperty(value = "属性值", required = true)
    @NotBlank(message = "属性值不能为空")
    @Length(min = 1, max = 16, message = "请输入1-16位属性值")
    private String attributeValue;
}
