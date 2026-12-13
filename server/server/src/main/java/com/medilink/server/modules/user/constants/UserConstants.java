package com.medilink.server.modules.user.constants;

/**
 * 用户模块的常量类
 */
public interface UserConstants {

    /**
     * 登录用户的用户ID的key值
     */
    String LOGIN_USER_ID = "LOGIN_USER_ID";

    /**
     * 用户登录缓存前缀
     */
    String USER_LOGIN_PREFIX = "USER_LOGIN_";

    /**
     * 用户角色缓存前缀
     */
    String USER_ROLE_PREFIX = "USER_ROLE_";

    /**
     * 用户忘记密码-重置密码临时token的key
     */
    String FORGET_USERNAME = "FORGET_USERNAME";

    /**
     * 用户角色-管理员
     */
    String USER_ROLE_ADMIN = "admin";
    String USER_ROLE_PATIENT = "patient";
    String USER_ROLE_HOSPITAL_ADMIN = "hospital_admin";

    /**
     * 用户默认密码
     */
    String USER_DEFAULT_PASSWORD = "12345678"; //default

    /**
     * 一天的毫秒值
     */
    Long ONE_DAY_LONG = 24L * 60L * 60L * 1000L;

    /**
     * 五分钟的毫秒值
     */
    Long FIVE_MINUTES_LONG = 5L * 60L * 1000L;


}
