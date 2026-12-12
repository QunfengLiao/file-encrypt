package com.medilink.server.modules.privacy.service;

import com.medilink.core.exception.MediLinkBusinessException;
import com.medilink.core.utils.IdUtil;
import com.medilink.server.modules.privacy.entity.MlAppointmentRequest;
import com.medilink.server.modules.privacy.entity.MlKeyVersion;
import com.medilink.server.modules.privacy.mapper.MlAppointmentRequestMapper;
import com.medilink.server.modules.privacy.mapper.MlKeyVersionMapper;
import com.medilink.server.modules.privacy.po.AppointmentRequestPO;
import com.medilink.server.modules.privacy.po.AppointmentRequestPO.Kind;
import com.medilink.server.modules.privacy.vo.AppointmentNoticeVO;
import com.medilink.server.modules.privacy.vo.KeyVersionVO;
import com.medilink.server.modules.user.admin.service.AdminService;
import com.medilink.server.modules.user.admin.VO.UserInfoVO;
import com.medilink.server.modules.user.context.UserRegisterContext;
import com.medilink.server.modules.user.entity.MlUser;
import com.medilink.server.modules.user.service.IUserService;
import com.medilink.server.modules.user.service.IAttributeService;
import com.medilink.server.modules.user.vo.UserAttributeVO;
import java.util.*;
import java.util.stream.Collectors;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

@Slf4j
@Service
public class AppointmentService {
    private final MlAppointmentRequestMapper requests;
    private final MlKeyVersionMapper keys;
    private final KeyVersionService versions;
    private final IAttributeService dictionary;
    private final AdminService accounts;
    private final IUserService users;
    private final TransactionTemplate tx;

    public AppointmentService(MlAppointmentRequestMapper requests, MlKeyVersionMapper keys, KeyVersionService versions,
                              IAttributeService dictionary, AdminService accounts, IUserService users, PlatformTransactionManager manager) {
        this.requests = requests;
        this.keys = keys;
        this.versions = versions;
        this.dictionary = dictionary;
        this.accounts = accounts;
        this.users = users;
        tx = new TransactionTemplate(manager);
        tx.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
    }

    public List<AppointmentNoticeVO> notices(long actor, int page) {
        if (page < 1) throw new MediLinkBusinessException("页码须大于零");
        return requests.notices(actor, (page - 1L) * 20);
    }

    public Object handle(AppointmentRequestPO input, long actor) {
        long offset = (input.getPage() - 1L) * 20;
        switch (input.getOp()) {
            case CONTEXT: return tx.execute(s -> context(input, actor));
            case MEMBERS: return requests.members(versions.adminHospitals(actor).get(0), input.getKeyword(), offset);
            case ENROLL: return tx.execute(s -> enroll(actor, input.getUsername()));
            case LIST:
                String filter = input.isPendingOnly() ? "PENDING" : null;
                if ("user".equals(keys.lockUser(actor))) return requests.list(actor, null, filter, offset);
                return requests.list(null, versions.adminHospitals(actor), filter, offset);
            case INBOX:
                List<String> hospitals = versions.adminHospitals(actor);
                String queue = input.getQueue() == AppointmentRequestPO.Queue.HANDLED ? "HANDLED" : "PENDING";
                Map<String,Object> inbox = requests.inboxCounts(hospitals);
                List<MlAppointmentRequest> rows = requests.list(null, hospitals, queue, offset);
                inbox.put("rows", rows.subList(0, Math.min(20, rows.size())));
                return inbox;
            case SUBMIT: return tx.execute(s -> create(input, actor, false));
            case PROCESS: return issue(tx.execute(s -> create(input, actor, true)));
            default: return issue(tx.execute(s -> review(input, actor)));
        }
    }

