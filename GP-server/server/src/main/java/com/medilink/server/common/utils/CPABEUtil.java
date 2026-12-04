package com.medilink.server.common.utils;

import com.medilink.core.exception.MediLinkBusinessException;
import com.medilink.core.utils.AES128Util;
import com.medilink.core.utils.IdUtil;
import com.medilink.server.common.config.SystemInitializer;
import it.unisa.dia.gas.jpbc.Element;
import it.unisa.dia.gas.jpbc.Pairing;
import it.unisa.dia.gas.plaf.jpbc.pairing.PairingFactory;
import lombok.extern.slf4j.Slf4j;

import javax.crypto.Cipher;
import javax.crypto.SecretKey;
import javax.crypto.spec.IvParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.Base64;
import java.util.List;
import java.util.Properties;

@Slf4j
public class CPABEUtil {
    public static String getSKFileName(Long userId) {
        return new StringBuffer(SystemInitializer.DEFAULT_DATA_STORE_PATH)
                .append(File.separator)
                .append("SK")
                .append(File.separator)
                .append(userId)
                .append(".properties")
                .toString();
    }

    public static String getCTFileName(Long fileId) {
        return new StringBuffer(SystemInitializer.DEFAULT_DATA_STORE_PATH)
                .append(File.separator)
                .append("CT")
                .append(File.separator)
                .append(fileId)
                .append(".properties")
                .toString();
    }

    private static Element getRandomNonZeroZpElement(Pairing bp) {
        Element element;
        do {
            element = bp.getZr().newRandomElement().getImmutable();
        } while(element.isZero());
        return element;
    }

    public static void storePropToFileWithoutEncrypt(Properties prop, String fileName) {
        try (FileOutputStream out = new FileOutputStream(fileName)) {
            prop.store(out, null);
        } catch (IOException e) {
            e.printStackTrace();
            System.out.println(fileName + " save failed!");
            System.exit(-1);
        }
    }

    public static void storePropToFile(Properties prop, String fileName) {
        try (ByteArrayOutputStream baos = new ByteArrayOutputStream();
             FileOutputStream out = new FileOutputStream(fileName)) {

            // 1. 将 Properties 存储为字符串
            prop.store(baos, null);
            String propStr = baos.toString("UTF-8");

            // 2. 加密字符串
            String encryptedData = AES128Util.aesEncryptString(propStr);

            // 3. 写入文件
            out.write(encryptedData.getBytes("UTF-8"));

        } catch (IOException e) {
            e.printStackTrace();
            System.out.println(fileName + " save failed!");
        }
    }

    public static Properties loadPropFromFile(String fileName) {
        Properties prop = new Properties();
        try (FileInputStream in = new FileInputStream(fileName);
             ByteArrayOutputStream baos = new ByteArrayOutputStream()) {

            // 1. 读取加密数据
            byte[] buffer = new byte[1024];
            int len;
            while ((len = in.read(buffer)) != -1) {
                baos.write(buffer, 0, len);
            }

            // 2. 解密
            String encryptedData = baos.toString("UTF-8");
            String decryptedData = AES128Util.aesDecodeString(encryptedData);

            // 3. 加载到 Properties
            try (ByteArrayInputStream bais = new ByteArrayInputStream(decryptedData.getBytes("UTF-8"))) {
                prop.load(bais);
            }

        } catch (IOException e) {
            e.printStackTrace();
            System.out.println(fileName + " load failed!");
        }
        return prop;
    }

