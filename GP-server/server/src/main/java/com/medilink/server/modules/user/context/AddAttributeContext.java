package com.medilink.server.modules.user.context;


import com.medilink.server.modules.user.entity.MlAttribute;
import lombok.Data;

import java.util.Date;

/**
 * 用户在线增加属性值上下文信息实体
 */
@Data
public class AddAttributeContext {
    /**
     * 属性名
     */
    private String attributeName;

    /**
     * 属性值
     */
    private String attributeValue;

    /**
     * 生成用户id
     */
    private Long createUser;

    /**
     * 属性实体
     */
    private MlAttribute entity;
}
