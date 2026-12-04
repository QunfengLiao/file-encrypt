package com.medilink.server.common.utils;


import com.medilink.core.utils.IdUtil;
import com.medilink.web.serializer.CPABELSSS;
import com.medilink.web.serializer.CPABENode;
import com.medilink.server.modules.share.vo.TreeMapVO.TreemapLinkVO;
import com.medilink.server.modules.share.vo.TreeMapVO.TreemapPointVO;
import com.medilink.web.serializer.CPABETree;

import java.util.*;

/**
 * 原作者署名见 docs/THIRD-PARTY-NOTICES.md。
 * @date 2020/11/04
 * 与树相关的类
 */
public class TreeUtil {
    private static void addEdge(List<CPABENode> tree, int a, int b) {
        while (tree.size() < Math.max(a, b) + 1) {
            CPABENode t = new CPABENode(new int[]{1, 2}, new ArrayList<>());
            tree.add(t);
        }
        tree.get(a).children.add(b);
        tree.get(b).father = a;
    }

    private static void setAtt(List<CPABENode> tree, String[] worth, int[] q) {
        for (int i = 1; i < tree.size(); i ++ ) {
            CPABENode node = tree.get(i);
            if (node.children.size() <= 0) {
                node.setAtt(worth[i]);
                node.setGate(null);
            } else {
                node.setAtt(worth[i]);
                node.setGate(new int[]{worth[i].equals("and") ? node.children.size() : q[i], node.children.size()});
                Collections.reverse(node.children);
            }
        }
//        printTree(tree);
    }

    public static CPABETree getTreeByStrategy(String strategy) {
        if (strategy == null || strategy.trim().isEmpty()) {
            throw new IllegalArgumentException("访问策略不能为空");
        }
        strategy = strategy.trim();
        if (!strategy.matches(".*[\\s()].*")) {
            CPABETree single = new CPABETree();
            single.setRoot(0L);
            single.setNodes(new ArrayList<>(Collections.singletonList(new CPABENode(strategy))));
            single.generateDFSSequence();
            return single;
        }
        String[] worth = new String[10000];
        int[] q = new int[10000];

        CPABETree accessTree = new CPABETree();

        List<CPABENode> nodes = new ArrayList<>();
        String[] s = strategy.replace("(", " ( ").replace(")", " ) ").trim().split("\\s+");
        Stack<String> s_symbol = new Stack<>();
        Stack<Integer> s_id_operator = new Stack<>();
        Stack<Integer> s_id = new Stack<>();
        int start = 0;
        int end_root = -1;

        for (String token : s) {
            if (token.equals("(")) {
                s_symbol.push("(");
                s_id_operator.push(-1);
            } else if (token.equals(")")) {
                int last = s_id_operator.peek();
                s_id_operator.pop();
                while (!s_symbol.peek().equals("(")) {
                    int id = s_id.peek();
                    if (id != last) {
                        addEdge(nodes, last, id);
                    }
                    s_id.pop();
                    s_symbol.pop();
                }
                s_symbol.pop();
                s_symbol.push(worth[last]);
                s_id.push(last);
                end_root = last;
            } else {
                start++;
                worth[start] = token;
                int last = s_id_operator.peek();
                if (token.equals("or") || token.equals("and") || token.startsWith("query:")) {
                    if (last == -1) {
                        s_id_operator.pop();
                        s_id_operator.push(start);
                        if (token.startsWith("query:")) {
                            String l = token.substring(6);
                            int num = Integer.parseInt(l);
                            q[start] = num;
                        }
                        if (token.equals("or")) {
                            q[start] = 1;
                        }
                    }
                } else {
                    s_symbol.push(token);
                    s_id.push(start);
                }
            }
        }

        setAtt(nodes, worth, q);

        accessTree.setRoot((long) end_root);
        accessTree.setNodes(nodes);
        accessTree.generateDFSSequence();
//        accessTree.printTree();

        return accessTree;
    }

    public static CPABELSSS convertTreeToLSSS(CPABETree accessTree) {
        int n = accessTree.getNodes().size();
        List<List<Integer>> matrix = new ArrayList<>();
        List<String> rou = new ArrayList<>();
        Map<Integer, Integer> inRou = new HashMap<>();

        matrixGenerator(accessTree, matrix, rou, inRou, n);

        return new CPABELSSS(matrix, accessTree, rou, inRou);
    }

