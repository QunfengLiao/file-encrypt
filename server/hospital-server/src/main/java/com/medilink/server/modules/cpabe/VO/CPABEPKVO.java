package com.medilink.server.modules.cpabe.VO;

import io.swagger.annotations.ApiModel;
import io.swagger.annotations.ApiModelProperty;
import it.unisa.dia.gas.jpbc.Element;
import lombok.Data;

import java.io.Serializable;

@ApiModel(value = "CPABE公钥实体")
@Data
public class CPABEPKVO implements Serializable {

    private static final long serialVersionUID = 1L;

    @ApiModelProperty("参数h")
    private String h;

    @ApiModelProperty("参数H_1")
    private String H_1;

    @ApiModelProperty("参数H_2")
    private String H_2;

    @ApiModelProperty("参数T_1")
    private String T_1;

    @ApiModelProperty("参数T_2")
    private String T_2;
}
