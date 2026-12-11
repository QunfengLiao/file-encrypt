package com.medilink.server.modules.share.service.impl;

import cn.hutool.core.date.DateUtil;
import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.google.common.collect.Lists;
import com.medilink.server.common.utils.TreeUtil;
import com.medilink.server.modules.file.entity.MlFile;
import com.medilink.server.modules.file.service.IFileService;
import com.medilink.server.modules.share.constants.ShareConstants;
import com.medilink.bloom.filter.core.BloomFilter;
import com.medilink.bloom.filter.core.BloomFilterManager;
import com.medilink.core.constants.MediLinkConstants;
import com.medilink.core.exception.MediLinkBusinessException;
import com.medilink.core.response.ResponseCode;
import com.medilink.core.utils.IdUtil;
import com.medilink.core.utils.JwtUtil;
import com.medilink.core.utils.UUIDUtil;
import com.medilink.server.common.cache.ManualCacheService;
import com.medilink.server.common.config.PanServerConfig;
import com.medilink.server.common.stream.channel.PanChannels;
import com.medilink.server.common.stream.event.log.ErrorLogEvent;
import com.medilink.server.modules.file.constants.FileConstants;
import com.medilink.server.modules.file.context.CopyFileContext;
import com.medilink.server.modules.file.context.FileDownloadContext;
import com.medilink.server.modules.file.context.QueryFileListContext;
import com.medilink.server.modules.file.entity.MlUserFile;
import com.medilink.server.modules.file.enums.DelFlagEnum;
import com.medilink.server.modules.file.service.IUserFileService;
import com.medilink.server.modules.file.vo.MlUserFileVO;
import com.medilink.server.modules.share.context.*;
import com.medilink.server.modules.share.converter.ShareConverter;
import com.medilink.server.modules.share.entity.MlShareFile;
import com.medilink.server.modules.share.entity.MlShareTo;
import com.medilink.server.modules.share.service.IShareToService;
import com.medilink.server.modules.share.vo.*;
import com.medilink.server.modules.share.entity.MlShare;
import com.medilink.server.modules.share.enums.ShareDayTypeEnum;
import com.medilink.server.modules.share.enums.ShareStatusEnum;
import com.medilink.server.modules.share.mapper.MlShareMapper;
import com.medilink.server.modules.share.service.IShareFileService;
import com.medilink.server.modules.share.service.IShareService;
import com.medilink.server.modules.user.entity.MlAttribute;
import com.medilink.server.modules.user.entity.MlUser;
import com.medilink.server.modules.user.service.IAttributeService;
import com.medilink.server.modules.user.service.IUserAttributeService;
import com.medilink.server.modules.user.service.IUserService;
import com.medilink.server.modules.user.vo.UserAttributeVO;
import com.medilink.stream.core.IStreamProducer;
import com.medilink.web.serializer.CPABENode;
import com.medilink.web.serializer.CPABETree;
import lombok.extern.slf4j.Slf4j;
import org.apache.commons.collections.CollectionUtils;
import org.apache.commons.lang3.RandomStringUtils;
import org.assertj.core.util.Sets;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.Serializable;
import java.net.URLEncoder;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.dao.DuplicateKeyException;


/**
 * @description 针对表【ml_share(用户分享表)】的数据库操作Service实现
 */
@Service
@Slf4j
public class ShareServiceImpl extends ServiceImpl<MlShareMapper, MlShare> implements IShareService {

    @Autowired
    private PanServerConfig config;

    @Autowired
    private IShareFileService iShareFileService;

    @Autowired
    private IUserFileService iUserFileService;

    @Autowired
    private IAttributeService iAttributeService;

    @Autowired
    private IUserService iUserService;

    @Autowired
    private IUserAttributeService iUserAttributeService;

    @Autowired
    private IShareToService iShareToService;

    @Autowired
    private ShareConverter shareConverter;

    @Autowired
    @Qualifier(value = "defaultStreamProducer")
    private IStreamProducer producer;

    @Autowired
    @Qualifier(value = "shareManualCacheService")
    private ManualCacheService<MlShare> cacheService;

    @Autowired
    private BloomFilterManager manager;

    private static final String BLOOM_FILTER_NAME = "SHARE_SIMPLE_DETAIL";