    private static void matrixGenerator(CPABETree accessTree, List<List<Integer>> matrix, List<String> rou, Map<Integer, Integer> inRou, int n) {
        int counter = 1;
        List<List<Integer>> row = new ArrayList<>();
        for (int i = 0; i < n; i++) {
            row.add(new ArrayList<>());
        }
        row.get(0).add(1);

        Queue<Integer> queue = new LinkedList<>();
        queue.offer(0);

        while (!queue.isEmpty()) {
            int u = queue.poll();
            CPABENode node = accessTree.getNodes().get(u);
            List<Integer> v = row.get(u);
//            System.out.println("Row: " + v + " " + u);

            if (node.isLeaf()) {
                matrix.add(new ArrayList<>(v)); // 创建副本以避免后续修改影响
                rou.add(node.att);
                inRou.put(u, rou.size() - 1);
                continue;
            }

            if (node.gate[0] == node.gate[1]) { // 明确AND门的判断条件
                while (v.size() < counter) {
                    v.add(0);
                }
                int lu = node.children.get(0), ru = node.children.get(1);
                List<Integer> lv = new ArrayList<>(), rv = new ArrayList<>();
                for (int i = 0; i < counter; i++) {
                    lv.add(0);
                    rv.add(v.get(i));
                }
                lv.add(-1);
                rv.add(1);

                row.get(lu).clear();
                row.get(lu).addAll(lv);

                row.get(ru).clear();
                row.get(ru).addAll(rv);

                queue.offer(lu);
                queue.offer(ru);

                counter++; // 更新counter以跟踪矩阵列数
            } else { // OR门
                for (int i = 0; i < node.children.size(); i++) {
                    int j = node.children.get(i);
                    List<Integer> vj = row.get(j);
                    vj.clear();
                    vj.addAll(v);

                    queue.offer(j);
                }
            }
        }

        for (List<Integer> m : matrix) {
            while (m.size() < counter) {
                m.add(0);
            }
        }
    }

    private static int[] getAccessTreeLevelOrder(CPABETree accessTree) {
        int root = accessTree.getRoot().intValue();
        List<CPABENode> nodes = accessTree.getNodes();
        if (nodes == null) return null;
        Queue<Integer> queue = new LinkedList<>();
        int[] d = new int[nodes.size()];

        queue.offer(root);
        d[root] = 1;

        while (!queue.isEmpty()) {
            int u = queue.poll();
            CPABENode node = nodes.get(u);

            for (int i = 0; i < node.children.size(); i ++ ) {
                int j = node.children.get(i);
                queue.offer(j);
                d[j] = d[u] + 1;
            }
        }
        return d;
    }

    public static List<TreemapPointVO> getLocations(CPABETree accessTree) {
        List<TreemapPointVO> trees = new ArrayList<>();
        List<Long> dfsNodes = accessTree.getDfsNodesSequence();
        List<CPABENode> accessTreeNodes = accessTree.getNodes();

        int[] levels = getAccessTreeLevelOrder(accessTree);
        int[] X = new int[accessTreeNodes.size()];
        boolean[] st = new boolean[accessTreeNodes.size()];

        int cntLeaf = 0;
        for (Long j : dfsNodes) {
            int index = j.intValue();
            CPABENode node = accessTreeNodes.get(index);
            if (node.isLeaf()) {
                st[index] = true;
                cntLeaf++;
            }
        }

        int xInterval = 1000 / Math.max(1, cntLeaf - 1);
        int yInterval = 500;
        cntLeaf = 0;

        for (Long j : dfsNodes) {
            int index = j.intValue();

            CPABENode node = accessTreeNodes.get(index);
            int x, y = (levels[index] - 1) * (yInterval);
            if (node.isLeaf()) {
                x = cntLeaf * xInterval;
                cntLeaf++;
            } else {
                int sumX = 0;
                for (int k = 0; k < node.children.size(); k++) {
                    sumX += X[node.children.get(k)];
                }
                x = sumX / node.children.size();
            }
            trees.add(new TreemapPointVO(Integer.toString(index), x, y, node.att));
            X[index] = x;
        }

        return trees;
    }

    public static List<TreemapLinkVO> getLinks(CPABETree accessTree) {
        List<Long> dfsNodes = accessTree.getDfsNodesSequence();
        List<CPABENode> accessNodes = accessTree.getNodes();
        int root = accessTree.getRoot().intValue();

        List<TreemapLinkVO> links = new ArrayList<>();
        for (Long j : dfsNodes) {
            int index = j.intValue();

            CPABENode node = accessNodes.get(index);
            if (j == root) continue;
            int fa = node.father;
            TreemapLinkVO link = new TreemapLinkVO(Integer.toString(fa), Integer.toString(index));
            links.add(link);
        }
        return links;
    }

