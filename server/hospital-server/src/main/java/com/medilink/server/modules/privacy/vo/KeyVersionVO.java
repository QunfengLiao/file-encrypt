package com.medilink.server.modules.privacy.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import lombok.Data;

@Data
@JsonInclude(JsonInclude.Include.NON_NULL)
public class KeyVersionVO {
    private long keyNo;
    private String status = "NONE";
    private boolean ready;
    private List<String> hospitals;
    private List<List<String>> appointments;
    /** 仅本人的 SYNC 响应携带当前版本的私钥包。 */
    private JsonNode bundle;
}
