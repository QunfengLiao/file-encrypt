package com.medilink.s2;

import com.google.gson.*;
import java.io.IOException;
import java.math.BigInteger;
import java.nio.file.*;
import java.util.*;
import javax.crypto.Cipher;
import org.miracl.core.BLS12381.*;
import static com.medilink.abe.Groups.*;
import static com.medilink.s2.Codec.*;

/** 共享命令行传输和曲线库，主密钥、医院签名密钥、密文格式均独立。 */
public final class ArchiveCrypto {
    private ArchiveCrypto() {}

    public static Object run(String role, String method, JsonArray args) throws IOException {
        JsonObject in = args.get(0).getAsJsonObject();
        switch (role + "/" + method) {
            case "ta/prepare": return prepare(Path.of(s(in, "dir")), in);
            case "ta/sign": return attest(Path.of(s(in, "dir")), in);
            case "ta/issue": return issue(Path.of(s(in, "dir")), in);
            case "ta/key": return saved(credential(Path.of(s(in, "dir")), s(in, "cid")), null).get("key");
            case "client/encrypt": return encrypt(child(in, "params"), decode(s(in, "plain")));
            case "client/identity": {
                String seed = encode(random(32));
                return obj("seed", seed, "vk", pub(seed));
            }
            case "client/consent": return consent(in);
            case "client/prove": return Reading.prove(in);
            case "client/confirm": return Reading.confirm(in);
            case "client/decrypt": return Reading.decrypt(in);
            case "cloud/store": {
                JsonObject pack = child(in, "pack");
                validate(child(in, "pin"), pack);
                checkBody(child(pack, "brief"), decode(s(pack, "body")));
                return true;
            }
            case "cloud/match": return Reading.match(in);
            case "cloud/transform": return Reading.transform(in);
            case "cloud/release": return Reading.release(in);
            default: throw new IllegalArgumentException();
        }
    }

    private static JsonObject setup() {
        BigInteger a = scalar(), b1 = scalar(), b2 = scalar();
        while (b2.equals(b1)) b2 = scalar();
        FP12 gen = PAIR.fexp(PAIR.ate(H, G));
        String seed = encode(random(32));
        JsonObject pk = obj("suite", SUITE, "base", gtText(gen), "a", gtText(PAIR.GTpow(gen, big(a))),
                "u1", encode(H.mul(big(b1))), "u2", encode(H.mul(big(b2))), "ta", pub(seed));
        return obj("pk", pk, "a", number(a), "b1", number(b1), "b2", number(b2),
                "k1", encode(random(32)), "k2", encode(random(32)), "k3", encode(random(32)), "sign", seed);
    }

    // 旧密文按版本定位。新密文按患者及完整属性派生，两种格式沿用各自的发钥规则。
    private static String location(JsonObject msk, String attr, String rid, String patient) {
        if (patient != null) return encode(prf(s(msk, "k1"), "patient-location", patient, attr));
        return encode(prf(encode(prf(s(msk, "k1"), "tag", attr)), "version", rid));
    }

    private static ECP attribute(JsonObject msk, String attr, String patient) {
        return BLS.bls_hash_to_point(patient == null ? prf(s(msk, "k2"), "attribute", attr)
                : prf(s(msk, "k2"), "patient-attribute", patient, attr));
    }

    private static String scope(JsonObject msk, String patient) {
        return encode(prf(s(msk, "k1"), "archive-subject", patient));
    }

    static JsonObject prepare(Path dir, JsonObject in) throws IOException {
        JsonObject msk = saved(dir.resolve("authority.json"), ArchiveCrypto::setup);
        JsonArray params = new JsonArray();
        String rid = s(in, "rid"), patient = in.has("patient") ? s(in, "patient") : null;
        for (JsonElement value : array(in, "attributes")) {
            String attr = value.getAsString();
            params.add(obj("q", location(msk, attr, rid, patient), "point", encode(attribute(msk, attr, patient))));
        }
        return obj("rid", rid, "pk", msk.get("pk"), "values", params);
    }

