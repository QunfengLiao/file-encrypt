package com.medilink.cloud;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.google.common.cache.Cache;
import com.google.common.cache.CacheBuilder;
import com.medilink.core.exception.MediLinkBusinessException;
import com.medilink.core.response.R;
import com.medilink.web.privacy.PrivacyPeer;
import com.medilink.web.privacy.SchemeOneProcess;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import java.util.*;
import java.util.concurrent.TimeUnit;
import javax.annotation.PreDestroy;
import static com.medilink.web.privacy.SignedPackage.*;

/** 仅接受院端转发的已认证请求。云端看不到登录口令、属性字典、患者账号和最终解密私钥。 */
@RestController
public class ArchiveCloudController {
    private final JdbcTemplate db;
    private final PrivacyPeer trust;
    private final SchemeOneProcess crypto;
    private final Cache<String, ObjectNode> sessions = CacheBuilder.newBuilder()
            .maximumSize(1024).expireAfterWrite(60, TimeUnit.SECONDS).build();

    public ArchiveCloudController(JdbcTemplate db, @Value("${medilink.cloud.trust-url}") String url,
            @Value("${medilink.cloud.service-token}") String secret, @Value("${medilink.cloud.crypto-jar}") String jar) {
        this.db = db;
        trust = new PrivacyPeer(url, secret);
        crypto = new SchemeOneProcess(jar, "cloud");
    }

    @PreDestroy
    public void close() { crypto.close(); }

    @PostMapping("/privacy/archive")
    public R<JsonNode> archive(@RequestHeader(value = PrivacyPeer.HEADER, required = false) String token,
                               @RequestBody ObjectNode input) {
        trust.authenticate(token);
        if ("SCREEN".equals(input.path("op").asText())) return R.data(screen(input));
        String rid = input.path("rid").asText();
        require(rid.matches("[a-f0-9-]{36}"), "病历版本无效");
        switch (input.path("op").asText()) {
            case "STORE": return R.data(store(rid, input));
            case "HEADERS": return R.data(headers(rid));
            case "MATCH": return R.data(match(rid, input));
            case "TRANSFORM": return R.data(transform(input));
            case "RELEASE": return R.data(release(rid, input));
            default: throw new MediLinkBusinessException("未知归档操作");
        }
    }

    @ExceptionHandler(MediLinkBusinessException.class)
    public R<Void> rejected(MediLinkBusinessException e) { return R.fail(e.getMessage()); }

    private JsonNode store(String rid, ObjectNode in) {
        require(rid.equals(in.path("pin").path("rid").asText()), "病历版本不符");
        crypto.call("s2.store", in);
        ObjectNode pack = (ObjectNode) in.get("pack");
        byte[] body = Base64.getDecoder().decode(pack.remove("body").asText());
        try {
            db.update("INSERT INTO ml_cloud_archive(rid,headers,cipher) VALUES(?,?,?)", rid, pack.toString(), body);
        } catch (DuplicateKeyException existing) {
            require(headers(rid).equals(pack), "不能覆盖已归档的病历版本");
        }
        return JSON.createObjectNode().put("rid", rid);
    }

    private ObjectNode headers(String rid) {
        List<ObjectNode> rows = db.query("SELECT headers FROM ml_cloud_archive WHERE rid=?",
                (rs, i) -> (ObjectNode) parse(rs.getBytes(1)), rid);
        require(rows.size() == 1, "归档记录不可用");
        return rows.get(0);
    }

    private JsonNode screen(ObjectNode input) {
        require(input.path("candidates").isArray() && input.path("registration").path("reg").has("cutoff"), "范围授权无效");
        com.fasterxml.jackson.databind.node.ArrayNode hits = JSON.createArrayNode();
        for (JsonNode item : input.path("candidates")) {
            String rid = item.path("rid").asText();
            require(rid.matches("[a-f0-9-]{36}"), "病历版本无效");
            ObjectNode request = JSON.createObjectNode().put("rid", rid);
            for (String key : Arrays.asList("registration", "uid", "cid", "session")) request.set(key, input.get(key));
            request.set("pin", item.get("pin"));
            request.set("archived", item.get("archived"));
            ObjectNode q = match(rid, request);
            if (q != null) hits.add(q);
        }
        return hits;
    }

    private ObjectNode match(String rid, ObjectNode input) {
        ObjectNode pack = headers(rid);
        input.set("pack", pack);
        ObjectNode state = (ObjectNode) crypto.call("s2.match", input);
        if (state.has("matched") && !state.get("matched").asBoolean()) return null;
        state.set("pin", input.get("pin"));
        state.set("reg", input.path("registration").get("reg"));
        state.set("pack", pack);
        sessions.put(state.path("q").path("nonce").asText(), state);
        return (ObjectNode) state.get("q");
    }

    // 院端只传递会话标识、挑战引用和应答。匹配结果与部分解密值始终取云端副本。
    private ObjectNode take(ObjectNode input, String field) {
        String token = input.path(field).asText();
        ObjectNode state = sessions.getIfPresent(token);
        require(state != null, "验证已超时或已使用");
        JsonNode q = state.path("q");
        for (String k : Arrays.asList("uid", "session", "rid", "cid"))
            require(q.path(k).equals(input.path(k)), "调阅身份或版本不符");
        require(state.has("partial") == "challenge".equals(field) && sessions.asMap().remove(token, state),
                "验证已使用");
        return state;
    }

    private ObjectNode transform(ObjectNode input) {
        ObjectNode state = take(input, "nonce");
        ObjectNode pack = (ObjectNode) state.remove("pack");
        state.set("proof", input.get("proof"));
        state.set("full", pack.remove("full"));
        JsonNode partial = crypto.call("s2.transform", state);
        ObjectNode pending = JSON.createObjectNode();
        pending.set("brief", pack.get("brief"));
        pending.set("q", state.get("q"));
        pending.set("partial", partial);
        sessions.put(partial.path("challenge").asText(), pending);
        ObjectNode result = JSON.createObjectNode();
        result.set("pack", pack);
        result.set("partial", partial);
        return result;
    }

    private JsonNode release(String rid, ObjectNode input) {
        ObjectNode state = take(input, "challenge");
        state.set("signature", input.get("signature"));
        crypto.call("s2.release", state);
        byte[] body = db.queryForObject("SELECT cipher FROM ml_cloud_archive WHERE rid=?", byte[].class, rid);
        require(state.path("partial").path("expires").asLong() > System.currentTimeMillis(), "授权或验证已过期");
        return JSON.createObjectNode().put("body", Base64.getEncoder().encodeToString(body));
    }
}
