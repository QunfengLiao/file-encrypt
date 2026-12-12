package com.medilink.cloud;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.google.common.hash.Hashing;
import com.google.common.util.concurrent.Striped;
import com.medilink.core.exception.MediLinkBusinessException;
import com.medilink.web.privacy.PrivacyPeer;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.security.*;
import java.security.spec.X509EncodedKeySpec;
import java.util.*;
import java.util.concurrent.locks.Lock;
import static com.medilink.web.privacy.SignedPackage.*;

@Service
public class CloudPackages {
    private final JdbcTemplate db;
    private final TransactionTemplate tx;
    private final PrivacyPeer trust;
    private final Path objects;
    private final Striped<Lock> packageLocks = Striped.lock(256);

    public CloudPackages(
            JdbcTemplate db,
            PlatformTransactionManager manager,
            @Value("${medilink.cloud.objects}") String objects,
            @Value("${medilink.cloud.trust-url}") String url,
            @Value("${medilink.cloud.service-token}") String token) {
        this.db = db;
        this.tx = new TransactionTemplate(manager);
        this.objects = Paths.get(objects).toAbsolutePath();
        this.trust = new PrivacyPeer(url, token);
    }

    public JsonNode upload(JsonNode meta, MultipartFile cipher) throws IOException {
        require(
                meta.isObject()
                        && meta.size() == 3
                        && meta.has("header")
                        && meta.has("envelope")
                        && meta.has("uploadTicket"),
                "上传元数据格式不符");
        JsonNode header = meta.get("header"),
                envelope = meta.get("envelope"),
                claim = envelope.path("manifest");
        String code = claim.path("shareCode").asText(), digest = hash(claim);
        require(isCode(code) && meta.get("uploadTicket").isTextual(), "缺少有效的上传凭据");
        ObjectNode check =
                JSON.createObjectNode()
                        .put("phase", "UPLOAD")
                        .put("shareCode", code)
                        .put("manifestHash", digest)
                        .put("uploadTicket", meta.get("uploadTicket").asText());
        JsonNode pinned = trust.post("/privacy/grants?service=CHECK", check);
        PublicKey key;
        try {
            key =
                    KeyFactory.getInstance("RSA")
                            .generatePublic(
                                    new X509EncodedKeySpec(
                                            Base64.getDecoder()
                                                    .decode(
                                                            pinned.path("signingPublicKey")
                                                                    .asText())));
        } catch (GeneralSecurityException | IllegalArgumentException e) {
            throw new MediLinkBusinessException("受信医院的公钥无效");
        }
        JsonNode m = verify(envelope, header, key);
        long size = m.get("cipherBytes").longValue();
        String cipherHash = m.get("cipherHash").asText();
        require(
                pinned.path("versionNo").asInt() == m.get("versionNo").asInt()
                        && size == cipher.getSize(),
                "密文长度或报告版本不符");
        Files.createDirectories(objects);
        Path temp = Files.createTempFile(objects, ".upload-", ".part");
        try {
            cipher.transferTo(temp.toFile());
            require(matches(temp, size, cipherHash), "上传的密文字节与签名摘要不符");
            String objectKey = hash((code + "\n" + cipherHash).getBytes(StandardCharsets.US_ASCII));
            Path target = objects.resolve(objectKey);
            // 同一编号的落盘、回滚清理和撤销串行，院端复核与文件操作不占用数据库行锁。
            Lock lock = packageLocks.get(code);
            lock.lock();
            try {
                trust.post("/privacy/grants?service=CHECK", check);
                boolean stored = false;
                if (!matches(target, size, cipherHash)) {
                    Files.move(temp, target, StandardCopyOption.REPLACE_EXISTING);
                    stored = true;
                }
                try {
                    save(code, objectKey, header, envelope, digest);
                } catch (RuntimeException ex) {
                    if (stored && !db.queryForObject("SELECT EXISTS(SELECT 1 FROM `ml_cloud_package` WHERE object_key=?)",
                            Boolean.class, objectKey)) Files.deleteIfExists(target);
                    throw ex;
                }
            } finally {
                lock.unlock();
            }
        } finally {
            Files.deleteIfExists(temp);
        }
        return JSON.createObjectNode().put("status", "READY").put("manifestHash", digest);
    }

