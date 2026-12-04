package com.medilink.server.modules.user.admin.controller;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.google.common.base.Splitter;
import com.medilink.core.constants.MediLinkConstants;
import com.medilink.core.response.R;
import com.medilink.core.utils.IdUtil;
import com.medilink.server.common.annotation.AdminLoginIgnore;
import com.medilink.server.common.utils.UserIdUtil;
import com.medilink.server.modules.user.admin.PO.AttributePO;
import com.medilink.server.modules.user.admin.VO.AttributeInfoVO;
import com.medilink.server.modules.user.admin.VO.UserInfoVO;
import com.medilink.server.modules.user.admin.service.AdminService;
import com.medilink.server.modules.user.context.AddAttributeContext;
import com.medilink.server.modules.user.context.ChangePasswordContext;
import com.medilink.server.modules.user.context.UserRegisterContext;
import com.medilink.server.modules.user.context.UserUpdateContext;
import com.medilink.server.modules.user.converter.UserConverter;
import com.medilink.server.modules.user.entity.MlUser;
import com.medilink.server.modules.user.po.ChangePasswordPO;
import com.medilink.server.modules.user.po.UserRegisterPO;
import com.medilink.server.modules.user.po.UserUpdatePO;
import com.medilink.server.modules.user.service.IUserService;
import io.swagger.annotations.Api;
import io.swagger.annotations.ApiModelProperty;
import io.swagger.annotations.ApiOperation;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import javax.validation.constraints.NotBlank;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * 该类是管理员用户模块的控制器实体
 */
@RestController
@RequestMapping("admin")
@Api(tags = "管理员模块")
@Slf4j
public class AdminController {

    @Autowired
    private AdminService adminService;

    @Autowired
    private UserConverter userConverter;

    @Autowired
    private IUserService userService;

    @ApiOperation(
            value = "用户注册接口",
            notes = "该接口提供了用户注册的功能，实现了冥等性注册的逻辑，可以放心多并发调用",
            consumes = MediaType.APPLICATION_JSON_UTF8_VALUE,
            produces = MediaType.APPLICATION_JSON_UTF8_VALUE
    )
    @PostMapping("register")
    public R register(@Validated @RequestBody UserRegisterPO userRegisterPO) {
        UserRegisterContext userRegisterContext = userConverter.userRegisterPO2UserRegisterContext(userRegisterPO);
        adminService.register(userRegisterContext);
        return R.success();
    }

    @ApiOperation(
            value = "查询所有用户接口",
            notes = "该接口提供了查询系统所有用户",
            consumes = MediaType.APPLICATION_JSON_UTF8_VALUE,
            produces = MediaType.APPLICATION_JSON_UTF8_VALUE
    )
    @GetMapping("user/list")
    public R<List<UserInfoVO>> userList(
             @RequestParam(value = "pageNum", defaultValue = "1", required = false) Long pageNum,
             @RequestParam(value = "pageSize", defaultValue = "10", required = false) Long pageSize
    ) {
        return R.data(adminService.userList(pageNum, pageSize));
    }

    @ApiOperation(
            value = "用户编辑接口",
            notes = "该接口提供了用户编辑的功能",
            consumes = MediaType.APPLICATION_JSON_UTF8_VALUE,
            produces = MediaType.APPLICATION_JSON_UTF8_VALUE
    )
    @PostMapping("user/edit")
    public R editUser(@Validated @RequestBody UserUpdatePO updateUserPO) {
        UserUpdateContext userUpdateContext = userConverter.userUpdatePO2UserUpdateContext(updateUserPO);
        userUpdateContext.setUserId(IdUtil.decrypt(updateUserPO.getUserid()));
        userUpdateContext.setAttributeID(
                updateUserPO.getAttributeID().stream()
                        .map(IdUtil::decrypt)
                        .collect(Collectors.toList())
        );
        adminService.updateUser(userUpdateContext);
        return R.success();
    }

