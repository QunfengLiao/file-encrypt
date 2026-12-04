package com.medilink.server.modules.share.controller;

import com.google.common.base.Splitter;
import com.medilink.server.modules.share.context.*;
import com.medilink.server.modules.share.converter.ShareConverter;
import com.medilink.core.constants.MediLinkConstants;
import com.medilink.core.response.R;
import com.medilink.core.utils.IdUtil;
import com.medilink.server.common.annotation.LoginIgnore;
import com.medilink.server.common.utils.ShareIdUtil;
import com.medilink.server.common.utils.UserIdUtil;
import com.medilink.server.modules.file.vo.MlUserFileVO;
import com.medilink.server.modules.share.po.CancelSharePO;
import com.medilink.server.modules.share.po.CreateShareUrlPO;
import com.medilink.server.modules.share.po.ShareSavePO;
import com.medilink.server.modules.share.service.IShareService;
import com.medilink.server.modules.share.vo.*;
import io.swagger.annotations.Api;
import io.swagger.annotations.ApiOperation;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import javax.servlet.http.HttpServletResponse;
import javax.validation.constraints.NotBlank;
import java.io.UnsupportedEncodingException;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.stream.Collectors;

@Api(tags = "分享模块")
@RestController
@Validated
public class ShareController {

    @Autowired
    private IShareService iShareService;

    @Autowired
    private ShareConverter shareConverter;

    @ApiOperation(
            value = "创建分享链接",
            notes = "该接口提供了创建分享链接的功能",
            consumes = MediaType.APPLICATION_JSON_UTF8_VALUE,
            produces = MediaType.APPLICATION_JSON_UTF8_VALUE
    )
    @PostMapping("share")
    public R<MlShareUrlVO> create(@Validated @RequestBody CreateShareUrlPO createShareUrlPO) throws UnsupportedEncodingException {
        createShareUrlPO.setShareStrategy(URLDecoder.decode(createShareUrlPO.getShareStrategy(), StandardCharsets.UTF_8.name()));
        CreateShareUrlContext context = shareConverter.createShareUrlPO2CreateShareUrlContext(createShareUrlPO);

        String shareFileIds = createShareUrlPO.getShareFileIds();
        List<Long> shareFileIdList = Splitter.on(MediLinkConstants.COMMON_SEPARATOR).splitToList(shareFileIds).stream().map(IdUtil::decrypt).collect(Collectors.toList());

        context.setShareFileIdList(shareFileIdList);
        MlShareUrlVO vo = iShareService.create(context);
        return R.data(vo);
    }

    @ApiOperation(
            value = "分享策略转为树状图",
            notes = "该接口提供了分享策略转为树状图的功能",
            consumes = MediaType.APPLICATION_JSON_UTF8_VALUE,
            produces = MediaType.APPLICATION_JSON_UTF8_VALUE
    )
    @GetMapping("strategy2tree")
    public R<MlTreemapVO> shareStrategyToTreemap(
            @NotBlank(message = "分享策略不能为空") @RequestParam(value = "strategyString") String strategyString
    ) throws UnsupportedEncodingException {
        strategyString = URLDecoder.decode(strategyString, StandardCharsets.UTF_8.name());
        System.out.println(strategyString);
        MlTreemapVO vo = iShareService.shareStrategyToTreemap(strategyString);
        return R.data(vo);
    }

    @ApiOperation(
            value = "根据shareId查询树状图",
            notes = "该接口提供了根据shareId查询树状图的功能",
            consumes = MediaType.APPLICATION_JSON_UTF8_VALUE,
            produces = MediaType.APPLICATION_JSON_UTF8_VALUE
    )
    @GetMapping("treemap")
    public R<MlTreemapVO> getTreeMap(
            @NotBlank(message = "分享策略不能为空") @RequestParam(value = "shareId") String shareId
    ) {
//        System.out.println(IdUtil.decrypt(shareId));
        MlTreemapVO vo = iShareService.treemapByShareId(IdUtil.decrypt(shareId));
//        System.out.println(vo);
        return R.data(vo);
    }

    @ApiOperation(
            value = "查询分享链接列表",
            notes = "该接口提供了查询分享链接列表的功能",
            consumes = MediaType.APPLICATION_FORM_URLENCODED_VALUE,
            produces = MediaType.APPLICATION_JSON_UTF8_VALUE
    )
    @GetMapping("shares")
    public R<List<MlShareUrlListVO>> getShares() {
        QueryShareListContext context = new QueryShareListContext();
        context.setUserId(UserIdUtil.get());
        List<MlShareUrlListVO> result = iShareService.getShares(context);
        return R.data(result);
    }

    @ApiOperation(
            value = "取消分享",
            notes = "该接口提供了取消分享的功能",
            consumes = MediaType.APPLICATION_JSON_UTF8_VALUE,
            produces = MediaType.APPLICATION_JSON_UTF8_VALUE
    )
    @DeleteMapping("share")
    public R cancelShare(@Validated @RequestBody CancelSharePO cancelSharePO) {
        CancelShareContext context = new CancelShareContext();

        context.setUserId(UserIdUtil.get());

        String shareIds = cancelSharePO.getShareIds();
        List<Long> shareIdList = Splitter.on(MediLinkConstants.COMMON_SEPARATOR).splitToList(shareIds).stream().map(IdUtil::decrypt).collect(Collectors.toList());
        context.setShareIdList(shareIdList);

        iShareService.cancelShare(context);
        return R.success();
    }