    /**
     * 创建分享链接
     * <p>
     * 1、拼装分享实体，保存到数据库
     * 2、保存分享和对应文件的关联关系
     * 3、拼装返回实体并返回
     *
     * @param context
     * @return
     */
    @Transactional(rollbackFor = MediLinkBusinessException.class)
    @Override
    public MlShareUrlVO create(CreateShareUrlContext context) {
        saveShare(context);
        saveShareFiles(context);
        MlShareUrlVO vo = assembleShareVO(context);
        afterCreate(context, vo);
        return vo;
    }

    /**
     * 查询用户的分享列表
     *
     * @param context
     * @return
     */
    @Override
    public List<MlShareUrlListVO> getShares(QueryShareListContext context) {
        List<MlShareUrlListVO> list = baseMapper.selectShareVOListByUserId(context.getUserId());
        list.forEach(item -> item.setShareStrategy(decryptShareStrategy(item.getShareStrategy())));
        for (MlShareUrlListVO item : list) {
            Long shareId = item.getShareId();

            Long fileId = iShareFileService.getOne(new QueryWrapper<MlShareFile>().eq("share_id", shareId).select("file_id")).getFileId();
            String fileName = iUserFileService.getById(fileId).getFilename();

            item.setFileName(fileName);
            item.setFileId(fileId);
        }
        return list;
    }

    /**
     * 取消分享链接
     * <p>
     * 1、校验用户操作权限
     * 2、删除对应的分享记录
     * 3、删除对应的分享文件关联关系记录
     *
     * @param context
     */
    @Transactional(rollbackFor = MediLinkBusinessException.class)
    @Override
    public void cancelShare(CancelShareContext context) {
        checkUserCancelSharePermission(context);
        doCancelShare(context);
        doCancelShareFiles(context);
        doCancelShareTo(context);
    }

    /**
     * 查询分享的详情
     * <p>
     * 1、校验分享的状态
     * 2、初始化分享实体
     * 3、查询分享的主体信息
     * 4、查询分享的文件列表
     * 5、查询分享者的信息
     *
     * @param context
     * @return
     */
    @Override
    public ShareDetailVO detail(QueryShareDetailContext context) {
        MlShare record = checkShareStatus(context.getShareId());
        context.setRecord(record);
        initShareVO(context);
        assembleMainShareInfo(context);
        assembleShareFilesInfo(context);
        assembleShareUserInfo(context);
        return context.getVo();
    }

    /**
     * 查询分享的简单详情
     * <p>
     * 1、校验分享的状态
     * 2、初始化分享实体
     * 3、查询分享的主体信息
     * 4、查询分享者的信息
     *
     * @param context
     * @return
     */
    @Override
    public ShareSimpleDetailVO simpleDetail(QueryShareSimpleDetailContext context) {
        MlShare record = checkShareStatus(context.getShareId());
        context.setRecord(record);
        initShareSimpleVO(context);
        assembleMainShareSimpleInfo(context);
        assembleShareSimpleUserInfo(context);
        return context.getVo();
    }

    /**
     * 获取下一级的文件列表
     * <p>
     * 1、校验分享的状态
     * 2、校验文件的ID实在分享的文件列表中
     * 3、查询对应文件的子文件列表，返回
     *
     * @param context
     * @return
     */
    @Override
    public List<MlUserFileVO> fileList(QueryChildFileListContext context) {
        MlShare record = checkShareStatus(context.getShareId());
        context.setRecord(record);
        List<MlUserFileVO> allUserFileRecords = checkFileIdIsOnShareStatusAndGetAllShareUserFiles(context.getShareId(), Lists.newArrayList(context.getParentId()));
        Map<Long, List<MlUserFileVO>> parentIdFileListMap = allUserFileRecords.stream().collect(Collectors.groupingBy(MlUserFileVO::getParentId));
        List<MlUserFileVO> mlUserFileVOS = parentIdFileListMap.get(context.getParentId());
        if (CollectionUtils.isEmpty(mlUserFileVOS)) {
            return Lists.newArrayList();
        }
        return mlUserFileVOS;
    }

    /**
     * 转存至我的网盘
     * <p>
     * 1、校验分享状态
     * 2、校验文件ID是否合法
     * 3、执行保存我的网盘动作
     *
     * @param context
     */
    @Override
    public void saveFiles(ShareSaveContext context) {
        checkShareStatus(context.getShareId());
        checkFileIdIsOnShareStatus(context.getShareId(), context.getFileIdList());
        doSaveFiles(context);
    }

