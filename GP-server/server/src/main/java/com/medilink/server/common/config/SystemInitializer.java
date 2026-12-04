package com.medilink.server.common.config;

import com.medilink.server.common.utils.CPABEUtil;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.core.annotation.Order;
import org.springframework.core.io.ClassPathResource;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;


@Component
@Slf4j
public class SystemInitializer {

    public static final String DEFAULT_DATA_STORE_PATH = System.getProperty("medilink.data-dir",
            System.getProperty("user.dir") + File.separator + "data");
    public static final String DEFAULT_GROUP_FILE_NAME = DEFAULT_DATA_STORE_PATH + File.separator + "CPABEConfig" + File.separator + "group.properties";
    public static final String DEFAULT_PUBLIC_KAY_FILE_NAME = DEFAULT_DATA_STORE_PATH + File.separator +"pk.properties";
    public static final String DEFAULT_MASTER_KEY_FILE_NAME = DEFAULT_DATA_STORE_PATH + File.separator + "msk.properties";

    @EventListener(ApplicationReadyEvent.class)
    @Order(0)
    public void init() {
        log.info("the system is initializing...");
        prepareDataDirectories();
        CPABEUtil.initCPABE(DEFAULT_GROUP_FILE_NAME,
                DEFAULT_PUBLIC_KAY_FILE_NAME,
                DEFAULT_MASTER_KEY_FILE_NAME
        );
    }

    private void prepareDataDirectories() {
        try {
            Files.createDirectories(Paths.get(DEFAULT_DATA_STORE_PATH, "CPABEConfig"));
            Files.createDirectories(Paths.get(DEFAULT_DATA_STORE_PATH, "SK"));
            Files.createDirectories(Paths.get(DEFAULT_DATA_STORE_PATH, "CT"));
            Path group = Paths.get(DEFAULT_GROUP_FILE_NAME);
            if (!Files.exists(group)) {
                try (InputStream input = new ClassPathResource("cpabe/group.properties").getInputStream()) {
                    Files.copy(input, group);
                }
            }
        } catch (IOException e) {
            throw new IllegalStateException("Cannot prepare CP-ABE data directory", e);
        }
    }
}
