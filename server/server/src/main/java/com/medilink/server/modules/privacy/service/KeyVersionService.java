package com.medilink.server.modules.privacy.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.medilink.core.exception.MediLinkBusinessException;
import com.medilink.core.utils.IdUtil;
import com.medilink.server.modules.privacy.entity.MlAppointmentRequest;
import com.medilink.server.modules.privacy.mapper.MlAppointmentRequestMapper;
import com.medilink.server.modules.privacy.entity.MlKeyVersion;
import com.medilink.server.modules.privacy.mapper.MlKeyVersionMapper;
import com.medilink.server.modules.privacy.po.KeyVersionPO;
import com.medilink.server.modules.privacy.vo.KeyVersionVO;
import com.medilink.server.modules.user.constants.UserConstants;
import com.medilink.server.modules.user.service.IAttributeService;
import com.medilink.server.modules.user.service.IUserAttributeService;
import com.medilink.server.modules.user.vo.UserAttributeVO;
import java.io.IOException;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class KeyVersionService {
    private static final String[] NAMES = {"医院", "科室", "职称"};
    private static final Comparator<List<String>> JOB_ORDER = Comparator.comparing((List<String> j) -> j.get(0))
            .thenComparing(j -> j.get(1)).thenComparing(j -> j.get(2));
    private static final TypeReference<List<List<String>>> JOBS = new TypeReference<List<List<String>>>() {};
    private final MlKeyVersionMapper keys;
    private final MlAppointmentRequestMapper requests;
    private final IUserAttributeService memberships;
    private final IAttributeService dictionary;
    private final SchemeOneConfig config;
    private final SchemeOneIssuer issuer;
    private final ObjectMapper json;
    private final TransactionTemplate tx;

    public KeyVersionService(MlKeyVersionMapper keys, IUserAttributeService memberships, IAttributeService dictionary,
                             SchemeOneConfig config, SchemeOneIssuer issuer, ObjectMapper json, PlatformTransactionManager manager,
                             MlAppointmentRequestMapper requests) {
        this.keys = keys; this.memberships = memberships; this.dictionary = dictionary;
        this.requests = requests;
        this.config = config; this.issuer = issuer; this.json = json;
        tx = new TransactionTemplate(manager);
        tx.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
    }

    public KeyVersionVO handle(KeyVersionPO input, long actor) {
        if (input.getOp() == KeyVersionPO.Operation.SYNC) {
            if (input.getUserId() != null) throw new MediLinkBusinessException("只能同步本人的私钥");
            return tx.execute(s -> {
                if (!"user".equals(keys.lockUser(actor))) return new KeyVersionVO();
                return deliver(current(actor), true);
            });
        }
        if (input.getUserId() == null) throw new MediLinkBusinessException("请选择要管理的医生");
        long target = IdUtil.decrypt(input.getUserId());
        KeyVersionVO saved = tx.execute(s -> manage(input, actor, target));
        if (input.getOp() == KeyVersionPO.Operation.CHANGE && "VALID".equals(saved.getStatus()) && !saved.isReady()) {
            // 岗位变更先提交。即使签发程序失败，旧钥也已停用，原请求或本人同步可补签同一版本。
            KeyVersionVO issued = issueReserved(target, saved.getKeyNo());
            saved.setStatus(issued.getStatus());
            saved.setReady(issued.isReady());
        }
        return saved;
    }

    private KeyVersionVO manage(KeyVersionPO input, long actor, long target) {
        List<String> scope = adminHospitals(actor);
        if (!"user".equals(keys.lockUser(target))) throw new MediLinkBusinessException("请选择有效医生账号");
        MlKeyVersion latest = current(target);
        List<List<String>> before = appointments(latest);
        Set<String> hospitals = memberships.getAttributeByUserId(target).stream()
                .filter(a -> "医院".equals(a.getAttributeName())).map(a -> a.getAttributeValue()).collect(Collectors.toCollection(TreeSet::new));
        before.forEach(job -> hospitals.add(job.get(0)));
        hospitals.retainAll(scope);
        if (hospitals.isEmpty()) throw new MediLinkBusinessException("无权管理外院医生的任职");
        if (input.getOp() == KeyVersionPO.Operation.CHANGE) {
            List<List<String>> requested = input.getAppointments();
            if (requested == null || input.getExpectedKeyNo() == null || input.getExpectedStatus() == null)
                throw new MediLinkBusinessException("请提交任职列表和编辑时的密钥版本");
            Set<List<String>> merged = new TreeSet<>(JOB_ORDER);
            boolean expired = latest != null && "EXPIRED".equals(latest.getStatus());
            if (!expired) before.stream().filter(job -> !hospitals.contains(job.get(0))).forEach(merged::add);
            else if (requested.isEmpty() && before.stream().noneMatch(job -> hospitals.contains(job.get(0))))
                throw new MediLinkBusinessException("请选择本院需要续签的任职");
            List<Set<String>> choices = new ArrayList<>();
            for (String name : NAMES)
                choices.add(dictionary.getAttributeValueByName(name).stream().map(UserAttributeVO::getAttributeValue).collect(Collectors.toSet()));
            for (List<String> job : requested) {
                if (job == null || job.size() != 3 || !hospitals.contains(job.get(0)))
                    throw new MediLinkBusinessException("每项任职须完整且属于本人管理的医院");
                for (int i = 0; i < NAMES.length; i++) {
                    if (!choices.get(i).contains(job.get(i)))
                        throw new MediLinkBusinessException("任职须选择当前字典中的医院、科室和职称");
                }
                merged.add(job);
            }
            List<List<String>> after = new ArrayList<>(merged);
            replace(input, target, latest, before, after);
            MlKeyVersion updated = current(target);
            // 兼容旧管理员客户端。直接办理的任职与医院决定在同一事务内留档。
            KeyVersionVO old = summary(latest), result = summary(updated);
            if (old.getKeyNo() != result.getKeyNo() || !old.getStatus().equals(result.getStatus())) {
                invalidatePending(target);
                for (List<String> job : before) {
                    if (hospitals.contains(job.get(0)) && !merged.contains(job))
                        recordDirect(target, actor, "LEAVE", job, null, old, result);
                }
                for (List<String> job : merged) {
                    if (!before.contains(job)) recordDirect(target, actor, "ENTRY", null, job, old, result);
                    else if (expired)
                        recordDirect(target, actor, "RENEW", job, job, old, result);
                }
            }
            latest = updated;
        }
        KeyVersionVO view = summary(latest);
        view.setHospitals(new ArrayList<>(hospitals));
        view.setAppointments(appointments(latest).stream().filter(j -> hospitals.contains(j.get(0))).collect(Collectors.toList()));
        return view;
    }

    private void replace(KeyVersionPO input, long target, MlKeyVersion latest, List<List<String>> before, List<List<String>> after) {
        KeyVersionVO old = summary(latest);
        long expected = input.getExpectedKeyNo(), number = old.getKeyNo();
        boolean matches = expected == number && old.getStatus().equals(input.getExpectedStatus());
        if (before.equals(after) && !"EXPIRED".equals(old.getStatus())) {
            if (matches || expected == number - 1 || (expected == number && "REVOKED".equals(old.getStatus()))) return;
        }
        if (!matches) throw refresh();
        reserve(target, latest, after);
    }

    private void recordDirect(long doctor, long actor, String kind, List<String> from, List<String> to,
                              KeyVersionVO before, KeyVersionVO result) {
        MlAppointmentRequest row = MlAppointmentRequest.create(doctor, actor, UUID.randomUUID().toString(), kind, from, to, before);
        requests.insert(row);
        requests.decide(row.getId(), actor, "APPROVED", null, result.getKeyNo(), "REVOKED".equals(result.getStatus()));
    }

    List<String> adminHospitals(long actor) {
        if (!UserConstants.USER_ROLE_HOSPITAL_ADMIN.equals(keys.lockUser(actor)))
            throw new MediLinkBusinessException("需要医院管理员权限");
        List<String> scope = memberships.getAttributeByUserId(actor).stream()
                .filter(a -> "医院".equals(a.getAttributeName())).map(UserAttributeVO::getAttributeValue)
                .distinct().collect(Collectors.toList());
        if (scope.size() != 1) throw new MediLinkBusinessException("医院管理员须绑定一家医院");
        return scope;
    }

    KeyVersionVO issueReserved(long doctor, long keyNo) {
        return tx.execute(s -> {
            if (!"user".equals(keys.lockUser(doctor))) throw new MediLinkBusinessException("该医生账号已变更");
            MlKeyVersion latest = current(doctor);
            if (latest == null || latest.getKeyNo() != keyNo) throw refresh();
            return deliver(latest, false);
        });
    }

    void reserve(long target, MlKeyVersion latest, List<List<String>> after) {
        String status = summary(latest).getStatus();
        if ("VALID".equals(status) || ("EXPIRED".equals(status) && after.isEmpty()))
            keys.revoke(latest.getId());
        if (after.isEmpty()) return;
        MlKeyVersion next = new MlKeyVersion();
        next.setUserId(target);
        next.setKeyNo(latest == null ? 1 : latest.getKeyNo() + 1);
        next.setSubjectRef(latest == null ? UUID.randomUUID().toString() : latest.getSubjectRef());
        String params = latest == null ? keys.paramsId() : latest.getParamsId();
        next.setParamsId(params == null ? issuer.initialize() : params);
        after.sort(JOB_ORDER);
        next.setKeyMetaJson(json.valueToTree(after).toString());
        keys.reserve(next, config.getValidityDays());
    }

    void invalidatePending(long doctor) {
        requests.rejectPending(doctor, "任职版本已变更，申请自动失效，请按当前任职重新提交");
    }

    MlKeyVersion current(long user) {
        if (keys.expire(user) > 0) invalidatePending(user);
        return keys.latest(user);
    }

    List<List<String>> appointments(MlKeyVersion version) {
        if (version == null || "REVOKED".equals(version.getStatus())) return Collections.emptyList();
        try { return json.readValue(version.getKeyMetaJson(), JOBS); }
        catch (IOException e) { throw new MediLinkBusinessException("无法读取已登记的任职"); }
    }

    private KeyVersionVO deliver(MlKeyVersion version, boolean self) {
        KeyVersionVO result = summary(version);
        if (version == null || !"VALID".equals(version.getStatus())) return result;
        JsonNode bundle = issuer.bundle(version, appointments(version));
        if (version.getIssuedAt() == null) keys.issued(version.getId());
        result = summary(current(version.getUserId()));
        if (self && result.isReady()) result.setBundle(bundle);
        return result;
    }

    KeyVersionVO summary(MlKeyVersion v) {
        KeyVersionVO result = new KeyVersionVO();
        if (v != null) {
            result.setKeyNo(v.getKeyNo()); result.setStatus(v.getStatus());
            result.setReady("VALID".equals(v.getStatus()) && v.getIssuedAt() != null);
        }
        return result;
    }

    private MediLinkBusinessException refresh() { return new MediLinkBusinessException("岗位版本已变更，请刷新后重新核对"); }
}
