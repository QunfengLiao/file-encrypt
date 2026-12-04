package com.medilink.server.common.config;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import java.util.Set;

@RestController
@RequestMapping("/cache")
public class CacheController {

    @Autowired
    private StringRedisTemplate redisTemplate;

    @GetMapping("/keys")
    public Set<String> getCacheKeys() {
        return redisTemplate.keys("MEDILINK_CACHE*"); // 查询所有以 MEDILINK_CACHE 开头的 key
    }

    @GetMapping("/values")
    public void printCacheValues() {
        Set<String> keys = redisTemplate.keys("MEDILINK_CACHE*");
        if (keys != null) {
            for (String key : keys) {
                String value = redisTemplate.opsForValue().get(key);
//                System.out.println("Key: " + key + ", Value: " + value);
            }
        }
    }
}
