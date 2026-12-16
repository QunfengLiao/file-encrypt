package com.medilink.s1;

import com.google.gson.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.security.*;
import java.util.*;
import java.util.zip.*;

/** 同一遍读取同时计算院内原件摘要和写入 ZIP。路径与文件名只在发起端使用。 */
final class ReportArchive {
    private static final Gson JSON = new GsonBuilder().disableHtmlEscaping().create();

    static String digest(byte[] bytes) {
        return hex(sha().digest(bytes));
    }

    private static MessageDigest sha() {
        try {
            return MessageDigest.getInstance("SHA-256");
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String hex(byte[] raw) {
        StringBuilder result = new StringBuilder(2 * raw.length);
        for (byte b : raw) result.append(String.format("%02x", b & 255));
        return result.toString();
    }

    static String files(String[] paths, ZipOutputStream zip) throws IOException {
        if (paths.length == 0) throw new IllegalArgumentException("请选择报告附件");
        List<String> entries = new ArrayList<>();
        byte[] buffer = new byte[65536];
        String last = null;
        for (int i = 0; i < paths.length; i++) {
            Path file = Path.of(paths[i]);
            String name = file.getFileName().toString();
            if (name.contains("\\") || !Files.isRegularFile(file))
                throw new IllegalArgumentException("请选择有效附件");
            if (zip != null) zip.putNextEntry(new ZipEntry("attachments/" + i + "/" + name));
            MessageDigest hash = sha();
            long size = 0;
            try (InputStream input = Files.newInputStream(file)) {
                int n;
                while ((n = input.read(buffer)) != -1) {
                    hash.update(buffer, 0, n);
                    size += n;
                    if (zip != null) zip.write(buffer, 0, n);
                }
            }
            if (zip != null) zip.closeEntry();
            last = hex(hash.digest());
            entries.add(JSON.toJson(Arrays.asList(name, size, last)));
        }
        Collections.sort(entries);
        return paths.length == 1
                ? last
                : digest(JSON.toJson(entries).getBytes(StandardCharsets.UTF_8));
    }

    static JsonObject seal(
            SchemeOne.PublicKey key,
            String[] values,
            String[] paths,
            JsonObject record,
            String expected,
            Path output)
            throws IOException {
        ByteArrayOutputStream packed = new ByteArrayOutputStream();
        String contentHash;
        try (ZipOutputStream zip = new ZipOutputStream(packed)) {
            zip.putNextEntry(new ZipEntry("record.json"));
            zip.write(JSON.toJson(record).getBytes(StandardCharsets.UTF_8));
            zip.closeEntry();
            contentHash = files(paths, zip);
        }
        if (!contentHash.equals(expected)) throw new IllegalArgumentException("所选原件与登记报告的摘要不一致");
        SchemeOne.Sealed sealed = SchemeOne.encrypt(key, values, packed.toByteArray());
        saveNew(output.toString(), sealed.body);
        JsonObject result = JSON.toJsonTree(sealed).getAsJsonObject();
        result.addProperty("contentHash", contentHash);
        result.addProperty("cipherHash", digest(sealed.body));
        result.addProperty("cipherBytes", sealed.body.length);
        return result;
    }

    static void saveNew(String name, byte[] content) throws IOException {
        Path target = Path.of(name).toAbsolutePath();
        Path temp = Files.createTempFile(target.getParent(), ".s1-", ".tmp");
        try {
            Files.write(temp, content);
            Files.move(temp, target);
        } finally {
            Files.deleteIfExists(temp);
        }
    }
}
