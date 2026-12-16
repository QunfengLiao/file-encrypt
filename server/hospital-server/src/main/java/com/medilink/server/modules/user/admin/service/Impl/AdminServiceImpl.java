package com.medilink.server.modules.user.admin.service.Impl;

import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.medilink.core.exception.MediLinkBusinessException;
import com.medilink.core.response.ResponseCode;
import com.medilink.core.utils.IdUtil;
import com.medilink.core.utils.PasswordUtil;
import com.medilink.server.common.cache.AnnotationCacheService;
import com.medilink.server.common.utils.UserIdUtil;
import com.medilink.server.modules.file.constants.FileConstants;
import com.medilink.server.modules.file.context.CreateFolderContext;
import com.medilink.server.modules.file.entity.MlUserFile;
import com.medilink.server.modules.file.service.IUserFileService;
import com.medilink.server.modules.privacy.mapper.MlAppointmentRequestMapper;
import com.medilink.server.modules.privacy.mapper.MlKeyVersionMapper;
import com.medilink.server.modules.user.admin.VO.AttributeInfoVO;
import com.medilink.server.modules.user.admin.VO.UserInfoVO;
import com.medilink.server.modules.user.admin.service.AdminService;
import com.medilink.server.modules.user.constants.UserConstants;
import com.medilink.server.modules.user.context.AddAttributeContext;
import com.medilink.server.modules.user.context.UserRegisterContext;
import com.medilink.server.modules.user.context.UserUpdateContext;
import com.medilink.server.modules.user.converter.UserConverter;
import com.medilink.server.modules.user.entity.MlAttribute;
import com.medilink.server.modules.user.entity.MlUser;
import com.medilink.server.modules.user.entity.MlUserAttribute;
import com.medilink.server.modules.user.mapper.MlUserMapper;
import com.medilink.server.modules.user.service.IAttributeService;
import com.medilink.server.modules.user.service.IUserAttributeService;
import com.medilink.server.modules.user.service.IUserService;
import com.medilink.server.modules.user.vo.UserAttributeVO;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.cache.CacheManager;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.stream.Collectors;

@Service(value = "adminService")
public class AdminServiceImpl implements AdminService {
    @Autowired
    private UserConverter userConverter;

    @Autowired
    private IUserService userService;

    @Autowired
    private IUserFileService iUserFileService;

    @Autowired
    private IUserAttributeService userAttributeService;

    @Autowired
    private IAttributeService iAttributeService;

    @Autowired
    private MlKeyVersionMapper keys;

    @Autowired
    private MlAppointmentRequestMapper requests;

    /**
     * 用户注册的业务实现
     * 需要实现的功能点：
     * 1、注册用户信息
     * 2、创建新用户的根本目录信息
     * <p>
     * 需要实现的技术难点：
     * 1、该业务是幂等的
     * 2、要保证用户名全局唯一
     * <p>
     * 实现技术难点的处理方案：
     * 1、幂等性通过数据库表对于用户名字段添加唯一索引，我们上有业务捕获对应的冲突异常，转化返回
     *
     * @param userRegisterContext
     * @return
     */
    @Override
    @Transactional(rollbackFor = Exception.class)
    public Long register(UserRegisterContext userRegisterContext) {
        assembleUserEntity(userRegisterContext);
        validateHospitalRole(userRegisterContext.getRole(), userRegisterContext.getAddAttributeEntityS());
        doRegister(userRegisterContext);
        createUserRootFolder(userRegisterContext);
        return userRegisterContext.getEntity().getUserId();
    }

