package com.medilink.s1;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Arrays;
import org.miracl.core.BLS12381.*;
import org.miracl.core.RAND;
import org.miracl.core.SHA3;
import static com.medilink.abe.Groups.decode;

/** 转诊协议使用的随机指数、属性哈希和密钥派生。 */
final class CpabePrimitives {
    static final ECP G = ECP.generator();
    static final ECP2 H = ECP2.generator();
    static final BIG ORDER = new BIG(ROM.CURVE_Order);
    static final RAND RANDOM = new RAND();
    private static final int FIELD = CONFIG_BIG.MODBYTES;

    static {
        byte[] seed = new byte[96];
        new SecureRandom().nextBytes(seed);
        RANDOM.seed(seed.length, seed);
        Arrays.fill(seed, (byte) 0);
    }

    private CpabePrimitives() {}

    static BIG nonzero() {
        BIG value;
        do { value = BIG.randomnum(ORDER, RANDOM); } while (value.iszilch());
        return value;
    }

    static BIG inverse(BIG value) {
        BIG result = new BIG(value);
        result.invmodp(ORDER);
        return result;
    }

    static ECP attributeHash(int branch, String attribute) {
        return BLS.bls_hash_to_point((branch + "|" + attribute).getBytes(StandardCharsets.UTF_8));
    }

    static BIG scalar(String encoded) {
        byte[] compact = decode(encoded);
        if (compact.length != 32) throw new IllegalArgumentException("标量长度错误");
        byte[] bytes = new byte[FIELD];
        System.arraycopy(compact, 0, bytes, FIELD - 32, 32);
        BIG value = BIG.fromBytes(bytes);
        if (value.iszilch() || BIG.comp(value, ORDER) >= 0) throw new IllegalArgumentException("标量无效");
        return value;
    }

    static byte[] mask(byte[] seed, int length) {
        SHA3 xof = new SHA3(SHA3.SHAKE256);
        xof.process_array("ABE-H1-v2".getBytes(StandardCharsets.US_ASCII));
        for (int i = 3; i >= 0; i--) xof.process((length * 8) >>> (8 * i) & 255);
        xof.process_array(seed);
        byte[] key = new byte[length];
        xof.shake(key, length);
        return key;
    }

    static byte[] tag(byte[] seed, byte[] ciphertext) {
        try {
            MessageDigest hash = MessageDigest.getInstance("SHA-256");
            hash.update("ABE-H2-v2".getBytes(StandardCharsets.US_ASCII));
            hash.update(seed);
            return hash.digest(ciphertext);
        } catch (NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }
}
