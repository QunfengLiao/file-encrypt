package com.medilink.server.modules.user.service.impl;

import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.medilink.server.modules.user.entity.MlUserAttribute;
import com.medilink.server.modules.user.mapper.MlUserAttributeMapper;
import com.medilink.server.modules.user.service.IAttributeService;
import com.medilink.server.modules.user.service.IUserAttributeService;
import com.medilink.server.modules.user.vo.UserAttributeVO;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;

/**
 * @description 针对表【ml_user_attribute(用户属性表)】的数据库操作Service实现
 */
@Service(value = "userAttributeService")
public class UserAttributeServiceImpl extends ServiceImpl<MlUserAttributeMapper, MlUserAttribute> implements IUserAttributeService {

    @Autowired
    IAttributeService iAttributeService;

    /**
     * 根据用户ID查询属性
     *
     * @param userID
     * @return
     */
    public List<UserAttributeVO> getAttributeByUserId(Long userID) {
        List<Long> attributeRealIDs = baseMapper.selectAttributeRealIDByUserID(userID);
        List<UserAttributeVO> userAttributeVOS = new ArrayList<>();
        for (Long attributeRealID : attributeRealIDs) {
            userAttributeVOS.add(iAttributeService.getAttributeByAttributeId(attributeRealID));
        }
        return userAttributeVOS;
    }
}