    /**
     * 分享的文件下载
     * <p>
     * 1、校验分享状态
     * 2、校验文件ID的合法性
     * 3、执行文件下载的动作
     *
     * @param context
     */
    @Override
    public void download(ShareFileDownloadContext context) {
        checkShareStatus(context.getShareId());
        checkFileIdIsOnShareStatus(context.getShareId(), Lists.newArrayList(context.getFileId()));
        doDownload(context);
    }

    /**
     * 刷新受影响的对应的分享的状态
     * <p>
     * 1、查询所有受影响的分享的ID集合
     * 2、去判断每一个分享对应的文件以及所有的父文件信息均为正常，该种情况，把分享的状态变为正常
     * 3、如果有分享的文件或者是父文件信息被删除，变更该分享的状态为有文件被删除
     *
     * @param allAvailableFileIdList
     */
    @Override
    public void refreshShareStatus(List<Long> allAvailableFileIdList) {
        List<Long> shareIdList = getShareIdListByFileIdList(allAvailableFileIdList);
        if (CollectionUtils.isEmpty(shareIdList)) {
            return;
        }
        Set<Long> shareIdSet = Sets.newHashSet(shareIdList);
        shareIdSet.stream().forEach(this::refreshOneShareStatus);
    }

    /**
     * 滚动查询已存在的分享ID
     *
     * @param startId
     * @param limit
     * @return
     */
    @Override
    public List<Long> rollingQueryShareId(long startId, long limit) {
        return baseMapper.rollingQueryShareId(startId, limit);
    }

    @Override
    public MlTreemapVO shareStrategyToTreemap(String strategyString) {
        MlTreemapVO mlTreemapVO =  new MlTreemapVO();
        CPABETree accessTree = TreeUtil.getTreeByStrategy(strategyString);
        resolveStrategyAttributes(accessTree);
        mlTreemapVO.setTree(accessTree);

        // Display labels must never replace the attribute IDs used for encryption.
        CPABETree displayTree = TreeUtil.getTreeByStrategy(strategyString);
        resolveStrategyAttributes(displayTree);
        for (Long index : displayTree.getDfsNodesSequence()) {
            CPABENode node = displayTree.getNodes().get(index.intValue());
            if (!node.isLeaf() || node.getAtt() == null) continue;
            MlAttribute attribute = iAttributeService.getById(IdUtil.decrypt(node.getAtt()));
            node.setAtt(attribute.getAttributeName() + "(" + attribute.getAttributeValue() + ")");
        }

        mlTreemapVO.setPointsInfo(TreeUtil.getLocations(displayTree));
        mlTreemapVO.setLinksInfo(TreeUtil.getLinks(displayTree));

        return mlTreemapVO;
    }

    @Override
    public MlTreemapVO treemapByShareId(Long shareId) {
        MlTreemapVO mlTreemapVO =  new MlTreemapVO();
        QueryWrapper queryWrapper = new QueryWrapper<>();
        queryWrapper.eq("share_id", shareId);
        MlShare record = getOne(queryWrapper);

        if (Objects.isNull(record)) {
            throw new MediLinkBusinessException("分享信息不存在");
        }

        mlTreemapVO.setTree(record.getShareStrategyTree());

        CPABETree tree = TreeUtil.getTreeByStrategy(record.getShareStrategy());
        resolveStrategyAttributes(tree);

        for (Long index : tree.getDfsNodesSequence()) {
            CPABENode node = tree.getNodes().get(index.intValue());
            if (!Objects.equals(node.getAtt(), null) && node.isLeaf()) {

                Long fileId = IdUtil.decrypt(node.getAtt());
                MlAttribute attribute = iAttributeService.getById(fileId);
                node.setAtt(attribute.getAttributeName() + "(" + attribute.getAttributeValue() + ")");
            }
        }

        mlTreemapVO.setPointsInfo(TreeUtil.getLocations(tree));
        mlTreemapVO.setLinksInfo(TreeUtil.getLinks(tree));

        return mlTreemapVO;
    }

    @Override
    public List<MlShareUrlListVO> getSharesToMe(QueryShareListContext context) {
        loadShareTome(context.getUserId());

        List<Long> shareIds = iShareToService.getShareIdByUserId(context.getUserId());
        if (CollectionUtils.isEmpty(shareIds)) {
            return Lists.newArrayList();
        }

        List<MlShare> records = listByIds(shareIds);
        List<MlShareUrlListVO> list = new ArrayList<>();

        for (MlShare record : records) {
            MlShareUrlListVO item = shareConverter.mlShare2MlShareUrlListVO(record);

            Long shareId = item.getShareId();
            Long fileId = iShareFileService.getOne(new QueryWrapper<MlShareFile>().eq("share_id", shareId).select("file_id")).getFileId();
            MlUserFile file = iUserFileService.getById(fileId);

            String createUser = iUserService.getById(item.getCreateUser()).getUsername();

            item.setFileName(file.getFilename());
            item.setFileType(file.getFileType());
            item.setFileId(fileId);
            item.setCreateUser(createUser);

            list.add(item);
        }

        return list;
    }

