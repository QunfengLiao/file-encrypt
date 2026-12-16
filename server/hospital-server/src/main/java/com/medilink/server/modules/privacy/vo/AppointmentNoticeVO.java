package com.medilink.server.modules.privacy.vo;

import java.util.Date;
import lombok.Data;

/** 院内公告仅公开已生效的岗位变动。 */
@Data
public class AppointmentNoticeVO {
    private String hospital;
    private String doctorName;
    private String kind;
    private String fromDepartment;
    private String fromTitle;
    private String toDepartment;
    private String toTitle;
    private Date decidedAt;
}
