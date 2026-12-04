package com.medilink.server.modules.cpabe.VO;

import io.swagger.annotations.ApiModel;
import io.swagger.annotations.ApiModelProperty;
import lombok.Data;

import java.io.Serializable;
import java.util.List;
import java.util.Objects;

@ApiModel(value = "分享策略实体")
@Data
public class StrategyVO implements Serializable {
    @ApiModelProperty("树的根节点")
    private Long root;

    @ApiModelProperty("树节点")
    private List<Object> nodes;
}
