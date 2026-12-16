package com.medilink.s2;

import com.google.gson.*;
import java.math.BigInteger;
import java.util.*;
import javax.crypto.Cipher;
import org.miracl.core.BLS12381.*;
import static com.medilink.abe.Groups.*;
import static com.medilink.s2.ArchiveCrypto.*;
import static com.medilink.s2.Codec.*;

/** 三轮调阅。云端只持有登记材料，客户端只取得简短密文头。一次性挑战由云服务按会话消费。 */
final class Reading {
    private Reading() {}

    private static void same(JsonObject a, JsonObject b, String... fields) {
        for (String field : fields) check(s(a, field).equals(s(b, field)));
    }

    private static void current(JsonObject object) {
        check(object.get("expires").getAsLong() > System.currentTimeMillis());
    }

    static JsonObject match(JsonObject in) {
        JsonObject pack = child(in, "pack"), pin = child(in, "pin"), registration = child(in, "registration");
        JsonObject reg = child(registration, "reg"), full = child(pack, "full");
        validate(pin, pack);
        verify(s(pin, "ta"), frame("registration", reg), s(registration, "signature"));
        current(reg);
        same(reg, in, "uid", "cid");
        same(pin, in, "rid");
        boolean range = reg.has("cutoff");
        if (range) {
            same(reg, pin, "scope");
            check(in.get("archived").getAsLong() > 0 && in.get("archived").getAsLong() <= reg.get("cutoff").getAsLong());
        } else same(reg, pin, "shortHash", "rid");
        JsonArray rows = array(reg, "rows");
        List<BigInteger[]> selected = new ArrayList<>();
        List<Integer> positions = new ArrayList<>(), rowIds = new ArrayList<>();
        for (int i = 0; i < rows.size(); i++) {
            JsonObject row = rows.get(i).getAsJsonObject();
            int pos = Locator.find(full, s(row, "q"));
            if (pos == -1) continue;
            if (range && positions.contains(pos)) return obj("matched", false);
            check(!positions.contains(pos));
            positions.add(pos);
            rowIds.add(i);
            JsonArray vector = array(row, "n");
            BigInteger[] numbers = new BigInteger[vector.size()];
            for (int j = 0; j < numbers.length; j++) numbers[j] = read(vector.get(j).getAsString());
            selected.add(numbers);
        }
        BigInteger[] weights = Policy.solve(selected, false);
        if (range && weights == null) return obj("matched", false);
        check(weights != null);
        JsonArray terms = new JsonArray();
        for (int i = 0; i < weights.length; i++) if (weights[i].signum() != 0)
            terms.add(obj("weight", number(weights[i]), "row", rowIds.get(i), "pos", positions.get(i)));
        JsonObject q = obj("uid", in.get("uid"), "cid", in.get("cid"), "rid", in.get("rid"),
                "session", in.get("session"), "shortHash", pin.get("shortHash"), "nonce", encode(random(32)),
                "expires", Math.min(reg.get("expires").getAsLong(), System.currentTimeMillis() + 60000));
        if (range) {
            q.add("scope", reg.get("scope"));
            q.add("archived", in.get("archived"));
        }
        return obj("q", q, "terms", terms);
    }

    private static BigInteger challenge(JsonObject q, String y, String w) {
        return new BigInteger(1, hash(frame("proof", q, y, w))).mod(P.subtract(BigInteger.ONE)).add(BigInteger.ONE);
    }

    private static BigInteger privateKey(JsonObject in) {
        JsonObject key = child(in, "key"), pin = child(in, "pin"), q = child(in, "q");
        current(q);
        same(q, key, "cid", "uid");
        if (key.has("cutoff")) {
            same(q, key, "scope");
            same(q, pin, "scope");
            check(q.get("archived").getAsLong() > 0 && q.get("archived").getAsLong() <= key.get("cutoff").getAsLong());
        } else same(q, key, "rid");
        same(q, pin, "shortHash", "rid");
        same(q, in, "session");
        BigInteger z = read(s(key, "z"));
        check(z.signum() > 0 && gtText(PAIR.GTpow(gt(s(pin, "base")), big(z))).equals(s(key, "y")));
        return z;
    }

