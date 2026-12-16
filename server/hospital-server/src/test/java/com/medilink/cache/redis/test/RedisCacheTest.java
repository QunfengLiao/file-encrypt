package com.medilink.cache.redis.test;

import cn.hutool.core.lang.Assert;
import com.medilink.cache.core.constants.CacheConstants;
import com.medilink.cache.redis.config.RedisCacheConfig;
import com.medilink.cache.test.CacheAnnotationTester;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.data.redis.RedisAutoConfiguration;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.junit4.SpringJUnit4ClassRunner;

@ActiveProfiles("redis-test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE, classes = {
        RedisCacheConfig.class, RedisAutoConfiguration.class, CacheAnnotationTester.class
})
@RunWith(SpringJUnit4ClassRunner.class)
public class RedisCacheTest {

    @Autowired
    private CacheManager cacheManager;

    @Autowired
    private CacheAnnotationTester cacheAnnotationTester;

    /**
     * 简单测试CacheManger的功能以及获取的Cache对象的功能
     */
    @Test
    public void redisCacheManagerTest() {
        Cache cache = cacheManager.getCache(CacheConstants.MEDILINK_CACHE_NAME);
        Assert.notNull(cache);
        cache.put("name", "value");
        String value = cache.get("name", String.class);
        Assert.isTrue("value".equals(value));
    }

    @Test
    public void redisCacheAnnotationTest() {
        for (int i = 0; i < 2; i++) {
            cacheAnnotationTester.testCacheable("test-user");
        }
    }

}
