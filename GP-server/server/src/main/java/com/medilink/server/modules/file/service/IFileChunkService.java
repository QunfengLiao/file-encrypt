package com.medilink.server.modules.file.service;

import com.baomidou.mybatisplus.extension.service.IService;
import com.medilink.server.modules.file.context.FileChunkSaveContext;
import com.medilink.server.modules.file.entity.MlFileChunk;

/**
 * @description 针对表【ml_file_chunk(文件分片信息表)】的数据库操作Service
 */
public interface IFileChunkService extends IService<MlFileChunk> {

    /**
     * 文件分片保存
     *
     * @param context
     */
    void saveChunkFile(FileChunkSaveContext context);

}
