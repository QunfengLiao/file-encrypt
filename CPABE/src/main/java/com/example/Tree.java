package com.example;

import java.util.ArrayList;
import java.util.List;


public class Tree {
    private Integer root;
    private List<Node> nodes;
    private List<Integer> dfsNodesSequence;

    public Integer getRoot() {
        return root;
    }

    public void setRoot(int root) {
        this.root = root;
    }

    public List<Node> getNodes() {
        return nodes;
    }

    public void setNodes(List<Node> nodes) {
        this.nodes = nodes;
    }

    public List<Integer> getDfsNodesSequence() {
        return dfsNodesSequence;
    }

    public void setDfsNodesSequence(List<Integer> dfsNodesSequence) {
        this.dfsNodesSequence = dfsNodesSequence;
    }

    @Override
    public String toString() {
        return "Tree{" +
                "root=" + root +
                ", nodes=" + nodes +
                ", dfsNodesSequence=" + dfsNodesSequence +
                '}';
    }

    public void printTree() {
        System.out.println("--------------------Tree-----------------------");
        System.out.println("Root" + this.getRoot());

        List<Node> nodes = this.getNodes();
        for (int i = 0; i < nodes.size(); i ++ ) {
            if (nodes.get(i).children == null || nodes.get(i).children.size() <= 0) continue;
            System.out.println(i + " 后的子节点为");
            for (int node : nodes.get(i).children)
                System.out.print(node + " ");
            System.out.println("");
        }

        for (int i = 0; i < nodes.size(); i ++ ) {
            System.out.println(i + " " + nodes.get(i));
        }
        System.out.println("------------------------------------------------");
    }

    public void generateDFSSequence() {
        List<Integer> dfsSequence = new ArrayList<>();
        if (this.getNodes() == null || this.getRoot() == null) {
            this.setDfsNodesSequence(dfsSequence);
            return;
        }
        // 假设 root 存储的是 nodes 列表中根节点的索引
        int rootIndex = this.getRoot();
        dfs(this.getNodes(), dfsSequence, rootIndex);
        this.setDfsNodesSequence(dfsSequence);
    }

    private static void dfs(List<Node> nodes, List<Integer> sequence, int index) {
        if (nodes.get(index).children == null || nodes.get(index).children.size() <= 0) {
            sequence.add(index);
            return;
        }

        for (int son : nodes.get(index).children) {
            dfs(nodes, sequence, son);
        }
        sequence.add(index);
    }
}