    static JsonObject prove(JsonObject in) {
        BigInteger z = privateKey(in), w = scalar();
        String y = s(child(in, "key"), "y");
        String W = gtText(PAIR.GTpow(gt(s(child(in, "pin"), "base")), big(w)));
        return obj("w", W, "a", number(w.add(challenge(child(in, "q"), y, W).multiply(z))));
    }

    static JsonObject transform(JsonObject in) {
        JsonObject q = child(in, "q"), proof = child(in, "proof"), reg = child(in, "reg"), pin = child(in, "pin");
        current(q);
        current(reg);
        same(q, reg, "cid", "uid");
        same(q, pin, "rid", "shortHash");
        JsonObject full = child(in, "full");
        same(q, full, "rid");
        if (reg.has("cutoff")) {
            same(q, reg, "scope");
            same(q, pin, "scope");
            check(q.get("archived").getAsLong() <= reg.get("cutoff").getAsLong());
        } else same(q, reg, "rid", "shortHash");
        FP12 w = gt(s(proof, "w")), y = gt(s(reg, "y"));
        check(!w.isunity() && !y.isunity());
        BigInteger c = challenge(q, s(reg, "y"), s(proof, "w"));
        check(PAIR.GTpow(gt(s(pin, "base")), big(read(s(proof, "a")))).equals(multiply(w, PAIR.GTpow(y, big(c)))));
        ECP a = new ECP(), b = new ECP(), ci = new ECP();
        for (JsonElement element : array(in, "terms")) {
            JsonObject term = element.getAsJsonObject();
            JsonObject row = array(reg, "rows").get(term.get("row").getAsInt()).getAsJsonObject();
            BIG weight = big(read(s(term, "weight")));
            a.add(g1(s(row, "k1")).mul(weight));
            b.add(g1(s(row, "k2")).mul(weight));
            ci.add(g1(array(child(in, "full"), "C").get(term.get("pos").getAsInt()).getAsString()).mul(weight));
        }
        ci.neg();
        JsonObject bases = reg.has("cutoff") ? full : reg;
        FP12 out = triple(a, g2(s(bases, "b1")), b, g2(s(bases, "b2")), ci, g2(s(reg, "k0")));
        current(reg);
        return obj("out", gtText(out), "challenge", encode(random(32)),
                "expires", Math.min(reg.get("expires").getAsLong(), System.currentTimeMillis() + 60000));
    }

    private static byte[] answer(JsonObject in) {
        JsonObject partial = child(in, "partial");
        current(partial);
        return frame("release", in.get("q"), partial.get("challenge"), partial.get("out"));
    }

    static JsonObject confirm(JsonObject in) {
        BigInteger z = privateKey(in);
        JsonObject pack = child(in, "pack"), brief = child(pack, "brief");
        verifyShort(child(in, "pin"), pack);
        FP12 seed = divide(gt(s(brief, "c0")), PAIR.GTpow(gt(s(child(in, "partial"), "out")), big(z)));
        String sk = derived("record", seed, s(brief, "hash"));
        check(pub(sk).equals(s(brief, "vk")));
        return obj("signature", sign(sk, answer(in)), "seed", gtText(seed));
    }

    static boolean release(JsonObject in) {
        verify(s(child(in, "brief"), "vk"), answer(in), s(in, "signature"));
        return true;
    }

    static String decrypt(JsonObject in) {
        JsonObject brief = child(in, "brief");
        byte[] body = decode(s(in, "body"));
        checkBody(brief, body);
        return encode(aes(Cipher.DECRYPT_MODE, gt(s(in, "seed")), s(brief, "hash"), body));
    }
}
