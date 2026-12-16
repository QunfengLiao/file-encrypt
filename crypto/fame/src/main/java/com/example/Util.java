package com.example;

import com.google.gson.Gson;

import javax.crypto.Cipher;
import javax.crypto.SecretKey;
import javax.crypto.spec.IvParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.*;

public class Util {
    // 生成AES密钥
    public static SecretKey stringToKey(String keyStr) {
        try {
            MessageDigest sha = MessageDigest.getInstance("SHA-256");
            byte[] keyBytes = sha.digest(keyStr.getBytes(StandardCharsets.UTF_8));
            return new SecretKeySpec(keyBytes, 0, 16, "AES");
        } catch (Exception e) {
            throw new IllegalStateException("无法派生 AES 密钥", e);
        }
    }

    // 生成随机IV
    public static byte[] generateIV() {
        byte[] iv = new byte[16];
        new SecureRandom().nextBytes(iv);
        return iv;
    }

    // 加密字符串
    public static void encrypt(String inputFileName, String outputFileName, String secretString) {
        try {
            SecretKey secretKey = stringToKey(secretString);
            if (secretKey == null) {
                throw new Exception("密钥生成失败");
            }
            byte[] iv = generateIV();
            Cipher cipher = Cipher.getInstance("AES/CBC/PKCS5Padding");
            cipher.init(Cipher.ENCRYPT_MODE, secretKey, new IvParameterSpec(iv));

            byte[] fileData = Files.readAllBytes(Paths.get(inputFileName));
            byte[] encryptedData = cipher.doFinal(fileData);

            try (FileOutputStream fos = new FileOutputStream(outputFileName)) {
                fos.write(iv);
                fos.write(encryptedData);
            }
        } catch (Exception e) {
            throw new IllegalStateException("文件加密失败", e);
        }
    }

    // 解密字符串
    public static void decrypt(String inputFileName, String outputFileName, String secretString) {
        try {
            SecretKey secretKey = stringToKey(secretString);
            if (secretKey == null) {
                throw new Exception("密钥生成失败");
            }
            byte[] fileData = Files.readAllBytes(Paths.get(inputFileName));

            if (fileData.length < 32 || (fileData.length - 16) % 16 != 0) {
                throw new IllegalArgumentException("加密文件长度无效");
            }

            byte[] iv = new byte[16];
            System.arraycopy(fileData, 0, iv, 0, iv.length);
            byte[] encryptedData = new byte[fileData.length - iv.length];
            System.arraycopy(fileData, iv.length, encryptedData, 0, encryptedData.length);

            Cipher cipher = Cipher.getInstance("AES/CBC/PKCS5Padding");
            cipher.init(Cipher.DECRYPT_MODE, secretKey, new IvParameterSpec(iv));
            byte[] decryptedData = cipher.doFinal(encryptedData);

            try (FileOutputStream fos = new FileOutputStream(outputFileName)) {
                fos.write(decryptedData);
            }
        } catch (Exception e) {
            throw new IllegalStateException("文件解密失败，请检查密码、密钥或文件完整性", e);
        }
    }

    public static void deleteFile(String filePath) {
        try {
            Files.deleteIfExists(Paths.get(filePath));
        } catch (IOException e) {
            Gson gson = new Gson();
            Main.Response response = new Main.Response();
            response.status = "error";
            response.result = e.toString();
            gson.toJson(response);
        }
    }

    public static LSSS convertTreeToLSSS(Tree accessTree) {
        if (accessTree == null) throw new IllegalArgumentException("访问策略树为空");
        validateTree(accessTree, accessTree.getRoot(), new HashSet<Integer>());
        int n = accessTree.getNodes().size();
        List<List<Integer>> matrix = new ArrayList<>();
        List<String> rou = new ArrayList<>();
        Map<Integer, Integer> inRou = new HashMap<>();

        matrixGenerator(accessTree, matrix, rou, inRou, n);

        return new LSSS(matrix, accessTree, rou, inRou);
    }

