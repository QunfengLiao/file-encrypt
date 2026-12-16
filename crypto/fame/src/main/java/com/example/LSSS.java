package com.example;

import java.util.List;
import java.util.Map;

public class LSSS {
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
    Tree tree;

    public LSSS(List<List<Integer>> matrix, Tree tree, List<String> rou, Map<Integer, Integer> inRou) {
        this.matrix = matrix;
        this.rou = rou;
        this.tree = tree;
        this.inRou = inRou;
    }

    public List<List<Integer>> getMatrix() {
        return matrix;
    }

    public void setMatrix(List<List<Integer>> matrix) {
        this.matrix = matrix;
    }

    public List<String> getRou() {
        return rou;
    }

    public void setRou(List<String> rou) {
        this.rou = rou;
    }

    public Tree getTree() {
        return tree;
    }

    public void setTree(Tree tree) {
        this.tree = tree;
    }

    public Map<Integer, Integer> getInRou() {
        return inRou;
    }

    public void setInRou(Map<Integer, Integer> inRou) {
        this.inRou = inRou;
    }

    public void printLSSS() {
        System.out.println("LSSS矩阵:");
        for (int i = 0; i < matrix.size(); i++) {
            System.out.print("第" + i + "行:");
            for (int j = 0; j < matrix.get(i).size(); j++) {
                System.out.print(matrix.get(i).get(j) + " ");
            }
            System.out.println();
        }

        System.out.println("属性映射关系:");
        for (int i = 0; i < rou.size(); i++) {
            System.out.println("第" + i + "行映射到属性" + rou.get(i));
        }

        System.out.println("树与行号映射关系:");
        System.out.println(inRou);

        System.out.println("原访问树:");
        tree.printTree();
    }
}