    public static Boolean matchStrategy(CPABETree tree, Long index, List<Long> attributes) {
        CPABENode node = tree.getNodes().get(Math.toIntExact(index));
        if (tree == null || attributes == null) {
            return false;
        }

        if (node.isLeaf()) {
            return attributes.contains(IdUtil.decrypt(node.getAtt()));
        }

        int gate = node.gate[0];
        int count = 0;
        for (int i = 0; i < node.children.size(); i++) {
            int child = node.children.get(i);
            if (matchStrategy(tree, (long) child, attributes)) {
                count ++;
            }

            if (count >= gate) break;
        }

        return count >= gate;
    }

    public static int[] minSatisfiedAttributeSet(CPABETree accessTree, Map<Integer, Integer> inRou, String[] attributes) {
        List<Set<Integer>> satisfyAttributes = new ArrayList<>();  // 每个节点的满足属性的集合, 且数量最少;
        int n = accessTree.getNodes().size();
        for (int i = 0; i < n; i++) {
            Set<Integer> set = new HashSet<>();
            if (accessTree.getNodes().get(i).isLeaf()) {
                String att = accessTree.getNodes().get(i).getAtt();
                if (Arrays.asList(attributes).contains(att)) {
                    set.add(inRou.get(i));
                }
            }
            satisfyAttributes.add(set);
        }

        dfs(accessTree, satisfyAttributes, accessTree.getRoot().intValue());

        return satisfyAttributes.get(0).stream().mapToInt(Integer::intValue).toArray();
    }

    private static void dfs(CPABETree accessTree, List<Set<Integer>> satisfyAttributes, int index) { // 树形DP
        CPABENode nodes = accessTree.getNodes().get(index);
        if (nodes.isLeaf()) {
            return ;
        }
        int gate = nodes.gate[0];
        List<Set<Integer>> s = new ArrayList<>();
        for (int i = 0; i < nodes.children.size(); i++) {
            int j = nodes.children.get(i);
            dfs(accessTree, satisfyAttributes, j);
            if (satisfyAttributes.get(j).size() > 0) {
                s.add(satisfyAttributes.get(j));
            }
        }
        s.sort(Comparator.comparingInt(Set::size));
        Set<Integer> res = new HashSet<>();
        for (Set<Integer> integers : s) {
            if (gate == 0) {
                break;
            }
            res.addAll(integers);
            gate--;
        }
        satisfyAttributes.set(index, res);
    }

//    public static void main(String[] args) {
//        CPABETree accessTree = new CPABETree();
//        List<CPABENode> nodes = new ArrayList<>();
//        nodes.add(new CPABENode(new int[]{2, 2}, new ArrayList<>(Arrays.asList(8, 1))));
//        nodes.add(new CPABENode(new int[]{1, 2}, new ArrayList<>(Arrays.asList(2, 5))));
//        nodes.add(new CPABENode(new int[]{1, 2}, new ArrayList<>(Arrays.asList(3, 4))));
//        nodes.add(new CPABENode(new int[]{2, 2}, new ArrayList<>(Arrays.asList(9, 10))));
//        nodes.add(new CPABENode(new int[]{2, 2}, new ArrayList<>(Arrays.asList(11, 12))));
//        nodes.add(new CPABENode(new int[]{2, 2}, new ArrayList<>(Arrays.asList(6, 7))));
//        nodes.add(new CPABENode(new int[]{1, 2}, new ArrayList<>(Arrays.asList(13, 14))));
//        nodes.add(new CPABENode(new int[]{1, 2}, new ArrayList<>(Arrays.asList(15, 16))));
//        nodes.add(new CPABENode("5")); // E (assuming E is attribute 5)
//        nodes.add(new CPABENode("1")); // A
//        nodes.add(new CPABENode("2")); // B
//        nodes.add(new CPABENode("3")); // C
//        nodes.add(new CPABENode("4")); // D
//        nodes.add(new CPABENode("1")); // A
//        nodes.add(new CPABENode("2")); // B
//        nodes.add(new CPABENode("3")); // C
//        nodes.add(new CPABENode("4")); // D
//
//        accessTree.setNodes(nodes);
//        accessTree.setRoot(0L);
//        accessTree.generateDFSSequence();
//
//        CPABELSSS lsss = convertTreeToLSSS(accessTree);
//
//        lsss.printLSSS();
//
//        String[] attributes = {"1", "2", "3", "4", "5"};
//        int[] minSatisfiedAttributes = minSatisfiedAttributeSet(lsss.getTree(), lsss.getInRou(), attributes);
//        System.out.println("Minimum satisfied attributes: " + Arrays.toString(minSatisfiedAttributes));
//    }
}