    private void loadShareTome(Long userId) {
        List<MlShare> allAttributeIdList = list();

        // 遍历所有用户，如果用户在分享策略中，则添加到分享记录中
        for (MlShare mlShare : allAttributeIdList) {
            if (Objects.equals(mlShare.getCreateUser(), userId)) continue;

            Long shareId = mlShare.getShareId();
            if (checkShareUserAvailable(shareId, userId)) {
                MlShareTo record = new MlShareTo();

                record.setShareId(shareId);
                record.setUserId(userId);
                record.setCreateUser(mlShare.getCreateUser());
                record.setCreateTime(mlShare.getCreateTime());

                try {
                    iShareToService.save(record);
                } catch (DuplicateKeyException e) {
//                    log.info("用户{}和分享{}已经存在分享策略中，无需重复添加", userId, shareId);
                }

            }
        }
    }

    /**
     * 根据 ID 删除
     *
     * @param id 主键ID
     */
    @Override
    public boolean removeById(Serializable id) {
        return cacheService.removeById(id);
//        return super.removeById(id);
    }

    /**
     * 删除（根据ID 批量删除）
     *
     * @param idList 主键ID列表
     */
    @Override
    public boolean removeByIds(Collection<? extends Serializable> idList) {
        return cacheService.removeByIds(idList);
//        return super.removeByIds(idList);
    }

    /**
     * 根据 ID 选择修改
     *
     * @param entity 实体对象
     */
    @Override
    public boolean updateById(MlShare entity) {
        return cacheService.updateById(entity.getShareId(), entity);
//        return super.updateById(entity);
    }

    /**
     * 根据ID 批量更新
     *
     * @param entityList 实体对象集合
     */
    @Override
    public boolean updateBatchById(Collection<MlShare> entityList) {
        if (CollectionUtils.isEmpty(entityList)) {
            return true;
        }
        Map<Long, MlShare> entityMap = entityList.stream().collect(Collectors.toMap(MlShare::getShareId, e -> e));
        return cacheService.updateByIds(entityMap);
//        return super.updateBatchById(entityList);
    }

    /**
     * 根据 ID 查询
     *
     * @param id 主键ID
     */
    @Override
    public MlShare getById(Serializable id) {
        return cacheService.getById(id);
//        return super.getById(id);
    }

    /**
     * 查询（根据ID 批量查询）
     *
     * @param idList 主键ID列表
     */
    @Override
    public List<MlShare> listByIds(Collection<? extends Serializable> idList) {
        return cacheService.getByIds(idList);
//        return super.listByIds(idList);
    }

    /*******************************************private*******************************************/

    /**
     * 刷新一个分享的分享状态
     * <p>
     * 1、查询对应的分享信息，判断有效
     * 2、 去判断该分享对应的文件以及所有的父文件信息均为正常，该种情况，把分享的状态变为正常
     * 3、如果有分享的文件或者是父文件信息被删除，变更该分享的状态为有文件被删除
     *
     * @param shareId
     */
    private void refreshOneShareStatus(Long shareId) {
        MlShare record = getById(shareId);
        if (Objects.isNull(record)) {
            return;
        }

        ShareStatusEnum shareStatus = ShareStatusEnum.NORMAL;
        if (!checkShareFileAvailable(shareId)) {
            shareStatus = ShareStatusEnum.FILE_DELETED;
        }

        if (Objects.equals(record.getShareStatus(), shareStatus.getCode())) {
            return;
        }

        doChangeShareStatus(record, shareStatus);
    }

    /**
     * 执行刷新文件分享状态的动作
     *
     * @param record
     * @param shareStatus
     */
    private void doChangeShareStatus(MlShare record, ShareStatusEnum shareStatus) {
        record.setShareStatus(shareStatus.getCode());
        if (!updateById(record)) {
            producer.sendMessage(PanChannels.ERROR_LOG_OUTPUT, new ErrorLogEvent("更新分享状态失败，请手动更改状态，分享ID为：" + record.getShareId() + ", 分享" +
                    "状态改为：" + shareStatus.getCode(), MediLinkConstants.ZERO_LONG));
        }
    }

