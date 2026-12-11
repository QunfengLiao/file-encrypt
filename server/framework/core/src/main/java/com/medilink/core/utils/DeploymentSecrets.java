package com.medilink.core.utils;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.Properties;

/** Deployment-specific values shared by the API, IDE launcher and command-line tools. */
final class DeploymentSecrets {
    private DeploymentSecrets() {}

    static String require(String name) {
        String value = System.getenv(name);
        String file = System.getProperty("medilink.secrets-file");
        if ((value == null || value.isEmpty()) && file != null) {
            Properties properties = new Properties();
            try (InputStream input = Files.newInputStream(Paths.get(file))) {
                properties.load(input);
                value = properties.getProperty(name);
            } catch (IOException e) {
                throw new IllegalStateException("Cannot read the configured MediLink secrets file", e);
            }
        }
        if (value == null || value.isEmpty()) {
            throw new IllegalStateException("Missing deployment setting " + name);
        }
        return value;
    }
}
