package com.medilink.server.modules.share.vo.TreeMapVO;

import lombok.Data;

import java.io.Serializable;

@Data
public class TreemapLinkVO implements Serializable {
    String source;
    String target;

    public TreemapLinkVO(String toString, String toString1) {
        this.source = toString;
        this.target = toString1;
    }
}
