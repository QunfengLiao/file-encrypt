package com.medilink.server.modules.share.service;

import com.baomidou.mybatisplus.extension.service.IService;
import com.medilink.server.modules.file.vo.MlUserFileVO;
import com.medilink.server.modules.share.context.*;
import com.medilink.server.modules.share.entity.MlShare;
import com.medilink.server.modules.share.vo.*;

import java.util.List;

/**
 * @description 针对表【ml_share(用户分享表)】的数据库操作Service
 */
public interface IShareService extends IService<MlShare> {

    /**
     * 创建分享链接
     *
     * @param context
     * @return
     */
    MlShareUrlVO create(CreateShareUrlContext context);

    /**
     * 查询用户的分享列表
     *
     * @param context
     * @return
     */
    List<MlShareUrlListVO> getShares(QueryShareListContext context);

    /**
     * 取消分享链接
     *
     * @param context
     */
    void cancelShare(CancelShareContext context);


    /**
     * 查询分享的详情
     *
     * @param context
     * @return
     */
    ShareDetailVO detail(QueryShareDetailContext context);

    /**
     * 查询分享的简单详情
     *
     * @param context
     * @return
     */
    ShareSimpleDetailVO simpleDetail(QueryShareSimpleDetailContext context);

    /**
     * 获取下一级的文件列表
     *
     * @param context
     * @return
     */
    List<MlUserFileVO> fileList(QueryChildFileListContext context);

    /**
     * 转存至我的网盘
     *
     * @param context
     */
    void saveFiles(ShareSaveContext context);

    /**
     * 分享的文件下载
     *
     * @param context
     */
    void download(ShareFileDownloadContext context);

    /**
     * 刷新受影响的对应的分享的状态
     *
     * @param allAvailableFileIdList
     */
    void refreshShareStatus(List<Long> allAvailableFileIdList);

    /**
     * 滚动查询已存在的分享ID
     *
     * @param startId
     * @param limit
     * @return
     */
    List<Long> rollingQueryShareId(long startId, long limit);

    /**
     * 分享策略转为树状图
     * @param strategyString
     * @return
     */
    MlTreemapVO shareStrategyToTreemap(String strategyString);

    /**
     * 根据shareId查询树状图
     * @param shareId
     * @return
     */
    MlTreemapVO treemapByShareId(Long shareId);

    /**
     * 查询分享给我的详情
     * @param context
     * @return
     */
    List<MlShareUrlListVO> getSharesToMe(QueryShareListContext context);
}
