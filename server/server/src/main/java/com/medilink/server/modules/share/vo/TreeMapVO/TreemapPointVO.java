package com.medilink.server.modules.share.vo.TreeMapVO;

import lombok.Data;

import java.io.Serializable;
import java.util.Objects;

@Data
public class TreemapPointVO implements Serializable {
    private String name;
    private int x;
    private int y;
    private String info;

    public TreemapPointVO(String toString, int x, int y, String att) {
        this.name = toString;
        this.x = x;
        this.y = y;
        this.info = att;
    }
}
