package com.medilink.server.modules.user.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableName;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import lombok.Data;

import java.io.Serializable;
import java.util.Date;
/**
 * 用户属性信息表
 * @TableName ml_user_attribute
 */
@TableName(value ="ml_user_attribute")
@Data
public class MlUserAttribute implements Serializable {

    /**
     * 属性id
     */
    @TableId(value = "attribute_id", type = IdType.AUTO)
    private Long attribute_id;

    /**
     * 属性真实id
     */
    @TableField(value = "attribute_real_id")
    private Long attributeRealId;

    /**
     * 用户id
     */
    @TableField(value = "user_id")
    private Long userId;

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