    private UserInfoVO enroll(long actor, String username) {
        String hospital = versions.adminHospitals(actor).get(0);
        if (username == null) throw new MediLinkBusinessException("请填写医生账号");
        MlUser existing = users.lambdaQuery().eq(MlUser::getUsername, username).one();
        UserInfoVO member = new UserInfoVO();
        member.setUsername(username);
        if (existing == null) {
            UserRegisterContext registration = new UserRegisterContext();
            registration.setUsername(username);
            registration.setRole("user");
            registration.setAttributeID(Collections.singletonList(IdUtil.encrypt(
                    dictionary.getAttributeByNameAndValue("医院", hospital).getAttributeId())));
            member.setUserId(accounts.register(registration));
        } else {
            if (!"user".equals(existing.getRole())) throw new MediLinkBusinessException("请选择医生账号");
            member.setUserId(existing.getUserId());
        }
        return member;
    }

    private Map<String,Object> context(AppointmentRequestPO input, long actor) {
        boolean self = input.getUserId() == null;
        long doctor = self ? actor : IdUtil.decrypt(input.getUserId());
        List<String> scope = self ? Collections.emptyList() : versions.adminHospitals(actor);
        requireDoctor(doctor);
        MlKeyVersion current = versions.current(doctor);
        Map<String,Object> result = new LinkedHashMap<>();
        result.put("version", versions.summary(current));
        result.put("appointments", versions.appointments(current).stream()
                .filter(job -> self || scope.contains(job.get(0))).collect(Collectors.toList()));
        result.put("hospitals", scope);
        result.put("departments", values("科室"));
        result.put("titles", values("职称"));
        return result;
    }

    private List<String> values(String name) {
        return dictionary.getAttributeValueByName(name).stream().map(UserAttributeVO::getAttributeValue)
                .distinct().sorted().collect(Collectors.toList());
    }

    private MlAppointmentRequest create(AppointmentRequestPO input, long actor, boolean direct) {
        Kind kind = input.getKind();
        if (kind == null || (direct ? kind == Kind.TRANSFER : kind != Kind.TRANSFER && kind != Kind.LEAVE))
            throw new MediLinkBusinessException("请选择可办理的任职业务");
        if (!direct && input.getUserId() != null) throw new MediLinkBusinessException("只能提交本人的任职申请");
        long doctor = direct ? IdUtil.decrypt(input.getUserId()) : actor;
        List<String> scope = direct ? versions.adminHospitals(actor) : Collections.emptyList();
        requireDoctor(doctor);
        List<String> from = input.getFromJob(), to = input.getToJob();
        if ((kind == Kind.ENTRY ? from != null : !complete(from)) || (kind == Kind.LEAVE ? to != null : !complete(to)))
            throw new MediLinkBusinessException("请选择完整的医院、科室和职称");
        String hospital = (from == null ? to : from).get(0);
        if (to != null && !hospital.equals(to.get(0))) throw new MediLinkBusinessException("跨院调动请分别办理离岗和入岗");
        if (direct) requireHospital(scope, hospital);
        if (input.getRequestRef() == null || input.getRequestRef().trim().isEmpty())
            throw new MediLinkBusinessException("缺少本次申请编号");
        MlAppointmentRequest existing = requests.byRef(actor, input.getRequestRef());
        if (existing != null) {
            if (existing.getDoctorUserId() != doctor || !existing.getKind().equals(kind.name())
                    || !Objects.equals(existing.getFromJob(), from) || !Objects.equals(existing.getToJob(), to))
                throw new MediLinkBusinessException("申请编号已用于其他任职业务");
            return requests.result(existing.getId());
        }
        MlKeyVersion current = versions.current(doctor);
        KeyVersionVO before = versions.summary(current);
        checkVersion(before, input.getExpectedKeyNo(), input.getExpectedStatus());
        if (!direct && requests.hasPending(doctor, hospital))
            throw new MediLinkBusinessException("本院已有待处理的申请，请等待办理完成后再提交");
        MlAppointmentRequest row = MlAppointmentRequest.create(doctor, actor, input.getRequestRef(), kind.name(), from, to, before);
        List<List<String>> after = changedJobs(row, current);
        requests.insert(row);
        if (direct) approve(row, current, after, actor);
        return requests.result(row.getId());
    }