    /**
     * 检查该分享所有的文件以及所有的父文件均为正常状态
     *
     * @param shareId
     * @return
     */
    private boolean checkShareFileAvailable(Long shareId) {
        List<Long> shareFileIdList = getShareFileIdList(shareId);
        for (Long fileId : shareFileIdList) {
            if (!checkUpFileAvailable(fileId)) {
                return false;
            }
        }
        return true;
    }

    /**
     * 检查该文件以及所有的文件夹信息均为正常状态
     *
     * @param fileId
     * @return
     */
    private boolean checkUpFileAvailable(Long fileId) {
        MlUserFile record = iUserFileService.getById(fileId);
        if (Objects.isNull(record)) {
            return false;
        }
        if (Objects.equals(record.getDelFlag(), DelFlagEnum.YES.getCode())) {
            return false;
        }
        if (Objects.equals(record.getParentId(), FileConstants.TOP_PARENT_ID)) {
            return true;
        }
        return checkUpFileAvailable(record.getParentId());
    }

    /**
     * 通过文件ID查询对应的分享ID集合
     *
     * @param allAvailableFileIdList
     * @return
     */
    private List<Long> getShareIdListByFileIdList(List<Long> allAvailableFileIdList) {
        QueryWrapper queryWrapper = Wrappers.query();
        queryWrapper.select("share_id");
        queryWrapper.in("file_id", allAvailableFileIdList);
        List<Long> shareIdList = iShareFileService.listObjs(queryWrapper, value -> (Long) value);
        return shareIdList;
    }

    /**
     * 执行分享文件下载的动作
     * 委托文件模块去做
     *
     * @param context
     */
    private void doDownload(ShareFileDownloadContext context) {
        FileDownloadContext fileDownloadContext = new FileDownloadContext();
        fileDownloadContext.setFileId(context.getFileId());
        fileDownloadContext.setUserId(context.getUserId());
        fileDownloadContext.setResponse(context.getResponse());
        iUserFileService.downloadWithoutCheckUser(fileDownloadContext);
    }

    /**
     * 执行保存我的网盘动作
     * 委托文件模块做文件拷贝的操作
     *
     * @param context
     */
    private void doSaveFiles(ShareSaveContext context) {
        CopyFileContext copyFileContext = new CopyFileContext();
        copyFileContext.setFileIdList(context.getFileIdList());
        copyFileContext.setTargetParentId(context.getTargetParentId());
        copyFileContext.setUserId(context.getUserId());
        iUserFileService.copy(copyFileContext);
    }

    /**
     * 校验文件ID是否属于某一个分享
     *
     * @param shareId
     * @param fileIdList
     */
    private void checkFileIdIsOnShareStatus(Long shareId, List<Long> fileIdList) {
        checkFileIdIsOnShareStatusAndGetAllShareUserFiles(shareId, fileIdList);
    }

    /**
     * 校验文件是否处于分享状态，返回该分享的所有文件列表
     *
     * @param shareId
     * @param fileIdList
     * @return
     */
    private List<MlUserFileVO> checkFileIdIsOnShareStatusAndGetAllShareUserFiles(Long shareId, List<Long> fileIdList) {
        List<Long> shareFileIdList = getShareFileIdList(shareId);
        if (CollectionUtils.isEmpty(shareFileIdList)) {
            return Lists.newArrayList();
        }
        List<MlUserFile> allFileRecords = iUserFileService.findAllFileRecordsByFileIdList(shareFileIdList);
        if (CollectionUtils.isEmpty(allFileRecords)) {
            return Lists.newArrayList();
        }
        allFileRecords = allFileRecords.stream()
                .filter(Objects::nonNull)
                .filter(record -> Objects.equals(record.getDelFlag(), DelFlagEnum.NO.getCode()))
                .collect(Collectors.toList());

        List<Long> allFileIdList = allFileRecords.stream().map(MlUserFile::getFileId).collect(Collectors.toList());

        if (allFileIdList.containsAll(fileIdList)) {
            return iUserFileService.transferVOList(allFileRecords);
        }

        throw new MediLinkBusinessException(ResponseCode.SHARE_FILE_MISS);
    }

