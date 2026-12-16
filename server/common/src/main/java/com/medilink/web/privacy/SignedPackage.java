package com.medilink.web.privacy;

import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.medilink.core.exception.MediLinkBusinessException;
import com.google.common.hash.Hashing;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.util.Base64;

/** 院端与云端共同使用的规范字节和公开字段。数据库 JSON 的字段顺序可以不同。 */
public final class SignedPackage {
    public static final String SCHEME = "CPABE_S1", SUITE = "CPABE_S1-BLS12381-v1";
    public static final ObjectMapper JSON =
            new ObjectMapper().enable(SerializationFeature.ORDER_MAP_ENTRIES_BY_KEYS);

    private SignedPackage() {}

    public static void require(boolean condition, String message) {
        if (!condition) throw new MediLinkBusinessException(message);
    }

    public static byte[] bytes(JsonNode value) {
        try {
            return JSON.writeValueAsBytes(JSON.convertValue(value, Object.class));
        } catch (IOException e) {
            throw new IllegalArgumentException(e);
        }
    }

    public static JsonNode parse(byte[] data) {
        try {
            return JSON.readTree(data);
        } catch (IOException e) {
            throw new MediLinkBusinessException("共享数据格式有误");
        }
    }

    public static String hash(byte[] data) {
        return Hashing.sha256().hashBytes(data).toString();
    }

    public static String hash(JsonNode node) {
        return hash(bytes(node));
    }

    public static boolean isCode(String code) {
        return code != null && code.matches("EMR-(?:[A-HJ-NP-Z2-9]{5}-){4}[A-HJ-NP-Z2-9]{6}");
    }

    private static void fields(JsonNode node, String... names) {
        require(node != null && node.isObject() && node.size() == names.length, "密文包的公开字段不符");
        for (String name : names) require(node.hasNonNull(name), "密文包缺少公开字段");
    }

    private static void binary(JsonNode node, String name, int length) {
        String value = node.path(name).asText("");
        try {
            byte[] data = Base64.getDecoder().decode(value);
            require(
                    data.length == length && Base64.getEncoder().encodeToString(data).equals(value),
                    "密码分量编码有误");
        } catch (IllegalArgumentException e) {
            throw new MediLinkBusinessException("密码分量编码有误");
        }
    }

    public static void validateToken(JsonNode token, String params, boolean decrypt) {
        fields(token, "suite", "paramsId", "points");
        require(SUITE.equals(token.path("suite").asText()) && params.equals(token.path("paramsId").asText()),
                "令牌与病历参数不一致");
        JsonNode points = token.path("points");
        require(points.isArray() && points.size() == (decrypt ? 4 : 2), "令牌格式有误");
        for (int i = 0; i < points.size(); i++) {
            String value = points.get(i).asText();
            require(value.length() == (i == 3 ? 132 : 68) && value.matches("[A-Za-z0-9+/]+=*"), "令牌分量有误");
        }
    }

    public static ObjectNode manifest(
            String code,
            int version,
            JsonNode header,
            JsonNode vm,
            long cipherBytes,
            String cipherHash,
            int titleCount) {
        fields(header, "suite", "paramsId", "cp", "d1", "d2", "cv", "c", "rows");
        String params = header.path("paramsId").asText();
        require(
                isCode(code)
                        && version > 0
                        && SUITE.equals(header.path("suite").asText())
                        && params.matches("[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}"),
                "密文的方案、编号或版本不符");
        for (String n : new String[] {"cp", "d1", "d2", "cv"}) binary(header, n, 97);
        binary(header, "c", 576);
        JsonNode rows = header.get("rows");
        require(
                titleCount > 0 && rows.isArray() && rows.size() == 2 + titleCount,
                "密文头与所选条件的行数不一致");
        for (int i = 0; i < rows.size(); i++) {
            JsonNode row = rows.get(i);
            fields(row, "name", "main", "check");
            String name = i == 0 ? "医院" : i == 1 ? "科室" : "职称";
            require(name.equals(row.get("name").asText()), "密文头的属性名不符");
            binary(row, "main", 49);
            binary(row, "check", 97);
        }
        fields(vm, "suite", "paramsId", "expected", "tag", "bitLength");
        require(
                SUITE.equals(vm.get("suite").asText())
                        && params.equals(vm.get("paramsId").asText()),
                "核验分量参数不符");
        binary(vm, "expected", 576);
        binary(vm, "tag", 32);
        long plainBytes = cipherBytes - 28;
        require(
                cipherBytes >= 28
                        && plainBytes <= Long.MAX_VALUE / 8
                        && vm.get("bitLength").isIntegralNumber()
                        && vm.get("bitLength").canConvertToLong()
                        && vm.get("bitLength").longValue() == plainBytes * 8
                        && cipherHash != null
                        && cipherHash.matches("[0-9a-f]{64}"),
                "密文摘要或长度有误");
        ObjectNode m =
                JSON.createObjectNode()
                        .put("schemeType", SCHEME)
                        .put("paramsId", params)
                        .put("shareCode", code)
                        .put("versionNo", version)
                        .put("headerHash", hash(header))
                        .put("cipherHash", cipherHash)
                        .put("cipherBytes", cipherBytes)
                        .put("plainBytes", plainBytes);
        m.set("verification", vm);
        return m;
    }

    public static JsonNode verify(JsonNode envelope, JsonNode header, PublicKey key) {
        fields(envelope, "manifest", "signerId", "signature");
        JsonNode m = envelope.get("manifest");
        ObjectNode expected =
                manifest(
                        m.path("shareCode").asText(),
                        m.path("versionNo").asInt(),
                        header,
                        m.path("verification"),
                        m.path("cipherBytes").asLong(-1),
                        m.path("cipherHash").asText(),
                        header.path("rows").size() - 2);
        require(
                MessageDigest.isEqual(bytes(expected), bytes(m))
                        && hash(key.getEncoded()).equals(envelope.get("signerId").asText())
                        && verifies(key, bytes(m), envelope.get("signature").asText()),
                "院端版本清单验签失败");
        return m;
    }

    public static String sign(PrivateKey key, byte[] value) {
        try {
            Signature signer = Signature.getInstance("SHA256withRSA");
            signer.initSign(key);
            signer.update(value);
            return Base64.getEncoder().encodeToString(signer.sign());
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("院端签名失败", e);
        }
    }

    public static boolean verifies(PublicKey key, byte[] value, String signature) {
        try {
            Signature verifier = Signature.getInstance("SHA256withRSA");
            verifier.initVerify(key);
            verifier.update(value);
            return verifier.verify(Base64.getDecoder().decode(signature));
        } catch (GeneralSecurityException | IllegalArgumentException e) {
            return false;
        }
    }

    public static byte[] uploadPermit(String code, String requestRef, String digest) {
        return ("MediLink/S1/upload\n" + code + "\n" + requestRef + "\n" + digest)
                .getBytes(StandardCharsets.UTF_8);
    }
}
