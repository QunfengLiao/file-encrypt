-- MediLink - MySQL 8 application schema. Run in an empty database.

CREATE TABLE `ml_attribute` (
  `attribute_id` bigint NOT NULL,
  `attribute_name` varchar(255) DEFAULT NULL,
  `attribute_value` varchar(255) DEFAULT NULL,
  `create_user` bigint DEFAULT NULL,
  `create_time` datetime DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`attribute_id`),
  UNIQUE KEY `idx_name_value` (`attribute_name`,`attribute_value`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='系统所有属性表';

CREATE TABLE `ml_error_log` (
  `id` bigint NOT NULL AUTO_INCREMENT COMMENT '主键',
  `log_content` varchar(900) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '' COMMENT '日志内容',
  `log_status` tinyint DEFAULT '0' COMMENT '日志状态：0 未处理 1 已处理',
  `create_user` bigint NOT NULL COMMENT '创建人',
  `create_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `update_user` bigint NOT NULL COMMENT '更新人',
  `update_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin COMMENT='错误日志表';

CREATE TABLE `ml_file` (
  `file_id` bigint NOT NULL COMMENT '文件id',
  `filename` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '' COMMENT '文件名称',
  `real_path` varchar(700) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '' COMMENT '文件物理路径',
  `file_size` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '' COMMENT '文件实际大小',
  `file_size_desc` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '' COMMENT '文件大小展示字符',
  `file_suffix` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '' COMMENT '文件后缀',
  `file_preview_content_type` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '' COMMENT '文件预览的响应头Content-Type的值',
  `encrypted` tinyint(1) DEFAULT '0' COMMENT '是否为加密文件',
  `identifier` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '' COMMENT '文件唯一标识',
  `create_user` bigint NOT NULL COMMENT '创建人',
  `create_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (`file_id`) USING BTREE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin ROW_FORMAT=DYNAMIC COMMENT='物理文件信息表';

CREATE TABLE `ml_file_chunk` (
  `id` bigint NOT NULL AUTO_INCREMENT COMMENT '主键',
  `identifier` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '' COMMENT '文件唯一标识',
  `real_path` varchar(700) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '' COMMENT '分片真实的存储路径',
  `chunk_number` int NOT NULL DEFAULT '0' COMMENT '分片编号',
  `expiration_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '过期时间',
  `create_user` bigint NOT NULL COMMENT '创建人',
  `create_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_identifier_chunk_number_create_user` (`identifier`,`chunk_number`,`create_user`) USING BTREE COMMENT '文件唯一标识、分片编号和用户ID的唯一索引'
) ENGINE=InnoDB AUTO_INCREMENT=1506 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin COMMENT='文件分片信息表';

CREATE TABLE `ml_share` (
  `share_id` bigint NOT NULL COMMENT '分享id',
  `share_strategy` varchar(255) COLLATE utf8mb4_bin NOT NULL DEFAULT '' COMMENT '分享策略',
  `share_strategy_tree` json DEFAULT NULL COMMENT '分享策略树',
  `share_day` tinyint(1) NOT NULL DEFAULT '0' COMMENT '分享有效天数（永久有效为0）',
  `share_end_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '分享结束时间',
  `share_url` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '' COMMENT '分享链接地址',
  `share_status` tinyint(1) NOT NULL DEFAULT '0' COMMENT '分享状态（0 正常；1 有文件被删除）',
  `create_user` bigint NOT NULL COMMENT '分享创建人',
  `create_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `share_day_type` tinyint(1) NOT NULL DEFAULT '0' COMMENT '分享类型（0 永久有效；1 7天有效；2 30天有效）',
  PRIMARY KEY (`share_id`) USING BTREE,
  UNIQUE KEY `uk_create_user_time` (`create_user`,`create_time`) USING BTREE COMMENT '创建人、创建时间唯一索引'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin ROW_FORMAT=DYNAMIC COMMENT='用户分享表';

CREATE TABLE `ml_share_file` (
  `id` bigint NOT NULL AUTO_INCREMENT COMMENT '主键',
  `share_id` bigint NOT NULL COMMENT '分享id',
  `file_id` bigint NOT NULL COMMENT '文件记录ID',
  `create_user` bigint NOT NULL COMMENT '分享创建人',
  `create_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (`id`) USING BTREE,
  UNIQUE KEY `uk_share_id_file_id` (`share_id`,`file_id`) USING BTREE COMMENT '分享ID、文件ID联合唯一索引'
) ENGINE=InnoDB AUTO_INCREMENT=70 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin ROW_FORMAT=DYNAMIC COMMENT='用户分享文件表';

CREATE TABLE `ml_share_to` (
  `id` bigint NOT NULL AUTO_INCREMENT COMMENT 'id\n',
  `share_id` bigint DEFAULT NULL COMMENT '分享id',
  `user_id` bigint DEFAULT NULL COMMENT '用户id',
  `create_user` bigint DEFAULT NULL COMMENT '创建用户',
  `create_time` datetime DEFAULT NULL COMMENT '创建时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `ml_share_to_id_uindex` (`id`),
  UNIQUE KEY `unique_share_user` (`share_id`,`user_id`)
) ENGINE=InnoDB AUTO_INCREMENT=272 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `ml_user` (
  `user_id` bigint NOT NULL COMMENT '用户id',
  `salt` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '' COMMENT '随机盐值',
  `password` varchar(255) COLLATE utf8mb4_bin NOT NULL DEFAULT '12345678' COMMENT '密码',
  `username` varchar(255) COLLATE utf8mb4_bin NOT NULL DEFAULT '' COMMENT '用户名',
  `create_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `update_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '更新时间',
  `role` varchar(255) COLLATE utf8mb4_bin NOT NULL DEFAULT 'user' COMMENT '用户角色: admin或者user',
  PRIMARY KEY (`user_id`) USING BTREE,
  UNIQUE KEY `uk_username` (`username`) USING BTREE COMMENT '用户名唯一索引'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin ROW_FORMAT=DYNAMIC COMMENT='用户信息表';

CREATE TABLE `ml_user_attribute` (
  `attribute_id` bigint NOT NULL AUTO_INCREMENT,
  `attribute_real_id` bigint DEFAULT NULL,
  `user_id` bigint DEFAULT NULL,
  `create_user` bigint DEFAULT NULL,
  `create_time` datetime DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`attribute_id`),
  UNIQUE KEY `ml_user_attribute_attribute_id_uindex` (`attribute_id`)
) ENGINE=InnoDB AUTO_INCREMENT=88 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='用户属性表';

CREATE TABLE `ml_user_file` (
  `file_id` bigint NOT NULL COMMENT '文件记录ID',
  `user_id` bigint NOT NULL COMMENT '用户ID',
  `parent_id` bigint NOT NULL COMMENT '上级文件夹ID,顶级文件夹为0',
  `real_file_id` bigint NOT NULL DEFAULT '0' COMMENT '真实文件id',
  `filename` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '' COMMENT '文件名',
  `folder_flag` tinyint(1) NOT NULL DEFAULT '0' COMMENT '是否是文件夹 （0 否 1 是）',
  `file_size_desc` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '--' COMMENT '文件大小展示字符',
  `file_type` tinyint(1) NOT NULL DEFAULT '0' COMMENT '文件类型（1 普通文件 2 压缩文件 3 excel 4 word 5 pdf 6 txt 7 图片 8 音频 9 视频 10 ppt 11 源码文件 12 csv）',
  `del_flag` tinyint(1) NOT NULL DEFAULT '0' COMMENT '删除标识（0 否 1 是）',
  `create_user` bigint NOT NULL COMMENT '创建人',
  `create_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '创建时间',
  `update_user` bigint NOT NULL COMMENT '更新人',
  `update_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`file_id`) USING BTREE,
  KEY `index_file_list` (`user_id`,`del_flag`,`parent_id`,`file_type`,`file_id`,`filename`,`folder_flag`,`file_size_desc`,`create_time`,`update_time`) USING BTREE COMMENT '查询文件列表索引'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin ROW_FORMAT=DYNAMIC COMMENT='用户文件信息表';

CREATE TABLE `ml_user_search_history` (
  `id` bigint NOT NULL AUTO_INCREMENT COMMENT '主键',
  `user_id` bigint NOT NULL COMMENT '用户id',
  `search_content` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '' COMMENT '搜索文案',
  `create_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `update_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`) USING BTREE,
  UNIQUE KEY `uk_user_id_search_content_update_time` (`user_id`,`search_content`,`update_time`) USING BTREE COMMENT '用户id、搜索内容和更新时间唯一索引',
  UNIQUE KEY `uk_user_id_search_content` (`user_id`,`search_content`) USING BTREE COMMENT '用户id和搜索内容唯一索引'
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin ROW_FORMAT=DYNAMIC COMMENT='用户搜索历史表';
