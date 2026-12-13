package com.medilink.server.modules.user.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.medilink.cache.core.constants.CacheConstants;
import com.medilink.core.exception.MediLinkBusinessException;
import com.medilink.core.response.ResponseCode;
import com.medilink.core.utils.IdUtil;
import com.medilink.core.utils.JwtUtil;
import com.medilink.core.utils.PasswordUtil;
import com.medilink.server.common.cache.AnnotationCacheService;
import com.medilink.server.common.utils.UserIdUtil;
import com.medilink.server.modules.cpabe.service.CPABEService;
import com.medilink.server.modules.file.constants.FileConstants;
import com.medilink.server.modules.file.service.IUserFileService;
import com.medilink.server.modules.user.admin.VO.AttributeInfoVO;
import com.medilink.server.modules.user.constants.UserConstants;
import com.medilink.server.modules.user.context.*;
import com.medilink.server.modules.user.converter.UserConverter;
import com.medilink.server.modules.file.context.CreateFolderContext;
import com.medilink.server.modules.file.entity.MlUserFile;
import com.medilink.server.modules.user.entity.MlAttribute;
import com.medilink.server.modules.user.entity.MlUser;
import com.medilink.server.modules.user.entity.MlUserAttribute;
import com.medilink.server.modules.user.mapper.MlUserMapper;
import com.medilink.server.modules.user.service.IAttributeService;
import com.medilink.server.modules.user.service.IUserAttributeService;
import com.medilink.server.modules.user.service.IUserService;
import com.medilink.server.modules.user.vo.UserAttributeVO;
import com.medilink.server.modules.user.vo.UserInfoVO;
import org.apache.commons.lang3.StringUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;

import java.io.Serializable;
import java.util.*;
import java.util.stream.Collectors;

/**
 * @description 针对表【ml_user(用户信息表)】的数据库操作Service实现
 */
@Service(value = "userService")
public class UserServiceImpl extends ServiceImpl<MlUserMapper, MlUser> implements IUserService {

    @Autowired
    private UserConverter userConverter;

    @Autowired
    private IUserFileService iUserFileService;

    @Autowired
    private CacheManager cacheManager;

    @Autowired
    private IUserAttributeService userAttributeService;

    @Autowired
    private IAttributeService iAttributeService;

    @Autowired
    private CPABEService cpabeService;

    @Autowired
    @Qualifier(value = "userAnnotationCacheService")
    private AnnotationCacheService<MlUser> cacheService;

    /**
     * 用户登录业务实现
     * <p>
     * 需要实现的功能：
     * 1、用户的登录信息校验
     * 2、生成一个具有时效性的accessToken
     * 3、将accessToken缓存起来，去实现单机登录
     *
     * @param userLoginContext
     * @return
     */
    @Override
    public String login(UserLoginContext userLoginContext) {
        checkLoginInfo(userLoginContext);
        generateAndSaveAccessToken(userLoginContext);
        String role = userLoginContext.getEntity().getRole();
        if (!UserConstants.USER_ROLE_HOSPITAL_ADMIN.equals(role) && !UserConstants.USER_ROLE_PATIENT.equals(role)) {
            generateCPABESecretKey(userLoginContext);
        }
        return userLoginContext.getAccessToken();
    }

    private void generateCPABESecretKey(UserLoginContext userLoginContext) {
        Long userId = userLoginContext.getEntity().getUserId();
        List<UserAttributeVO> attributes = userAttributeService.getAttributeByUserId(
                userId
        );

        cpabeService.generateSecretKey(attributes.stream()
                        .map(attribute -> IdUtil.encrypt(attribute.getAttributeId()))
                        .collect(Collectors.toList()),
                userId,
                userLoginContext.getPassword()
        );
    }

    /**
     * 用户退出登录
     * <p>
     * 1、清除用户的登录凭证缓存（从 redis 中清除）
     *
     * @param userId
     */
    @Override
    public void exit(Long userId) {
        try {
            Cache cache = cacheManager.getCache(CacheConstants.MEDILINK_CACHE_NAME);
            cache.evict(UserConstants.USER_LOGIN_PREFIX + userId);
        } catch (Exception e) {
            e.printStackTrace();
            throw new MediLinkBusinessException("用户退出登录失败");
        }
    }

    /**
     * 重置用户密码
     * 1、校验token是不是有效
     * 2、重置密码
     *
     * @param resetPasswordContext
     */
    @Override
    public void resetPassword(ResetPasswordContext resetPasswordContext) {
        checkForgetPasswordToken(resetPasswordContext);
        checkAndResetUserPassword(resetPasswordContext);
    }