    /**
     * 查询用户列表
     *
     * @param pageNum
     * @param pageSize
     * @return
     */
    @Override
    public List<UserInfoVO> userList(Long pageNum, Long pageSize) {
        Page<MlUser> page = userService.page(new Page<>(pageNum, pageSize));
        List<MlUser> records = page.getRecords();

        if (records.isEmpty()) {
            return Collections.emptyList();
        }

        Map<Long, List<UserAttributeVO>> attributes = records.stream()
                .collect(Collectors.toMap(
                        MlUser::getUserId,
                        record -> userAttributeService.getAttributeByUserId(record.getUserId())
                ));

        return userConverter.mlUser2UserInfoVO(records, attributes, UserIdUtil.get());
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void updateUser(UserUpdateContext userUpdateContext) {
        assembleUpdateUserEntity(userUpdateContext);
        validateHospitalRole(userUpdateContext.getRole(), userUpdateContext.getAddAttributeEntityS());
        Long id = userUpdateContext.getUserId();
        String previous = keys.lockUser(id);
        doUpdate(userUpdateContext);
        if (userUpdateContext.getRole() != null && !userUpdateContext.getRole().equals(previous)) {
            if ("user".equals(previous)) disableDoctor(id, "账号角色已变更，申请自动失效");
            userService.exit(id);
        }
    }

    private void disableDoctor(Long id, String reason) {
        keys.revokeDoctor(id);
        requests.rejectPending(id, reason);
    }

    private void validateHospitalRole(String role, List<MlUserAttribute> attributes) {
        if (UserConstants.USER_ROLE_PATIENT.equals(role) && attributes != null && !attributes.isEmpty())
            throw new MediLinkBusinessException("患者账号无需分配医生任职属性");
        if (!UserConstants.USER_ROLE_HOSPITAL_ADMIN.equals(role)) return;
        if (attributes == null || attributes.isEmpty() || iAttributeService.lambdaQuery()
                .eq(MlAttribute::getAttributeName, "医院")
                .in(MlAttribute::getAttributeId, attributes.stream().map(MlUserAttribute::getAttributeRealId).collect(Collectors.toList()))
                .count() != 1)
            throw new MediLinkBusinessException("医院管理员须绑定一家医院");
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void deleteUsers(List<Long> userIds) {
        Set<Long> ids = new LinkedHashSet<>(userIds);
        if (ids.isEmpty()) {
            throw new MediLinkBusinessException("请选择要删除的成员");
        }
        if (ids.contains(UserIdUtil.get())) {
            throw new MediLinkBusinessException("不能删除自己");
        }

        for (Long id : ids) {
            keys.lockUser(id);
            disableDoctor(id, "医生账号已删除，申请自动失效");
        }
        userAttributeService.remove(new QueryWrapper<MlUserAttribute>().in("user_id", ids));
        iUserFileService.remove(new QueryWrapper<MlUserFile>().in("user_id", ids));
        for (Long id : ids) {
            if (!userService.removeById(id)) {
                throw new MediLinkBusinessException("用户信息不存在");
            }
            userService.exit(id);
        }
    }

    @Override
    public void resetPassword(Long userId) {
        doResetPassword(userId);
    }

    @Override
    public void addAttribute(AddAttributeContext attributeContext) {
        assembleAddAttributeEntity(attributeContext);
        doAddAttribute(attributeContext);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void deleteAttribute(Long attributeId) {
        deDeleteAttribute(attributeId);
    }

    private void deDeleteAttribute(Long attributeId) {
        MlAttribute attribute = iAttributeService.lambdaQuery().eq(MlAttribute::getAttributeId, attributeId)
                .last("FOR UPDATE").one();
        if (attribute == null) throw new MediLinkBusinessException("该属性不存在");
        QueryWrapper<MlUserAttribute> queryWrapper = new QueryWrapper<>();

        queryWrapper.eq("attribute_real_id", attributeId);

        if (userAttributeService.count(queryWrapper) > 0) {
            throw new MediLinkBusinessException("该属性已被用户使用，不能删除");
        }

        if (keys.referencesAttribute(attribute.getAttributeName(), attribute.getAttributeValue(),
                IdUtil.encrypt(attributeId), attributeId.toString())) {
            throw new MediLinkBusinessException("该属性仍被有效任职、共享授权或待处理任职申请使用，不能删除");
        }
        if (!iAttributeService.removeById(attributeId)) {
            throw new MediLinkBusinessException("删除属性失败");
        }
    }


    private void assembleAddAttributeEntity(AddAttributeContext attributeContext) {
        MlAttribute entity = userConverter.attributeContext2MlAttribute(attributeContext);

        entity.setAttributeId(IdUtil.get());
        entity.setCreateTime(new Date());
        entity.setCreateUser(UserIdUtil.get());

        attributeContext.setEntity(entity);
    }

    private void doAddAttribute(AddAttributeContext attributeContext) {
        MlAttribute entity = attributeContext.getEntity();

        try {
            if (!iAttributeService.save(entity)) {
                throw new MediLinkBusinessException("添加用户属性失败");
            }
        } catch (DuplicateKeyException e) {
            throw new MediLinkBusinessException("已存在相同属性以及属性名" + attributeContext.getAttributeName() + ": " + attributeContext.getAttributeValue());
        }
    }

    private void doResetPassword(Long userId) {
        MlUser entity = userService.getById(userId);
        if (Objects.isNull(entity)) {
            throw new MediLinkBusinessException("用户信息不存在");
        }

        entity.setPassword(PasswordUtil.encryptPassword(entity.getSalt(), UserConstants.USER_DEFAULT_PASSWORD));
        entity.setUpdateTime(new Date());

        if (!userService.updateById(entity)) {
            throw new MediLinkBusinessException("重置用户密码失败");
        }
    }

    private void doUpdate(UserUpdateContext userUpdateContext) {
        MlUser entity = userUpdateContext.getEntity();
        if (Objects.nonNull(entity)) {
            try {
                if (!userService.updateById(entity)) {
                    throw new MediLinkBusinessException("用户更新失败");
                }

                QueryWrapper<MlUserAttribute> queryWrapper = new QueryWrapper<>();
                queryWrapper.eq("user_id", entity.getUserId());
                if (userAttributeService.count(queryWrapper) > 0 && !userAttributeService.remove(queryWrapper)) {
                    throw new MediLinkBusinessException("用户更新失败");
                }

                List<MlUserAttribute> attributeList = userUpdateContext.getAddAttributeEntityS();
                for (MlUserAttribute att : attributeList) {
                    if (!userAttributeService.save(att)) {
                        throw new MediLinkBusinessException("用户更新失败");
                    }
                }
            } catch (DuplicateKeyException duplicateKeyException) {
                throw new MediLinkBusinessException("用户名已存在");
            }
            return;
        }
        throw new MediLinkBusinessException(ResponseCode.ERROR);
    }

    private void assembleUpdateUserEntity(UserUpdateContext userUpdateContext) {
        MlUser entity = userConverter.userUpdateContext2MlUser(userUpdateContext);

        entity.setUpdateTime(new Date());
        userUpdateContext.setEntity(entity);

        List<MlUserAttribute> addAttributeEntityS = new ArrayList<>();
        List<Long> attributeIDs = userUpdateContext.getAttributeID();
        for (Long attributeID : attributeIDs) {
            MlUserAttribute addAttributeEntity = new MlUserAttribute();
            addAttributeEntity.setUserId(entity.getUserId());
            addAttributeEntity.setAttributeRealId(attributeID);
            addAttributeEntity.setCreateTime(entity.getCreateTime());
            addAttributeEntity.setCreateUser(UserIdUtil.get());
            addAttributeEntityS.add(addAttributeEntity);
        }
        userUpdateContext.setAddAttributeEntityS(addAttributeEntityS);
    }


    /**
     * 创建用户的根目录信息
     *
     * @param userRegisterContext
     */
    private void createUserRootFolder(UserRegisterContext userRegisterContext) {
        CreateFolderContext createFolderContext = new CreateFolderContext();
        createFolderContext.setParentId(FileConstants.TOP_PARENT_ID);
        createFolderContext.setUserId(userRegisterContext.getEntity().getUserId());
        createFolderContext.setFolderName(FileConstants.ALL_FILE_CN_STR);
        iUserFileService.createFolder(createFolderContext);
    }

    /**
     * 实现注册用户的业务
     * 需要捕获数据库的唯一索引冲突异常，来实现全局用户名称唯一
     *
     * @param userRegisterContext
     */
    private void doRegister(UserRegisterContext userRegisterContext) {
        MlUser entity = userRegisterContext.getEntity();
        if (Objects.nonNull(entity)) {
            try {
                if (!userService.save(entity)) {
                    throw new MediLinkBusinessException("用户注册失败");
                }
                List<MlUserAttribute> attributeList = userRegisterContext.getAddAttributeEntityS();
//                System.out.println(attributeList);
                for (MlUserAttribute att : attributeList) {
//                    System.out.println(att);
                    if (!userAttributeService.save(att)) {
                        throw new MediLinkBusinessException("用户注册失败");
                    }
                }
//                System.out.println(111111);
            } catch (DuplicateKeyException duplicateKeyException) {
                throw new MediLinkBusinessException("用户名已存在");
            }
            return;
        }
        throw new MediLinkBusinessException(ResponseCode.ERROR);
    }

    /**
     * 实体转化
     * 由上下文信息转化成用户实体，封装进上下文
     *
     * @param userRegisterContext
     */
    private void assembleUserEntity(UserRegisterContext userRegisterContext) {
        MlUser entity = userConverter.userRegisterContext2MlUser(userRegisterContext);
        String salt = PasswordUtil.getSalt(),
                dbPassword = PasswordUtil.encryptPassword(salt, UserConstants.USER_DEFAULT_PASSWORD);
        entity.setUserId(IdUtil.get());
        entity.setSalt(salt);
        entity.setPassword(dbPassword);
        entity.setCreateTime(new Date());
        entity.setUpdateTime(new Date());
        userRegisterContext.setEntity(entity);

        if (userRegisterContext.getAttributeID() != null) {
            List<MlUserAttribute> addAttributeEntityS = new ArrayList<>();
            List<String> attributeIDs = userRegisterContext.getAttributeID();
//            System.out.println(attributeIDs);
            for (String attributeID : attributeIDs) {
//                System.out.println(IdUtil.decrypt(attributeID));
                MlUserAttribute addAttributeEntity = new MlUserAttribute();
                addAttributeEntity.setUserId(entity.getUserId());
                addAttributeEntity.setAttributeRealId(IdUtil.decrypt(attributeID));
                addAttributeEntity.setCreateTime(entity.getCreateTime());
                addAttributeEntity.setCreateUser(UserIdUtil.get());
                addAttributeEntityS.add(addAttributeEntity);
            }
            userRegisterContext.setAddAttributeEntityS(addAttributeEntityS);
        } else {
            userRegisterContext.setAddAttributeEntityS(Collections.emptyList());
        }
    }
}
