package com.medilink.lock.core;

/**
 * 锁相关公用常量类
 */
public interface LockConstants {

    /**
     * 公用lock的名称
     */
    String MEDILINK_LOCK = "medilink-lock;";

    /**
     * 公用lock的path
     * 主要针对zk等节点型软件
     */
    String MEDILINK_LOCK_PATH = "/medilink-lock";

}
