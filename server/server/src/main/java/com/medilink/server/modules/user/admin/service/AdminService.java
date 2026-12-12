package com.medilink.server.modules.user.admin.service;

import com.medilink.server.modules.user.admin.VO.AttributeInfoVO;
import com.medilink.server.modules.user.admin.VO.UserInfoVO;
import com.medilink.server.modules.user.context.AddAttributeContext;
import com.medilink.server.modules.user.context.UserRegisterContext;
import com.medilink.server.modules.user.context.UserUpdateContext;
import com.medilink.server.modules.user.po.UserRegisterPO;

import java.util.List;

public interface AdminService {

    /**
     * 用户注册业务
     *
     * @param userRegisterContext
     * @return
     */
    Long register(UserRegisterContext userRegisterContext);

    List<UserInfoVO>  userList(Long pageNum, Long pageSize);

    void updateUser(UserUpdateContext userUpdateContext);

    void deleteUsers(List<Long> userIds);

    void resetPassword(Long userId);

    void addAttribute(AddAttributeContext attributeContext);

    void deleteAttribute(Long attributeId);
}
