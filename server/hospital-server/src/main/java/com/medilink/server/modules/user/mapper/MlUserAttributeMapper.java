package com.medilink.server.modules.user.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.medilink.server.modules.user.entity.MlUserAttribute;
import org.apache.ibatis.annotations.Param;

import java.util.List;


/**
 * @description 针对表【ml_user_attribute(用户属性信息表)】的数据库操作Mapper
 * @Entity com.medilink.server.modules.user.entity.MlUserAttribute
 */
public interface MlUserAttributeMapper extends BaseMapper<MlUserAttribute> {

    List<Long> selectAttributeRealIDByUserID(@Param("userID") Long userID);

}