    @ApiOperation(
            value = "查询分享的详情",
            notes = "该接口提供了查询分享的详情的功能",
            consumes = MediaType.APPLICATION_FORM_URLENCODED_VALUE,
            produces = MediaType.APPLICATION_JSON_UTF8_VALUE
    )
    @GetMapping("share")
    public R<ShareDetailVO> detail() {
        QueryShareDetailContext context = new QueryShareDetailContext();
        context.setShareId(ShareIdUtil.get());
        ShareDetailVO vo = iShareService.detail(context);    // TODO 必须登录, 查看用户是否有权限
        return R.data(vo);
    }

    @ApiOperation(
            value = "查询分享的简单详情",
            notes = "该接口提供了查询分享的简单详情的功能",
            consumes = MediaType.APPLICATION_FORM_URLENCODED_VALUE,
            produces = MediaType.APPLICATION_JSON_UTF8_VALUE
    )
    @GetMapping("share/simple")
    public R<ShareSimpleDetailVO> simpleDetail(@NotBlank(message = "分享的ID不能为空") @RequestParam(value = "shareId", required = false) String shareId) {
        QueryShareSimpleDetailContext context = new QueryShareSimpleDetailContext();
        context.setShareId(IdUtil.decrypt(shareId));
        ShareSimpleDetailVO vo = iShareService.simpleDetail(context);   // TODO 必须登录, 查看用户是否有权限
        return R.data(vo);
    }

    @ApiOperation(
            value = "获取下一级文件列表",
            notes = "该接口提供了获取下一级文件列表的功能",
            consumes = MediaType.APPLICATION_FORM_URLENCODED_VALUE,
            produces = MediaType.APPLICATION_JSON_UTF8_VALUE
    )
    @GetMapping("share/file/list")
    public R<List<MlUserFileVO>> fileList(@NotBlank(message = "文件的父ID不能为空") @RequestParam(value = "parentId", required = false) String parentId) {
        QueryChildFileListContext context = new QueryChildFileListContext();
        context.setShareId(ShareIdUtil.get());
        context.setParentId(IdUtil.decrypt(parentId));
        List<MlUserFileVO> result = iShareService.fileList(context);  // TODO 必须登录, 查看用户是否有权限
        return R.data(result);
    }

    @ApiOperation(
            value = "保存至我的网盘",
            notes = "该接口提供了保存至我的网盘的功能",
            consumes = MediaType.APPLICATION_JSON_UTF8_VALUE,
            produces = MediaType.APPLICATION_JSON_UTF8_VALUE
    )
    @PostMapping("share/save")
    public R saveFiles(@Validated @RequestBody ShareSavePO shareSavePO) {
        ShareSaveContext context = new ShareSaveContext();

        String fileIds = shareSavePO.getFileIds();
        List<Long> fileIdList = Splitter.on(MediLinkConstants.COMMON_SEPARATOR).splitToList(fileIds).stream().map(IdUtil::decrypt).collect(Collectors.toList());
        context.setFileIdList(fileIdList);

        context.setTargetParentId(IdUtil.decrypt(shareSavePO.getTargetParentId()));
        context.setUserId(UserIdUtil.get());
        context.setShareId(ShareIdUtil.get());

        iShareService.saveFiles(context);
        return R.success();
    }

    @ApiOperation(
            value = "分享文件下载",
            notes = "该接口提供了分享文件下载的功能",
            consumes = MediaType.APPLICATION_FORM_URLENCODED_VALUE,
            produces = MediaType.APPLICATION_JSON_UTF8_VALUE
    )
    @GetMapping("share/file/download")
    public void download(@NotBlank(message = "文件ID不能为空") @RequestParam(value = "fileId", required = false) String fileId,
                         @NotBlank(message = "分享ID不能为空") @RequestParam(value = "shareId", required = false) String shareId,
                         HttpServletResponse response) {
        ShareFileDownloadContext context = new ShareFileDownloadContext();
        context.setFileId(IdUtil.decrypt(fileId));
        context.setShareId(IdUtil.decrypt(shareId));
        context.setUserId(UserIdUtil.get());
        context.setResponse(response);
        System.out.println(context);
        iShareService.download(context);
    }

    @ApiOperation(
            value = "查询有哪些文件是分享给我的",
            notes = "查询有哪些文件是分享给我的",
            consumes = MediaType.APPLICATION_JSON_UTF8_VALUE,
            produces = MediaType.APPLICATION_JSON_UTF8_VALUE
    )
    @GetMapping("share/toMe")
    public R<List<MlShareUrlListVO>> getSharesToMe() {
        QueryShareListContext context = new QueryShareListContext();
        context.setUserId(UserIdUtil.get());
        List<MlShareUrlListVO> result = iShareService.getSharesToMe(context);
        return R.data(result);
    }
}
