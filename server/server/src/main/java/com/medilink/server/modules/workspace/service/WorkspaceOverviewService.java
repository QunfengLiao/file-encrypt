package com.medilink.server.modules.workspace.service;

import lombok.Data;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;

/** Live, aggregate-only statistics for the explicitly enabled local demonstration. */
@Service
public class WorkspaceOverviewService {
    private final JdbcTemplate jdbc;
    private final Environment environment;
    private static final String FILES = " FROM ml_user_file uf JOIN ml_file f ON f.file_id = uf.real_file_id "
            + "WHERE uf.del_flag = 0 AND uf.folder_flag = 0 ";
    private static final String ORIGINAL = " AND COALESCE(f.encrypted, 0) = 0 ";

    public WorkspaceOverviewService(JdbcTemplate jdbc, Environment environment) {
        this.jdbc = jdbc;
        this.environment = environment;
    }

    @Transactional(readOnly = true)
    public Overview getOverview() {
        Overview result = new Overview();
        result.setAsOf(LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss")));
        // Never expose other institutions' activity by default in a real deployment.
        if (!environment.acceptsProfiles(Profiles.of("local"))) return result;
        result.setNetworkAvailable(true);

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
        String status = "CASE WHEN share_status <> 0 THEN 'unavailable' "
                + "WHEN share_day_type <> 0 AND share_end_time < CURRENT_TIMESTAMP THEN 'expired' ELSE 'active' END";
        jdbc.query("SELECT create_user, " + status + " state, COUNT(*) amount FROM ml_share GROUP BY create_user, state", rs -> {
            Member member = members.get(rs.getLong("create_user"));
            long amount = rs.getLong("amount");
            String state = rs.getString("state");
            result.shareStatus.put(state, result.shareStatus.get(state) + amount);
            if (member != null && "active".equals(state)) member.shares = amount;
        });
        result.hospitals = groupMembers(members.values(), true);
        result.departments = groupMembers(members.values(), false);
        result.totals.put("hospitals", members.values().stream().map(m -> m.hospital).filter(Objects::nonNull).distinct().count());
        result.totals.put("departments", members.values().stream().map(m -> m.department).filter(Objects::nonNull).distinct().count());
        result.totals.put("members", (long) members.size());
        result.totals.put("files", members.values().stream().mapToLong(m -> m.files).sum());
        result.totals.put("encrypted", members.values().stream().mapToLong(m -> m.encrypted).sum());
        result.totals.put("shares", result.shareStatus.values().stream().mapToLong(Long::longValue).sum());
        result.totals.put("activeShares", result.shareStatus.get("active"));

        jdbc.query("SELECT uf.file_type, COUNT(*) amount" + FILES + ORIGINAL + "GROUP BY uf.file_type ORDER BY amount DESC", rs -> {
            DocumentType type = new DocumentType();
            type.setType(rs.getInt("file_type"));
            type.setValue(rs.getLong("amount"));
            result.documentTypes.add(type);
        });
        LocalDate today = LocalDate.now();
        Map<String, Day> days = new LinkedHashMap<>();
        for (int i = 29; i >= 0; i--) {
            Day day = new Day();
            day.date = today.minusDays(i).toString();
            days.put(day.date, day);
        }
        String start = today.minusDays(29).toString();
        jdbc.query("SELECT DATE(uf.create_time) day, COUNT(*) amount" + FILES + ORIGINAL
                + "AND uf.create_time >= ? GROUP BY DATE(uf.create_time)", rs -> {
            Day day = days.get(rs.getString("day"));
            if (day != null) day.files = rs.getLong("amount");
        }, start);
        jdbc.query("SELECT DATE(create_time) day, COUNT(*) amount FROM ml_share WHERE create_time >= ? GROUP BY DATE(create_time)", rs -> {
            Day day = days.get(rs.getString("day"));
            if (day != null) day.shares = rs.getLong("amount");
        }, start);
        result.trend = new ArrayList<>(days.values());
        return result;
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
        private boolean networkAvailable;
        private String asOf;
        private Map<String, Long> totals = new LinkedHashMap<>();
        private List<Group> hospitals = new ArrayList<>(), departments = new ArrayList<>();
        private List<DocumentType> documentTypes = new ArrayList<>();
        private List<Day> trend = new ArrayList<>();
        private Map<String, Long> shareStatus = new LinkedHashMap<>();
        public Overview() {
            shareStatus.put("active", 0L); shareStatus.put("expired", 0L); shareStatus.put("unavailable", 0L);
        }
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
        private long files, shares;
    }
}
