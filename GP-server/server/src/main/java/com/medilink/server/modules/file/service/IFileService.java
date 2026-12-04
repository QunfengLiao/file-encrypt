package com.medilink.server.modules.file.service;

import com.baomidou.mybatisplus.extension.service.IService;
import com.medilink.server.modules.file.context.FileChunkMergeAndSaveContext;
import com.medilink.server.modules.file.context.FileSaveContext;
import com.medilink.server.modules.file.context.QueryRealFileListContext;
import com.medilink.server.modules.file.entity.MlFile;

import java.util.List;

/**
 * @description 针对表【ml_file(物理文件信息表)】的数据库操作Service
 */
public interface IFileService extends IService<MlFile> {

    /**
     * 根据条件查询用户的实际文件列表
     *
     * @param context
     * @return
     */
    List<MlFile> getFileList(QueryRealFileListContext context);

    /**
     * 上传单文件并保存实体记录
     *
     * @param context
     */
    void saveFile(FileSaveContext context);

    /**
     * 合并物理文件并保存物理文件记录
     *
     * @param context
     */
    void mergeFileChunkAndSaveFile(FileChunkMergeAndSaveContext context);

}
