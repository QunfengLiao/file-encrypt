package com.example;

import it.unisa.dia.gas.jpbc.Element;

import java.util.Arrays;
import java.util.List;

public class Node {
    // gate用两个数(t,n)表示，n表示子节点个数, t表示门限值
    // 如果是叶子节点，则为null
    public int[] gate;
    // children表示内部节点，此字段为子节点索引列表
    // 如果是叶子节点，则为null
    public List<Integer> children;
    // att表示属性值，
    // 如果是内部节点，此字段null
    public String att;
    // 对应的秘密值
    public Element secretShare;

    // 用于秘密恢复，表示此节点是否可以恢复
    public boolean valid;
    //内部节点的构造方法
    public Node(int[] gate, List<Integer> children){
        this.gate = gate;
        this.children = children;
    }
    // 叶子节点的构造方法
    public Node(String att){
        this.att = att;
    }

    public boolean isLeaf() {
        return this.children == null || this.children.isEmpty();
    }

    @Override
    public String toString() {
        return "Node{" +
                "gate=" + Arrays.toString(gate) +
                ", children=" + children +
                ", att='" + att + '\'' +
                ", secretShare=" + secretShare +
                ", valid=" + valid +
                '}';
    }

    public int[] getGate() {
        return gate;
    }

    public void setGate(int[] gate) {
        this.gate = gate;
    }

    public List<Integer> getChildren() {
        return children;
    }

    public void setChildren(List<Integer> children) {
        this.children = children;
    }

    public String getAtt() {
        return att;
    }

    public void setAtt(String att) {
        this.att = att;
    }

    public Element getSecretShare() {
        return secretShare;
    }

    public void setSecretShare(Element secretShare) {
        this.secretShare = secretShare;
    }

    public boolean isValid() {
        return valid;
    }

    public void setValid(boolean valid) {
        this.valid = valid;
    }
}
