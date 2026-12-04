package com.medilink.server.modules.user.context;

import com.medilink.server.modules.user.entity.MlUser;
import com.medilink.server.modules.user.entity.MlUserAttribute;
import lombok.Data;

import java.io.Serializable;
import java.util.List;

/**
 * 用户注册业务的上下文实体对象
 */
@Data
public class UserUpdateContext implements Serializable {

    private static final long serialVersionUID = -4835860208501507531L;

    /**
     * 用户id
     */
    private Long userId;

    /**
     * 用户名
     */
    private String username;

    /**
     * 角色
     */
    private String role;

//    /**
//     * 密码
//     */
//    private String password;

    /**
     * 用户实体对象，用于存储数据库，包括 salt、加密后的password 等
     * 创建这个对象属性的原因是，包括不同的字段、且值需要加密
     */
    private MlUser entity;

    /**
     * 用户包含的属性id列表
     */
    private List<Long> attributeID;

    /**
     * 添加的属性实体
     */
    private List<MlUserAttribute> addAttributeEntityS;
}
