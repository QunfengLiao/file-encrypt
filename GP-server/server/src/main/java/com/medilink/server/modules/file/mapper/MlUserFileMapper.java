package com.medilink.server.modules.file.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.medilink.server.modules.file.context.FileSearchContext;
import com.medilink.server.modules.file.context.QueryFileListContext;
import com.medilink.server.modules.file.entity.MlUserFile;
import com.medilink.server.modules.file.vo.FileSearchResultVO;
import com.medilink.server.modules.file.vo.MlUserFileVO;
import org.apache.ibatis.annotations.Param;

import java.util.List;

/**
 * @description 针对表【ml_user_file(用户文件信息表)】的数据库操作Mapper
 * @Entity com.medilink.server.modules.file.entity.MlUserFile
 */
public interface MlUserFileMapper extends BaseMapper<MlUserFile> {

    /**
     * 查询用户的文件列表
     *
     * @param context
     * @return
     */
    List<MlUserFileVO> selectFileList(@Param("param") QueryFileListContext context);

    /**
     * 文件搜索
     *
     * @param context
     * @return
     */
    List<FileSearchResultVO> searchFile(@Param("param") FileSearchContext context);

}