    @ApiOperation(
            value = "用户删除接口",
            notes = "该接口提供了用户删除的功能",
            consumes = MediaType.APPLICATION_JSON_UTF8_VALUE,
            produces = MediaType.APPLICATION_JSON_UTF8_VALUE
    )
    @GetMapping("user/delete")
    public R deleteUser(@NotBlank(message = "用户ID不能为空") @RequestParam(value = "userIds", required = false) String userIds) {
        List<Long> userIdList = Splitter.on(MediLinkConstants.COMMON_SEPARATOR).splitToList(userIds).stream().map(IdUtil::decrypt).collect(Collectors.toList());
        for (Long userId : userIdList) {
            adminService.deleteUser(userId);
        }
        return R.success();
    }

    @ApiOperation(
            value = "用户密码重置接口",
            notes = "该接口提供了用户密码重置的功能",
            consumes = MediaType.APPLICATION_JSON_UTF8_VALUE,
            produces = MediaType.APPLICATION_JSON_UTF8_VALUE
    )
    @GetMapping("user/reset/password")
    public R resetPassword(@NotBlank(message = "用户ID不能为空") @RequestParam(value = "userId", required = false) String userId) {
        Long userIdLong = IdUtil.decrypt(userId);
        adminService.resetPassword(userIdLong);
        return R.success();
    }

    @ApiOperation(
            value = "查询所有属性接口",
            notes = "该接口提供了查询系统所有属性",
            consumes = MediaType.APPLICATION_JSON_UTF8_VALUE,
            produces = MediaType.APPLICATION_JSON_UTF8_VALUE
    )
    @AdminLoginIgnore
    @GetMapping("attribute/list")
    public R<List<AttributeInfoVO>> attributeList(
            @RequestParam(value = "pageNum", defaultValue = "1", required = false) Long pageNum,
            @RequestParam(value = "pageSize", defaultValue = "100", required = false) Long pageSize
    ) {
        return R.data(userService.attributeList(pageNum, pageSize));
    }

    @ApiOperation(
            value = "属性增加接口",
            notes = "该接口提供了属性增加的功能",
            consumes = MediaType.APPLICATION_JSON_UTF8_VALUE,
            produces = MediaType.APPLICATION_JSON_UTF8_VALUE
    )
    @PostMapping("attribute/add")
    public R addAttribute(@Validated @RequestBody AttributePO attributePO) {
        AddAttributeContext attributeContext = userConverter.attributePO2addAttributeContext(attributePO);
        adminService.addAttribute(attributeContext);
        return R.success();
    }

    @ApiOperation(
            value = "属性批量添加接口",
            notes = "该接口提供了属性编辑的功能",
            consumes = MediaType.APPLICATION_JSON_UTF8_VALUE,
            produces = MediaType.APPLICATION_JSON_UTF8_VALUE
    )
    @PostMapping("attribute/add/batch")
    public R addAttributes(@Validated @RequestBody List<AttributePO> attributePOs) {
        // 用于收集处理结果
        List<String> successList = new ArrayList<>();
        List<String> failList = new ArrayList<>();

        for (AttributePO attributePO : attributePOs) {
            try {
                AddAttributeContext attributeContext = userConverter.attributePO2addAttributeContext(attributePO);
                adminService.addAttribute(attributeContext);
                successList.add(attributePO.getAttributeName() + ": " + attributePO.getAttributeValue()); // 假设属性有name字段
            } catch (Exception e) {
                failList.add(attributePO.getAttributeName() + ": " + e.getMessage());
                log.error("添加属性失败: {}", attributePO);
            }
        }

        return failList.isEmpty() ? R.success() : R.fail("成功添加" + successList.size() + "条数据, 部分数据存在重复, 请检查!");
    }

    @ApiOperation(
            value = "属性删除接口",
            notes = "该接口提供了用户删除的功能",
            consumes = MediaType.APPLICATION_JSON_UTF8_VALUE,
            produces = MediaType.APPLICATION_JSON_UTF8_VALUE
    )
    @GetMapping("attribute/delete")
    public R deleteAttribute(@NotBlank(message = "属性ID不能为空") @RequestParam(value = "attributeIds", required = false) String attributeIds) {
        List<Long> attributeIdList = Splitter.on(MediLinkConstants.COMMON_SEPARATOR).splitToList(attributeIds).stream().map(IdUtil::decrypt).collect(Collectors.toList());
        for (Long attributeId : attributeIdList) {
            adminService.deleteAttribute(attributeId);
        }
        return R.success();
    }
}