    public static void initCPABE(String pairingParametersFileName, String pkFileName, String mskFileName) {
//        System.out.println("init CP-ABE..." + pairingParametersFileName + " " + pkFileName + " " + mskFileName);
        if (Files.exists(Paths.get(pkFileName)) && Files.exists(Paths.get(mskFileName))) {
            log.warn("CP-ABE already initialized! No need to initialize again!");
            return;
        }

        Pairing bp = PairingFactory.getPairing(pairingParametersFileName);
        Element g = bp.getG1().newRandomElement().getImmutable();
        Element h = bp.getG2().newRandomElement().getImmutable();
        Element a_1 = getRandomNonZeroZpElement(bp);
        Element a_2 = getRandomNonZeroZpElement(bp);
        Element d_1 = bp.getZr().newRandomElement().getImmutable();
        Element d_2 = bp.getZr().newRandomElement().getImmutable();
        Element d_3 = bp.getZr().newRandomElement().getImmutable();
        Element b_1 = getRandomNonZeroZpElement(bp);
        Element b_2 = getRandomNonZeroZpElement(bp);

        Element H_1 = h.powZn(a_1).getImmutable();
        Element H_2 = h.powZn(a_2).getImmutable();
        Element T_1 = bp.pairing(g, h).powZn(d_1.mul(a_1).add(d_3)).getImmutable();
        Element T_2 = bp.pairing(g, h).powZn(d_2.mul(a_2).add(d_3)).getImmutable();
        Element g_d1 = g.powZn(d_1).getImmutable();
        Element g_d2 = g.powZn(d_2).getImmutable();
        Element g_d3 = g.powZn(d_3).getImmutable();

        Properties mskProp = new Properties();
        mskProp.setProperty("g", Base64.getEncoder().withoutPadding().encodeToString(g.toBytes()));
        mskProp.setProperty("h", Base64.getEncoder().withoutPadding().encodeToString(h.toBytes()));
        mskProp.setProperty("a_1", Base64.getEncoder().withoutPadding().encodeToString(a_1.toBytes()));
        mskProp.setProperty("a_2", Base64.getEncoder().withoutPadding().encodeToString(a_2.toBytes()));
        mskProp.setProperty("b_1", Base64.getEncoder().withoutPadding().encodeToString(b_1.toBytes()));
        mskProp.setProperty("b_2", Base64.getEncoder().withoutPadding().encodeToString(b_2.toBytes()));
        mskProp.setProperty("g_d1", Base64.getEncoder().withoutPadding().encodeToString(g_d1.toBytes()));
        mskProp.setProperty("g_d2", Base64.getEncoder().withoutPadding().encodeToString(g_d2.toBytes()));
        mskProp.setProperty("g_d3", Base64.getEncoder().withoutPadding().encodeToString(g_d3.toBytes()));

        Properties pkProp = new Properties();
        pkProp.setProperty("h", Base64.getEncoder().withoutPadding().encodeToString(h.toBytes()));
        pkProp.setProperty("H_1", Base64.getEncoder().withoutPadding().encodeToString(H_1.toBytes()));
        pkProp.setProperty("H_2", Base64.getEncoder().withoutPadding().encodeToString(H_2.toBytes()));
        pkProp.setProperty("T_1", Base64.getEncoder().withoutPadding().encodeToString(T_1.toBytes()));
        pkProp.setProperty("T_2", Base64.getEncoder().withoutPadding().encodeToString(T_2.toBytes()));

        storePropToFile(mskProp, mskFileName);
        storePropToFile(pkProp, pkFileName);
    }

    public static void keygen(String pairingParametersFileName, List<String> userAttList, String mskFileName, String skFileName) throws NoSuchAlgorithmException {
        Pairing bp = PairingFactory.getPairing(pairingParametersFileName);

        Properties skProp = new Properties();
        Properties mskProp = loadPropFromFile(mskFileName);

        Element r_1 = bp.getZr().newRandomElement().getImmutable();
        Element r_2 = bp.getZr().newRandomElement().getImmutable();
        Element h = bp.getG2().newElementFromBytes(Base64.getDecoder().decode(mskProp.getProperty("h"))).getImmutable();
        Element g = bp.getG1().newElementFromBytes(Base64.getDecoder().decode(mskProp.getProperty("g"))).getImmutable();
        Element b_1 = bp.getZr().newElementFromBytes(Base64.getDecoder().decode(mskProp.getProperty("b_1"))).getImmutable();
        Element b_2 = bp.getZr().newElementFromBytes(Base64.getDecoder().decode(mskProp.getProperty("b_2"))).getImmutable();
        Element a_1 = bp.getZr().newElementFromBytes(Base64.getDecoder().decode(mskProp.getProperty("a_1"))).getImmutable();
        Element a_2 = bp.getZr().newElementFromBytes(Base64.getDecoder().decode(mskProp.getProperty("a_2"))).getImmutable();
        Element g_d1 = bp.getG1().newElementFromBytes(Base64.getDecoder().decode(mskProp.getProperty("g_d1"))).getImmutable();
        Element g_d2 = bp.getG1().newElementFromBytes(Base64.getDecoder().decode(mskProp.getProperty("g_d2"))).getImmutable();
        Element g_d3 = bp.getG1().newElementFromBytes(Base64.getDecoder().decode(mskProp.getProperty("g_d3"))).getImmutable();

        Element sk_0_1 = h.powZn(b_1.mul(r_1)).getImmutable();
        Element sk_0_2 = h.powZn(b_2.mul(r_2)).getImmutable();
        Element sk_0_3 = h.powZn(r_1.add(r_2)).getImmutable();

        Element[] sk_0 = {sk_0_1, sk_0_2, sk_0_3};
        for (int i = 0; i < 3; i++) {
            skProp.setProperty("sk_" + (i+1),
                    Base64.getEncoder().withoutPadding().encodeToString(sk_0[i].toBytes()));
        }

        Element[] a = {a_1, a_2};
        Element[] g_d = {g_d1, g_d2, g_d3};

        for (String attribute : userAttList) {
            Element[][] hashes = new Element[3][2];
            for (int i = 0; i < 3; i++) {
                for (int j = 0; j < 2; j++) {
                    String t = attribute + " " + (i+1) + " " + (j+1);
                    hashes[i][j] = hash(t, bp);
                }
            }

            Element sigma = bp.getZr().newRandomElement().getImmutable();

            Element[] sk = new Element[3];
            for (int i = 0; i < 2; i++) {
                sk[i] = hashes[0][i].powZn(b_1.mul(r_1).div(a[i]))
                        .mul(hashes[1][i].powZn(b_2.mul(r_2).div(a[i])))
                        .mul(hashes[2][i].powZn(r_1.add(r_2).div(a[i])))
                        .mul(g.powZn(sigma.div(a[i])))
                        .getImmutable();
            }
            sk[2] = g.powZn(sigma.duplicate().negate()).getImmutable();

            // 存储属性密钥
            for (int i = 0; i < 3; i++) {
                skProp.setProperty("sk_" + (i+1) + "_" + attribute,
                        Base64.getEncoder().withoutPadding().encodeToString(sk[i].toBytes()));
            }
        }

        Element[][] fixedHashes = new Element[3][2];
        for (int i = 0; i < 3; i++) {
            for (int j = 0; j < 2; j++) {
                String t = "00 " + (i+1) + " " + (j+1);
                fixedHashes[i][j] = hash(t, bp);
            }
        }

        Element fixedSigma = bp.getZr().newRandomElement().getImmutable();

        Element[] sk_pie = new Element[3];
        for (int i = 0; i < 2; i++) {
            sk_pie[i] = g_d[i].mul(
                    fixedHashes[0][i].powZn(b_1.mul(r_1).div(a[i]))
            ).mul(
                    fixedHashes[1][i].powZn(b_2.mul(r_2).div(a[i]))
            ).mul(
                    fixedHashes[2][i].powZn(r_1.add(r_2).div(a[i]))
            ).mul(
                    g.powZn(fixedSigma.div(a[i]))
            ).getImmutable();
        }
        sk_pie[2] = g_d[2].mul(g.powZn(fixedSigma.duplicate().negate())).getImmutable();

        for (int i = 0; i < 3; i++) {
            skProp.setProperty("sk_pie_" + (i+1),
                    Base64.getEncoder().withoutPadding().encodeToString(sk_pie[i].toBytes()));
        }

        storePropToFileWithoutEncrypt(skProp, skFileName);
    }

