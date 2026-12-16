package com.medilink.web.serializer;

import lombok.Data;

import java.util.List;
import java.util.Map;

@Data
public class CPABELSSS {
    /**
     * LSSS矩阵
     */
    List<List<Integer>> matrix;

    /**
     * 矩阵的每一行与属性的映射关系
     */
    List<String> rou;

    /**
     * 树上叶结点(下标)与行号的映射关系
     */
    Map<Integer, Integer> inRou;

    /**
     * 原访问树
     */
    CPABETree tree;

    public CPABELSSS(List<List<Integer>> matrix, CPABETree accessTree, List<String> rou, Map<Integer, Integer> inRou) {
        this.matrix = matrix;
        this.tree = accessTree;
        this.rou = rou;
        this.inRou = inRou;
    }

    public void printLSSS() {
        System.out.println("LSSS:");
        for (int i = 0; i < matrix.size(); i ++ ) {
            for (int j = 0; j < matrix.get(i).size(); j ++ ) {
                System.out.print(matrix.get(i).get(j) + " ");
            }
            System.out.println("");
        }
        System.out.println("------------------------------------------------");
        System.out.println("rou:");
        for (int i = 0; i < rou.size(); i ++ ) {
            System.out.print(rou.get(i) + " ");
        }
        System.out.println("");
        System.out.println("------------------------------------------------");
        System.out.println("inRou:");
        System.out.println(inRou);
        System.out.println("");
        System.out.println("------------------------------------------------");
        tree.printTree();
        System.out.println("------------------------------------------------");
    }
}
