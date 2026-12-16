package com.medilink.abe;

import java.util.Arrays;
import java.util.Base64;
import org.miracl.core.BLS12381.*;

/** 两套协议共用的 BLS12-381 群元素编码和配对计数。 */
public final class Groups {
    private static final int FIELD = CONFIG_BIG.MODBYTES;
    private static int pairings;

    private Groups() {}

    public static FP12 pair(ECP g, ECP2 h) {
        pairings++;
        return PAIR.fexp(PAIR.ate(h, g));
    }

    /** 三个配对项只做一次最终幂。 */
    public static FP12 triple(ECP a, ECP2 x, ECP b, ECP2 y, ECP c, ECP2 z) {
        FP12[] mp = PAIR.initmp();
        PAIR.another(mp, x, a);
        PAIR.another(mp, y, b);
        PAIR.another(mp, z, c);
        pairings += 3;
        return PAIR.fexp(PAIR.miller(mp));
    }

    public static int pairingCount() { return pairings; }

    public static FP12 multiply(FP12 left, FP12 right) {
        FP12 result = new FP12(left);
        result.mul(right);
        result.reduce();
        return result;
    }

    public static FP12 divide(FP12 left, FP12 right) {
        FP12 inverse = new FP12(right);
        inverse.inverse();
        return multiply(left, inverse);
    }

    public static String encode(byte[] value) { return Base64.getEncoder().encodeToString(value); }
    public static byte[] decode(String value) { return Base64.getDecoder().decode(value); }

    public static String encode(BIG value) {
        byte[] bytes = new byte[FIELD];
        value.toBytes(bytes);
        return encode(Arrays.copyOfRange(bytes, FIELD - 32, FIELD));
    }

    public static String encode(ECP value) {
        byte[] bytes = new byte[FIELD + 1];
        value.toBytes(bytes, true);
        return encode(bytes);
    }

    public static String encode(ECP2 value) {
        byte[] bytes = new byte[2 * FIELD + 1];
        value.toBytes(bytes, true);
        return encode(bytes);
    }

    public static byte[] bytes(FP12 value) {
        byte[] bytes = new byte[12 * FIELD];
        value.toBytes(bytes);
        return bytes;
    }

    private static byte[] compressed(String encoded, int length) {
        byte[] bytes = decode(encoded);
        if (bytes.length != length || (bytes[0] != 2 && bytes[0] != 3))
            throw new IllegalArgumentException("无效的压缩群元素");
        return bytes;
    }

    public static ECP g1(String encoded) {
        ECP point = ECP.fromBytes(compressed(encoded, FIELD + 1));
        if (!PAIR.G1member(point) || !encoded.equals(encode(point))) throw new IllegalArgumentException("无效的 G1 元素");
        return point;
    }

    public static ECP2 g2(String encoded) {
        ECP2 point = ECP2.fromBytes(compressed(encoded, 2 * FIELD + 1));
        if (!PAIR.G2member(point) || !encoded.equals(encode(point))) throw new IllegalArgumentException("无效的 G2 元素");
        return point;
    }

    public static FP12 gt(String encoded) {
        byte[] raw = decode(encoded);
        if (raw.length != 12 * FIELD) throw new IllegalArgumentException("GT 元素长度错误");
        FP12 value = FP12.fromBytes(raw);
        value.reduce();
        if (!Arrays.equals(raw, bytes(value)) || !(value.isunity() || PAIR.GTmember(value)))
            throw new IllegalArgumentException("无效的 GT 元素");
        return value;
    }
}
