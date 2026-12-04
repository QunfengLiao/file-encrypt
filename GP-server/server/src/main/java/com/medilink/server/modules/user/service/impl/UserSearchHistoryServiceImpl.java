package com.medilink.server.modules.user.service.impl;

import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.medilink.server.modules.user.context.QueryUserSearchHistoryContext;
import com.medilink.server.modules.user.entity.MlUserSearchHistory;
import com.medilink.server.modules.user.mapper.MlUserSearchHistoryMapper;
import com.medilink.server.modules.user.service.IUserSearchHistoryService;
import com.medilink.server.modules.user.vo.UserSearchHistoryVO;
import org.springframework.stereotype.Service;

import java.util.List;

/**
 * @description 针对表【ml_user_search_history(用户搜索历史表)】的数据库操作Service实现
 */
@Service(value = "userSearchHistoryService")
public class UserSearchHistoryServiceImpl extends ServiceImpl<MlUserSearchHistoryMapper, MlUserSearchHistory> implements IUserSearchHistoryService {

    /**
     * 查询用户的搜索历史记录，默认十条
     *
     * @param context
     * @return
     */
    @Override
    public List<UserSearchHistoryVO> getUserSearchHistories(QueryUserSearchHistoryContext context) {
        return baseMapper.selectUserSearchHistories(context);
    }
}




