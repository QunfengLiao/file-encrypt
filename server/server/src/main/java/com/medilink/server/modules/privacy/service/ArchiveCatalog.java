package com.medilink.server.modules.privacy.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.*;
import com.medilink.core.utils.IdUtil;
import com.medilink.server.modules.privacy.mapper.MlKeyVersionMapper;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import static com.medilink.web.privacy.SignedPackage.*;

/** 可信侧保存病历归属、目录和申请。医生提出申请时不需要、也得不到患者的病历目录。 */
@Component
@RequiredArgsConstructor
class ArchiveCatalog {
    private final JdbcTemplate db;
    private final MlKeyVersionMapper appointments;
    static final String PATIENT = "patient", DOCTOR = "user";

    String role(long actor) {
        String role = db.queryForObject("SELECT role FROM ml_user WHERE user_id=?", String.class, actor);
        require(PATIENT.equals(role) || DOCTOR.equals(role), "请使用患者或医生账号");
        return role;
    }

    List<String> hospitals(long doctor) {
        List<String> orgs = appointments.validHospitals(doctor);
        require(!orgs.isEmpty(), "医生需要有效任职");
        return orgs;
    }

    long lookup(String username, String role) {
        List<Long> ids = db.queryForList("SELECT user_id FROM ml_user WHERE username=? AND role=?",
                Long.class, username.trim(), role);
        require(ids.size() == 1, PATIENT.equals(role) ? "请核对患者账号" : "请核对医生账号");
        if (DOCTOR.equals(role)) hospitals(ids.get(0));
        return ids.get(0);
    }

    // 使用 TA 属性字典。医学扩展项用“医学·”前缀，避免把姓名、职称等人员信息混入病历。
    private List<String> dictionary() {
        return db.queryForList("SELECT CONCAT(attribute_name,'=',attribute_value) FROM ml_attribute "
                + "WHERE (attribute_name IN ('科室','病种','检查项目','资料类别','病历类型','敏感级别','合并症','临床特征') "
                + "OR attribute_name LIKE '医学·%') AND attribute_name NOT LIKE '%=%' AND attribute_value<>'' "
                + "ORDER BY attribute_name,attribute_value", String.class);
    }

    ArrayNode labels(JsonNode values) {
        require(values.isArray() && values.size() > 0 && values.size() <= 64, "请选择 1 到 64 项医学属性");
        Set<String> options = new HashSet<>(dictionary());
        SortedSet<String> selected = new TreeSet<>();
        for (JsonNode value : values)
            require(value.isTextual() && options.contains(value.asText()) && selected.add(value.asText()),
                    "医学属性重复或不在 TA 字典中");
        return JSON.valueToTree(selected);
    }

    ArrayNode policy(JsonNode values) {
        Map<String, List<String>> groups = new LinkedHashMap<>();
        for (JsonNode node : labels(values)) {
            String label = node.asText();
            groups.computeIfAbsent(label.substring(0, label.indexOf('=')), k -> new ArrayList<>()).add(label);
        }
        require(groups.size() <= 32, "医学条件最多 32 组");
        return JSON.valueToTree(groups.values());
    }

    // 更正以已成功归档的最高版本为准。截止后更正也不能让已被替代的旧版重新入选。
    private static final String NEWER = "EXISTS (SELECT 1 FROM ml_archive_record v WHERE v.hospital_id=r.hospital_id "
            + "AND v.patient_id=r.patient_id AND v.report_no=r.report_no AND v.version_no>r.version_no AND v.pin IS NOT NULL)";
    private static final String CURRENT = "r.patient_id=? AND r.archived_ms<=? AND r.pin IS NOT NULL AND NOT " + NEWER;

    List<ObjectNode> candidates(long patient, long cutoff, String rid) {
        String query = "SELECT r.rid,r.pin,r.archived_ms,r.version_no,r.report_no,h.attribute_value hospital "
                + "FROM ml_archive_record r JOIN ml_attribute h ON h.attribute_id=r.hospital_id WHERE " + CURRENT
                + (rid == null ? " ORDER BY r.archived_ms DESC,r.rid" : " AND r.rid=?");
        return db.query(query, (rs, i) -> {
            ObjectNode row = JSON.createObjectNode().put("rid", rs.getString("rid")).put("archived", rs.getLong("archived_ms"))
                    .put("reportNo", rs.getString("report_no")).put("version", rs.getInt("version_no"))
                    .put("hospital", rs.getString("hospital"));
            row.set("pin", parse(rs.getBytes("pin")));
            return row;
        }, rid == null ? new Object[]{patient, cutoff} : new Object[]{patient, cutoff, rid});
    }