    public static byte[] sha1(String content) throws NoSuchAlgorithmException {
        MessageDigest instance = MessageDigest.getInstance("SHA-1");
        instance.update(content.getBytes());
        return instance.digest();
    }

    public static Element hash(String att, Pairing bp) throws NoSuchAlgorithmException {
        // 使用 SHA-256 计算哈希
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        byte[] hashBytes = md.digest(att.getBytes(StandardCharsets.UTF_8));
        // 将哈希结果映射到 G1 群元素
        return bp.getG1().newElement().setFromHash(hashBytes, 0, hashBytes.length).getImmutable();
    }

    public static Pairing getPairing(String pairingParametersFileName) {
        return PairingFactory.getPairing(pairingParametersFileName);
    }

    private static SecretKey stringToKey(String keyStr) {
        try {
            MessageDigest sha = MessageDigest.getInstance("SHA-256");
            byte[] keyBytes = sha.digest(keyStr.getBytes(StandardCharsets.UTF_8));
            return new SecretKeySpec(keyBytes, 0, 16, "AES");
        } catch (Exception e) {
            System.err.println("生成密钥时出错: " + e.getMessage());
            return null;
        }
    }

    // 生成随机IV
    private static byte[] generateIV() {
        byte[] iv = new byte[16];
        new SecureRandom().nextBytes(iv);
        return iv;
    }

    // 加密字符串
    public static void encrypt(String inputFileName, String outputFileName, String secretString) {
        try {
            SecretKey secretKey = stringToKey(secretString);
            if (secretKey == null) {
                throw new MediLinkBusinessException("密钥生成失败");
            }
            byte[] iv = generateIV();
            Cipher cipher = Cipher.getInstance("AES/CBC/PKCS5Padding");
            cipher.init(Cipher.ENCRYPT_MODE, secretKey, new IvParameterSpec(iv));

            byte[] fileData = Files.readAllBytes(Paths.get(inputFileName));
            byte[] encryptedData = cipher.doFinal(fileData);

            try (FileOutputStream fos = new FileOutputStream(outputFileName)) {
                fos.write(iv);
                fos.write(encryptedData);
            }
        } catch (Exception e) {
            System.err.println("加密失败: " + e.getMessage());
        }
    }

    // 解密文件
    public static void decrypt(String inputFileName, String outputFileName, String secretString) {
        try {
            SecretKey secretKey = stringToKey(secretString);
            if (secretKey == null) {
                throw new MediLinkBusinessException("密钥生成失败");
            }
            byte[] fileData = Files.readAllBytes(Paths.get(inputFileName));

            byte[] iv = new byte[16];
            System.arraycopy(fileData, 0, iv, 0, iv.length);
            byte[] encryptedData = new byte[fileData.length - iv.length];
            System.arraycopy(fileData, iv.length, encryptedData, 0, encryptedData.length);

            Cipher cipher = Cipher.getInstance("AES/CBC/PKCS5Padding");
            cipher.init(Cipher.DECRYPT_MODE, secretKey, new IvParameterSpec(iv));
            byte[] decryptedData = cipher.doFinal(encryptedData);

            try (FileOutputStream fos = new FileOutputStream(outputFileName)) {
                fos.write(decryptedData);
            }
        } catch (Exception e) {
            throw new MediLinkBusinessException("解密失败: " + e.getMessage());
        }
    }
}
