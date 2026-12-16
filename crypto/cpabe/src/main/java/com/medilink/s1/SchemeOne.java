package com.medilink.s1;

import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.miracl.core.BLS12381.*;
import static com.medilink.abe.Groups.*;
import static com.medilink.s1.CpabePrimitives.*;

/** 分别供 TA、发起端、医生端和 CSP 调用的方案一算法。 */
final class SchemeOne {
    static final String SUITE = "CPABE_S1-BLS12381-v1";
    private static final String[] NAMES = {"医院", "科室", "职称"};

    static class Versioned {
        String suite;
        String paramsId;

        Versioned(String paramsId) { this.suite = SUITE; this.paramsId = paramsId; }

        void check() {
            if (!SUITE.equals(suite) || paramsId == null || paramsId.isEmpty())
                throw new IllegalArgumentException("方案一协议或参数版本不符");
        }

        void checkWith(Versioned other) {
            check();
            other.check();
            if (!paramsId.equals(other.paramsId)) throw new IllegalArgumentException("参数版本不符");
        }
    }

    static final class PublicKey extends Versioned {
        String gd, pd, hd1, hd2, eAlpha;
        Map<String,String> marks = new LinkedHashMap<>();
        PublicKey(String id) { super(id); }
    }

    static final class MasterKey extends Versioned {
        String alpha, d, d1, d2;
        Map<String,String> exponents = new LinkedHashMap<>();
        MasterKey(String id) { super(id); }
    }

    static final class Setup {
        PublicKey publicKey;
        MasterKey masterKey;
    }

    static Setup setup(String[] dictionary) {
        String id = UUID.randomUUID().toString();
        MasterKey master = new MasterKey(id);
        PublicKey pub = new PublicKey(id);
        BIG alpha = nonzero(), d = nonzero(), d1 = nonzero(), d2 = nonzero();
        master.alpha = encode(alpha); master.d = encode(d);
        master.d1 = encode(d1); master.d2 = encode(d2);
        pub.gd = encode(PAIR.G1mul(G, d)); pub.pd = encode(PAIR.G2mul(H, d));
        pub.hd1 = encode(PAIR.G2mul(H, d1)); pub.hd2 = encode(PAIR.G2mul(H, d2));
        pub.eAlpha = encode(bytes(PAIR.GTpow(pair(G, H), alpha)));
        Setup result = new Setup();
        result.masterKey = master; result.publicKey = pub;
        for (String attribute : dictionary) {
            if (master.exponents.containsKey(attribute)) throw new IllegalArgumentException("属性字典存在重复项");
            addAttribute(result, attribute);
        }
        return result;
    }

    static void addAttribute(Setup setup, String attribute) {
        BIG a = nonzero();
        setup.masterKey.exponents.put(attribute, encode(a));
        setup.publicKey.marks.put(attribute, encode(PAIR.G2mul(H, a)));
    }

    static String attribute(int kind, String value) {
        if (value == null || value.trim().isEmpty()) throw new IllegalArgumentException("属性值为空");
        return NAMES[kind] + "=" + value;
    }

    static final class DoctorKey extends Versioned {
        String k, j, l;
        String[] jx = new String[NAMES.length], k0 = new String[NAMES.length], k1 = new String[NAMES.length];
        DoctorKey(String id) { super(id); }
    }

    // 一项已核实的任职独立取 r，兼任的医院、科室与职称不能跨任职拼接。
    static DoctorKey issue(MasterKey master, String[] values) {
        master.check();
        if (values.length != NAMES.length) throw new IllegalArgumentException("一项任职需要一个医院、一个科室和一个职称");
        BIG r = nonzero();
        DoctorKey key = new DoctorKey(master.paramsId);
        BIG dr = BIG.modmul(scalar(master.d), r, ORDER);
        key.k = encode(PAIR.G1mul(G, BIG.modadd(scalar(master.alpha), dr, ORDER)));
        key.j = encode(PAIR.G1mul(G, r));
        key.l = encode(PAIR.G2mul(H, r));
        BIG r0 = BIG.modmul(r, inverse(scalar(master.d1)), ORDER);
        BIG r1 = BIG.modmul(r, inverse(scalar(master.d2)), ORDER);
        for (int i = 0; i < values.length; i++) {
            String attr = attribute(i, values[i]), a = master.exponents.get(attr);
            if (a == null) throw new IllegalArgumentException("任职不在 TA 的属性字典内");
            key.jx[i] = encode(PAIR.G1mul(G, BIG.modmul(scalar(a), r, ORDER)));
            key.k0[i] = encode(PAIR.G1mul(attributeHash(0, attr), r0));
            key.k1[i] = encode(PAIR.G1mul(attributeHash(1, attr), r1));
        }
        return key;
    }

