package com.medilink.server.modules.privacy.service;

import com.medilink.core.exception.MediLinkBusinessException;
import com.medilink.server.common.config.SystemInitializer;
import org.springframework.stereotype.Component;
import java.io.IOException;
import java.nio.file.*;
import java.security.*;
import java.security.interfaces.RSAPrivateCrtKey;
import java.security.spec.*;
import static com.medilink.web.privacy.SignedPackage.require;

@Component
public class HospitalSigner {
    private final Path directory =
            Paths.get(SystemInitializer.DEFAULT_DATA_STORE_PATH, "scheme-one", "signing");

    public synchronized KeyPair forHospital(String org, boolean create) {
        require(org != null && org.matches("[0-9]+"), "来源医院无效");
        Path key = directory.resolve(org + ".pk8");
        try {
            if (!Files.exists(key)) {
                require(create, "请恢复这家医院原有的签名凭据");
                Files.createDirectories(directory);
                KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
                generator.initialize(2048);
                Path temp = Files.createTempFile(directory, ".sign-", ".tmp");
                try {
                    Files.write(temp, generator.generateKeyPair().getPrivate().getEncoded());
                    try {
                        Files.createLink(key, temp);
                    } catch (FileAlreadyExistsException ignored) {
                        /* 使用另一进程已保存的凭据。 */
                    }
                } finally {
                    Files.deleteIfExists(temp);
                }
            }
            KeyFactory factory = KeyFactory.getInstance("RSA");
            RSAPrivateCrtKey privateKey =
                    (RSAPrivateCrtKey)
                            factory.generatePrivate(
                                    new PKCS8EncodedKeySpec(Files.readAllBytes(key)));
            return new KeyPair(
                    factory.generatePublic(
                            new RSAPublicKeySpec(
                                    privateKey.getModulus(), privateKey.getPublicExponent())),
                    privateKey);
        } catch (IOException | GeneralSecurityException e) {
            throw new MediLinkBusinessException("无法读取来源医院的签名凭据");
        }
    }
}
