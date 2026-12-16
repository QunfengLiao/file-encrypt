package com.medilink.server.modules.privacy.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.*;
import com.medilink.core.exception.MediLinkBusinessException;
import com.medilink.core.utils.IdUtil;
import com.medilink.server.modules.privacy.entity.*;
import com.medilink.server.modules.privacy.mapper.*;
import com.medilink.server.modules.privacy.po.GrantPO;
import com.medilink.server.modules.user.service.IAttributeService;
import com.medilink.web.privacy.PrivacyPeer;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.*;
import org.springframework.transaction.support.TransactionTemplate;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.*;
import java.util.*;
import static com.medilink.web.privacy.SignedPackage.*;

@Service
public class GrantService {
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final String ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private final MlPrivacyGrantMapper grants;
    private final MlKeyVersionMapper keys;
    private final IAttributeService dictionary;
    private final SchemeOneIssuer issuer;
    private final HospitalSigner signer;
    private final PrivacyPeer cloud;
    private final ReaderAccess readers;
    private final TransactionTemplate tx;
    private final int pendingMinutes;

    public GrantService(
            MlPrivacyGrantMapper grants,
            MlKeyVersionMapper keys,
            IAttributeService dictionary,
            SchemeOneIssuer issuer,
            HospitalSigner signer,
            ReaderAccess readers,
            PlatformTransactionManager manager,
            @Value("${medilink.s1.cloud-url:http://127.0.0.1:8083}") String cloudUrl,
            @Value("${medilink.s1.service-token:}") String token,
            @Value("${medilink.s1.pending-minutes:30}") int pendingMinutes) {
        this.grants = grants;
        this.keys = keys;
        this.dictionary = dictionary;
        this.issuer = issuer;
        this.signer = signer;
        this.readers = readers;
        this.cloud = new PrivacyPeer(cloudUrl, token);
        this.pendingMinutes = pendingMinutes;
        this.tx = new TransactionTemplate(manager);
        tx.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
    }

    public JsonNode handle(GrantPO input, long owner) {
        switch (input.getOp()) {
            case PREPARE:
                return prepare(input, owner);
            case SIGN:
                return tx.execute(s -> signPackage(input, owner));
            case CONFIRM:
                return confirm(input, owner);
            case REVOKE:
                return revoke(input.getShareCode(), owner);
            case MINE:
                if (input.getShareCode() != null)
                    return view(owned(input.getShareCode(), owner), true);
                int limit = input.getPageSize() == null ? 20 : input.getPageSize();
                require(limit >= 1 && limit <= 100, "分页条数应为 1 到 100");
                ArrayNode list = JSON.createArrayNode();
                Long cursor =
                        input.getBeforeId() == null ? null : IdUtil.decrypt(input.getBeforeId());
                grants.mine(owner, cursor, limit, input.getQuery()).forEach(g -> list.add(view(g, false)));
                ArrayNode codes = JSON.createArrayNode();
                list.forEach(item -> { if ("PUBLISHED".equals(item.path("status").asText())) codes.add(item.get("shareCode")); });
                if (codes.size() > 0) {
                    ObjectNode query = JSON.createObjectNode().put("op", "OPENED");
                    query.set("codes", codes);
                    try {
                        Set<String> opened = new HashSet<>();
                        cloud.post("/privacy/packages", query).forEach(code -> opened.add(code.asText()));
                        list.forEach(item -> ((ObjectNode) item).put("opened", opened.contains(item.path("shareCode").asText())));
                    } catch (MediLinkBusinessException ignored) { /* 云端离线时仍能管理本人的授权。 */ }
                }
                return list;
            default:
                throw new MediLinkBusinessException("未知的共享操作");
        }
    }

    public Long openedCount(long doctor) {
        MlKeyVersion key = keys.latest(doctor);
        if (key == null) return 0L;
        ObjectNode query = JSON.createObjectNode().put("op", "OPEN_COUNT").put("subjectRef", key.getSubjectRef());
        try {
            return cloud.post("/privacy/packages", query).get("opened").longValue();
        } catch (MediLinkBusinessException e) {
            // 云端暂不可用时，保留个人资料和共享统计，调阅量显示为未知。
            return null;
        }
    }

