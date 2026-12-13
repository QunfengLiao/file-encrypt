package com.medilink.server.common.aspect;

import com.medilink.cache.core.constants.CacheConstants;
import com.medilink.server.common.annotation.LoginIgnore;
import com.medilink.server.common.utils.UserIdUtil;
import com.medilink.core.response.R;
import com.medilink.core.response.ResponseCode;
import com.medilink.core.utils.JwtUtil;
import com.medilink.server.modules.user.constants.UserConstants;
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
public class CommonLoginAspect {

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
    private final static String POINT_CUT = "execution(* com.medilink.server.modules.*.controller..*(..))";

    @Autowired
    private CacheManager cacheManager;

    /**
     * 切点模版方法
     * 定义了一个切点，名称为 loginAuth。
     */
    @Pointcut(value = POINT_CUT)
    public void loginAuth() {

    }

    /**
     * 切点的环绕增强逻辑
     * 1、需要判断需不需要校验登录信息
     * 2、校验登录信息：
     * a、获取token 从请求头或者参数
     * b、从缓存中获取token，进行比对
     * c、解析token
     * d、将用户 ID 保存到当前请求，供下游使用
     *
     * @param proceedingJoinPoint
     * @return
     * @throws Throwable
     */
    // 定义了环绕增强逻辑，围绕 loginAuth() 切点执行
    @Around("loginAuth()")
    public Object loginAuthAround(ProceedingJoinPoint proceedingJoinPoint) throws Throwable {
        // 判断是否需要校验登录信息，如果需要，则执行登录校验逻辑
        // 没有 @LoginIgnore 注解的方法会进行登陆校验
        if (checkNeedCheckLoginInfo(proceedingJoinPoint)) {
            // 获取当前请求的 HttpServletRequest 对象
            ServletRequestAttributes servletRequestAttributes = (ServletRequestAttributes) RequestContextHolder.getRequestAttributes();
            // 从请求头或请求参数中获取 accessToken，并进行校验
            HttpServletRequest request = servletRequestAttributes.getRequest();
            String requestURI = request.getRequestURI();
            log.info("成功拦截到请求，URI为：{}", requestURI);
            // 如果校验通过，将 userId 存入当前请求
            if (!checkAndSaveUserId(request, proceedingJoinPoint.getTarget().getClass())) {
                log.warn("成功拦截到请求，URI为：{}. 检测到用户未登录，将跳转至登录页面", requestURI);
                return R.fail(ResponseCode.NEED_LOGIN);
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
    private boolean checkAndSaveUserId(HttpServletRequest request, Class<?> controller) {
        // 从请求头或请求参数中获取 accessToken
        String accessToken = request.getHeader(LOGIN_AUTH_REQUEST_HEADER_NAME);
        if (StringUtils.isBlank(accessToken)) {
            accessToken = request.getParameter(LOGIN_AUTH_PARAM_NAME);
        }
        if (StringUtils.isBlank(accessToken)) {
            return false;
        }
        // 使用 JwtUtil 解析 accessToken 获取 userId
        Object userId = JwtUtil.analyzeToken(accessToken, UserConstants.LOGIN_USER_ID);
//        System.out.println("userId" + userId );
        if (Objects.isNull(userId)) {
            return false;
        }
        // 利用 userid 作为 key，从缓存中获取对应的value，即 accessToken，并进行比对
        Cache cache = cacheManager.getCache(CacheConstants.MEDILINK_CACHE_NAME);
        String redisAccessToken = cache.get(UserConstants.USER_LOGIN_PREFIX + userId, String.class);

//        System.out.println("redisAccessToken" + redisAccessToken);
        if (StringUtils.isBlank(redisAccessToken)) {
            return false;
        }

        // 如果比对成功，将 userId 存入当前请求
        if (Objects.equals(accessToken, redisAccessToken)) {
            // 患者仅使用个人账号和病历授权，不进入医生的文件、转诊与任职接口。
            if (UserConstants.USER_ROLE_PATIENT.equals(JwtUtil.analyzeToken(accessToken, UserConstants.USER_ROLE_PREFIX))
                    && !com.medilink.server.modules.privacy.controller.ArchiveController.class.isAssignableFrom(controller)
                    && !com.medilink.server.modules.user.controller.UserController.class.isAssignableFrom(controller)) {
                throw new com.medilink.core.exception.MediLinkBusinessException("患者账号仅可使用本人的病历和授权服务");
            }
            UserIdUtil.set(Long.valueOf(userId.toString()));
            return true;
        }

        return false;
    }

    /**
     * 检查方法上是否存在 LoginIgnore 注解。如果存在，则不需要校验登录信息；否则，需要校验。
     *
     * @param proceedingJoinPoint
     * @return true 需要校验登录信息 false 不需要
     */
    private boolean checkNeedCheckLoginInfo(ProceedingJoinPoint proceedingJoinPoint) {
        Signature signature = proceedingJoinPoint.getSignature();
        MethodSignature methodSignature = (MethodSignature) signature;
        Method method = methodSignature.getMethod();
        return !method.isAnnotationPresent(LoginIgnore.class);
    }


}
