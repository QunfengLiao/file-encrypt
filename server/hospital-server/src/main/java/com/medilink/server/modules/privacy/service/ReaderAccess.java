package com.medilink.server.modules.privacy.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.google.common.cache.Cache;
import com.google.common.cache.CacheBuilder;
import com.medilink.cache.core.constants.CacheConstants;
import com.medilink.server.modules.privacy.entity.*;
import com.medilink.server.modules.privacy.mapper.*;
import com.medilink.server.modules.user.constants.UserConstants;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.CacheManager;
import org.springframework.stereotype.Service;
import static com.medilink.web.privacy.SignedPackage.*;

@Service
@RequiredArgsConstructor
public class ReaderAccess {
    private final MlKeyVersionMapper keys;
    private final MlPrivacyGrantMapper grants;
    private final HospitalSigner signer;
    private final CacheManager loginCache;
    private final Cache<String, Ticket> tickets = CacheBuilder.newBuilder()
            .maximumSize(10000).expireAfterWrite(10, TimeUnit.MINUTES).build();

    @RequiredArgsConstructor
    private static class Ticket {
        final long userId, keyNo;
        final String subject, params, code, loginHash;
    }

    public ObjectNode issue(long user, String login, JsonNode input) {
        require("user".equals(keys.lockUser(user)), "需要医生身份");
        MlKeyVersion key = keys.latest(user);
        String code = input.path("shareCode").asText("");
        ObjectNode result = JSON.createObjectNode();
        if (code.isEmpty() && key == null) return result.put("empty", true);
        require(key != null, "请联系本院管理员核实任职并签发私钥");
        Ticket ticket = new Ticket(user, key.getKeyNo(), key.getSubjectRef(), key.getParamsId(), code,
                hash(login.getBytes(StandardCharsets.UTF_8)));
        if (!code.isEmpty()) {
            require(isCode(code), "请输入有效的病历共享编号");
            MlPrivacyGrant grant = readable(ticket);
            result.put("manifestHash", grant.getManifestHash()).put("versionNo", grant.getVersionNo());
            result.put("signingPublicKey", Base64.getEncoder().encodeToString(
                    signer.forHospital(grant.getSourceOrgRef(), false).getPublic().getEncoded()));
        }
        String ref = UUID.randomUUID().toString();
        tickets.put(ref, ticket);
        return result.put("ticket", ref).put("subjectRef", ticket.subject)
                .put("keyNo", ticket.keyNo).put("paramsId", ticket.params);
    }

    /** 内部接口复核院端登录，最终放行用同一条查询读取报告、授权和有效私钥。 */
    public ObjectNode check(JsonNode in) {
        Ticket ticket = tickets.getIfPresent(in.path("ticket").asText());
        require(ticket != null, "调阅已超时，请重新进入");
        String login = loginCache.getCache(CacheConstants.MEDILINK_CACHE_NAME)
                .get(UserConstants.USER_LOGIN_PREFIX + ticket.userId, String.class);
        require(login != null && ticket.loginHash.equals(hash(login.getBytes(StandardCharsets.UTF_8))), "请重新登录");
        String code = in.path("shareCode").asText("");
        require(ticket.code.equals(code), "本次调阅凭据与编号不符");
        ObjectNode result = JSON.createObjectNode().put("subjectRef", ticket.subject)
                .put("keyNo", ticket.keyNo).put("paramsId", ticket.params);
        if (!code.isEmpty() && !in.path("receipt").asBoolean(false)) {
            MlPrivacyGrant g = readable(ticket);
            require(g.getManifestHash().equals(in.path("manifestHash").asText())
                    && g.getVersionNo() == in.path("versionNo").asInt(), "病历版本或清单已失效");
        }
        return result;
    }

    private MlPrivacyGrant readable(Ticket ticket) {
        MlPrivacyGrant g = grants.readable(ticket.userId, ticket.keyNo, ticket.code, ticket.params);
        require(g != null, "共享、报告或任职私钥已失效，请重新调阅");
        return g;
    }
}
