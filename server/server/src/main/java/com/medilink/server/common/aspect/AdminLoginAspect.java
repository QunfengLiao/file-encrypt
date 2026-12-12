package com.medilink.server.common.aspect;

import com.medilink.cache.core.constants.CacheConstants;
import com.medilink.core.response.R;
import com.medilink.core.response.ResponseCode;
import com.medilink.core.utils.JwtUtil;
import com.medilink.server.common.annotation.AdminLoginIgnore;
import com.medilink.server.common.utils.UserIdUtil;
import com.medilink.server.modules.user.constants.UserConstants;
import com.medilink.server.modules.user.entity.MlUser;
import com.medilink.server.modules.user.service.IUserService;
import lombok.extern.slf4j.Slf4j;
import org.apache.commons.lang3.StringUtils;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.Signature;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.aspectj.lang.annotation.Pointcut;
import org.aspectj.lang.reflect.MethodSignature;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import javax.servlet.http.HttpServletRequest;
import java.lang.reflect.Method;
import java.util.Objects;

/**
 * 统一的登录拦截校验切面逻辑实现类
 */
// 将该类标识为 Spring 的组件，Spring 容器会自动管理这个类。
@Component
// 将该类标识为切面类，用于定义横切关注点。
@Aspect
// 为该类自动生成一个名为 log 的日志记录器。
@Slf4j
public class AdminLoginAspect {

    /**
     * 登录认证参数名称
     */
    private static final String LOGIN_AUTH_PARAM_NAME = "authorization";

    /**
     * 请求头登录认证key
     */
    private static final String LOGIN_AUTH_REQUEST_HEADER_NAME = "Authorization";

    /**
     * 切点表达式
     * 表示切面会拦截 com.medilink.server.modules 包下所有 controller 的方法。
     */
//    private final static String POINT_CUT = "execution(* com.medilink.server.modules.*.admin..*(..))";
    private final static String POINT_CUT = "execution(* com.medilink.server.modules.*.admin.controller..*(..))";

    @Autowired
    private CacheManager cacheManager;

    @Autowired
    private IUserService userService;

    /**
     * 切点模版方法
     * 定义了一个切点，名称为 loginAuth。
     */
    @Pointcut(value = POINT_CUT)
    public void adminAuth() {
    }

    /**
     * 切点的环绕增强逻辑
     * 1、需要判断需不需要校验登录信息
     * 2、校验登录信息：
     * a、获取token 从请求头或者参数
     * b、从缓存中获取token，进行比对
     * c、解析token
     * d、将管理员 ID 保存到当前请求，供下游使用
     *
     * @param proceedingJoinPoint
     * @return
     * @throws Throwable
     */
    // 定义了环绕增强逻辑，围绕 adminAuth() 切点执行
    @Around("adminAuth()")
    public Object loginAuthAround(ProceedingJoinPoint proceedingJoinPoint) throws Throwable {
        // 判断是否需要校验登录信息，如果需要，则执行登录校验逻辑
        // 没有 @AdminLoginIgnore 注解的方法会进行管理员校验
        if (checkNeedCheckLoginInfo(proceedingJoinPoint)) {
            // 获取当前请求的 HttpServletRequest 对象
            ServletRequestAttributes servletRequestAttributes = (ServletRequestAttributes) RequestContextHolder.getRequestAttributes();
            // 从请求头或请求参数中获取 accessToken，并进行校验
            HttpServletRequest request = servletRequestAttributes.getRequest();
            String requestURI = request.getRequestURI();
            log.info("成功拦截到请求，URI为：{}", requestURI);
            if (!checkAndSaveAdminId(request)) {
                log.warn("成功拦截到请求，URI为：{}. 检测到用户无管理员权限，将跳转至登录页面", requestURI);
                return R.fail(ResponseCode.ACCESS_DENIED);
            }
            log.info("成功拦截到请求，URI为：{}，请求通过", requestURI);
        }
        return proceedingJoinPoint.proceed();
    }

    /**
     * 校验token并提取userId
     *
     * @param request
     * @return
     */
    private boolean checkAndSaveAdminId(HttpServletRequest request) {
        // 获取 accessToken
        String accessToken = request.getHeader(LOGIN_AUTH_REQUEST_HEADER_NAME);
        if (StringUtils.isBlank(accessToken)) {
            accessToken = request.getParameter(LOGIN_AUTH_PARAM_NAME);
        }
        if (StringUtils.isBlank(accessToken)) {
            return false;
        }

        // 获取 userId 和 role
        Object userId = JwtUtil.analyzeToken(accessToken, UserConstants.LOGIN_USER_ID);
        Object role = JwtUtil.analyzeToken(accessToken, UserConstants.USER_ROLE_PREFIX);
        if (Objects.isNull(userId) || Objects.isNull(role)) {
            return false;
        }

        // 从缓存中获取 token 进行比对
        Cache cache = cacheManager.getCache(CacheConstants.MEDILINK_CACHE_NAME);
        String redisAccessToken = cache.get(UserConstants.USER_LOGIN_PREFIX + userId, String.class);

        if (StringUtils.isBlank(redisAccessToken)) {
            return false;
        }

        // 校验 token 一致性，并检查是否为管理员
        if (!Objects.equals(accessToken, redisAccessToken)) {
            return false;
        }

        if (!Objects.equals(role, UserConstants.USER_ROLE_ADMIN) || userService.lambdaQuery()
                .eq(MlUser::getUserId, userId).eq(MlUser::getRole, UserConstants.USER_ROLE_ADMIN).count() != 1) {
            return false;
        }
        UserIdUtil.set(Long.valueOf(userId.toString()));
        return true;
    }

    /**
     * 检查方法上是否存在 AdminLoginIgnore 注解。如果存在，则不需要校验登录信息；否则，需要校验。
     *
     * @param proceedingJoinPoint
     * @return true 需要校验登录信息 false 不需要
     */
    private boolean checkNeedCheckLoginInfo(ProceedingJoinPoint proceedingJoinPoint) {
        Signature signature = proceedingJoinPoint.getSignature();
        MethodSignature methodSignature = (MethodSignature) signature;
        Method method = methodSignature.getMethod();
        return !method.isAnnotationPresent(AdminLoginIgnore.class);
    }
}
