package com.medilink.server.modules.share.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.medilink.server.modules.share.entity.MlShare;
import com.medilink.server.modules.share.vo.MlShareUrlListVO;
import org.apache.ibatis.annotations.Param;

import java.util.List;

/**
 * @description 针对表【ml_share(用户分享表)】的数据库操作Mapper
 * @Entity com.medilink.server.modules.share.entity.MlShare
 */
public interface MlShareMapper extends BaseMapper<MlShare> {

    /**
     * 查询用户的分享列表
     *
     * @param userId
     * @return
     */
    List<MlShareUrlListVO> selectShareVOListByUserId(@Param("userId") Long userId);

    /**
     * 滚动查询已存在的分享ID集合
     *
     * @param startId
     * @param limit
     * @return
     */
    List<Long> rollingQueryShareId(@Param("startId") long startId, @Param("limit") long limit);

}




