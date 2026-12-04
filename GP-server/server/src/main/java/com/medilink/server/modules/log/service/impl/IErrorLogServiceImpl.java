package com.medilink.server.modules.log.service.impl;

import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.medilink.server.modules.log.entity.MlErrorLog;
import com.medilink.server.modules.log.mapper.MlErrorLogMapper;
import com.medilink.server.modules.log.service.IErrorLogService;
import org.springframework.stereotype.Service;

/**
 * @description 针对表【ml_error_log(错误日志表)】的数据库操作Service实现
 */
@Service
public class IErrorLogServiceImpl extends ServiceImpl<MlErrorLogMapper, MlErrorLog>
        implements IErrorLogService {

}