    ObjectNode overview(long actor, boolean patient) {
        ObjectNode result = JSON.createObjectNode().put("subject", IdUtil.encrypt(actor));
        result.set("dictionary", JSON.valueToTree(dictionary()));
        ArrayNode orgs = result.putArray("hospitals");
        if (!patient) for (String org : appointments.validHospitals(actor)) {
            String name = db.queryForObject("SELECT attribute_value FROM ml_attribute WHERE attribute_id=?", String.class, org);
            orgs.addObject().put("id", IdUtil.encrypt(Long.valueOf(org))).put("name", name);
        }
        ArrayNode records = result.putArray("records");
        db.query("SELECT r.*,p.username patient,h.attribute_value hospital,(" + NEWER + ") superseded FROM ml_archive_record r "
                        + "JOIN ml_user p ON p.user_id=r.patient_id AND p.role='patient' "
                        + "JOIN ml_attribute h ON h.attribute_id=r.hospital_id WHERE r.pin IS NOT NULL AND "
                        + (patient ? "r.patient_id" : "r.doctor_id") + "=? ORDER BY r.created_at DESC,r.rid",
                rs -> {
                    ObjectNode row = records.addObject().put("rid", rs.getString("rid"))
                            .put("patient", rs.getString("patient")).put("hospital", rs.getString("hospital"))
                            .put("reportNo", rs.getString("report_no")).put("version", rs.getInt("version_no"))
                            .put("created", rs.getString("created_at"));
                    if (rs.getObject("archived_ms") != null) row.put("archived", rs.getLong("archived_ms"));
                    row.put("superseded", rs.getBoolean("superseded"));
                    row.set("labels", parse(rs.getBytes("labels")));
                }, actor);
        ArrayNode grants = result.putArray("grants");
        db.query("SELECT c.ref,c.cid,c.policy,c.status,c.expires,c.created_at,c.last_opened,c.rid,c.cutoff_ms,"
                        + "p.username patient,d.username recipient,c.patient_id=c.recipient_id AS self FROM ml_archive_consent c "
                        + "JOIN ml_user p ON p.user_id=c.patient_id JOIN ml_user d ON d.user_id=c.recipient_id WHERE "
                        + (patient ? "c.patient_id" : "c.recipient_id") + "=? ORDER BY c.created_at DESC,c.ref",
                rs -> {
                    long expires = rs.getLong("expires");
                    String state = rs.getString("status");
                    if (("ACTIVE".equals(state) || "PENDING".equals(state)) && expires <= System.currentTimeMillis())
                        state = "EXPIRED";
                    ObjectNode row = grants.addObject().put("ref", rs.getString("ref")).put("status", state)
                            .put("patient", rs.getString("patient")).put("recipient", rs.getString("recipient"))
                            .put("self", rs.getBoolean("self"))
                            .put("created", rs.getString("created_at")).put("expires", expires)
                            .put("lastOpened", rs.getString("last_opened"));
                    row.set("policy", parse(rs.getBytes("policy")));
                    if (rs.getObject("cutoff_ms") != null) row.put("cutoff", rs.getLong("cutoff_ms"));
                    if (patient || "ACTIVE".equals(state)) row.put("rid", rs.getString("rid")).put("cid", rs.getString("cid"));
                }, actor);
        return result;
    }

    ObjectNode record(String rid, long actor, boolean patient) {
        List<ObjectNode> records = db.query("SELECT rid,hospital_id,patient_id,labels,pin FROM ml_archive_record WHERE rid=? AND "
                        + (patient ? "patient_id" : "doctor_id") + "=? FOR UPDATE",
                (rs, i) -> {
                    ObjectNode row = JSON.createObjectNode().put("rid", rs.getString("rid")).put("org", rs.getString("hospital_id"));
                    row.put("patient", IdUtil.encrypt(rs.getLong("patient_id")));
                    row.set("attributes", parse(rs.getBytes("labels")));
                    if (rs.getBytes("pin") != null) row.set("pin", parse(rs.getBytes("pin")));
                    return row;
                }, rid, actor);
        require(records.size() == 1, "当前账号没有这份病历");
        return records.get(0);
    }
}