    /**
     * 拼装简单文件分享详情的用户信息
     *
     * @param context
     */
    private void assembleShareSimpleUserInfo(QueryShareSimpleDetailContext context) {
        MlUser record = iUserService.getById(context.getRecord().getCreateUser());
        if (Objects.isNull(record)) {
            throw new MediLinkBusinessException("用户信息查询失败");
        }
        ShareUserInfoVO shareUserInfoVO = new ShareUserInfoVO();

        shareUserInfoVO.setUserId(record.getUserId());
        shareUserInfoVO.setUsername(encryptUsername(record.getUsername()));

        context.getVo().setShareUserInfoVO(shareUserInfoVO);
    }

    /**
     * 填充简单分享详情实体信息
     *
     * @param context
     */
    private void assembleMainShareSimpleInfo(QueryShareSimpleDetailContext context) {
        MlShare record = context.getRecord();
        ShareSimpleDetailVO vo = context.getVo();
        vo.setShareId(record.getShareId());
        vo.setShareStrategy(record.getShareStrategy());
    }

    /**
     * 初始化简单分享详情的VO对象
     *
     * @param context
     */
    private void initShareSimpleVO(QueryShareSimpleDetailContext context) {
        ShareSimpleDetailVO vo = new ShareSimpleDetailVO();
        context.setVo(vo);
    }

    /**
     * 查询分享者的信息
     *
     * @param context
     */
    private void assembleShareUserInfo(QueryShareDetailContext context) {
        MlUser record = iUserService.getById(context.getRecord().getCreateUser());
        if (Objects.isNull(record)) {
            throw new MediLinkBusinessException("用户信息查询失败");
        }
        ShareUserInfoVO shareUserInfoVO = new ShareUserInfoVO();

        shareUserInfoVO.setUserId(record.getUserId());
        shareUserInfoVO.setUsername(encryptUsername(record.getUsername()));

        context.getVo().setShareUserInfoVO(shareUserInfoVO);
    }

    /**
     * 加密用户名称
     *
     * @param username
     * @return
     */
    private String encryptUsername(String username) {
        StringBuffer stringBuffer = new StringBuffer(username);
        stringBuffer.replace(MediLinkConstants.TWO_INT, username.length() - MediLinkConstants.TWO_INT, MediLinkConstants.COMMON_ENCRYPT_STR);
        return stringBuffer.toString();
    }

    /**
     * 查询分享对应的文件列表
     * <p>
     * 1、查询分享对应的文件ID集合
     * 2、根据文件ID来查询文件列表信息
     *
     * @param context
     */
    private void assembleShareFilesInfo(QueryShareDetailContext context) {
        List<Long> fileIdList = getShareFileIdList(context.getShareId());

        QueryFileListContext queryFileListContext = new QueryFileListContext();
        queryFileListContext.setUserId(context.getRecord().getCreateUser());
        queryFileListContext.setDelFlag(DelFlagEnum.NO.getCode());
        queryFileListContext.setFileIdList(fileIdList);

        List<MlUserFileVO> mlUserFileVOList = iUserFileService.getFileList(queryFileListContext);
        context.getVo().setMlUserFileVOList(mlUserFileVOList);
    }

    /**
     * 查询分享对应的文件ID集合
     *
     * @param shareId
     * @return
     */
    private List<Long> getShareFileIdList(Long shareId) {
        if (Objects.isNull(shareId)) {
            return Lists.newArrayList();
        }
        QueryWrapper queryWrapper = Wrappers.query();
        queryWrapper.select("file_id");
        queryWrapper.eq("share_id", shareId);
        List<Long> fileIdList = iShareFileService.listObjs(queryWrapper, value -> (Long) value);
        return fileIdList;
    }

    /**
     * 查询分享的主体信息
     *
     * @param context
     */
    private void assembleMainShareInfo(QueryShareDetailContext context) {
        MlShare record = context.getRecord();
        ShareDetailVO vo = context.getVo();
        vo.setShareId(record.getShareId());
        vo.setShareStrategy(record.getShareStrategy());
        vo.setCreateTime(record.getCreateTime());
        vo.setShareDay(record.getShareDay());
        vo.setShareEndTime(record.getShareEndTime());
    }

    /**
     * 初始化文件详情的VO实体
     *
     * @param context
     */
    private void initShareVO(QueryShareDetailContext context) {
        ShareDetailVO vo = new ShareDetailVO();
        context.setVo(vo);
    }

