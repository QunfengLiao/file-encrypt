package com.medilink.server.modules.share.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.medilink.server.modules.share.entity.MlShareTo;
import com.medilink.server.modules.share.vo.MlShareUrlListVO;
import org.apache.ibatis.annotations.Param;

import java.util.List;

/**
 * @description 针对表【ml_share(用户分享表)】的数据库操作Mapper
 * @Entity com.medilink.server.modules.share.entity.MlShare
 */
public interface MlShareToMapper extends BaseMapper<MlShareTo> {

    /**
     * 根据用户ID查询分享ID
     * @param userId
     * @return
     */
    List<Long> getShareIdByUserId(Long userId);
}




