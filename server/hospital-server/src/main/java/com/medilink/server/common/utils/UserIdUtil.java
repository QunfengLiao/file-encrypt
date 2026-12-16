package com.medilink.server.common.utils;

import com.medilink.core.constants.MediLinkConstants;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.RequestContextHolder;

/**
 * 当前请求中已认证的用户 ID。
 */
public class UserIdUtil {

    private static final String USER_ID = UserIdUtil.class.getName() + ".userId";

    /**
     * 设置当前请求的用户ID
     *
     * @param userId
     */
    public static void set(Long userId) {
        RequestContextHolder.currentRequestAttributes().setAttribute(USER_ID, userId, RequestAttributes.SCOPE_REQUEST);
    }

    /**
     * 获取当前请求的用户ID
     *
     * @return
     */
    public static Long get() {
        RequestAttributes request = RequestContextHolder.getRequestAttributes();
        Long userId = request == null ? null : (Long) request.getAttribute(USER_ID, RequestAttributes.SCOPE_REQUEST);
        return userId == null ? MediLinkConstants.ZERO_LONG : userId;
    }

}
