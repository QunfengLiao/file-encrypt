package com.medilink.s2;

import com.google.gson.*;
import java.math.BigInteger;
import java.util.*;
import static java.math.BigInteger.*;
import static com.medilink.s2.Codec.*;

/** 每个条件组任选一项，组间全部满足。以随机基变换和随机行序生成等价 LSSS。 */
final class Policy {
    private Policy() {}
    static final class Row {
        final String attr;
        final BigInteger[] vector;
        Row(String attr, BigInteger[] vector) { this.attr = attr; this.vector = vector; }
    }

    static List<Row> rows(JsonArray groups) {
        int d = groups.size();
        check(d > 0 && d <= 32);
        // 前 d-1 行取随机向量，末行取目标向量与前面各行之和的差，拒绝奇异矩阵。
        BigInteger[][] matrix = new BigInteger[d][d];
        do {
            for (int j = 0; j < d; j++) {
                BigInteger last = j == 0 ? ONE : ZERO;
                for (int i = 0; i < d - 1; i++) {
                    matrix[i][j] = scalar();
                    last = last.subtract(matrix[i][j]);
                }
                matrix[d-1][j] = last.mod(P);
            }
        } while (solve(Arrays.asList(matrix), true) == null);
        List<Row> rows = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (int i = 0; i < d; i++) {
            JsonArray group = groups.get(i).getAsJsonArray();
            check(group.size() > 0);
            for (JsonElement element : group) {
                String attr = element.getAsString();
                check(!attr.isBlank() && seen.add(attr) && seen.size() <= 64);
                rows.add(new Row(attr, matrix[i]));
            }
        }
        Collections.shuffle(rows, RNG);
        return rows;
    }

    // 求解矩阵转置与重构系数的乘积为 (1,0,…,0)，自由变量置零。
    static BigInteger[] solve(List<BigInteger[]> rows, boolean fullRank) {
        if (rows.isEmpty()) return null;
        int n = rows.size(), d = rows.get(0).length;
        BigInteger[][] a = new BigInteger[d][n+1];
        for (int i = 0; i < d; i++) {
            for (int j = 0; j < n; j++) a[i][j] = rows.get(j)[i];
            a[i][n] = i == 0 ? ONE : ZERO;
        }
        int rank = 0;
        int[] pivot = new int[d];
        for (int j = 0; j < n && rank < d; j++) {
            int k = rank;
            while (k < d && a[k][j].signum() == 0) k++;
            if (k == d) continue;
            BigInteger[] row = a[k];
            a[k] = a[rank];
            a[rank] = row;
            BigInteger inverse = row[j].modInverse(P);
            for (int c = j; c <= n; c++) row[c] = row[c].multiply(inverse).mod(P);
            for (int i = 0; i < d; i++) if (i != rank) {
                BigInteger scale = a[i][j];
                for (int c = j; c <= n; c++)
                    a[i][c] = a[i][c].subtract(row[c].multiply(scale)).mod(P);
            }
            pivot[rank++] = j;
        }
        if (fullRank && rank < d) return null;
        for (int i = rank; i < d; i++) if (a[i][n].signum() != 0) return null;
        BigInteger[] weights = new BigInteger[n];
        Arrays.fill(weights, ZERO);
        for (int i = 0; i < rank; i++) weights[pivot[i]] = a[i][n];
        return weights;
    }
}