    /**
     * 检查分享的状态是不是正常
     *
     * @param shareId
     * @return
     */
    private MlShare checkShareStatus(Long shareId) {
        MlShare record = getById(shareId);
        System.out.println(record);

        if (Objects.isNull(record)) {
            throw new MediLinkBusinessException(ResponseCode.SHARE_CANCELLED);
        }

        if (Objects.equals(ShareStatusEnum.FILE_DELETED.getCode(), record.getShareStatus())) {
            throw new MediLinkBusinessException(ResponseCode.SHARE_FILE_MISS);
        }

        if (Objects.equals(ShareDayTypeEnum.PERMANENT_VALIDITY.getCode(), record.getShareDayType())) {
            return record;
        }

        if (record.getShareEndTime().before(new Date())) {
            throw new MediLinkBusinessException(ResponseCode.SHARE_EXPIRE);
        }

        return record;
    }

    /**
     * 取消文件和分享的关联关系数据
     *
     * @param context
     */
    private void doCancelShareFiles(CancelShareContext context) {
        QueryWrapper queryWrapper = Wrappers.query();
        queryWrapper.in("share_id", context.getShareIdList());
        queryWrapper.eq("create_user", context.getUserId());
        if (!iShareFileService.remove(queryWrapper)) {
            throw new MediLinkBusinessException("取消分享失败");
        }
    }

    /**
     * 执行取消文件分享的动作
     *
     * @param context
     */
    private void doCancelShare(CancelShareContext context) {
        List<Long> shareIdList = context.getShareIdList();
        if (!removeByIds(shareIdList)) {
            throw new MediLinkBusinessException("取消分享失败");
        }
    }

    /**
     * 检查用户是否拥有取消对应分享链接的权限
     *
     * @param context
     */
    private void checkUserCancelSharePermission(CancelShareContext context) {
        List<Long> shareIdList = context.getShareIdList();
        Long userId = context.getUserId();
        List<MlShare> records = listByIds(shareIdList);
        if (CollectionUtils.isEmpty(records)) {
            throw new MediLinkBusinessException("您无权限操作取消分享的动作");
        }
        for (MlShare record : records) {
            if (!Objects.equals(userId, record.getCreateUser())) {
                throw new MediLinkBusinessException("您无权限操作取消分享的动作");
            }
        }
    }

    /**
     * 拼装对应的返回VO
     *
     * @param context
     * @return
     */
    private MlShareUrlVO assembleShareVO(CreateShareUrlContext context) {
        MlShare record = context.getRecord();
        MlShareUrlVO vo = new MlShareUrlVO();
        vo.setShareId(record.getShareId());
        vo.setShareStrategy(record.getShareStrategy());
        vo.setShareUrl(record.getShareUrl());
        vo.setShareStatus(record.getShareStatus());
        return vo;
    }

    /**
     * 保存分享和分享文件的关联关系
     *
     * @param context
     */
    private void saveShareFiles(CreateShareUrlContext context) {
        SaveShareFilesContext saveShareFilesContext = new SaveShareFilesContext();
        saveShareFilesContext.setShareId(context.getRecord().getShareId());
        saveShareFilesContext.setShareFileIdList(context.getShareFileIdList());
        saveShareFilesContext.setUserId(context.getUserId());
        iShareFileService.saveShareFiles(saveShareFilesContext);
    }

    /**
     * 拼装分享的实体，并保存到数据库中
     *
     * @param context
     */
    private void saveShare(CreateShareUrlContext context) {
        MlShare record = new MlShare();

        record.setShareId(IdUtil.get());
        record.setShareStrategy(context.getShareStrategy());
        record.setShareDayType(context.getShareDayType());
        CPABETree tree = TreeUtil.getTreeByStrategy(context.getShareStrategy());

        resolveStrategyAttributes(tree);

        record.setShareStrategyTree(tree);

        Integer shareDay = ShareDayTypeEnum.getShareDayByCode(context.getShareDayType());
        if (Objects.equals(MediLinkConstants.MINUS_ONE_INT, shareDay)) {
            throw new MediLinkBusinessException("分享天数非法");
        }

        record.setShareDay(shareDay);
        record.setShareEndTime(DateUtil.offsetDay(new Date(), shareDay));
        record.setShareUrl(createShareUrl(record.getShareId()));
        record.setShareStatus(ShareStatusEnum.NORMAL.getCode());
        record.setCreateUser(context.getUserId());
        record.setCreateTime(new Date());

        if (!save(record)) {
            throw new MediLinkBusinessException("保存分享信息失败");
        }

        context.setRecord(record);
    }

