package com.medilink.server.modules.share.service.impl;

import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.google.common.collect.Lists;
import com.medilink.core.exception.MediLinkBusinessException;
import com.medilink.core.utils.IdUtil;
import com.medilink.server.modules.share.context.SaveShareFilesContext;
import com.medilink.server.modules.share.entity.MlShareFile;
import com.medilink.server.modules.share.mapper.MlShareFileMapper;
import com.medilink.server.modules.share.service.IShareFileService;
import org.springframework.stereotype.Service;

import java.util.Date;
import java.util.List;

/**
 * @description 针对表【ml_share_file(用户分享文件表)】的数据库操作Service实现
 */
@Service
public class ShareFileServiceImpl extends ServiceImpl<MlShareFileMapper, MlShareFile> implements IShareFileService {

    /**
     * 保存分享的文件的对应关系
     *
     * @param context
     */
    @Override
    public void saveShareFiles(SaveShareFilesContext context) {
        Long shareId = context.getShareId();
        List<Long> shareFileIdList = context.getShareFileIdList();
        Long userId = context.getUserId();

        List<MlShareFile> records = Lists.newArrayList();

        for (Long shareFileId : shareFileIdList) {
            MlShareFile record = new MlShareFile();
            record.setId(IdUtil.get());
            record.setShareId(shareId);
            record.setFileId(shareFileId);
            record.setCreateUser(userId);
            record.setCreateTime(new Date());
            records.add(record);
        }

        if (!saveBatch(records)) {
            throw new MediLinkBusinessException("保存文件分享关联关系失败");
        }
    }

}




