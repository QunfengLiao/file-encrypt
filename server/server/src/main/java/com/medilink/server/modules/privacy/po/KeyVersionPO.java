package com.medilink.server.modules.privacy.po;

import java.util.List;
import javax.validation.constraints.Min;
import javax.validation.constraints.NotNull;
import lombok.Data;

@Data
public class KeyVersionPO {
    public enum Operation { VIEW, CHANGE, SYNC }
    @NotNull
    private Operation op;
    private String userId;
    @Min(0)
    private Long expectedKeyNo;
    private String expectedStatus;
    /** 每项依次为医院、科室和职称，空列表表示撤销本院的全部任职。 */
    private List<List<String>> appointments;
}