    /**
     * 在线修改密码
     * 1、校验旧密码
     * 2、重置新密码
     * 3、退出当前的登录状态
     *
     * @param changePasswordContext
     */
    @Override
    public void changePassword(ChangePasswordContext changePasswordContext) {
        checkOldPassword(changePasswordContext);
        doChangePassword(changePasswordContext);
        exitLoginStatus(changePasswordContext);
    }

    /**
     * 查询在线用户的基本信息
     * 1、查询用户的基本信息实体
     * 2、查询用户的根文件夹信息
     * 3、拼装VO对象返回
     *
     * @param userId
     * @return
     */
    @Override
    public UserInfoVO info(Long userId) {
        MlUser entity = getById(userId);
        if (Objects.isNull(entity)) {
            throw new MediLinkBusinessException("用户信息查询失败");
        }

        MlUserFile mlUserFile = getUserRootFileInfo(userId);

        if (! Objects.equals(entity.getRole(), UserConstants.USER_ROLE_ADMIN)) {
            if (Objects.isNull(mlUserFile)) {
                throw new MediLinkBusinessException("查询用户根文件夹信息失败");
            }
        }

        List<UserAttributeVO> attributes = userAttributeService.getAttributeByUserId(userId);

        return userConverter.assembleUserInfoVO(entity, mlUserFile, attributes);
    }

    @Override
    public Boolean checkPasswordIsDefault(String username) {
        MlUser entity = getByUsername(username);
        String salt = entity.getSalt();
        String encPassword = PasswordUtil.encryptPassword(salt, UserConstants.USER_DEFAULT_PASSWORD);
        String dbPassword = entity.getPassword();
        return Objects.equals(encPassword, dbPassword);
    }

    @Override
    public void changeDefaultPassword(ChangePasswordContext changePasswordContext) {
        checkOldPassword(changePasswordContext);
        doChangePassword(changePasswordContext);
    }

    /**
     * 根据 ID 删除
     *
     * @param id 主键ID
     */
    @Override
    public boolean removeById(Serializable id) {
        return cacheService.removeById(id);
//        return super.removeById(id);
    }

    /**
     * 删除（根据ID 批量删除）
     *
     * @param idList 主键ID列表
     */
    @Override
    public boolean removeByIds(Collection<? extends Serializable> idList) {
        throw new MediLinkBusinessException("请更换手动缓存");
//        return super.removeByIds(idList);
    }

    /**
     * 根据 ID 选择修改
     *
     * @param entity 实体对象
     */
    @Override
    public boolean updateById(MlUser entity) {
        return cacheService.updateById(entity.getUserId(), entity);
//        return super.updateById(entity);
    }

    /**
     * 根据ID 批量更新
     *
     * @param entityList 实体对象集合
     */
    @Override
    public boolean updateBatchById(Collection<MlUser> entityList) {
        throw new MediLinkBusinessException("请更换手动缓存");
//        return super.updateBatchById(entityList);
    }

    /**
     * 根据 ID 查询
     *
     * @param id 主键ID
     */
    @Override
    public MlUser getById(Serializable id) {
        return cacheService.getById(id);
//        return super.getById(id);
    }

    /**
     * 查询（根据用户名查询）
     *
     * @param username
     */
    public MlUser getByUsername(String username) {
        QueryWrapper<MlUser> queryWrapper = new QueryWrapper<>();
        queryWrapper.eq("username", username);
        return getOne(queryWrapper);
    }

    /**
     * 查询（根据ID 批量查询）
     *
     * @param idList 主键ID列表
     */
    @Override
    public List<MlUser> listByIds(Collection<? extends Serializable> idList) {
        throw new MediLinkBusinessException("请更换手动缓存");
//        return super.listByIds(idList);
    }

    /************************************************private************************************************/

    /**
     * 获取用户根文件夹信息实体
     *
     * @param userId
     * @return
     */
    private MlUserFile getUserRootFileInfo(Long userId) {
        return iUserFileService.getUserRootFile(userId);
    }

    /**
     * 退出用户的登录状态
     *
     * @param changePasswordContext
     */
    private void exitLoginStatus(ChangePasswordContext changePasswordContext) {
        exit(changePasswordContext.getUserId());
    }

    /**
     * 修改新密码
     *
     * @param changePasswordContext
     */
    private void doChangePassword(ChangePasswordContext changePasswordContext) {
        String newPassword = changePasswordContext.getNewPassword();
        MlUser entity = changePasswordContext.getEntity();
        String salt = entity.getSalt();

        String encNewPassword = PasswordUtil.encryptPassword(salt, newPassword);

        entity.setPassword(encNewPassword);

        if (!updateById(entity)) {
            throw new MediLinkBusinessException("修改用户密码失败");
        }
    }

