package com.medilink.server.modules.privacy.po;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import javax.validation.constraints.NotNull;
import lombok.Data;

@Data
public class GrantPO {
    public enum Operation {
        PREPARE,
        SIGN,
        CONFIRM,
        REVOKE,
        MINE
    }

    @NotNull private Operation op;
    private String recordId,
            requestRef,
            previousCode,
            shareCode,
            hospitalId,
            departmentId,
            contentHash,
            cipherHash,
            manifestHash;
    private List<String> titleIds;
    private Integer days, pageSize;
    private String beforeId, query;
    private Long cipherBytes;
    private JsonNode header, verification;
}
