package com.medilink.server.modules.privacy.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.*;
import com.medilink.core.exception.MediLinkBusinessException;
import com.medilink.core.utils.IdUtil;
import com.medilink.server.common.config.SystemInitializer;
import com.medilink.web.privacy.PrivacyPeer;
import com.medilink.web.privacy.SchemeOneProcess;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.nio.charset.StandardCharsets;
import java.nio.file.Paths;
import java.util.*;
import java.util.concurrent.TimeUnit;
import javax.annotation.PreDestroy;
import static com.medilink.server.modules.privacy.service.ArchiveCatalog.*;
import static com.medilink.web.privacy.SignedPackage.*;

@Service
public class ArchiveService {
    private final String dir = Paths.get(SystemInitializer.DEFAULT_DATA_STORE_PATH, "scheme-two").toAbsolutePath().toString();
    private final JdbcTemplate db;
    private final ArchiveCatalog catalog;
    private final SchemeOneProcess crypto;
    private final PrivacyPeer cloud;
    private final TransactionTemplate tx;

    public ArchiveService(ArchiveCatalog catalog, JdbcTemplate db, SchemeOneConfig config, PlatformTransactionManager manager,
                          @Value("${medilink.s1.cloud-url:http://127.0.0.1:8083}") String url,
                          @Value("${medilink.s1.service-token:}") String token) {
        this.catalog = catalog;
        this.db = db;
        this.crypto = new SchemeOneProcess(config.getJar(), "ta");
        this.cloud = new PrivacyPeer(url, token);
        this.tx = new TransactionTemplate(manager);
    }

    @PreDestroy
    public void close() { crypto.close(); }

    private static String text(JsonNode data, String field) {
        String value = data.path(field).asText("").trim();
        require(!value.isEmpty() && value.length() <= 255, "请填写完整的账号、病历和授权信息");
        return value;
    }

    private static String ref() { return UUID.randomUUID().toString(); }
    private static ObjectNode object() { return JSON.createObjectNode(); }
    private static long now() { return System.currentTimeMillis(); }

    private static long expires(ObjectNode in) {
        int days = in.path("days").asInt();
        require(days >= 1 && days <= 365, "授权期限为 1 至 365 天");
        return now() + TimeUnit.DAYS.toMillis(days);
    }

    public JsonNode handle(long actor, String login, ObjectNode in) {
        String op = text(in, "op");
        boolean patient = PATIENT.equals(catalog.role(actor));
        try {
            switch (op) {
                case "LIST": return catalog.overview(actor, patient);
                case "PREPARE":
                    require(!patient, "医生才能归档");
                    return tx.execute(s -> prepare(actor, in));
                case "STORE":
                    require(!patient, "医生才能归档");
                    return tx.execute(s -> store(actor, in));
                case "REQUEST":
                    require(!patient, "医生才能提交申请");
                    return request(actor, in);
                case "FORM":
                    require(patient, "请由患者确认授权");
                    return tx.execute(s -> form(actor, in));
                case "AUTHORIZE":
                    require(patient, "请由患者签署授权");
                    return tx.execute(s -> authorize(actor, in));
                case "REJECT":
                case "REVOKE":
                    require(patient, "请由患者处理授权");
                    boolean reject = op.equals("REJECT");
                    require(db.update("UPDATE ml_archive_consent SET status=? WHERE ref=? AND patient_id=? AND status=? AND expires>?",
                            reject ? "REJECTED" : "REVOKED", text(in, "ref"), actor, reject ? "PENDING" : "ACTIVE", now()) == 1,
                            "申请或授权已失效");
                    return object().put("ok", true);
                case "MATCH":
                case "TRANSFORM":
                case "RELEASE": return read(actor, login, op, in);
                default: throw new MediLinkBusinessException("未知病历操作");
            }
        } catch (DuplicateKeyException duplicate) {
            throw new MediLinkBusinessException("该版本或授权已登记，请刷新列表");
        }
    }

    private JsonNode prepare(long doctor, ObjectNode in) {
        List<String> orgs = catalog.hospitals(doctor);
        String org = orgs.stream().filter(id -> IdUtil.encrypt(Long.valueOf(id)).equals(in.path("hospital").asText()))
                .findFirst().orElseThrow(() -> new MediLinkBusinessException("请选择本人有效任职医院"));
        long patient = catalog.lookup(text(in, "patient"), PATIENT);
        String no = text(in, "reportNo");
        int version = in.path("version").asInt();
        require(version > 0 && no.length() <= 64, "请核对报告号和版本");
        ArrayNode labels = catalog.labels(in.path("labels"));
        // 同一来源版本只允许原医生在归档中断时继续，已发布的密文不可替换。
        db.update("INSERT INTO ml_archive_record(rid,doctor_id,patient_id,hospital_id,report_no,version_no,labels) "
                + "VALUES(?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE rid=rid", ref(), doctor, patient, org, no, version, labels.toString());
        List<String> rids = db.queryForList("SELECT rid FROM ml_archive_record WHERE hospital_id=? AND report_no=? AND version_no=? "
                + "AND doctor_id=? AND patient_id=? AND pin IS NULL AND labels=CAST(? AS JSON) FOR UPDATE",
                String.class, org, no, version, doctor, patient, labels.toString());
        require(rids.size() == 1, "该版本已归档或与原登记不符，更正报告请使用新版本");
        ObjectNode input = object().put("dir", dir).put("rid", rids.get(0));
        input.set("attributes", labels);
        return crypto.call("s2.prepare", input);
    }