    private ObjectNode prepare(GrantPO in, long owner) {
        require(
                in.getRecordId() != null
                        && in.getRequestRef() != null
                        && in.getRequestRef().matches("[A-Za-z0-9_-]{16,64}"),
                "请提交报告与固定的发布请求号");
        int days = in.getDays() == null ? 0 : in.getDays();
        require(days == 0 || days == 7 || days == 30, "请选择永久、7 天或 30 天");
        require(in.getPreviousCode() == null || isCode(in.getPreviousCode()), "重发确认编号无效");
        long record = IdUtil.decrypt(in.getRecordId());
        GrantPolicy policy = new GrantPolicy(in, dictionary);
        String requestHash =
                hash(
                        JSON.createArrayNode()
                                .add(record)
                                .add(policy.fingerprint)
                                .add(days)
                                .add(in.getPreviousCode()));
        ObjectNode result;
        for (int attempt = 1; ; attempt++) {
            try {
                result = tx.execute(s -> reserve(in, owner, record, policy, days, requestHash));
                break;
            } catch (DuplicateKeyException e) {
                if (attempt == 3) throw e;
            }
        }
        if ("UPLOAD".equals(result.path("outcome").asText())) {
            String expected = keys.paramsId();
            result.set(
                    "publicKey",
                    issuer.policyKey(
                            expected, expected == null && !grants.anyPublished(), policy.values));
            result.set("values", JSON.valueToTree(policy.values));
        }
        return result;
    }

    private void requireAppointment(long owner, String hospital) {
        require(keys.validHospitals(owner).contains(hospital), "当前在来源医院无有效任职，无法发布共享");
    }

    private ObjectNode reserve(
            GrantPO in,
            long owner,
            long recordId,
            GrantPolicy policy,
            int days,
            String requestHash) {
        require("user".equals(keys.lockUser(owner)), "需要医生身份");
        MlClinicalRecord record = grants.lockRecord(recordId);
        require(
                record != null && record.getOwnerUserId() == owner && record.getAvailable() == 1,
                "无权发布或报告已作废");
        requireAppointment(owner, record.getSourceOrgRef());
        MlPrivacyGrant replay = grants.byRequest(owner, in.getRequestRef());
        if (replay != null) {
            require(requestHash.equals(replay.getRequestHash()), "该发布请求号已用于其他内容");
            expire(replay);
            String state = state(replay);
            String outcome =
                    "PENDING".equals(state)
                            ? "UPLOAD"
                            : "PUBLISHED".equals(state) ? "REUSED" : "TERMINAL";
            return uploadView(replay, record, outcome);
        }
        MlPrivacyGrant old = grants.latest(owner, recordId, policy.fingerprint);
        if (old != null) {
            require(
                    policy.tree.equals(
                            parse(old.getPolicyMetaJson().getBytes(StandardCharsets.UTF_8))),
                    "字典与原策略快照不一致");
            expire(old);
            if ("ACTIVE".equals(old.getStatus())) {
                if (old.getPublishedAt() == null)
                    return JSON.createObjectNode().put("outcome", "IN_PROGRESS");
                return view(old, false).put("outcome", "REUSED");
            }
            if (!old.getShareCode().equals(in.getPreviousCode()))
                return view(old, false).put("outcome", "NEEDS_REISSUE");
        } else require(in.getPreviousCode() == null, "重发确认与所选共享不符");
        MlPrivacyGrant grant = new MlPrivacyGrant();
        grant.setOwnerUserId(owner);
        grant.setRecordId(recordId);
        grant.setShareCode(newCode());
        grant.setRequestRef(in.getRequestRef());
        grant.setRequestHash(requestHash);
        grant.setPolicyFp(policy.fingerprint);
        grant.setPolicyMetaJson(policy.tree.toString());
        if (days > 0) grant.setExpiresAt(now().plusDays(days));
        grants.reserve(grant);
        return uploadView(grants.byCode(grant.getShareCode()), record, "UPLOAD");
    }

    private ObjectNode uploadView(MlPrivacyGrant grant, MlClinicalRecord record, String outcome) {
        ObjectNode result = view(grant, false).put("outcome", outcome);
        if ("UPLOAD".equals(outcome)) {
            result.put("contentHash", record.getContentHash());
            result.putObject("report")
                    .put("format", "medilink-report-v1")
                    .put("patientNo", record.getPatientNo())
                    .put("sourceRecordNo", record.getSourceRecordNo())
                    .put("versionNo", record.getVersionNo());
        }
        return result;
    }

