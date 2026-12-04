package com.medilink.server.modules.share.service.cache;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.medilink.server.common.cache.AbstractManualCacheService;
import com.medilink.server.modules.share.entity.MlShare;
import com.medilink.server.modules.share.mapper.MlShareMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * 手动缓存实现分享业务的查询等操作
 */
@Component(value = "shareManualCacheService")
public class ShareCacheService extends AbstractManualCacheService<MlShare> {

    @Autowired
    private MlShareMapper mapper;

    @Override
    protected BaseMapper<MlShare> getBaseMapper() {
        return mapper;
    }

    /**
     * 获取缓存key的模版信息
     *
     * @return
     */
    @Override
    public String getKeyFormat() {
        return "SHARE:ID:%s";
    }

}
