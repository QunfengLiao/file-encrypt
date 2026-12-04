package com.medilink.server.modules.user.vo;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.medilink.web.serializer.IdEncryptSerializer;
import io.swagger.annotations.ApiModel;
import io.swagger.annotations.ApiModelProperty;
import lombok.Data;

import java.io.Serializable;

@ApiModel(value = "用户属性实体")
@Data
public class UserAttributeVO implements Serializable {
    private static final long serialVersionUID = 831516981609248699L;

    @ApiModelProperty("属性ID")
    @JsonSerialize(using = IdEncryptSerializer.class)
    private Long attributeId;

    @ApiModelProperty("属性名")
    private String attributeName;

    @ApiModelProperty("属性值")
    private String attributeValue;
}