    static final class Row {
        String name, main, check;
    }

    static final class Header extends Versioned {
        String cp, d1, d2, cv, c;
        Row[] rows;
        Header(String id) { super(id); }

        Row[] candidate(Integer titleRow) {
            if (titleRow == null && rows.length != NAMES.length)
                throw new IllegalArgumentException("请选择本次预检或部分解密的职称行");
            int index = titleRow == null ? 2 : titleRow;
            if (index < 2 || index >= rows.length) throw new IllegalArgumentException("职称行超出密文范围");
            Row[] selected = {rows[0], rows[1], rows[index]};
            for (int i = 0; i < selected.length; i++)
                if (!NAMES[i].equals(selected[i].name)) throw new IllegalArgumentException("密文行与访问结构不符");
            return selected;
        }
    }

    // 这三项由发起医院登记；调阅方须从经认证的版本清单取回。
    static final class Verification extends Versioned {
        String expected, tag;
        long bitLength;
        Verification(String id) { super(id); }
    }

    static final class Sealed {
        Header header;
        Verification verification;
        transient byte[] body;
    }

    // 三项 AND 的重构系数均为 1。三个份额之和等于秘密。
    private static BIG[] shares(BIG secret) {
        BIG a = BIG.randomnum(ORDER, RANDOM), b = BIG.randomnum(ORDER, RANDOM);
        return new BIG[]{BIG.modadd(secret, a, ORDER), BIG.modadd(BIG.modneg(a, ORDER), b, ORDER), BIG.modneg(b, ORDER)};
    }

    static Sealed encrypt(PublicKey pub, String[] values, byte[] plain) {
        pub.check();
        if (values.length < NAMES.length) throw new IllegalArgumentException("共享需要医院、科室和至少一个职称");
        List<String> titles = new ArrayList<>(new LinkedHashSet<>(Arrays.asList(values).subList(2, values.length)));
        Collections.shuffle(titles, new SecureRandom());
        List<String> conditions = new ArrayList<>(Arrays.asList(values[0], values[1]));
        conditions.addAll(titles);
        Header ct = new Header(pub.paramsId);
        ct.rows = new Row[conditions.size()];
        Verification vm = new Verification(pub.paramsId);
        BIG s1 = nonzero(), s2, s;
        do { s2 = nonzero(); s = BIG.modadd(s1, s2, ORDER); } while (s.iszilch());
        BIG sv = nonzero();
        BIG[] main = shares(s), verification = shares(sv);
        ECP gd = g1(pub.gd);
        ECP2 pd = g2(pub.pd);
        FP12 eAlpha = gt(pub.eAlpha);
        ct.cp = encode(PAIR.G2mul(H, s));
        ct.d1 = encode(PAIR.G2mul(g2(pub.hd1), s1));
        ct.d2 = encode(PAIR.G2mul(g2(pub.hd2), s2));
        ct.cv = encode(PAIR.G2mul(H, sv));
        vm.expected = encode(bytes(PAIR.GTpow(eAlpha, sv)));
        for (int i = 0; i < conditions.size(); i++) {
            // 医院 AND 科室 AND（职称 OR …）。每个职称分支使用第三项的份额，仅属性值不同。
            int factor = Math.min(i, 2);
            String attr = attribute(factor, conditions.get(i)), mark = pub.marks.get(attr);
            if (mark == null) throw new IllegalArgumentException("共享条件不在属性字典内");
            ECP row = PAIR.G1mul(gd, main[factor]);
            row.add(PAIR.G1mul(attributeHash(0, attr), s1));
            row.add(PAIR.G1mul(attributeHash(1, attr), s2));
            ECP2 check = PAIR.G2mul(pd, verification[factor]);
            check.add(PAIR.G2mul(g2(mark), sv));
            Row wire = new Row();
            wire.name = NAMES[factor]; wire.main = encode(row); wire.check = encode(check);
            ct.rows[i] = wire;
        }
        FP12 seed = PAIR.GTpow(eAlpha, nonzero());
        ct.c = encode(bytes(multiply(seed, PAIR.GTpow(eAlpha, s))));
        vm.bitLength = 8L * plain.length;
        byte[] secret = bytes(seed);
        Sealed result = new Sealed();
        result.body = HybridBody.protect(secret, plain, vm.bitLength, RANDOM);
        vm.tag = encode(tag(secret, result.body));
        result.header = ct; result.verification = vm;
        return result;
    }

