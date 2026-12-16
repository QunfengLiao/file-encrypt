package com.medilink.s2;

import com.google.gson.*;
import java.math.BigInteger;
import java.nio.ByteBuffer;
import java.util.*;
import static com.medilink.abe.Groups.*;
import static com.medilink.s2.Codec.*;

/** 三位置异或定位表。建表时按度为一的顶点剥离边，逆序回填 32 位位置和 128 位校验串。 */
final class Locator {
    private Locator() {}

    private static int[] cells(String q, String id, String salt, int b) {
        int[] result = new int[3];
        for (int i = 0; i < 3; i++)
            result[i] = b*i + new BigInteger(1, prf(q, "address", id, salt, i)).mod(BigInteger.valueOf(b)).intValue();
        return result;
    }

    private static byte[] entry(String q, String id, String salt, int index) {
        return ByteBuffer.allocate(20).putInt(index).put(prf(q, "check", id, salt, index), 0, 16).array();
    }
    private static void xor(byte[] a, byte[] b) {
        for (int j = 0; j < 20; j++) a[j] ^= b[j];
    }

    static JsonObject build(String id, List<String> keys) {
        int n = keys.size(), b = Math.max(3, (n+1)/2);
        check(n >= 1 && n <= 64 && new HashSet<>(keys).size() == n);
        for (int attempt = 0; attempt < 128; attempt++) {
            String salt = encode(random(32));
            List<Set<Integer>> edges = new ArrayList<>();
            for (int j = 0; j < b*3; j++) edges.add(new HashSet<>());
            int[][] where = new int[n][];
            for (int i = 0; i < n; i++) {
                where[i] = cells(keys.get(i), id, salt, b);
                for (int j : where[i]) edges.get(j).add(i);
            }
            Deque<Integer> queue = new ArrayDeque<>();
            for (int j = 0; j < edges.size(); j++) if (edges.get(j).size() == 1) queue.add(j);
            Deque<int[]> stack = new ArrayDeque<>();
            while (!queue.isEmpty()) {
                int cell = queue.remove();
                if (edges.get(cell).isEmpty()) continue;
                int i = edges.get(cell).iterator().next();
                stack.push(new int[]{cell, i});
                for (int j : where[i]) {
                    edges.get(j).remove(i);
                    if (edges.get(j).size() == 1) queue.add(j);
                }
            }
            if (stack.size() != n) continue;
            byte[][] table = new byte[3*b][];
            for (int j = 0; j < table.length; j++) table[j] = random(20);
            while (!stack.isEmpty()) {
                int[] item = stack.pop();
                String q = keys.get(item[1]);
                byte[] value = entry(q, id, salt, item[1] + 1);
                xor(value, prf(q, "mask", id, salt));
                for (int j : where[item[1]]) if (j != item[0]) xor(value, table[j]);
                table[item[0]] = value;
            }
            return obj("salt", salt, "cells", Arrays.stream(table).map(com.medilink.abe.Groups::encode).toArray());
        }
        throw new IllegalArgumentException();
    }

    static int find(JsonObject header, String q) {
        JsonObject table = child(header, "table");
        String id = s(header, "rid"), salt = s(table, "salt");
        JsonArray t = array(table, "cells");
        check(t.size() % 3 == 0 && t.size() >= 9 && t.size() <= 96);
        byte[] value = Arrays.copyOf(prf(q, "mask", id, salt), 20);
        for (int j : cells(q, id, salt, t.size()/3)) xor(value, decode(t.get(j).getAsString()));
        int index = ByteBuffer.wrap(value).getInt();
        return index > 0 && index <= array(header, "C").size() && Arrays.equals(value, entry(q, id, salt, index))
                ? index - 1 : -1;
    }
}
