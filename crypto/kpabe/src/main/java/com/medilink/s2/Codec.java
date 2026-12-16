package com.medilink.s2;

import com.google.gson.*;
import java.math.BigInteger;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.io.IOException;
import java.security.*;
import java.util.*;
import javax.crypto.*;
import javax.crypto.spec.*;
import org.bouncycastle.crypto.params.*;
import org.bouncycastle.crypto.signers.Ed25519Signer;
import org.miracl.core.BLS12381.*;
import static com.medilink.abe.Groups.*;

/** 归档协议的编码与签名。哈希前递归排序对象键，避免数据库和不同客户端改变字段顺序。 */
final class Codec {
    static final SecureRandom RNG = new SecureRandom();
    static final Gson JSON = new GsonBuilder().disableHtmlEscaping().create();
    static final String SUITE = "KPABE_S2-BLS12381-CID-v2";
    static final BigInteger P = new BigInteger(1, decode(encode(new BIG(ROM.CURVE_Order))));
    static final ECP G = ECP.generator();
    static final ECP2 H = ECP2.generator();

    private Codec() {}

    static void check(boolean ok) {
        if (!ok) throw new IllegalArgumentException("归档数据不符");
    }

    static JsonObject obj(Object... pairs) {
        JsonObject result = new JsonObject();
        for (int i = 0; i < pairs.length; i += 2)
            result.add((String)pairs[i], JSON.toJsonTree(pairs[i+1]));
        return result;
    }

    static String s(JsonObject o, String key) { return o.get(key).getAsString(); }
    static JsonObject child(JsonObject o, String key) { return o.getAsJsonObject(key); }
    static JsonArray array(JsonObject o, String key) { return o.getAsJsonArray(key); }
    static byte[] raw(String text) { return text.getBytes(StandardCharsets.UTF_8); }

    static byte[] random(int n) {
        byte[] bytes = new byte[n];
        RNG.nextBytes(bytes);
        return bytes;
    }

    static BigInteger scalar() {
        BigInteger x;
        do { x = new BigInteger(P.bitLength(), RNG); } while (x.signum() == 0 || x.compareTo(P) >= 0);
        return x;
    }

    static BIG big(BigInteger x) {
        byte[] bytes = x.mod(P).toByteArray(), buf = new byte[CONFIG_BIG.MODBYTES];
        System.arraycopy(bytes, 0, buf, buf.length - bytes.length, bytes.length);
        return BIG.fromBytes(buf);
    }

    static String number(BigInteger x) { return encode(big(x)); }

    static BigInteger read(String n) {
        BigInteger x = new BigInteger(1, decode(n));
        check(x.compareTo(P) < 0 && n.equals(number(x)));
        return x;
    }

    static String gtText(FP12 v) { v.reduce(); return encode(bytes(v)); }

    static byte[] hash(byte[] data) {
        try { return MessageDigest.getInstance("SHA-256").digest(data); }
        catch (GeneralSecurityException e) { throw new IllegalStateException(e); }
    }

    private static JsonElement sorted(JsonElement input) {
        if (input.isJsonObject()) {
            JsonObject result = new JsonObject();
            for (String k : new TreeSet<>(input.getAsJsonObject().keySet()))
                result.add(k, sorted(input.getAsJsonObject().get(k)));
            return result;
        }
        if (input.isJsonArray()) {
            JsonArray result = new JsonArray();
            input.getAsJsonArray().forEach(item -> result.add(sorted(item)));
            return result;
        }
        return input;
    }

    static byte[] frame(String domain, Object... args) {
        return raw(SUITE + "/" + domain + "/" + JSON.toJson(sorted(JSON.toJsonTree(args))));
    }
    static String digest(String domain, JsonElement input) { return encode(hash(frame(domain, input))); }

    static byte[] prf(String key, String domain, Object... args) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(decode(key), "HmacSHA256"));
            return mac.doFinal(frame(domain, args));
        } catch (GeneralSecurityException e) { throw new IllegalStateException(e); }
    }

    static String pub(String seed) {
        return encode(new Ed25519PrivateKeyParameters(decode(seed), 0).generatePublicKey().getEncoded());
    }

    static String sign(String seed, byte[] data) {
        Ed25519Signer signer = new Ed25519Signer();
        signer.init(true, new Ed25519PrivateKeyParameters(decode(seed), 0));
        signer.update(data, 0, data.length);
        return encode(signer.generateSignature());
    }

    static void verify(String vk, byte[] data, String sig) {
        check(decode(vk).length == 32);
        Ed25519Signer signer = new Ed25519Signer();
        signer.init(false, new Ed25519PublicKeyParameters(decode(vk), 0));
        signer.update(data, 0, data.length);
        check(signer.verifySignature(decode(sig)));
    }

    static String derived(String purpose, FP12 seed, String h) {
        return encode(hash(frame(purpose, gtText(seed), h)));
    }

    static byte[] aes(int mode, FP12 seed, String h, byte[] input) {
        try {
            boolean encrypt = mode == Cipher.ENCRYPT_MODE;
            byte[] iv = encrypt ? random(12) : Arrays.copyOf(input, 12);
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(mode, new SecretKeySpec(decode(derived("aes", seed, h)), "AES"), new GCMParameterSpec(128, iv));
            c.updateAAD(decode(h));
            if (!encrypt) return c.doFinal(input, 12, input.length - 12);
            return ByteBuffer.allocate(input.length + 28).put(iv).put(c.doFinal(input)).array();
        } catch (GeneralSecurityException e) { throw new IllegalArgumentException(e); }
    }

    // 仅在可信进程调用。先完整写入临时文件，再以硬链接原子发布，避免并发初始化覆盖已有密钥。
    static JsonObject saved(Path file, java.util.function.Supplier<JsonObject> create) throws IOException {
        if (Files.notExists(file) && create != null) {
            Files.createDirectories(file.getParent());
            Path tmp = Files.createTempFile(file.getParent(), ".archive-", ".tmp");
            try {
                Files.writeString(tmp, JSON.toJson(create.get()));
                Files.createLink(file, tmp);
            } catch (FileAlreadyExistsException concurrent) {
                // 读取先完成的进程发布的同一份材料。
            } finally { Files.deleteIfExists(tmp); }
        }
        return JsonParser.parseString(Files.readString(file)).getAsJsonObject();
    }
}