    /**
     * 统一可达叶子节点的属性ID，忽略解析器的占位节点。
     * @param tree 策略树
     */
    private void resolveStrategyAttributes(CPABETree tree) {
        for (Long index : tree.getDfsNodesSequence()) {
            CPABENode node = tree.getNodes().get(index.intValue());
            if (!node.isLeaf() || node.getAtt() == null) continue;
            MlAttribute attribute;
            try {
                attribute = iAttributeService.getById(IdUtil.decrypt(node.getAtt()));
            } catch (Exception e) {
                String[] parts = node.getAtt().split(":", 2);
                if (parts.length != 2) throw new MediLinkBusinessException("访问策略中的属性无效");
                attribute = iAttributeService.getAttributeByNameAndValue(parts[0], parts[1]);
            }
            if (attribute == null) throw new MediLinkBusinessException("访问策略中的属性不存在");
            node.setAtt(IdUtil.encrypt(attribute.getAttributeId()));
        }
    }

    /** 创建分享的URL。 */
    private String createShareUrl(Long shareId) {
        if (Objects.isNull(shareId)) {
            throw new MediLinkBusinessException("分享的ID不能为空");
        }
        String sharePrefix = config.getSharePrefix();
        if (!sharePrefix.endsWith(MediLinkConstants.SLASH_STR)) {
            sharePrefix += MediLinkConstants.SLASH_STR;
        }
        return sharePrefix + URLEncoder.encode(IdUtil.encrypt(shareId));
    }

    /**
     * 创建分享链接后置处理
     *
     * @param context
     * @param vo
     */
    private void afterCreate(CreateShareUrlContext context, MlShareUrlVO vo) {
        BloomFilter<Long> bloomFilter = manager.getFilter(BLOOM_FILTER_NAME);
        if (Objects.nonNull(bloomFilter)) {
            bloomFilter.put(context.getRecord().getShareId());
            log.info("crate share, add share id to bloom filter, share id is {}", context.getRecord().getShareId());
        }

        Long shareId = context.getRecord().getShareId();
        List<Long> allUserIdList = iUserService.list().stream().map(MlUser::getUserId).collect(Collectors.toList());

        // 遍历所有用户，如果用户在分享策略中，则添加到分享记录中
        for (Long userId : allUserIdList) {
            if (Objects.equals(userId, context.getUserId())) {
                continue;
            }
            if (checkShareUserAvailable(shareId, userId)) {
                MlShareTo record = new MlShareTo();

                record.setShareId(shareId);
                record.setUserId(userId);
                record.setCreateUser(context.getUserId());
                record.setCreateTime(new Date());

                iShareToService.save(record);
            }
        }
    }

    private String decryptShareStrategy(String strategyString) {
        StringBuilder strategy = new StringBuilder();
        String[] strategyStringToken = strategyString.split(" ");

        for (String token : strategyStringToken) {
            if (token.equals("(") || token.equals(")") || token.equals("or") || token.equals("and") || token.startsWith("query:") || !token.endsWith("==")) {
                strategy.append(token).append(" ");
                continue;
            }

            Long attributeId = IdUtil.decrypt(token);
            MlAttribute attribute = iAttributeService.getById(attributeId);

            strategy.append(attribute.getAttributeName()).append("(").append(attribute.getAttributeValue()).append(")").append(" ");
        }

        return strategy.toString();
    }

    private Boolean checkShareUserAvailable(Long shareId, Long userId) {
        List<UserAttributeVO> userAttributeVOS = iUserAttributeService.getAttributeByUserId(userId);
        List<Long> attributes = userAttributeVOS.stream().map(UserAttributeVO::getAttributeId).collect(Collectors.toList());

//        System.out.println(userId);
//        System.out.println(attributes.stream().map(IdUtil::encrypt).collect(Collectors.toList()));
//        cacheService.getById(shareId).getShareStrategyTree().printTree();

        return TreeUtil.matchStrategy(cacheService.getById(shareId).getShareStrategyTree(), cacheService.getById(shareId).getShareStrategyTree().getRoot(), attributes);
    }

    private void doCancelShareTo(CancelShareContext context) {
        QueryWrapper queryWrapper = Wrappers.query();
        queryWrapper.in("share_id", context.getShareIdList());

        List<MlShareTo> shareToList = iShareToService.list(queryWrapper);
        if (shareToList.isEmpty()) {
            // 如果是空就直接退出, 不用执行删除
            return ;
        }

        if (!iShareToService.remove(queryWrapper)) {
            throw new MediLinkBusinessException("取消分享失败");
        }
    }
}