    static JsonObject encrypt(JsonObject params, byte[] plain) {
        JsonObject pk = child(params, "pk");
        check(SUITE.equals(s(pk, "suite")));
        String rid = s(params, "rid");
        BigInteger s1 = scalar(), s2 = scalar(), sum = s1.add(s2).mod(P);
        check(sum.signum() != 0);
        FP12 seed = PAIR.GTpow(gt(s(pk, "base")), big(scalar()));
        String c0 = gtText(multiply(seed, PAIR.GTpow(gt(s(pk, "a")), big(sum))));
        List<JsonElement> values = new ArrayList<>();
        array(params, "values").forEach(values::add);
        Collections.shuffle(values, RNG);
        List<String> keys = new ArrayList<>(), parts = new ArrayList<>();
        for (JsonElement value : values) {
            keys.add(s(value.getAsJsonObject(), "q"));
            parts.add(encode(g1(s(value.getAsJsonObject(), "point")).mul(big(sum))));
        }
        JsonObject full = obj("suite", SUITE, "rid", rid, "c0", c0, "C", parts, "table", Locator.build(rid, keys),
                "b1", encode(g2(s(pk, "u1")).mul(big(s1))), "b2", encode(g2(s(pk, "u2")).mul(big(s2))));
        String hash = digest("full", full);
        byte[] body = aes(Cipher.ENCRYPT_MODE, seed, hash, plain);
        JsonObject brief = obj("rid", rid, "c0", c0, "hash", hash, "vk", pub(derived("record", seed, hash)),
                "size", plain.length, "bodyHash", encode(hash(body)));
        return obj("full", full, "brief", brief, "body", encode(body));
    }

    static void checkBody(JsonObject brief, byte[] body) {
        check(body.length == brief.get("size").getAsInt() + 28 && encode(hash(body)).equals(s(brief, "bodyHash")));
    }

    private static JsonObject attest(Path dir, JsonObject in) throws IOException {
        String org = s(in, "org"), rid = s(in, "rid");
        check(org.matches("[0-9]+"));
        JsonObject msk = saved(dir.resolve("authority.json"), null);
        JsonObject pk = child(msk, "pk");
        String seed = s(saved(dir.resolve("hospital-" + org + ".json"),
                () -> obj("seed", encode(random(32)))), "seed");
        JsonObject pack = child(in, "pack"), full = child(pack, "full"), brief = child(pack, "brief");
        check(pack.size() == 2 && full.size() == 7 && brief.size() == 6 && child(full, "table").size() == 2);
        check(SUITE.equals(s(full, "suite")) && rid.equals(s(full, "rid")));
        g2(s(full, "b1")); g2(s(full, "b2")); gt(s(full, "c0"));
        for (JsonElement e : array(full, "C")) g1(e.getAsString());
        check(decode(s(brief, "vk")).length == 32 && decode(s(brief, "bodyHash")).length == 32);
        check(decode(s(child(full, "table"), "salt")).length == 32);
        for (JsonElement cell : array(child(full, "table"), "cells")) check(decode(cell.getAsString()).length == 20);
        String patient = in.has("patient") ? s(in, "patient") : null;
        Set<Integer> slots = new HashSet<>();
        for (JsonElement attr : array(in, "attributes"))
            check(slots.add(Locator.find(full, location(msk, attr.getAsString(), rid, patient))));
        check(!slots.contains(-1) && slots.size() == array(full, "C").size());
        pack.addProperty("signature", sign(seed, frame("hospital", brief)));
        JsonObject pin = obj("rid", rid, "hospital", pub(seed), "ta", pk.get("ta"), "base", pk.get("base"),
                "shortHash", shortHash(pack));
        if (patient != null) pin.addProperty("scope", scope(msk, patient));
        validate(pin, pack);
        return obj("pin", pin, "pack", pack);
    }

    static String shortHash(JsonObject pack) {
        return encode(hash(frame("short", pack.get("brief"), pack.get("signature"))));
    }

    static void verifyShort(JsonObject pin, JsonObject pack) {
        JsonObject brief = child(pack, "brief");
        check(s(pin, "shortHash").equals(shortHash(pack)) && s(pin, "rid").equals(s(brief, "rid")));
        verify(s(pin, "hospital"), frame("hospital", brief), s(pack, "signature"));
    }

    static void validate(JsonObject pin, JsonObject pack) {
        verifyShort(pin, pack);
        JsonObject full = child(pack, "full"), brief = child(pack, "brief");
        check(s(full, "rid").equals(s(pin, "rid")) && s(brief, "c0").equals(s(full, "c0"))
                && digest("full", full).equals(s(brief, "hash")));
    }

    static JsonObject consent(JsonObject in) {
        JsonObject grant = child(in, "grant");
        if (grant.has("cutoff")) {
            checkRange(grant);
        } else {
            JsonObject pin = child(in, "pin"), pack = child(in, "pack");
            verifyShort(pin, pack);
            check(s(pin, "rid").equals(s(grant, "rid")) && s(child(pack, "brief"), "hash").equals(s(grant, "hash")));
        }
        grant.addProperty("nonce", encode(random(32)));
        String cid = digest("patient", grant);
        return obj("cid", cid, "grant", grant, "vk", pub(s(in, "seed")),
                "signature", sign(s(in, "seed"), decode(cid)));
    }