    private ObjectNode signPackage(GrantPO in, long owner) {
        require("user".equals(keys.lockUser(owner)), "需要医生身份");
        MlPrivacyGrant g = owned(in.getShareCode(), owner);
        requireAppointment(owner, g.getSourceOrgRef());
        require(g.getRequestRef().equals(in.getRequestRef()) && usable(g), "本次上传已失效或属于另一发布请求");
        require(g.getContentHash().equals(in.getContentHash()), "所选原件与登记报告的摘要不一致");
        int titles =
                parse(g.getPolicyMetaJson().getBytes(StandardCharsets.UTF_8))
                        .path("children")
                        .path(2)
                        .path("children")
                        .size();
        require(in.getCipherBytes() != null && in.getHeader() != null, "请提交本机加密结果");
        ObjectNode m =
                manifest(
                        g.getShareCode(),
                        g.getVersionNo(),
                        in.getHeader(),
                        in.getVerification(),
                        in.getCipherBytes(),
                        in.getCipherHash(),
                        titles);
        require(issuer.currentId().equals(m.path("paramsId").asText()), "密文参数与当前方案不符");
        String digest = hash(m);
        require(g.getManifestHash() == null || digest.equals(g.getManifestHash()), "已发布的密文不可替换");
        KeyPair pair =
                signer.forHospital(
                        g.getSourceOrgRef(), !grants.publishedInOrg(g.getSourceOrgRef()));
        ObjectNode envelope =
                JSON.createObjectNode()
                        .put("signerId", hash(pair.getPublic().getEncoded()))
                        .put("signature", sign(pair.getPrivate(), bytes(m)));
        envelope.set("manifest", m);
        ObjectNode result =
                JSON.createObjectNode()
                        .put("manifestHash", digest)
                        .put(
                                "uploadTicket",
                                sign(
                                        pair.getPrivate(),
                                        uploadPermit(g.getShareCode(), g.getRequestRef(), digest)));
        result.set("envelope", envelope);
        return result;
    }

    private ObjectNode confirm(GrantPO in, long owner) {
        MlPrivacyGrant g = owned(in.getShareCode(), owner);
        requireAppointment(owner, g.getSourceOrgRef());
        require(g.getRequestRef().equals(in.getRequestRef()) && usable(g), "发布请求已失效");
        if (g.getPublishedAt() != null) {
            require(g.getManifestHash().equals(in.getManifestHash()), "已发布的密文清单不符");
            return view(g, false).put("outcome", "PUBLISHED");
        }
        JsonNode receipt =
                cloud.post(
                        "/privacy/packages",
                        JSON.createObjectNode()
                                .put("op", "STATUS")
                                .put("shareCode", g.getShareCode()));
        JsonNode m =
                verify(
                        receipt.path("envelope"),
                        receipt.path("header"),
                        signer.forHospital(g.getSourceOrgRef(), false).getPublic());
        String digest = hash(m);
        require(
                g.getShareCode().equals(m.path("shareCode").asText())
                        && g.getVersionNo() == m.path("versionNo").asInt()
                        && digest.equals(in.getManifestHash())
                        && digest.equals(receipt.path("manifestHash").asText()),
                "云端包与本次发布不符");
        return tx.execute(
                s -> {
                    require("user".equals(keys.lockUser(owner)), "需要医生身份");
                    grants.lockRecord(g.getRecordId());
                    MlPrivacyGrant current = owned(g.getShareCode(), owner);
                    requireAppointment(owner, current.getSourceOrgRef());
                    require(
                            usable(current)
                                    && (current.getManifestHash() == null
                                            || digest.equals(current.getManifestHash())),
                            "共享已失效或对应另一密文");
                    if (current.getPublishedAt() == null) grants.publish(current.getId(), digest);
                    return view(owned(g.getShareCode(), owner), false).put("outcome", "PUBLISHED");
                });
    }

    private ObjectNode revoke(String code, long owner) {
        MlPrivacyGrant g = owned(code, owner);
        ObjectNode result =
                tx.execute(
                        s -> {
                            grants.lockRecord(g.getRecordId());
                            MlPrivacyGrant current = owned(code, owner);
                            expire(current);
                            if ("ACTIVE".equals(current.getStatus()))
                                grants.finish(current.getId(), "REVOKED");
                            return view(owned(code, owner), false);
                        });
        try {
            cloud.post(
                    "/privacy/packages",
                    JSON.createObjectNode().put("op", "REVOKE").put("shareCode", code));
            return result.put("mirrorSynced", true);
        } catch (MediLinkBusinessException e) {
            return result.put("mirrorSynced", false);
        }
    }