    private void save(String code, String objectKey, JsonNode header, JsonNode envelope, String digest) {
        JsonNode m = envelope.get("manifest");
        tx.execute(s -> {
            db.update(
                    "INSERT INTO `ml_cloud_package` (scheme_type,share_code,version_no,params_id,object_key,cipher_bytes,cipher_hash,"
                            + "ct_header,manifest_json,manifest_hash,status,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,'READY',UTC_TIMESTAMP()) "
                            + "ON DUPLICATE KEY UPDATE id=id",
                    SCHEME, code, m.get("versionNo").intValue(), m.get("paramsId").asText(), objectKey,
                    m.get("cipherBytes").longValue(), m.get("cipherHash").asText(), bytes(header), envelope.toString(), digest);
            List<String> rows = db.queryForList(
                    "SELECT manifest_hash FROM `ml_cloud_package` WHERE share_code=? AND status='READY' FOR UPDATE",
                    String.class, code);
            require(rows.size() == 1 && digest.equals(rows.get(0)), "此共享编号的密文不可替换");
            return null;
        });
    }

    public JsonNode internal(String credential, JsonNode in) {
        trust.authenticate(credential);
        String code = in.path("shareCode").asText(), op = in.path("op").asText();
        if ("OPEN_COUNT".equals(op)) {
            Long opened = db.queryForObject("SELECT COUNT(*) FROM `ml_cloud_open_history` "
                    + "WHERE subject_ref=? AND scheme_type='CPABE_S1'", Long.class, in.path("subjectRef").asText());
            return JSON.createObjectNode().put("opened", opened.longValue());
        }
        if ("OPENED".equals(op)) {
            JsonNode codes = in.path("codes");
            require(codes.isArray() && codes.size() > 0 && codes.size() <= 100, "查询的编号数无效");
            List<String> args = new ArrayList<>();
            codes.forEach(item -> { require(isCode(item.asText()), "共享编号无效"); args.add(item.asText()); });
            String marks = String.join(",", Collections.nCopies(args.size(), "?"));
            return JSON.valueToTree(db.queryForList("SELECT DISTINCT share_code FROM `ml_cloud_open_history` "
                    + "WHERE scheme_type='CPABE_S1' AND share_code IN (" + marks + ")", String.class, args.toArray()));
        }
        require(isCode(code), "共享编号无效");
        if ("REVOKE".equals(op)) {
            Lock lock = packageLocks.get(code);
            lock.lock();
            try {
                db.update("UPDATE `ml_cloud_package` SET status='REVOKED' WHERE share_code=? AND status='READY'", code);
                return JSON.createObjectNode().put("status", "REVOKED");
            } finally {
                lock.unlock();
            }
        }
        require("STATUS".equals(op), "未知的密文包操作");
        return ready(code);
    }

    public ObjectNode ready(String code) {
        List<ObjectNode> rows =
                db.query(
                        "SELECT object_key,cipher_bytes,cipher_hash,ct_header,manifest_json,manifest_hash "
                                + "FROM `ml_cloud_package` WHERE share_code=? AND status='READY'",
                        (rs, n) -> {
                            require(
                                    matches(
                                            objects.resolve(rs.getString("object_key")),
                                            rs.getLong("cipher_bytes"),
                                            rs.getString("cipher_hash")),
                                    "云端密文未就绪");
                            ObjectNode result =
                                    JSON.createObjectNode()
                                            .put("manifestHash", rs.getString("manifest_hash"));
                            result.set("header", parse(rs.getBytes("ct_header")));
                            result.set(
                                    "envelope",
                                    parse(
                                            rs.getString("manifest_json")
                                                    .getBytes(StandardCharsets.UTF_8)));
                            return result;
                        },
                        code);
        require(rows.size() == 1, "云端密文尚未就绪");
        return rows.get(0);
    }

    public Path body(String code, String cipherHash) {
        return objects.resolve(hash((code + "\n" + cipherHash).getBytes(StandardCharsets.US_ASCII)));
    }

    private static boolean matches(Path path, long size, String hash) {
        try {
            return Files.isRegularFile(path)
                    && Files.size(path) == size
                    && com.google.common.io.Files.asByteSource(path.toFile())
                            .hash(Hashing.sha256())
                            .toString()
                            .equals(hash);
        } catch (IOException e) {
            throw new MediLinkBusinessException("无法核对云端密文");
        }
    }
}
