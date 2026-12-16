package com.medilink.server.modules.workspace.service;

import com.medilink.core.exception.MediLinkBusinessException;
import com.medilink.server.modules.privacy.mapper.MlAppointmentRequestMapper;
import com.medilink.server.modules.user.constants.UserConstants;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class WorkspaceOverviewService {
    private final JdbcTemplate jdbc;
    private final MlAppointmentRequestMapper appointments;
    private static final String FILES = " FROM ml_user_file uf JOIN ml_file f ON f.file_id = uf.real_file_id "
            + "WHERE uf.del_flag = 0 AND uf.folder_flag = 0 ";
    private static final String ORIGINAL = " AND COALESCE(f.encrypted, 0) = 0 ";

    @Transactional(readOnly = true)
    public Overview getOverview(long actor) {
        String role = jdbc.query("SELECT role FROM ml_user WHERE user_id=?",
                rs -> rs.next() ? rs.getString(1) : null, actor);
        Overview result = new Overview();
        LocalDateTime now = LocalDateTime.now(ZoneId.of("Asia/Shanghai"));
        result.asOf = now.format(DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss"));
        Map<String, Day> days = new LinkedHashMap<>();
        for (int i = 29; i >= 0; i--) {
            Day day = new Day();
            day.date = now.toLocalDate().minusDays(i).toString();
            days.put(day.date, day);
        }
        if (UserConstants.USER_ROLE_HOSPITAL_ADMIN.equals(role)) {
            result.scope = "hospital";
            hospital(actor, result, days);
        } else if (UserConstants.USER_ROLE_ADMIN.equals(role)) {
            result.scope = "platform";
            result.networkAvailable = true;
            activity(null, result, days);
        } else if ("user".equals(role)) {
            result.scope = "personal";
            activity(actor, result, days);
        } else {
            throw new MediLinkBusinessException("无权查看工作台");
        }
        result.trend = new ArrayList<>(days.values());
        return result;
    }

    private void hospital(long actor, Overview result, Map<String, Day> days) {
        List<String> hospitals = jdbc.queryForList("SELECT DISTINCT a.attribute_value FROM ml_user_attribute ua "
                + "JOIN ml_attribute a ON a.attribute_id=ua.attribute_real_id "
                + "WHERE ua.user_id=? AND a.attribute_name='医院'", String.class, actor);
        if (hospitals.size() != 1) throw new MediLinkBusinessException("医院管理员须绑定一家医院");
        String hospital = hospitals.get(0);
        Map<String, Long> totals = result.totals;
        totals.put("doctors", appointments.countMembers(hospital));
        totals.put("onDuty", 0L);
        // 一项任职的医院与科室必须同时匹配。同科多职称只计一人，跨科在全院合计中去重。
        jdbc.query("SELECT job.department, COUNT(DISTINCT k.user_id) amount FROM ml_key_version k "
                + "JOIN ml_user u ON u.user_id=k.user_id AND u.role='user' "
                + "JOIN JSON_TABLE(k.key_meta_json,'$[*]' COLUMNS (hospital VARCHAR(255) PATH '$[0]', "
                + "department VARCHAR(255) PATH '$[1]')) job ON job.hospital=? "
                + "WHERE k.scheme_type='CPABE_S1' AND k.scope_ref='DOCTOR' AND k.status='VALID' "
                + "AND k.expires_at>UTC_TIMESTAMP() GROUP BY job.department WITH ROLLUP", rs -> {
            String name = rs.getString("department");
            if (name == null) {
                totals.put("onDuty", rs.getLong("amount"));
            } else {
                Group group = new Group();
                group.name = name;
                group.members = rs.getLong("amount");
                result.departments.add(group);
            }
        }, hospital);
        result.departments.sort(Comparator.comparingLong(Group::getMembers).reversed());
        for (String key : Arrays.asList("pending", "approved", "rejected", "entry", "transfer", "leave", "renew"))
            totals.put(key, 0L);
        jdbc.query("SELECT status, kind, COUNT(*) amount FROM ml_appointment_request "
                + "WHERE hospital=? GROUP BY status, kind", rs -> {
            String status = rs.getString("status");
            long amount = rs.getLong("amount");
            totals.merge(status.toLowerCase(Locale.ROOT), amount, Long::sum);
            if ("APPROVED".equals(status)) totals.merge(rs.getString("kind").toLowerCase(Locale.ROOT), amount, Long::sum);
        }, hospital);
        totals.put("handled", totals.get("approved") + totals.get("rejected"));
        String start = days.keySet().iterator().next();
        jdbc.query("SELECT DATE(created_at + INTERVAL 8 HOUR) day, COUNT(*) amount FROM ml_appointment_request "
                + "WHERE hospital=? AND created_at >= DATE_SUB(?,INTERVAL 8 HOUR) GROUP BY day", rs -> {
            Day day = days.get(rs.getString("day"));
            if (day != null) day.submitted = rs.getLong("amount");
        }, hospital, start);
        jdbc.query("SELECT DATE(decided_at + INTERVAL 8 HOUR) day, COUNT(*) amount FROM ml_appointment_request "
                + "WHERE hospital=? AND status IN ('APPROVED','REJECTED') AND decided_at >= DATE_SUB(?,INTERVAL 8 HOUR) GROUP BY day", rs -> {
            Day day = days.get(rs.getString("day"));
            if (day != null) day.handled = rs.getLong("amount");
        }, hospital, start);
    }

    private void activity(Long owner, Overview result, Map<String, Day> days) {
        boolean platform = owner == null;
        Map<Long, Member> members = platform ? platformMembers() : Collections.emptyMap();
        String originals = FILES + ORIGINAL + (platform ? "" : " AND uf.user_id=? ");
        Object[] fileArgs = platform ? new Object[0] : new Object[]{owner};
        jdbc.query("SELECT uf.file_type, COUNT(*) amount" + originals + "GROUP BY uf.file_type ORDER BY amount DESC", rs -> {
            DocumentType type = new DocumentType();
            type.type = rs.getInt("file_type");
            type.value = rs.getLong("amount");
            result.documentTypes.add(type);
        }, fileArgs);
        result.totals.put("files", result.documentTypes.stream().mapToLong(DocumentType::getValue).sum());

        // 文件共享按本地时间保存，转诊按 UTC 保存。只统计确认发布的转诊，排除预留编号。
        String shares = "SELECT create_user owner_id, create_time created, 'fileShares' channel, "
                + "CASE WHEN share_status <> 0 THEN 'unavailable' WHEN share_day_type <> 0 "
                + "AND share_end_time < CURRENT_TIMESTAMP THEN 'expired' ELSE 'active' END state FROM ml_share "
                + (platform ? "" : "WHERE create_user=? ")
                + "UNION ALL SELECT g.owner_user_id, g.published_at + INTERVAL 8 HOUR, 'reportShares', "
                + "CASE WHEN g.status='REVOKED' THEN 'revoked' WHEN g.status='EXPIRED' THEN 'expired' "
                + "WHEN r.available=0 THEN 'unavailable' WHEN g.expires_at <= UTC_TIMESTAMP() THEN 'expired' ELSE 'active' END "
                + "FROM ml_privacy_grant g JOIN ml_clinical_record r ON r.id=g.record_id AND r.scheme_type=g.scheme_type "
                + "WHERE g.scheme_type='CPABE_S1' AND g.published_at IS NOT NULL " + (platform ? "" : "AND g.owner_user_id=? ");
        for (String state : Arrays.asList("active", "expired", "unavailable", "revoked")) result.shareStatus.put(state, 0L);
        result.totals.put("fileShares", 0L);
        result.totals.put("reportShares", 0L);
        jdbc.query("SELECT owner_id, channel, state, COUNT(*) amount FROM (" + shares + ") s GROUP BY owner_id, channel, state", rs -> {
            long count = rs.getLong("amount");
            String state = rs.getString("state");
            result.shareStatus.merge(state, count, Long::sum);
            result.totals.merge(rs.getString("channel"), count, Long::sum);
            Member member = members.get(rs.getLong("owner_id"));
            if (member != null && "active".equals(state)) member.shares += count;
        }, platform ? new Object[0] : new Object[]{owner, owner});
        result.totals.put("shares", result.totals.get("fileShares") + result.totals.get("reportShares"));
        result.totals.put("activeShares", result.shareStatus.get("active"));
        if (platform) {
            result.hospitals = groupMembers(members.values(), true);
            result.departments = groupMembers(members.values(), false);
            result.totals.put("hospitals", members.values().stream().map(m -> m.hospital).filter(Objects::nonNull).distinct().count());
            result.totals.put("departments", members.values().stream().map(m -> m.department).filter(Objects::nonNull).distinct().count());
            result.totals.put("members", (long) members.size());
            result.totals.put("encrypted", members.values().stream().mapToLong(m -> m.encrypted).sum());
        } else {
            result.totals.put("received", jdbc.queryForObject("SELECT COUNT(*) FROM ml_share_to t "
                    + "JOIN ml_share s ON s.share_id=t.share_id WHERE t.user_id=?", Long.class, owner));
        }
        String start = days.keySet().iterator().next();
        jdbc.query("SELECT DATE(uf.create_time) day, COUNT(*) amount" + originals
                + "AND uf.create_time >= ? GROUP BY DATE(uf.create_time)", rs -> {
            Day day = days.get(rs.getString("day"));
            if (day != null) day.files = rs.getLong("amount");
        }, platform ? new Object[]{start} : new Object[]{owner, start});
        jdbc.query("SELECT DATE(created) day, COUNT(*) amount FROM (" + shares + ") s WHERE created >= ? GROUP BY day", rs -> {
            Day day = days.get(rs.getString("day"));
            if (day != null) day.shares = rs.getLong("amount");
        }, platform ? new Object[]{start} : new Object[]{owner, owner, start});
    }

    private Map<Long, Member> platformMembers() {
        Map<Long, Member> members = new LinkedHashMap<>();
        jdbc.query("SELECT u.user_id, MIN(CASE WHEN a.attribute_name = '医院' THEN a.attribute_value END) hospital, "
                + "MIN(CASE WHEN a.attribute_name = '科室' THEN a.attribute_value END) department "
                + "FROM ml_user u LEFT JOIN ml_user_attribute ua ON ua.user_id = u.user_id "
                + "LEFT JOIN ml_attribute a ON a.attribute_id = ua.attribute_real_id GROUP BY u.user_id", rs -> {
            Member member = new Member();
            member.hospital = rs.getString("hospital");
            member.department = rs.getString("department");
            members.put(rs.getLong("user_id"), member);
        });
        jdbc.query("SELECT uf.user_id, SUM(CASE WHEN COALESCE(f.encrypted, 0) = 0 THEN 1 ELSE 0 END) originals, "
                + "SUM(CASE WHEN f.encrypted = 1 THEN 1 ELSE 0 END) encrypted" + FILES + " GROUP BY uf.user_id", rs -> {
            Member member = members.get(rs.getLong("user_id"));
            if (member != null) {
                member.files = rs.getLong("originals");
                member.encrypted = rs.getLong("encrypted");
            }
        });
        return members;
    }

    private List<Group> groupMembers(Collection<Member> members, boolean hospital) {
        Map<String, Group> groups = new TreeMap<>();
        for (Member member : members) {
            String name = hospital ? member.hospital : member.department;
            if (name == null) name = "未配置";
            Group group = groups.computeIfAbsent(name, key -> { Group item = new Group(); item.name = key; return item; });
            group.members++;
            group.files += member.files;
            group.shares += member.shares;
        }
        return groups.values().stream().sorted(Comparator.comparingLong(Group::getFiles).reversed()).collect(Collectors.toList());
    }

    private static class Member {
        String hospital, department;
        long files, encrypted, shares;
    }
    @Data public static class Overview {
        private String scope;
        private boolean networkAvailable;
        private String asOf;
        private Map<String, Long> totals = new LinkedHashMap<>();
        private List<Group> hospitals = new ArrayList<>(), departments = new ArrayList<>();
        private List<DocumentType> documentTypes = new ArrayList<>();
        private List<Day> trend = new ArrayList<>();
        private Map<String, Long> shareStatus = new LinkedHashMap<>();
    }
    @Data public static class Group {
        private String name;
        private long members, files, shares;
    }
    @Data public static class DocumentType {
        private int type;
        private long value;
    }
    @Data public static class Day {
        private String date;
        private long files, shares, submitted, handled;
    }
}