    static Path credential(Path dir, String cid) {
        check(decode(cid).length == 32);
        return dir.resolve("keys").resolve(Base64.getUrlEncoder().withoutPadding().encodeToString(decode(cid)) + ".json");
    }

    private static void checkRange(JsonObject grant) {
        long cut = grant.get("cutoff").getAsLong();
        check(!grant.has("rid") && !grant.has("hash") && !s(grant, "patient").isBlank()
                && cut > 0 && cut <= System.currentTimeMillis() && cut < grant.get("expires").getAsLong());
    }

    static JsonObject issue(Path dir, JsonObject in) throws IOException {
        JsonObject msk = saved(dir.resolve("authority.json"), null);
        JsonObject consent = child(in, "consent"), grant = child(consent, "grant");
        String cid = s(consent, "cid");
        check(digest("patient", grant).equals(cid) && grant.get("expires").getAsLong() > System.currentTimeMillis()
                && decode(s(grant, "nonce")).length == 32);
        verify(s(in, "patientVk"), decode(cid), s(consent, "signature"));
        boolean range = grant.has("cutoff");
        if (range) {
            checkRange(grant);
        } else {
            JsonObject pin = child(in, "pin"), pack = child(in, "pack");
            validate(pin, pack);
            check(s(pin, "ta").equals(s(child(msk, "pk"), "ta")) && s(grant, "rid").equals(s(pin, "rid"))
                    && s(grant, "hash").equals(s(child(pack, "brief"), "hash")));
            if (pin.has("scope")) check(s(pin, "scope").equals(scope(msk, s(grant, "patient"))));
        }
        JsonObject issued = saved(credential(dir, cid), () -> generate(msk, in, grant, cid));
        check(cid.equals(s(child(issued, "key"), "cid")));
        return issued.getAsJsonObject("registration");
    }

    private static JsonObject generate(JsonObject msk, JsonObject in, JsonObject grant, String cid) {
        boolean range = grant.has("cutoff");
        String rid = range ? null : s(grant, "rid");
        String patient = range || child(in, "pin").has("scope") ? s(grant, "patient") : null;
        BigInteger eta = BigInteger.ONE;
        if (!range) {
            int counter = 0;
            do { eta = new BigInteger(1, prf(s(msk, "k3"), "factor", cid, counter++)); }
            while (eta.compareTo(BigInteger.ONE) <= 0 || eta.compareTo(P) >= 0);
        }
        BigInteger z = scalar(), r = scalar();
        String y = gtText(PAIR.GTpow(gt(s(child(msk, "pk"), "base")), big(z)));
        JsonArray policy = array(grant, "policy");
        List<Policy.Row> rows = Policy.rows(policy);
        BigInteger[] v = new BigInteger[policy.size()];
        v[0] = read(s(msk, "a"));
        for (int i = 1; i < v.length; i++) v[i] = scalar();
        JsonArray transformed = new JsonArray();
        for (Policy.Row row : rows) {
            BigInteger share = BigInteger.ZERO;
            JsonArray n = new JsonArray();
            for (int j = 0; j < v.length; j++) {
                share = share.add(row.vector[j].multiply(v[j]));
                n.add(number(row.vector[j]));
            }
            ECP key = G.mul(big(share));
            key.add(attribute(msk, row.attr, patient).mul(big(r)));
            JsonObject item = obj("q", location(msk, row.attr, rid, patient), "n", n);
            for (int i = 1; i <= 2; i++) {
                BigInteger denominator = read(s(msk, "b" + i)).multiply(z).multiply(eta);
                item.addProperty("k" + i, encode(key.mul(big(denominator.modInverse(P)))));
            }
            transformed.add(item);
        }
        JsonObject reg = obj("cid", cid, "uid", grant.get("uid"), "y", y, "expires", grant.get("expires"),
                "rows", transformed, "k0", encode(H.mul(big(r.multiply(z.modInverse(P))))));
        JsonObject key = obj("cid", cid, "uid", grant.get("uid"), "y", y, "z", number(z));
        if (range) {
            String subject = scope(msk, patient);
            reg.addProperty("scope", subject);
            key.addProperty("scope", subject);
            reg.add("cutoff", grant.get("cutoff"));
            key.add("cutoff", grant.get("cutoff"));
        } else {
            JsonObject full = child(child(in, "pack"), "full");
            reg.addProperty("rid", rid);
            key.addProperty("rid", rid);
            reg.add("shortHash", child(in, "pin").get("shortHash"));
            for (String k : List.of("b1", "b2"))
                reg.addProperty(k, encode(g2(s(full, k)).mul(big(eta))));
        }
        return obj("key", key, "registration", obj("reg", reg, "signature", sign(s(msk, "sign"), frame("registration", reg))));
    }
}