    private static void matrixGenerator(Tree accessTree, List<List<Integer>> matrix, List<String> rou, Map<Integer, Integer> inRou, int n) {
        int counter = 1;
        List<List<Integer>> row = new ArrayList<>();
        for (int i = 0; i < n; i++) {
            row.add(new ArrayList<>());
        }
        int root = accessTree.getRoot();
        row.get(root).add(1);

        Queue<Integer> queue = new LinkedList<>();
        queue.offer(root);

        while (!queue.isEmpty()) {
            int u = queue.poll();
            Node node = accessTree.getNodes().get(u);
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
                // n AND children require n-1 new columns. Their rows sum to v.
                int count = node.children.size();
                for (int child = 0; child < count; child++) {
                    List<Integer> values = new ArrayList<>(Collections.nCopies(counter + count - 1, 0));
                    if (child == count - 1) {
                        for (int col = 0; col < counter; col++) values.set(col, v.get(col));
                    }
                    if (child > 0) values.set(counter + child - 1, 1);
                    if (child < count - 1) values.set(counter + child, -1);
                    int index = node.children.get(child);
                    row.set(index, values);
                    queue.offer(index);
                }
                counter += count - 1;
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

    // TODO 将一个具有任意节点的树转换为二叉树
    public static Node[] convertTree2BinaryTree(Node[] accessTree) {
        return null;
    }

    public static int[] minSatisfiedAttributeSet(Tree accessTree, Map<Integer, Integer> inRou, List<String> attributes) {
        List<Set<Integer>> satisfyAttributes = new ArrayList<>();  // 每个节点的满足属性的集合, 且数量最少;
        int n = accessTree.getNodes().size();
        for (int i = 0; i < n; i++) {
            Set<Integer> set = new HashSet<>();
            if (accessTree.getNodes().get(i).isLeaf() && inRou.containsKey(i)) {
                String att = accessTree.getNodes().get(i).getAtt();
                if (attributes.contains(att)) {
                    set.add(inRou.get(i));
                }
            }
            satisfyAttributes.add(set);
        }

        dfs(accessTree, satisfyAttributes, accessTree.getRoot());

        Set<Integer> satisfied = satisfyAttributes.get(accessTree.getRoot());
        if (satisfied.isEmpty()) throw new IllegalArgumentException("用户属性不满足访问策略");
        return satisfied.stream().mapToInt(Integer::intValue).toArray();
    }

    private static void dfs(Tree accessTree, List<Set<Integer>> satisfyAttributes, int index) { // 树形DP
        Node nodes = accessTree.getNodes().get(index);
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
        if (s.size() < gate) {
            satisfyAttributes.set(index, res);
            return;
        }
        for (Set<Integer> integers : s) {
            if (gate == 0) {
                break;
            }
            res.addAll(integers);
            gate--;
        }
        satisfyAttributes.set(index, res);
    }

    private static void validateTree(Tree tree, Integer index, Set<Integer> visited) {
        if (tree == null || tree.getNodes() == null || index == null || index < 0
                || index >= tree.getNodes().size() || !visited.add(index)) {
            throw new IllegalArgumentException("访问策略树包含无效索引或重复节点");
        }
        Node node = tree.getNodes().get(index);
        if (node == null) throw new IllegalArgumentException("访问策略节点为空");
        if (node.isLeaf()) {
            if (node.att == null || node.att.trim().isEmpty()) throw new IllegalArgumentException("访问策略属性为空");
        } else {
            int count = node.children.size();
            if (node.gate == null || node.gate.length != 2 || node.gate[1] != count
                    || (node.gate[0] != 1 && node.gate[0] != count)) {
                throw new IllegalArgumentException("访问策略仅支持有效的 AND / OR 条件");
            }
            for (Integer child : node.children) validateTree(tree, child, visited);
        }
    }

    public static void main(String[] args) {
        try (Scanner scanner = new Scanner(System.in)) {
            String filePath = "D:/downloadData/browser/config（1）.json";
            String outFilePath = "src/main/resources/static/sk1.properties";
            String outFilePath1 = "src/main/resources/static/sk2.properties";

//            System.out.print("输入加密密钥: ");
//            String secretKeyString = scanner.nextLine();
//
//            encrypt(filePath, outFilePath, secretKeyString);
            String secretKeyString = "6HU((^XP_?;f2J_3";
            decrypt(filePath, outFilePath1, secretKeyString);
        } catch (Exception e) {
            System.err.println("程序运行出错: " + e.getMessage());
        }
    }
}
