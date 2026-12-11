package com.medilink.cloud;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.*;
import com.google.common.cache.*;
import com.medilink.web.privacy.PrivacyPeer;
import com.medilink.web.privacy.SchemeOneProcess;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.core.io.FileSystemResource;
import org.springframework.http.*;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import static com.medilink.web.privacy.SignedPackage.*;

@Service
public class CloudReads {
    private final CloudPackages packages;
    private final JdbcTemplate db;
    private final PrivacyPeer trust;
    private final SchemeOneProcess crypto;
    private final Cache<String, Read> sessions = CacheBuilder.newBuilder()
            .maximumSize(2048).expireAfterWrite(10, TimeUnit.MINUTES).build();

    private static class Read {
        final String ticket, code, digest, subject;
        final int version;
        final JsonNode header, manifest;
        String attempt, preHash, preValue, transformHash, partial;
        int row;
        Timestamp acknowledged;

        Read(String ticket, JsonNode identity, ObjectNode pack) {
            this.ticket = ticket;
            this.subject = identity.path("subjectRef").asText();
            this.header = pack.get("header");
            this.manifest = pack.path("envelope").path("manifest");
            this.code = manifest.path("shareCode").asText();
            this.version = manifest.path("versionNo").asInt();
            this.digest = pack.path("manifestHash").asText();
        }
    }

    public CloudReads(CloudPackages packages, JdbcTemplate db, @Value("${medilink.cloud.trust-url}") String url,
                      @Value("${medilink.cloud.service-token}") String secret, @Value("${medilink.cloud.crypto-jar}") String jar) {
        this.packages = packages;
        this.db = db;
        this.trust = new PrivacyPeer(url, secret);
        this.crypto = new SchemeOneProcess(jar, "cloud");
    }

    @javax.annotation.PreDestroy
    public void close() { crypto.close(); }

    private JsonNode check(String ticket, String code, String digest, int version, boolean receipt) {
        return trust.post("/privacy/grants?service=CHECK", JSON.createObjectNode().put("phase", "READER")
                .put("ticket", ticket).put("shareCode", code).put("manifestHash", digest)
                .put("versionNo", version).put("receipt", receipt));
    }

    public JsonNode resolve(String ticket, JsonNode in) {
        String code = in.path("shareCode").asText(), digest = in.path("manifestHash").asText();
        int version = in.path("versionNo").asInt();
        require(isCode(code), "病历编号无效");
        JsonNode identity = check(ticket, code, digest, version, false);
        ObjectNode pack = packages.ready(code);
        Read read = new Read(ticket, identity, pack);
        require(read.code.equals(code) && read.version == version && read.digest.equals(digest)
                && read.header.path("paramsId").equals(identity.path("paramsId")), "共享包与院端登记不一致");
        String ref = UUID.randomUUID().toString();
        sessions.put(ref, read);
        return pack.put("readRef", ref);
    }

    private Read session(String ticket, JsonNode in) {
        Read read = sessions.getIfPresent(in.path("readRef").asText());
        require(read != null && read.ticket.equals(ticket), "本次调阅已失效，请重新输入编号");
        return read;
    }

    public JsonNode precheck(String ticket, JsonNode in) {
        Read read = session(ticket, in);
        synchronized (read) {
            check(ticket, read.code, read.digest, read.version, false);
            String attempt = in.path("attemptRef").asText();
            int row = in.path("titleRow").asInt(-1);
            require(attempt.matches("[A-Za-z0-9_-]{16,64}") && row >= 2 && row < read.header.path("rows").size(),
                    "本次任职候选无效");
            JsonNode token = in.path("token");
            validateToken(token, read.header.path("paramsId").asText(), false);
            String fingerprint = hash(token);
            if (attempt.equals(read.attempt)) {
                require(row == read.row && fingerprint.equals(read.preHash), "重复请求的候选已改变");
            } else {
                require(read.partial == null, "请重新定位病历");
                read.preValue = crypto.call("precheck", read.header, token, row).asText();
                read.row = row;
                read.attempt = attempt;
                read.preHash = fingerprint;
            }
            return JSON.createObjectNode().put("value", read.preValue);
        }
    }