    static final class Token extends Versioned {
        String[] points;
        Token(String id, String... points) { super(id); this.points = points; }
    }

    static final class Blinded {
        Token token;
        String blind;
        Blinded(Token token, BIG z) { this.token = token; this.blind = encode(z); }
    }

    private static ECP sum(String[] elements) {
        ECP result = new ECP();
        for (String element : elements) result.add(g1(element));
        return result;
    }

    static Blinded precheckToken(DoctorKey key) {
        key.check();
        BIG z = nonzero(), inv = inverse(z);
        ECP aggregate = sum(key.jx);
        aggregate.add(g1(key.k));
        return new Blinded(new Token(key.paramsId, encode(PAIR.G1mul(aggregate, inv)),
                encode(PAIR.G1mul(g1(key.j), inv))), z);
    }

    static String precheck(Header ct, Token token, Integer titleRow) {
        ct.checkWith(token);
        ECP2 checks = new ECP2();
        for (Row row : ct.candidate(titleRow)) checks.add(g2(row.check));
        FP12 value = divide(pair(g1(token.points[0]), g2(ct.cv)), pair(g1(token.points[1]), checks));
        return encode(bytes(value));
    }

    static boolean verify(Verification vm, String returned, String blind) {
        vm.check();
        return PAIR.GTpow(gt(returned), scalar(blind)).equals(gt(vm.expected));
    }

    static Blinded decryptToken(DoctorKey key) {
        key.check();
        BIG z = nonzero(), inv = inverse(z);
        return new Blinded(new Token(key.paramsId, encode(PAIR.G1mul(g1(key.k), inv)),
                encode(PAIR.G1mul(sum(key.k0), inv)), encode(PAIR.G1mul(sum(key.k1), inv)),
                encode(PAIR.G2mul(g2(key.l), inv))), z);
    }

    static String transform(Header ct, Token token, Integer titleRow) {
        ct.checkWith(token);
        ECP rows = new ECP();
        for (Row row : ct.candidate(titleRow)) rows.add(g1(row.main));
        String[] t = token.points;
        FP12 top = multiply(multiply(pair(g1(t[0]), g2(ct.cp)), pair(g1(t[1]), g2(ct.d1))), pair(g1(t[2]), g2(ct.d2)));
        return encode(bytes(divide(top, pair(rows, g2(t[3])))));
    }

    static byte[] open(Header ct, Verification vm, String transformed, String blind, byte[] body) {
        ct.checkWith(vm);
        if (!HybridBody.hasWireLength(body, vm.bitLength)) throw new IllegalArgumentException("病历密文长度不符");
        byte[] seed = bytes(divide(gt(ct.c), PAIR.GTpow(gt(transformed), scalar(blind))));
        if (!MessageDigest.isEqual(decode(vm.tag), tag(seed, body))) throw new IllegalArgumentException("病历完整性校验失败");
        byte[] plain = HybridBody.open(seed, body, vm.bitLength);
        if (plain == null) throw new IllegalArgumentException("病历正文认证失败");
        return plain;
    }
}
