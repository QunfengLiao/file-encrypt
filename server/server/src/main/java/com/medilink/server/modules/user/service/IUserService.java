package com.medilink.server.modules.user.service;

import com.baomidou.mybatisplus.extension.service.IService;
import com.medilink.server.modules.user.admin.VO.AttributeInfoVO;
import com.medilink.server.modules.user.context.*;
import com.medilink.server.modules.user.entity.MlUser;
import com.medilink.server.modules.user.vo.UserInfoVO;

import java.util.List;

/**
 * @description 针对表【ml_user(用户信息表)】的数据库操作Service
 */
public interface IUserService extends IService<MlUser> {


    /**
     * 用户登录业务
     *
     * @param userLoginContext
     * @return
     */
    String login(UserLoginContext userLoginContext);

    /**
     * 用户退出登录
     *
     * @param userId
     */
    void exit(Long userId);

    /**
     * 重置用户密码
     *
     * @param resetPasswordContext
     */
    void resetPassword(ResetPasswordContext resetPasswordContext);

    /**
     * 在线修改密码
     *
     * @param changePasswordContext
     */
    void changePassword(ChangePasswordContext changePasswordContext);

    /**
     * 查询在线用户的基本信息
     *
     * @param userId
     * @return
     */
    UserInfoVO info(Long userId);


    /**
     * 检查用户密码是否为默认密码
     * @param username
     * @return
     */
    Boolean checkPasswordIsDefault(String username);

    void changeDefaultPassword(ChangePasswordContext changePasswordContext);

    List<AttributeInfoVO> attributeList(Long pageNum, Long pageSize);
}