    private MlAppointmentRequest review(AppointmentRequestPO input, long actor) {
        List<String> scope = versions.adminHospitals(actor);
        MlAppointmentRequest row = requests.result(IdUtil.decrypt(input.getRequestId()));
        if (row == null) throw new MediLinkBusinessException("未找到任职申请");
        requireHospital(scope, row.getHospital());
        // 与直接办理、改角色保持相同加锁顺序，先锁医生，再锁该医生的申请。
        keys.lockUser(row.getDoctorUserId());
        row = requests.lock(row.getId());
        boolean approve = input.getOp() == AppointmentRequestPO.Operation.APPROVE;
        if (!"PENDING".equals(row.getStatus())) {
            if (!row.getStatus().equals(approve ? "APPROVED" : "REJECTED"))
                throw new MediLinkBusinessException("该申请已处理，请刷新");
            return requests.result(row.getId());
        }
        if (approve) {
            requireDoctor(row.getDoctorUserId());
            MlKeyVersion current = versions.current(row.getDoctorUserId());
            checkVersion(versions.summary(current), row.getExpectedKeyNo(), row.getExpectedStatus());
            approve(row, current, changedJobs(row, current), actor);
        } else {
            String reason = input.getReason() == null ? "" : input.getReason().trim();
            if (reason.isEmpty()) throw new MediLinkBusinessException("请填写驳回原因");
            requests.decide(row.getId(), actor, "REJECTED", reason, null, false);
        }
        return requests.result(row.getId());
    }

    private List<List<String>> changedJobs(MlAppointmentRequest row, MlKeyVersion current) {
        List<List<String>> jobs = new ArrayList<>(versions.appointments(current));
        List<String> from = row.getFromJob(), to = row.getToJob();
        if (from != null && !jobs.remove(from)) throw new MediLinkBusinessException("原任职已变更，请重新核对");
        // 到期快照只供核对原岗位。新版本只包含本次明确核实的岗位。
        if (current != null && "EXPIRED".equals(current.getStatus())) jobs.clear();
        if (to != null) {
            if (!values("医院").contains(to.get(0)) || !values("科室").contains(to.get(1)) || !values("职称").contains(to.get(2)))
                throw new MediLinkBusinessException("请选择字典中的医院、科室和职称");
            boolean renew = Kind.RENEW.name().equals(row.getKind());
            if (renew && (!to.equals(from) || current == null || !"EXPIRED".equals(current.getStatus())))
                throw new MediLinkBusinessException("仅可续签原任职的到期私钥");
            if (jobs.contains(to) || (!renew && to.equals(from)))
                throw new MediLinkBusinessException("该任职已存在");
            jobs.add(to);
        }
        return jobs;
    }

    private void approve(MlAppointmentRequest row, MlKeyVersion current, List<List<String>> after, long actor) {
        versions.reserve(row.getDoctorUserId(), current, after);
        long keyNo = after.isEmpty() ? current.getKeyNo() : row.getExpectedKeyNo() + 1;
        requests.decide(row.getId(), actor, "APPROVED", null, keyNo, after.isEmpty());
        versions.invalidatePending(row.getDoctorUserId());
    }

    private MlAppointmentRequest issue(MlAppointmentRequest row) {
        if (!"WAITING".equals(row.getIssuance())) return row;
        try {
            versions.issueReserved(row.getDoctorUserId(), row.getResultKeyNo());
        } catch (RuntimeException e) {
            // 医院决定已生效，医生同步或经办人重试时补签同一版本。
            log.warn("任职申请 {} 签发未完成", row.getId(), e);
        }
        return requests.result(row.getId());
    }

    private void requireDoctor(long doctor) {
        if (!"user".equals(keys.lockUser(doctor))) throw new MediLinkBusinessException("需要有效的医生账号");
    }

    private void requireHospital(List<String> scope, String hospital) {
        if (!scope.contains(hospital)) throw new MediLinkBusinessException("只能办理本院任职");
    }

    private boolean complete(List<String> job) {
        return job != null && job.size() == 3 && job.stream().allMatch(v -> v != null && !v.trim().isEmpty());
    }

    private void checkVersion(KeyVersionVO version, Long number, String status) {
        if (number == null || number != version.getKeyNo() || !version.getStatus().equals(status))
            throw new MediLinkBusinessException("任职版本已变更，请重新核对后提交");
    }
}