    /**
     * 校验用户的旧密码
     * 改不周会查询并封装用户的实体信息到上下文对象中
     *
     * @param changePasswordContext
     */
    private void checkOldPassword(ChangePasswordContext changePasswordContext) {
        Long userId = changePasswordContext.getUserId();
        String oldPassword = changePasswordContext.getOldPassword();

        MlUser entity = getById(userId);
        if (Objects.isNull(entity)) {
            throw new MediLinkBusinessException("用户信息不存在");
        }
        changePasswordContext.setEntity(entity);

        String encOldPassword = PasswordUtil.encryptPassword(entity.getSalt(), oldPassword);
        String dbOldPassword = entity.getPassword();
        if (!Objects.equals(encOldPassword, dbOldPassword)) {
            throw new MediLinkBusinessException("旧密码不正确");
        }
    }

    /**
     * 校验用户信息并重置用户密码
     *
     * @param resetPasswordContext
     */
    private void checkAndResetUserPassword(ResetPasswordContext resetPasswordContext) {
        String username = resetPasswordContext.getUsername();
        String password = resetPasswordContext.getPassword();
        MlUser entity = getMlUserByUsername(username);
        if (Objects.isNull(entity)) {
            throw new MediLinkBusinessException("用户信息不存在");
        }

        String newDbPassword = PasswordUtil.encryptPassword(entity.getSalt(), password);
        entity.setPassword(newDbPassword);
        entity.setUpdateTime(new Date());

        if (!updateById(entity)) {
            throw new MediLinkBusinessException("重置用户密码失败");
        }
    }

    /**
     * 验证忘记密码的token是否有效
     *
     * @param resetPasswordContext
     */
    private void checkForgetPasswordToken(ResetPasswordContext resetPasswordContext) {
        String token = resetPasswordContext.getToken();
        Object value = JwtUtil.analyzeToken(token, UserConstants.FORGET_USERNAME);
        if (Objects.isNull(value)) {
            throw new MediLinkBusinessException(ResponseCode.TOKEN_EXPIRE);
        }
        String tokenUsername = String.valueOf(value);
        if (!Objects.equals(tokenUsername, resetPasswordContext.getUsername())) {
            throw new MediLinkBusinessException("token错误");
        }
    }

    /**
     * 生成并保存登陆之后的凭证
     * accessToken 会保存到 cache 中，key 为 UserId，value 为 accessToken
     * accessToken 会保存到
     * @param userLoginContext
     */
    private void generateAndSaveAccessToken(UserLoginContext userLoginContext) {
        MlUser entity = userLoginContext.getEntity();

        String accessToken = JwtUtil.generateToken(entity.getUsername(), UserConstants.LOGIN_USER_ID, entity.getUserId(), UserConstants.USER_ROLE_PREFIX, entity.getRole(), UserConstants.ONE_DAY_LONG);

        Cache cache = cacheManager.getCache(CacheConstants.MEDILINK_CACHE_NAME);
        cache.put(UserConstants.USER_LOGIN_PREFIX + entity.getUserId(), accessToken);

        userLoginContext.setAccessToken(accessToken);
    }


    @Override
    public List<AttributeInfoVO> attributeList(Long pageNum, Long pageSize) {
        Page<MlAttribute> page = iAttributeService.page(new Page<>(pageNum, pageSize));
        List<MlAttribute> records = page.getRecords();

        if (records.isEmpty()) {
            return Collections.emptyList();
        }

        return userConverter.mlUser2AttributeInfoVO(records);
    }

    /**
     * 校验用户名密码
     *
     * @param userLoginContext
     */
    private void checkLoginInfo(UserLoginContext userLoginContext) {
        String username = userLoginContext.getUsername();
        String password = userLoginContext.getPassword();

        MlUser entity = getMlUserByUsername(username);
        if (Objects.isNull(entity)) {
            throw new MediLinkBusinessException("用户名称不存在");
        }

        String salt = entity.getSalt();
        String encPassword = PasswordUtil.encryptPassword(salt, password);
        String dbPassword = entity.getPassword();
        if (!Objects.equals(encPassword, dbPassword)) {
            throw new MediLinkBusinessException("密码信息不正确");
        }

        userLoginContext.setEntity(entity);
    }

    /**
     * 通过用户名称获取用户实体信息
     *
     * @param username
     * @return
     */
    private MlUser getMlUserByUsername(String username) {
        QueryWrapper queryWrapper = new QueryWrapper();
        queryWrapper.eq("username", username);
        return getOne(queryWrapper);
    }

}