    private JsonNode store(long doctor, ObjectNode in) {
        String rid = text(in, "rid");
        ObjectNode record = catalog.record(rid, doctor, false);
        require(!record.has("pin") && catalog.hospitals(doctor).contains(text(record, "org")), "该版本已归档或任职失效");
        JsonNode draft = in.path("pack");
        require(draft.isObject() && draft.path("body").isTextual() && draft.path("body").textValue().length() <= 12000000,
                "归档文件过大或缺少密文");
        ObjectNode headers = object();
        headers.set("brief", draft.get("brief"));
        headers.set("full", draft.get("full"));
        record.put("dir", dir).set("pack", headers);
        ObjectNode signed = (ObjectNode) crypto.call("s2.sign", record);
        ((ObjectNode) signed.get("pack")).set("body", draft.get("body"));
        cloud.post("/privacy/archive", signed.put("op", "STORE").put("rid", rid));
        require(db.update("UPDATE ml_archive_record SET pin=? WHERE rid=? AND pin IS NULL",
                signed.get("pin").toString(), rid) == 1, "该病历版本已归档");
        return object().put("rid", rid);
    }

    private JsonNode request(long doctor, ObjectNode in) {
        catalog.hospitals(doctor);
        long patient = catalog.lookup(text(in, "patient"), PATIENT);
        String ref = ref();
        db.update("INSERT INTO ml_archive_consent(ref,patient_id,recipient_id,policy,status,expires) VALUES(?,?,?,?,'PENDING',?)",
                ref, patient, doctor, catalog.policy(in.path("labels")).toString(), expires(in));
        return object().put("ref", ref);
    }

    private JsonNode headers(String rid) {
        return cloud.post("/privacy/archive", object().put("op", "HEADERS").put("rid", rid));
    }

    private ObjectNode pending(long actor, String ref) {
        List<ObjectNode> rows = db.query("SELECT recipient_id,policy,expires FROM ml_archive_consent WHERE ref=? "
                        + "AND patient_id=? AND status='PENDING' AND expires>? FOR UPDATE", (rs, i) -> {
                    ObjectNode row = object().put("uid", IdUtil.encrypt(rs.getLong("recipient_id"))).put("expires", rs.getLong("expires"));
                    row.set("policy", parse(rs.getBytes("policy")));
                    return row;
                }, ref, actor, now());
        require(rows.size() == 1, "调阅申请已失效");
        return rows.get(0);
    }

    private ObjectNode form(long actor, ObjectNode in) {
        String rid = text(in, "rid");
        ObjectNode record = catalog.record(rid, actor, true);
        require(record.has("pin"), "该版本尚未归档");
        JsonNode headers = headers(rid);
        ObjectNode grant;
        if (in.hasNonNull("ref")) {
            String ref = text(in, "ref");
            grant = pending(actor, ref).put("ref", ref);
        } else {
            long recipient = in.path("self").asBoolean() ? actor : catalog.lookup(text(in, "recipient"), DOCTOR);
            grant = object().put("uid", IdUtil.encrypt(recipient)).put("expires", expires(in));
            grant.set("policy", catalog.policy(in.path("labels")));
        }
        grant.put("patient", IdUtil.encrypt(actor)).put("rid", rid).put("hash", text(headers.path("brief"), "hash"));
        ObjectNode result = object(), pack = result.putObject("pack");
        pack.set("brief", headers.get("brief"));
        pack.set("signature", headers.get("signature"));
        result.set("grant", grant);
        result.set("pin", record.get("pin"));
        return result;
    }

