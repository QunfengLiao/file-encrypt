package com.medilink.server.modules.share.service.impl;

import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.medilink.server.modules.share.entity.MlShareTo;
import com.medilink.server.modules.share.mapper.MlShareFileMapper;
import com.medilink.server.modules.share.mapper.MlShareToMapper;
import com.medilink.server.modules.share.service.IShareToService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class ShareToServiceImpl extends ServiceImpl<MlShareToMapper, MlShareTo> implements IShareToService {
    @Autowired
    private MlShareToMapper mlShareToMapper;

    @Override
    public List<Long> getShareIdByUserId(Long userId) {
        return mlShareToMapper.getShareIdByUserId(userId);
    }
}
