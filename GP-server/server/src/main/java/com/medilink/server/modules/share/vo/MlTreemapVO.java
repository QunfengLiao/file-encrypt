package com.medilink.server.modules.share.vo;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.medilink.server.modules.share.vo.TreeMapVO.TreemapLinkVO;
import com.medilink.server.modules.share.vo.TreeMapVO.TreemapPointVO;
import com.medilink.web.serializer.CPABETree;
import com.medilink.web.serializer.CPABETreeSerializer;
import io.swagger.annotations.ApiModel;
import io.swagger.annotations.ApiModelProperty;
import lombok.Data;

import java.io.Serializable;
import java.util.List;

@ApiModel("将分享策略字符串转为树状图返回实体对象")
@Data
public class MlTreemapVO implements Serializable {

    private static final long serialVersionUID = 1L;

    @ApiModelProperty("树状图各个点的信息")
    private List<TreemapPointVO> pointsInfo;

    @ApiModelProperty("树状图各个链接的信息")
    private List<TreemapLinkVO> linksInfo;

    @ApiModelProperty("Tree")
    @JsonSerialize(using = CPABETreeSerializer.class)
    private CPABETree tree;

    public MlTreemapVO(List<TreemapPointVO> locations, List<TreemapLinkVO> links, CPABETree tree) {
        this.pointsInfo = locations;
        this.linksInfo = links;
        this.tree = tree;
    }

    public MlTreemapVO() {
    }
}
