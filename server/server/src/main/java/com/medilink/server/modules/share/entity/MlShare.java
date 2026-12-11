package com.medilink.server.modules.share.entity;

import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import com.baomidou.mybatisplus.extension.handlers.JacksonTypeHandler;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.medilink.web.serializer.CPABETree;
import com.medilink.web.serializer.CPABETreeDeserializer;
import com.medilink.web.serializer.CPABETreeSerializer;
import lombok.Data;

import java.io.Serializable;
import java.util.Date;

/**
 * 用户分享表
 * @TableName ml_share
 */
@TableName(value ="ml_share", autoResultMap = true)
@Data
public class MlShare implements Serializable {
    /**
     * 分享id
     */
    @TableId(value = "share_id")
    private Long shareId;

    /**
     * 分享策略
     */
    @TableField(value = "share_strategy")
    private String shareStrategy;

    /**
     * 分享策略树（JSON存储）
     */
    @TableField(value = "share_strategy_tree", typeHandler = JacksonTypeHandler.class)
    @JsonSerialize(using = CPABETreeSerializer.class)
    @JsonDeserialize(using = CPABETreeDeserializer.class)
    private CPABETree shareStrategyTree;

    /**
     * 分享类型（0 永久有效；1 7天有效；2 30天有效）
     */
    @TableField(value = "share_day_type")
    private Integer shareDayType;

    /**
     * 分享有效天数（永久有效为0）
     */
    @TableField(value = "share_day")
    private Integer shareDay;

    /**
     * 分享结束时间
     */
    @TableField(value = "share_end_time")
    private Date shareEndTime;

    /**
     * 分享链接地址
     */
    @TableField(value = "share_url")
    private String shareUrl;

    /**
     * 分享状态（0 正常；1 有文件被删除）
     */
    @TableField(value = "share_status")
    private Integer shareStatus;

    /**
     * 分享创建人
     */
    @TableField(value = "create_user")
    private Long createUser;

    /**
     * 创建时间
     */
    @TableField(value = "create_time")
    private Date createTime;

    @TableField(exist = false)
    private static final long serialVersionUID = 1L;
}