    public JsonNode check(String credential, JsonNode request) {
        cloud.authenticate(credential);
        if ("READER".equals(request.path("phase").asText())) return readers.check(request);
        String code = request.path("shareCode").asText();
        require(isCode(code), "共享不可用");
        MlPrivacyGrant g = grants.byCode(code);
        require(g != null && usable(g), "共享不可用");
        String phase = request.path("phase").asText(),
                digest = request.path("manifestHash").asText();
        boolean upload = "UPLOAD".equals(phase);
        if (upload) {
            requireAppointment(g.getOwnerUserId(), g.getSourceOrgRef());
        } else {
            require(
                    "READ".equals(phase)
                            && g.getPublishedAt() != null
                            && digest.equals(g.getManifestHash()),
                    "共享尚未发布或清单不符");
        }
        PublicKey key = signer.forHospital(g.getSourceOrgRef(), false).getPublic();
        if (upload)
            require(
                    digest.matches("[0-9a-f]{64}")
                            && (g.getManifestHash() == null || digest.equals(g.getManifestHash()))
                            && verifies(
                                    key,
                                    uploadPermit(code, g.getRequestRef(), digest),
                                    request.path("uploadTicket").asText()),
                    "上传凭据无效");
        return JSON.createObjectNode()
                .put("versionNo", g.getVersionNo())
                .put("manifestHash", digest)
                .put("signingPublicKey", Base64.getEncoder().encodeToString(key.getEncoded()));
    }

    private MlPrivacyGrant owned(String code, long owner) {
        require(isCode(code), "共享编号无效");
        MlPrivacyGrant g = grants.byCode(code);
        require(g != null && g.getOwnerUserId() == owner, "只能管理本人发起的共享");
        return g;
    }

    private static LocalDateTime now() {
        return LocalDateTime.now(ZoneOffset.UTC).withNano(0);
    }

    private boolean timedOut(MlPrivacyGrant g) {
        LocalDateTime now = now();
        return (g.getExpiresAt() != null && !g.getExpiresAt().isAfter(now))
                || (g.getPublishedAt() == null
                        && !g.getCreatedAt().plusMinutes(pendingMinutes).isAfter(now));
    }

    private void expire(MlPrivacyGrant g) {
        if ("ACTIVE".equals(g.getStatus()) && timedOut(g)) {
            grants.finish(g.getId(), "EXPIRED");
            g.setStatus("EXPIRED");
        }
    }

    private boolean usable(MlPrivacyGrant g) {
        return g.getAvailable() == 1 && "ACTIVE".equals(g.getStatus()) && !timedOut(g);
    }

    private String state(MlPrivacyGrant g) {
        if (!"ACTIVE".equals(g.getStatus())) return g.getStatus();
        if (g.getAvailable() != 1) return "INVALID";
        if (timedOut(g)) return "EXPIRED";
        return g.getPublishedAt() == null ? "PENDING" : "PUBLISHED";
    }

    private ObjectNode view(MlPrivacyGrant g, boolean policy) {
        ObjectNode result =
                JSON.createObjectNode()
                        .put("id", IdUtil.encrypt(g.getId()))
                        .put("recordId", IdUtil.encrypt(g.getRecordId()))
                        .put("shareCode", g.getShareCode())
                        .put("versionNo", g.getVersionNo())
                        .put("available", g.getAvailable() == 1)
                        .put("status", state(g))
                        .put("createdAt", g.getCreatedAt().toInstant(ZoneOffset.UTC).toString())
                        .put(
                                "publishedAt",
                                g.getPublishedAt() == null
                                        ? null
                                        : g.getPublishedAt().toInstant(ZoneOffset.UTC).toString())
                        .put(
                                "expiresAt",
                                g.getExpiresAt() == null
                                        ? null
                                        : g.getExpiresAt().toInstant(ZoneOffset.UTC).toString());
        if (g.getManifestHash() != null) result.put("manifestHash", g.getManifestHash());
        if (policy)
            result.set("policyTree", parse(g.getPolicyMetaJson().getBytes(StandardCharsets.UTF_8)));
        return result;
    }

    private static String newCode() {
        StringBuilder code = new StringBuilder("EMR-");
        for (int i = 0; i < 26; i++) {
            if (i > 0 && i <= 20 && i % 5 == 0) code.append('-');
            code.append(ALPHABET.charAt(RANDOM.nextInt(ALPHABET.length())));
        }
        return code.toString();
    }
}