    public ResponseEntity<FileSystemResource> transform(String ticket, JsonNode in) {
        Read read = session(ticket, in);
        synchronized (read) {
            require(read.attempt != null && read.attempt.equals(in.path("attemptRef").asText())
                    && read.row == in.path("titleRow").asInt(-1), "请先完成同组任职预检");
            JsonNode token = in.path("token");
            validateToken(token, read.header.path("paramsId").asText(), true);
            String fingerprint = hash(token);
            String partial = read.partial;
            if (partial == null) {
                partial = crypto.call("transform", read.header, token, read.row).asText();
            } else require(fingerprint.equals(read.transformHash), "本次解密令牌已改变，请重新调阅");
            FileSystemResource file = new FileSystemResource(packages.body(read.code, read.manifest.path("cipherHash").asText()).toFile());
            require(file.exists(), "云端密文暂不可用");
            // 每次交付（包括重试）都在计算后向院端读取已提交的授权、报告和私钥状态。
            check(ticket, read.code, read.digest, read.version, false);
            read.partial = partial;
            read.transformHash = fingerprint;
            return ResponseEntity.ok().cacheControl(CacheControl.noStore()).contentType(MediaType.APPLICATION_OCTET_STREAM)
                    .contentLength(read.manifest.path("cipherBytes").asLong()).header("X-MediLink-Partial", partial).body(file);
        }
    }

    public JsonNode opens(String ticket, JsonNode in) {
        if ("LIST".equals(in.path("op").asText())) {
            String subject = check(ticket, "", "", 0, false).path("subjectRef").asText();
            return history(subject, in);
        }
        require("ACK".equals(in.path("op").asText()), "未知的调阅历史操作");
        Read read = session(ticket, in);
        synchronized (read) {
            require(read.partial != null, "请在成功打开病历后确认");
            check(ticket, read.code, read.digest, read.version, true);
            if (read.acknowledged == null) read.acknowledged = Timestamp.from(Instant.now());
            db.update("INSERT INTO `ml_cloud_open_history` (scheme_type,subject_ref,share_code,version_no,first_opened_at,last_opened_at) "
                            + "VALUES (?,?,?,?,?,?) ON DUPLICATE KEY UPDATE first_opened_at=LEAST(first_opened_at,VALUES(first_opened_at)),"
                            + "last_opened_at=GREATEST(last_opened_at,VALUES(last_opened_at))",
                    SCHEME, read.subject, read.code, read.version, read.acknowledged, read.acknowledged);
            return JSON.createObjectNode().put("opened", true);
        }
    }

    private JsonNode history(String subject, JsonNode in) {
        int limit = in.path("pageSize").asInt(30);
        require(limit > 0 && limit <= 100, "分页大小无效");
        String sql = "SELECT id,share_code,version_no,first_opened_at,last_opened_at FROM `ml_cloud_open_history` "
                + "WHERE subject_ref=? AND scheme_type=? ";
        java.util.List<Object> args = new java.util.ArrayList<>(java.util.Arrays.asList(subject, SCHEME));
        if (!in.path("query").asText("").isEmpty()) {
            sql += "AND LOCATE(UPPER(?),share_code)>0 ";
            args.add(in.path("query").asText());
        }
        if (in.hasNonNull("beforeTime")) {
            Timestamp time = Timestamp.from(Instant.parse(in.path("beforeTime").asText()));
            sql += "AND (last_opened_at < ? OR (last_opened_at=? AND id<?)) ";
            args.add(time); args.add(time); args.add(in.path("beforeId").asLong());
        }
        args.add(limit);
        ArrayNode list = JSON.createArrayNode();
        db.query(sql + "ORDER BY last_opened_at DESC,id DESC LIMIT ?", args.toArray(), rs -> {
            list.addObject().put("id", rs.getString("id")).put("shareCode", rs.getString("share_code"))
                    .put("versionNo", rs.getInt("version_no"))
                    .put("firstOpenedAt", rs.getTimestamp("first_opened_at").toInstant().toString())
                    .put("lastOpenedAt", rs.getTimestamp("last_opened_at").toInstant().toString());
        });
        return list;
    }
}
