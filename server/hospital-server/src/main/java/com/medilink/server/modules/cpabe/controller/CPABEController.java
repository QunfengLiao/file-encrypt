package com.medilink.server.modules.cpabe.controller;

import com.medilink.core.response.R;
import com.medilink.core.utils.IdUtil;
import com.medilink.server.common.annotation.LoginIgnore;
import com.medilink.server.common.utils.UserIdUtil;
import com.medilink.server.modules.cpabe.PO.CTFileUploadPO;
import com.medilink.server.modules.cpabe.VO.CPABEPKVO;
import com.medilink.server.modules.cpabe.VO.StrategyVO;
import com.medilink.server.modules.cpabe.context.SecretKeyContext;
import com.medilink.server.modules.cpabe.service.CPABEService;
import io.swagger.annotations.Api;
import io.swagger.annotations.ApiModelProperty;
import io.swagger.annotations.ApiOperation;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;

import javax.servlet.http.HttpServletResponse;
import javax.validation.constraints.NotBlank;

@RestController
@RequestMapping("cpabe")
@Api(tags = "CPABE功能模块")
public class CPABEController {
    @Autowired
    private CPABEService cpabeService;

    @ApiOperation(
            value = "获取Public Key",
            notes = "该接口提供了用户注册的功能",
            consumes = MediaType.APPLICATION_JSON_UTF8_VALUE,
            produces = MediaType.APPLICATION_JSON_UTF8_VALUE
    )
    @GetMapping("getPK")
    public R<CPABEPKVO> getPublicKey(HttpServletResponse response) {
        return R.data(cpabeService.getPublicKey(response));
    }

    @ApiOperation(
            value = "请求当前用户登录的私钥",
            notes = "该接口提供了用户注册的功能",
            consumes = MediaType.APPLICATION_JSON_UTF8_VALUE,
            produces = MediaType.APPLICATION_JSON_UTF8_VALUE
    )
    @GetMapping("getSK")
    public void getPrivateKey(HttpServletResponse response) {
        SecretKeyContext context = new SecretKeyContext();
        context.setResponse(response);
        context.setUserId(UserIdUtil.get());
        cpabeService.downloadSecretKeyFile(context);
    }

    @ApiOperation(
            value = "保存密文",
            notes = "该接口提供了保存密文的功能",
            consumes = MediaType.APPLICATION_JSON_UTF8_VALUE,
            produces = MediaType.APPLICATION_JSON_UTF8_VALUE
    )
    @PostMapping("saveCipher")
    public R saveCipher(CTFileUploadPO ctFileUploadPO) {
        cpabeService.saveCipher(ctFileUploadPO);
        return R.success();
    }

    @ApiOperation(
            value = "获取密文CT",
            notes = "该接口提供了获取密文的功能",
            consumes = MediaType.APPLICATION_JSON_UTF8_VALUE,
            produces = MediaType.APPLICATION_JSON_UTF8_VALUE
    )
    @GetMapping("getCipher")
    public void getCipher(
            @NotBlank(message = "file id不能为空") @RequestParam(value = "fileId") String fileId,
            HttpServletResponse response
    ) {
        cpabeService.getCipher(IdUtil.decrypt(fileId), response);
    }

    @ApiOperation(
            value = "获取分享策略",
            notes = "该接口提供了获取分享策略的功能",
            consumes = MediaType.APPLICATION_JSON_UTF8_VALUE,
            produces = MediaType.APPLICATION_JSON_UTF8_VALUE
    )
    @GetMapping("getStrategy")
    public R<StrategyVO> getStrategy(
            @NotBlank(message = "分享id不能为空") @RequestParam(value = "shareId") String shareId
    ) {
        return R.data(cpabeService.getStrategy(IdUtil.decrypt(shareId)));
    }
}
