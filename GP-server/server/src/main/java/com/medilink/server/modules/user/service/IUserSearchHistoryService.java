package com.medilink.server.modules.user.service;

import com.baomidou.mybatisplus.extension.service.IService;
import com.medilink.server.modules.user.context.QueryUserSearchHistoryContext;
import com.medilink.server.modules.user.entity.MlUserSearchHistory;
import com.medilink.server.modules.user.vo.UserSearchHistoryVO;

import java.util.List;

/**
 * @description 针对表【ml_user_search_history(用户搜索历史表)】的数据库操作Service
 */
public interface IUserSearchHistoryService extends IService<MlUserSearchHistory> {

    /**
     * 查询用户的搜索历史记录，默认十条
     *
     * @param context
     * @return
     */
    List<UserSearchHistoryVO> getUserSearchHistories(QueryUserSearchHistoryContext context);

}
