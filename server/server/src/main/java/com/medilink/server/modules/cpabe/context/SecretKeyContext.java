package com.medilink.server.modules.cpabe.context;

import lombok.Data;

import javax.servlet.http.HttpServletResponse;
import java.io.Serializable;

/**
 * 文件下载的上下文实体对象
 */
@Data
public class SecretKeyContext implements Serializable {

    private static final long serialVersionUID = -8571038899400767013L;

    /**
     * 请求响应对象
     */
    private HttpServletResponse response;

    /**
     * 当前登录的用户ID
     */
    private Long userId;

}
