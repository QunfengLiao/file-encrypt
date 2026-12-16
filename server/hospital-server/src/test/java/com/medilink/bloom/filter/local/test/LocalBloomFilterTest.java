package com.medilink.bloom.filter.local.test;

import com.medilink.bloom.filter.core.BloomFilter;
import com.medilink.bloom.filter.local.LocalBloomFilterConfig;
import com.medilink.bloom.filter.local.LocalBloomFilterManager;
import lombok.extern.slf4j.Slf4j;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.context.ConfigurationPropertiesAutoConfiguration;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.junit4.SpringJUnit4ClassRunner;

@ActiveProfiles("bloom-test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE, classes = {
        LocalBloomFilterConfig.class, ConfigurationPropertiesAutoConfiguration.class, LocalBloomFilterManager.class
})
@RunWith(SpringJUnit4ClassRunner.class)
@Slf4j
public class LocalBloomFilterTest {

    @Autowired
    private LocalBloomFilterManager manager;

    /**
     * 测试本地布隆过滤器
     */
    @Test
    public void localBloomFilterTest() {
        BloomFilter<Integer> bloomFilter = manager.getFilter("test");
        long failNum = 0L;
        for (int i = 0; i < 1000000; i++) {
            bloomFilter.put(i);
        }
        for (int j = 1000000; j < 1100000; j++) {
            boolean result = bloomFilter.mightContain(j);
            if (result) {
                failNum++;
            }
        }
        log.info("test num {}, fail num {}", 100000, failNum);
    }

}
