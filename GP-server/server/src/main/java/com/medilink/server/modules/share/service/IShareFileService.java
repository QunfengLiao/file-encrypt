package com.medilink.server.modules.share.service;

import com.baomidou.mybatisplus.extension.service.IService;
import com.medilink.server.modules.share.context.SaveShareFilesContext;
import com.medilink.server.modules.share.entity.MlShareFile;

/**
 * @description 针对表【ml_share_file(用户分享文件表)】的数据库操作Service
 */
public interface IShareFileService extends IService<MlShareFile> {

    /**
     * 保存分享的文件的对应关系
     *
     * @param context
     */
    void saveShareFiles(SaveShareFilesContext context);
}
