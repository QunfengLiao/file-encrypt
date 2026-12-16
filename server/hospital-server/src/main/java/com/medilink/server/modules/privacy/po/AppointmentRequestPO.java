package com.medilink.server.modules.privacy.po;

import java.util.List;
import javax.validation.constraints.Min;
import javax.validation.constraints.NotNull;
import javax.validation.constraints.Size;
import javax.validation.constraints.Pattern;
import lombok.Data;

@Data
public class AppointmentRequestPO {
    public enum Operation { CONTEXT, MEMBERS, ENROLL, LIST, INBOX, SUBMIT, PROCESS, APPROVE, REJECT }
    public enum Kind { ENTRY, TRANSFER, LEAVE, RENEW }
    public enum Queue { PENDING, HANDLED }
    @NotNull private Operation op;
    private Kind kind;
    private Queue queue;
    private String userId;
    @Pattern(regexp = "^[0-9A-Za-z]{6,16}$", message = "账号须为 6 至 16 位字母或数字")
    private String username;
    @Size(max = 16) private String keyword;
    private String requestId;
    @Size(max = 64) private String requestRef;
    private List<String> fromJob;
    private List<String> toJob;
    private Long expectedKeyNo;
    private String expectedStatus;
    @Size(max = 255) private String reason;
    @Min(1) private int page = 1;
    private boolean pendingOnly;
}
