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

@ApiModel(value = "属性基本信息实体")
@Data
public class AttributeInfoVO implements Serializable {

    private static final long serialVersionUID = 831556981609248699L;

    @ApiModelProperty("属性ID")
    @JsonSerialize(using = IdEncryptSerializer.class)
    private Long attributeId;

    @ApiModelProperty("属性名称")
    private String attributeName;

    @ApiModelProperty("属性值")
    private String attributeValue;

    @ApiModelProperty("创建时间")
    @JsonSerialize(using = Date2StringSerializer.class)
    private Date createTime;
}
