package com.medilink.server.modules.user.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.io.Serializable;
import java.util.Date;

/**
 * 属性信息表
 * @TableName ml_attribute
 */
@TableName(value ="ml_attribute")
@Data
public class MlAttribute implements Serializable {

    /**
     * 属性id
     */
    @TableId(value = "attribute_id")
    private Long attributeId;

    /**
     * 属性名
     */
    @TableField(value = "attribute_name")
    private String attributeName;

    /**
     * 属性值
     */
    @TableField(value = "attribute_value")
    private String attributeValue;

    /**
     * 创建人
     */
    @TableField(value = "create_user")
    private Long createUser;

    /**
     * 创建时间
     */
    @TableField(value = "create_time")
    private Date createTime;
}
