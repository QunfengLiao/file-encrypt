package com.medilink.server.modules.user.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.medilink.server.modules.user.context.QueryUserSearchHistoryContext;
import com.medilink.server.modules.user.entity.MlAttribute;
import com.medilink.server.modules.user.vo.UserAttributeVO;
import com.medilink.server.modules.user.vo.UserSearchHistoryVO;
import org.apache.ibatis.annotations.Param;

import java.util.List;


/**
 * @description 针对表【ml_attribute(属性信息表)】的数据库操作Mapper
 * @Entity com.medilink.server.modules.user.entity.MlAttribute
 */
public interface MlAttributeMapper extends BaseMapper<MlAttribute> {

    UserAttributeVO selectByAttributeId(@Param("attributeID") Long attributeID);

    List<UserAttributeVO> selectByAttributeName(@Param("attributeName") String attributeName);

    MlAttribute selectByNameAndValue(@Param("attributeName") String attributeName, @Param("attributeValue") String attributeValue);

}
