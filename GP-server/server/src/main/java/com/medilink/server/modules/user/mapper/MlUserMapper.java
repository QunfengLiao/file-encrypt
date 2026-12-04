package com.medilink.server.modules.user.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.medilink.server.modules.user.entity.MlUser;
import org.apache.ibatis.annotations.Param;

/**
 * @description 针对表【ml_user(用户信息表)】的数据库操作Mapper
 * @Entity com.medilink.server.modules.user.entity.MlUser
 */
public interface MlUserMapper extends BaseMapper<MlUser> {

    /**
     * 通过用户名称查询用户设置的密保问题
     *
     * @param username
     * @return
     */
    String selectQuestionByUsername(@Param("username") String username);

}
