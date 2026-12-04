package com.medilink.server.modules.user.service;

import com.baomidou.mybatisplus.extension.service.IService;
import com.medilink.server.modules.user.context.QueryUserSearchHistoryContext;
import com.medilink.server.modules.user.entity.MlUserAttribute;
import com.medilink.server.modules.user.vo.UserAttributeVO;
import com.medilink.server.modules.user.vo.UserSearchHistoryVO;

import java.util.List;

/**
 * @description 针对表【ml_user_attribute(用户属性历史表)】的数据库操作Service
 */
public interface IUserAttributeService extends IService<MlUserAttribute> {

    /**
     * 根据用户ID查询属性
     *
     * @param userID
     * @return
     */
    List<UserAttributeVO> getAttributeByUserId(Long userID);
}