    private JsonNode authorize(long actor, ObjectNode in) {
        JsonNode consent = in.path("consent"), grant = consent.path("grant");
        String rid = text(grant, "rid"), cid = text(consent, "cid"), vk = text(consent, "vk");
        require(IdUtil.encrypt(actor).equals(text(grant, "patient")), "只能授权自己的病历");
        ObjectNode record = catalog.record(rid, actor, true);
        require(record.has("pin"), "该版本尚未归档");
        long recipient = IdUtil.decrypt(text(grant, "uid"));
        if (recipient != actor) catalog.hospitals(recipient);
        long expiry = grant.path("expires").asLong();
        require(expiry > now() && expiry <= now() + TimeUnit.DAYS.toMillis(365), "请重新确认授权期限");
        boolean requested = grant.hasNonNull("ref");
        String ref = requested ? text(grant, "ref") : ref();
        JsonNode policy = grant.path("policy");
        if (requested) {
            ObjectNode expected = pending(actor, ref);
            require(text(expected, "uid").equals(text(grant, "uid")) && expected.path("expires").asLong() == expiry
                    && expected.get("policy").equals(policy), "授权与原申请不一致");
        } else {
            ArrayNode flat = JSON.createArrayNode();
            for (JsonNode group : policy) group.forEach(flat::add);
            require(catalog.policy(flat).equals(policy), "请使用当前医学字典中的条件");
        }
        // 首次签署时在已认证的患者账号下登记验签公钥。换设备不能直接覆盖已登记的身份。
        require(vk.length() == 44 && cid.length() == 44, "签名或授权标识无效");
        db.update("INSERT INTO ml_archive_identity(patient_id,verify_key) VALUES(?,?) ON DUPLICATE KEY UPDATE patient_id=patient_id",
                actor, vk);
        List<String> keys = db.queryForList("SELECT verify_key FROM ml_archive_identity WHERE patient_id=? FOR UPDATE",
                String.class, actor);
        require(keys.size() == 1 && keys.get(0).equals(vk), "请在原签名设备上授权，或恢复原签名密钥");
        ObjectNode issue = object().put("dir", dir).put("patientVk", keys.get(0));
        issue.set("consent", consent);
        issue.set("pin", record.get("pin"));
        issue.set("pack", headers(rid));
        require(db.queryForObject("SELECT COUNT(*) FROM ml_archive_consent WHERE cid=?", Integer.class, cid) == 0,
                "这份授权已经签发");
        JsonNode registration = crypto.call("s2.issue", issue);
        require(expiry > now(), "该授权已过期");
        if (requested) {
            require(db.update("UPDATE ml_archive_consent SET status='ACTIVE',rid=?,cid=?,consent=?,registration=? "
                            + "WHERE ref=? AND patient_id=? AND status='PENDING'", rid, cid, consent.toString(),
                    registration.toString(), ref, actor) == 1, "申请已处理");
        } else {
            db.update("INSERT INTO ml_archive_consent(ref,patient_id,recipient_id,policy,status,expires,rid,cid,consent,registration) "
                            + "VALUES(?,?,?,?,'ACTIVE',?,?,?,?,?)", ref, actor, recipient, policy.toString(), expiry, rid, cid,
                    consent.toString(), registration.toString());
        }
        return object().put("ref", ref).put("cid", cid).put("rid", rid);
    }

    private ObjectNode access(long actor, String rid, String cid) {
        List<ObjectNode> rows = db.query("SELECT c.registration,r.pin,c.patient_id FROM ml_archive_consent c "
                + "JOIN ml_archive_record r ON c.rid=r.rid AND c.patient_id=r.patient_id "
                + "JOIN ml_user p ON p.user_id=c.patient_id AND p.role='patient' "
                + "WHERE c.cid=? AND c.rid=? AND c.recipient_id=? AND c.status='ACTIVE' AND c.expires>?", (rs, i) -> {
            ObjectNode result = object().put("self", rs.getLong("patient_id") == actor);
            result.set("registration", parse(rs.getBytes("registration")));
            result.set("pin", parse(rs.getBytes("pin")));
            return result;
        }, cid, rid, actor, now());
        require(rows.size() == 1, "当前账号没有这版病历的有效授权");
        if (!rows.get(0).path("self").asBoolean()) catalog.hospitals(actor);
        return rows.get(0);
    }

    // 每轮先核验院端状态，云端调用结束再复查，防止计算期间授权到期或被患者撤销。
    private JsonNode read(long actor, String login, String op, ObjectNode in) {
        String rid = text(in, "rid"), cid = text(in, "cid");
        ObjectNode authorized = access(actor, rid, cid);
        String session = hash((login + "/" + cid).getBytes(StandardCharsets.UTF_8));
        ObjectNode call = object().put("op", op).put("uid", IdUtil.encrypt(actor))
                .put("cid", cid).put("rid", rid).put("session", session);
        switch (op) {
            case "MATCH":
                call.set("registration", authorized.get("registration"));
                call.set("pin", authorized.get("pin"));
                break;
            case "TRANSFORM":
                call.put("nonce", text(in, "nonce"));
                call.set("proof", in.path("proof"));
                break;
            case "RELEASE":
                call.put("challenge", text(in, "challenge")).put("signature", text(in, "signature"));
                break;
            default: throw new MediLinkBusinessException("无效调阅请求");
        }
        JsonNode reply = cloud.post("/privacy/archive", call);
        if ("MATCH".equals(op)) {
            ObjectNode result = object().put("session", session);
            result.set("key", crypto.call("s2.key", object().put("dir", dir).put("cid", cid)));
            result.set("pin", authorized.get("pin"));
            result.set("q", reply);
            reply = result;
        }
        access(actor, rid, cid);
        if ("RELEASE".equals(op))
            db.update("UPDATE ml_archive_consent SET last_opened=UTC_TIMESTAMP() WHERE cid=? AND status='ACTIVE'", cid);
        return reply;
    }
}
