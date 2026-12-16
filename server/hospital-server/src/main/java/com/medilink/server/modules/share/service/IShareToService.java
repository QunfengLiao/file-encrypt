package com.medilink.server.modules.share.service;

import com.baomidou.mybatisplus.extension.service.IService;
import com.medilink.server.modules.share.entity.MlShareTo;

import java.util.List;

public interface IShareToService extends IService<MlShareTo> {

    List<Long> getShareIdByUserId(Long userId);
}
