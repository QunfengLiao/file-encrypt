package com.medilink.server.modules.privacy.po;

import java.util.List;
import javax.validation.constraints.Min;
import javax.validation.constraints.NotNull;
import javax.validation.constraints.Size;
import lombok.Data;

@Data
public class AppointmentRequestPO {
    public enum Operation { CONTEXT, LIST, SUBMIT, PROCESS, APPROVE, REJECT }
    public enum Kind { ENTRY, TRANSFER, LEAVE, RENEW }
    @NotNull private Operation op;
    private Kind kind;
    private String userId;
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
