package com.medilink.server.modules.share.converter;

import com.medilink.server.modules.share.context.CreateShareUrlContext;
import com.medilink.server.modules.share.entity.MlShare;
import com.medilink.server.modules.share.po.CreateShareUrlPO;
import com.medilink.server.modules.share.vo.MlShareUrlListVO;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

/**
 * 分享模块实体转化工具类
 */
@Mapper(componentModel = "spring")
public interface ShareConverter {

    @Mapping(target = "userId", expression = "java(com.medilink.server.common.utils.UserIdUtil.get())")
    CreateShareUrlContext createShareUrlPO2CreateShareUrlContext(CreateShareUrlPO createShareUrlPO);


    MlShareUrlListVO mlShare2MlShareUrlListVO(MlShare record);
}
