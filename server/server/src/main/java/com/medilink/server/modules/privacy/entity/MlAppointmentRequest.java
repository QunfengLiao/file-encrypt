package com.medilink.server.modules.privacy.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import com.fasterxml.jackson.annotation.JsonIgnore;
import com.medilink.core.utils.IdUtil;
import com.medilink.server.modules.privacy.vo.KeyVersionVO;
import java.util.Arrays;
import java.util.Date;
import java.util.List;
import lombok.Data;

@Data
@TableName("ml_appointment_request")
public class MlAppointmentRequest {
    @JsonIgnore @TableId(type = IdType.AUTO)
    private Long id;
    @JsonIgnore private long doctorUserId;
    @JsonIgnore private long initiatorUserId;
    @JsonIgnore private String requestRef;
    private String hospital;
    private String kind;
    private String fromDepartment;
    private String fromTitle;
    private String toDepartment;
    private String toTitle;
    private long expectedKeyNo;
    private String expectedStatus;
    private String status;
    private String reason;
    private Long resultKeyNo;
    private boolean keyDisabled;
    private Date createdAt;
    private Date decidedAt;
    private String doctorName;
    private String reviewerName;
    private String issuance;

    public static MlAppointmentRequest create(long doctor, long actor, String ref, String kind,
                                               List<String> from, List<String> to, KeyVersionVO before) {
        MlAppointmentRequest row = new MlAppointmentRequest();
        row.doctorUserId = doctor;
        row.initiatorUserId = actor;
        row.requestRef = ref;
        row.kind = kind;
        row.hospital = (from == null ? to : from).get(0);
        if (from != null) {
            row.fromDepartment = from.get(1);
            row.fromTitle = from.get(2);
        }
        if (to != null) {
            row.toDepartment = to.get(1);
            row.toTitle = to.get(2);
        }
        row.expectedKeyNo = before.getKeyNo();
        row.expectedStatus = before.getStatus();
        return row;
    }

    public String getRequestId() { return IdUtil.encrypt(id); }

    @JsonIgnore
    public List<String> getFromJob() {
        return fromDepartment == null ? null : Arrays.asList(hospital, fromDepartment, fromTitle);
    }

    @JsonIgnore
    public List<String> getToJob() {
        return toDepartment == null ? null : Arrays.asList(hospital, toDepartment, toTitle);
    }
}
