package com.medilink.web.serializer;

import lombok.Data;

import java.util.ArrayList;
import java.util.Arrays;

@Data
public class CPABENode {
    // gate用两个数(t,n)表示，t表示门限值, n表示子节点个数
    // 如果是叶子节点，则为null
    public int[] gate;
    // children表示内部节点，此字段为子节点索引列表
    // 如果是叶子节点，则为null
    public ArrayList<Integer> children;
    // att表示属性id，
    // 如果是内部节点，此字段null
    public String att;

    public boolean valid;
    //记录发节点
    public  int father;
    //内部节点的构造方法
    public CPABENode(int[] gate, ArrayList<Integer> children){
        this.gate = gate;
        this.children = children;
    }
    // 叶子节点的构造方法
    public CPABENode(String att){
        this.att = att;
        this.children = new ArrayList<>();
    }

    public CPABENode() {
    }

    public boolean isLeaf() {
        return this.children==null || this.children.size() <= 0;
    }
//    @Override
//    public String toString() {
//        if (this.isLeaf()){
//            return this.att;
//        }
//        else {
//            return Arrays.toString(this.gate);
//        }
//    }
}
