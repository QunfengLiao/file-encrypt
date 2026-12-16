package com.medilink.web.serializer;

import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import lombok.Data;

import java.util.ArrayList;
import java.util.List;

@JsonSerialize(using = CPABETreeSerializer.class)
@JsonDeserialize(using = CPABETreeDeserializer.class) // 反序列化类需要自己实现
@Data
public class CPABETree {
    private Long root;
    private List<CPABENode> nodes;
    private List<Long> dfsNodesSequence;

    public void printTree() {
        System.out.println("--------------------Tree-----------------------");
        System.out.println("Root" + this.getRoot());

        List<CPABENode> nodes = this.getNodes();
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

        System.out.println("dfs Node Sequence" + dfsNodesSequence);
        System.out.println("------------------------------------------------");
    }

    public void generateDFSSequence() {
        List<Long> dfsSequence = new ArrayList<>();
        if (this.getNodes() == null || this.getRoot() == null) {
            this.setDfsNodesSequence(dfsSequence);
            return;
        }
        // 假设 root 存储的是 nodes 列表中根节点的索引
        int rootIndex = this.getRoot().intValue();
        dfs(this.getNodes(), dfsSequence, rootIndex);
        this.setDfsNodesSequence(dfsSequence);
    }

    private static void dfs(List<CPABENode> nodes, List<Long> sequence, int index) {
        for (int son : nodes.get(index).children) {
            dfs(nodes, sequence, son);
        }
        sequence.add((long) index);
    }
}
