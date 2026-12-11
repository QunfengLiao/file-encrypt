package com.medilink.server.modules.user.service.impl;

import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.medilink.server.modules.user.entity.MlAttribute;
import com.medilink.server.modules.user.mapper.MlAttributeMapper;
import com.medilink.server.modules.user.service.IAttributeService;
import com.medilink.server.modules.user.vo.UserAttributeVO;
import org.springframework.stereotype.Service;

import java.util.List;

/**
 * @description 针对表【ml_attribute(属性信息表)】的数据库操作Service实现
 */
@Service(value = "attributeService")
public class AttributeServiceImpl extends ServiceImpl<MlAttributeMapper, MlAttribute> implements IAttributeService {

    /**
     * 根据属性ID查询属性
     *
     * @param attributeID
     * @return
     */
    @Override
    public UserAttributeVO getAttributeByAttributeId(Long attributeID) {
        return baseMapper.selectByAttributeId(attributeID);
    }

    /**
     * 根据属性名查询属性值
     *
     * @param attributeName
     * @return
     */
    @Override
    public List<UserAttributeVO> getAttributeValueByName(String attributeName) {
        return baseMapper.selectByAttributeName(attributeName);
    }

    @Override
    public MlAttribute getAttributeByNameAndValue(String attributeName, String attributeValue) {
        System.out.println("attributeName:" + attributeName + "attributeValue:" + attributeValue);
        return baseMapper.selectByNameAndValue(attributeName, attributeValue);
    }
}
