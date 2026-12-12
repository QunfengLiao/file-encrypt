package com.medilink.server.modules.user.converter;

import com.medilink.server.modules.file.entity.MlUserFile;
import com.medilink.server.modules.user.admin.PO.AttributePO;
import com.medilink.server.modules.user.admin.VO.AttributeInfoVO;
import com.medilink.server.modules.user.context.*;
import com.medilink.server.modules.user.entity.MlAttribute;
import com.medilink.server.modules.user.po.*;
import com.medilink.server.modules.user.entity.MlUser;
import com.medilink.server.modules.user.vo.UserAttributeVO;
import com.medilink.server.modules.user.vo.UserInfoVO;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * 用户模块实体转化工具类
 */
@Mapper(componentModel = "spring")
public interface UserConverter {

    /**
     * UserRegisterPO转化成UserRegisterContext
     *
     * @param userRegisterPO
     * @return
     */
//    default UserRegisterContext userRegisterPO2UserRegisterContext(UserRegisterPO userRegisterPO) {
//        if ( userRegisterPO == null ) {
//            return null;
//        }
//
//        UserRegisterContext userRegisterContext = new UserRegisterContext();
//
//        userRegisterContext.setUsername( userRegisterPO.getUsername() );
//        if ( userRegisterPO.getRole() != null) {
//            userRegisterContext.setRole( userRegisterPO.getRole() );
//        }
//
//        List<Long> list = userRegisterPO.getAttributeID();
//        if ( list != null ) {
//            userRegisterContext.setAttributeID( new ArrayList<Long>( list ) );
//        }
//
//        return userRegisterContext;
//    }
    UserRegisterContext userRegisterPO2UserRegisterContext(UserRegisterPO userRegisterPO);

    /**
     * UserRegisterContext转MlUser
     *
     * @param userRegisterContext
     * @return
     */
    MlUser userRegisterContext2MlUser(UserRegisterContext userRegisterContext);

    /**
     * UserLoginPO转UserLoginContext
     *
     * @param userLoginPO
     * @return
     */
    UserLoginContext userLoginPO2UserLoginContext(UserLoginPO userLoginPO);

    /**
     * ResetPasswordPO转ResetPasswordContext
     *
     * @param resetPasswordPO
     * @return
     */
    ResetPasswordContext resetPasswordPO2ResetPasswordContext(ResetPasswordPO resetPasswordPO);

    /**
     * ChangePasswordPO转ChangePasswordContext
     *
     * @param changePasswordPO
     * @return
     */
    ChangePasswordContext changePasswordPO2ChangePasswordContext(ChangePasswordPO changePasswordPO);

    @Mapping(target = "attributeID", ignore = true)
    UserUpdateContext userUpdatePO2UserUpdateContext(UserUpdatePO updateUserPO);

    MlUser userUpdateContext2MlUser(UserUpdateContext userUpdateContext);

    AddAttributeContext attributePO2addAttributeContext(AttributePO attributePO);

    MlAttribute attributeContext2MlAttribute(AddAttributeContext attributeContext);

    /**
     * 拼装用户基本信息返回实体
     *
     * @param mlUser
     * @param mlUserFile
     * @return
     */
    @Mapping(source = "mlUser.username", target = "username")
    @Mapping(source = "mlUser.role", target = "role")
    @Mapping(source = "mlUserFile.fileId", target = "rootFileId")
    @Mapping(source = "mlUserFile.filename", target = "rootFilename")
    @Mapping(source = "attributes", target = "attributes")
    UserInfoVO assembleUserInfoVO(MlUser mlUser, MlUserFile mlUserFile, List<UserAttributeVO> attributes);

    default ArrayList<com.medilink.server.modules.user.admin.VO.UserInfoVO> mlUser2UserInfoVO(List<MlUser> records, Map<Long, List<UserAttributeVO>> attributes, Long currentUserId) {
        if ( records == null || attributes == null ) {
            return null;
        }

        ArrayList<com.medilink.server.modules.user.admin.VO.UserInfoVO> list = new ArrayList<>();

        for ( MlUser mlUser : records ) {
            com.medilink.server.modules.user.admin.VO.UserInfoVO userInfoVO = new com.medilink.server.modules.user.admin.VO.UserInfoVO();

            userInfoVO.setUserId( mlUser.getUserId() );
            userInfoVO.setCurrentUser(mlUser.getUserId().equals(currentUserId));
            userInfoVO.setUsername( mlUser.getUsername() );
            userInfoVO.setRole( mlUser.getRole() );
            userInfoVO.setCreateTime( mlUser.getCreateTime() );
            userInfoVO.setUpdateTime( mlUser.getUpdateTime() );

            if ( attributes.containsKey( mlUser.getUserId() ) ) {
                userInfoVO.setAttributes( attributes.get( mlUser.getUserId() ) );
            }

            list.add( userInfoVO );
        }

        return list;
    }

    default List<AttributeInfoVO> mlUser2AttributeInfoVO(List<MlAttribute> records) {
        if ( records == null ) {
            return null;
        }

        List<AttributeInfoVO> list = new ArrayList<>();
        for ( MlAttribute mlAttribute : records ) {
            AttributeInfoVO attributeInfoVO = new AttributeInfoVO();

            attributeInfoVO.setAttributeId( mlAttribute.getAttributeId() );
            attributeInfoVO.setAttributeName( mlAttribute.getAttributeName() );
            attributeInfoVO.setAttributeValue( mlAttribute.getAttributeValue() );
            attributeInfoVO.setCreateTime( mlAttribute.getCreateTime() );

            list.add( attributeInfoVO );
        }

        return list;
    }
}
