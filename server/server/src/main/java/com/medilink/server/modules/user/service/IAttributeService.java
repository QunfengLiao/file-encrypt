package com.medilink.server.modules.user.service;

import com.baomidou.mybatisplus.extension.service.IService;
import com.medilink.server.modules.user.context.QueryUserSearchHistoryContext;
import com.medilink.server.modules.user.entity.MlAttribute;
import com.medilink.server.modules.user.vo.UserAttributeVO;
import com.medilink.server.modules.user.vo.UserSearchHistoryVO;

import java.util.List;

/**
 * @description 针对表【ml_attribute(属性信息表)】的数据库操作Service
 */
public interface IAttributeService extends IService<MlAttribute> {

    /**
     * 根据属性ID查询属性
     *
     * @param attributeID
     * @return
     */
    UserAttributeVO getAttributeByAttributeId(Long attributeID);


    /**
     * 根据属性名查询属性值
     *
     * @param attributeName
     * @return
     */
    List<UserAttributeVO> getAttributeValueByName(String attributeName);

    MlAttribute getAttributeByNameAndValue(String attributeName, String attributeValue);
}
