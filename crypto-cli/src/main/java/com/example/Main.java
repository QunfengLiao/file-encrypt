package com.example;

import com.google.gson.*;
import com.google.gson.internal.LinkedTreeMap;
import com.google.gson.reflect.TypeToken;
import it.unisa.dia.gas.jpbc.Element;
import it.unisa.dia.gas.jpbc.Field;
import it.unisa.dia.gas.jpbc.Pairing;
import it.unisa.dia.gas.plaf.jpbc.pairing.PairingFactory;

import javax.crypto.*;
import javax.crypto.spec.IvParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.io.*;
import java.lang.reflect.Type;
import java.math.BigInteger;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.security.InvalidAlgorithmParameterException;
import java.security.InvalidKeyException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.*;
import java.lang.reflect.Method;
import java.lang.reflect.InvocationTargetException;
import java.nio.file.Path;
import java.util.stream.Collectors;

public class Main {
    private static final String DEFAULT_PROPERTIES_FILE_NAME = "default.properties";

    static class Request {
        String method;
        List<Object> params;
        Integer id;
    }

    static class Response {
        String status;
        Object result;
        Integer id;
    }

    public static void encrypt(String pairingParametersFileName, String messageString, LinkedTreeMap tree, String pkFileName, String ctFileName) throws NoSuchAlgorithmException, UnsupportedEncodingException {
//    public static void encrypt(String pairingParametersFileName, String messageString, Tree accessTree, String pkFileName, String ctFileName) throws NoSuchAlgorithmException {
        Gson gson = new Gson();
        Tree accessTree = gson.fromJson(gson.toJson(tree), Tree.class);

        for (Node node : accessTree.getNodes()) {
            if (node.isLeaf()) {
                node.setAtt(URLDecoder.decode(node.getAtt(), StandardCharsets.UTF_8.toString()));
            }
        }
        pairingParametersFileName = URLDecoder.decode(pairingParametersFileName, StandardCharsets.UTF_8.toString());
        messageString = URLDecoder.decode(messageString, StandardCharsets.UTF_8.toString());
        pkFileName = URLDecoder.decode(pkFileName, StandardCharsets.UTF_8.toString());
        ctFileName = URLDecoder.decode(ctFileName, StandardCharsets.UTF_8.toString());

        LSSS lsss = Util.convertTreeToLSSS(accessTree);

        Pairing bp = PairingFactory.getPairing(pairingParametersFileName);
        Properties pkProp = loadPropFromFile(pkFileName);
        Properties ctProp = new Properties();

        Element h = bp.getG2().newElementFromBytes(Base64.getDecoder().decode(pkProp.getProperty("h"))).getImmutable();
        Element H_1 = bp.getG2().newElementFromBytes(Base64.getDecoder().decode(pkProp.getProperty("H_1"))).getImmutable();
        Element H_2 = bp.getG2().newElementFromBytes(Base64.getDecoder().decode(pkProp.getProperty("H_2"))).getImmutable();
        Element T_1 = bp.getGT().newElementFromBytes(Base64.getDecoder().decode(pkProp.getProperty("T_1"))).getImmutable();
        Element T_2 = bp.getGT().newElementFromBytes(Base64.getDecoder().decode(pkProp.getProperty("T_2"))).getImmutable();

        Element s1 = bp.getZr().newRandomElement().getImmutable();
        Element s2 = bp.getZr().newRandomElement().getImmutable();
        Element one = bp.getZr().newOneElement().getImmutable();
        Element zero = bp.getZr().newZeroElement().getImmutable();
        Element negateOne = one.negate().getImmutable();

        Element ct_0_1 = H_1.powZn(s1).getImmutable();
        Element ct_0_2 = H_2.powZn(s2).getImmutable();
        Element ct_0_3 = h.powZn(s1.add(s2)).getImmutable();

        Element[] ct0 = {ct_0_1, ct_0_2, ct_0_3};
        for (int i = 0; i < 3; i++) {
            ctProp.setProperty("ct_" + (i+1),
                    Base64.getEncoder().withoutPadding().encodeToString(ct0[i].toBytes()));
        }

        List<List<Integer>> matrix = lsss.getMatrix();
        List<String> rouList = lsss.getRou();

        for (int i = 0; i < matrix.size(); i++) {
            List<Integer> row = matrix.get(i);
            String rouValue = rouList.get(i);

            Element[] p = new Element[3];
            for (int k = 0; k < 3; k++) {
                p[k] = bp.getG1().newOneElement().getImmutable();
            }

            for (int j = 0; j < row.size(); j++) {
                Element Mij;
                if (row.get(j) == 1) {
                    Mij = one;
                } else if (row.get(j) == 0){
                    Mij = zero;
                } else if (row.get(j) == -1) {
                    Mij = negateOne;
                } else {
                    throw new IllegalArgumentException("Invalid value in row: " + row.get(j));
                }

                Element[][] hashesForJ = new Element[3][2];
                for (int a = 0; a < 3; a++) {
                    for (int b = 0; b < 2; b++) {
                        String t = "0" + j + " " + (a+1) + " " + (b+1);
                        hashesForJ[a][b] = hash(t, bp);
                    }
                }

                for (int k = 0; k < 3; k++) {
                    Element combinedHash = hashesForJ[k][0].powZn(s1).mul(hashesForJ[k][1].powZn(s2)).getImmutable();
                    p[k] = p[k].mul(combinedHash.powZn(Mij)).getImmutable();
                }
            }

            Element[][] hashesForRou = new Element[3][2];
            for (int a = 0; a < 3; a++) {
                for (int b = 0; b < 2; b++) {
                    String t = rouValue + " " + (a+1) + " " + (b+1);
                    hashesForRou[a][b] = hash(t, bp);
                }
            }

            Element[] ct = new Element[3];
            for (int k = 0; k < 3; k++) {
                ct[k] = hashesForRou[k][0].powZn(s1)
                        .mul(hashesForRou[k][1].powZn(s2))
                        .mul(p[k])
                        .getImmutable();

                ctProp.setProperty("ct_" + (i+1) + "_" + (k+1),
                        Base64.getEncoder().withoutPadding().encodeToString(ct[k].toBytes()));
            }
        }

        Element message = bp.getGT().newElement().set(new BigInteger(messageString.getBytes()));
        Element ct_pie = T_1.powZn(s1).mul(T_2.powZn(s2)).mul(message).getImmutable();
        ctProp.setProperty("ct_pie",
                Base64.getEncoder().withoutPadding().encodeToString(ct_pie.toBytes()));

        storePropToFile(ctProp, ctFileName);
    }

    public static String decrypt(String pairingParametersFileName, LinkedTreeMap tree, String ctFileName, String skFileName, ArrayList<String> userAttList, String secretString) throws IOException {
//    public static String decrypt(String pairingParametersFileName, Tree accessTree, String ctFileName, String skFileName, ArrayList<String> userAttList, String secretString){
        Gson gson = new Gson();
        Tree accessTree = gson.fromJson(gson.toJson(tree), Tree.class);

        for (Node node : accessTree.getNodes()) {
            if (node.isLeaf()) {
                node.setAtt(URLDecoder.decode(node.getAtt(), StandardCharsets.UTF_8.toString()));
            }
        }

        userAttList = new ArrayList<>(userAttList.stream()
                .map(s -> {
                    try {
                        return URLDecoder.decode(s, StandardCharsets.UTF_8.name());
                    } catch (UnsupportedEncodingException e) {
                        e.printStackTrace();
                        return s;
                    }
                })
                .collect(Collectors.toList()));

        pairingParametersFileName = URLDecoder.decode(pairingParametersFileName, StandardCharsets.UTF_8.toString());
        ctFileName = URLDecoder.decode(ctFileName, StandardCharsets.UTF_8.toString());
        skFileName = URLDecoder.decode(skFileName, StandardCharsets.UTF_8.toString());
        secretString = URLDecoder.decode(secretString, StandardCharsets.UTF_8.toString());

        LSSS lsss = Util.convertTreeToLSSS(accessTree);

        Pairing bp = PairingFactory.getPairing(pairingParametersFileName);

        Properties skProp;
        Path temporaryKey = Files.createTempFile("medilink-sk-", ".properties");
        try {
            // These arguments were already URL-decoded above; do not decode twice.
            Util.decrypt(skFileName, temporaryKey.toString(), secretString);
            skProp = loadPropFromFile(temporaryKey.toString());
        } finally {
            Files.deleteIfExists(temporaryKey);
        }

        Properties ctProp = loadPropFromFile(ctFileName);

        // 用最少的行就能满足访问策略, 返回这些行号; 如果用最少的行号来进行运算, 则不需要计算 omega, 直接令 omega = 1 就可以了;
        int[] minI = Util.minSatisfiedAttributeSet(lsss.getTree(), lsss.getInRou(), userAttList);

        Element ct_pie = bp.getGT().newElementFromBytes(Base64.getDecoder().decode(ctProp.getProperty("ct_pie"))).getImmutable();
        Element[] ct0 = new Element[3];
        for (int i = 0; i < 3; i++) {
            ct0[i] = bp.getG2().newElementFromBytes(Base64.getDecoder().decode(ctProp.getProperty("ct_" + (i+1)))).getImmutable();
        }
        Element[] sk_pie = new Element[3];
        for (int i = 0; i < 3; i++) {
            sk_pie[i] = bp.getG1().newElementFromBytes(Base64.getDecoder().decode(skProp.getProperty("sk_pie_" + (i+1)))).getImmutable();
        }
        Element[] sk0 = new Element[3];
        for (int i = 0; i < 3; i++) {
            sk0[i] = bp.getG2().newElementFromBytes(Base64.getDecoder().decode(skProp.getProperty("sk_" + (i+1)))).getImmutable();
        }

        Element num = ct_pie.getImmutable();
        Element den = bp.getGT().newOneElement().getImmutable();

        for (int t = 0; t < 3; t++) {
            Element CT = bp.getG1().newOneElement().getImmutable();
            Element SK = bp.getG1().newOneElement().getImmutable();

            for (int i = 0; i < minI.length; i ++ ) {
                int j = minI[i];
                String attribute = lsss.getRou().get(j);
                Element ct = bp.getG1().newElementFromBytes(Base64.getDecoder().decode(ctProp.getProperty("ct_" + (j+1) + "_" + (t+1)))).getImmutable();
                Element sk = bp.getG1().newElementFromBytes(Base64.getDecoder().decode(skProp.getProperty("sk_" + (t+1) + "_" + attribute))).getImmutable();

                CT = CT.mul(ct).getImmutable();
                SK = SK.mul(sk).getImmutable();
            }
            num = num.mul(bp.pairing(CT, sk0[t])).getImmutable();
            den = den.mul(bp.pairing(SK.mul(sk_pie[t]), ct0[t])).getImmutable();
        }

        Element message = num.div(den).getImmutable();
        return new String(message.toBigInteger().toByteArray());
    }

    public static void encryptFile(String fileName, String outputFileName, String secretString) throws UnsupportedEncodingException {
        fileName = URLDecoder.decode(fileName, StandardCharsets.UTF_8.toString());
        outputFileName = URLDecoder.decode(outputFileName, StandardCharsets.UTF_8.toString());
        secretString = URLDecoder.decode(secretString, StandardCharsets.UTF_8.toString());

        Util.encrypt(fileName, outputFileName, secretString);
    }

    public static void decryptFile(String encryptedFileName, String outputFileName, String secretString) throws IOException {
        encryptedFileName = URLDecoder.decode(encryptedFileName, StandardCharsets.UTF_8.toString());
        outputFileName = URLDecoder.decode(outputFileName, StandardCharsets.UTF_8.toString());
        secretString = URLDecoder.decode(secretString, StandardCharsets.UTF_8.toString());

        Util.decrypt(encryptedFileName, outputFileName, secretString);
    }

    public static void deleteFile(String filePath) {
        Util.deleteFile(filePath);
    }

    public static Element[] randomP(int d, Element s, Pairing bp) {
        Element[] coef = new Element[d];
        coef[0] = s;
        for (int i = 1; i < d; i++) {
            coef[i] = bp.getZr().newRandomElement().getImmutable();
        }
        return coef;
    }

    public static Element qx(Element index, Element[] coef, Pairing bp) {
        Element res = coef[0].getImmutable();
        for (int i = 1; i < coef.length; i++) {
            Element exp = bp.getZr().newElement(i).getImmutable();
            //index一定要使用duplicate复制使用，因为index在每一次循环中都要使用，如果不加duplicte，index的值会发生变化
            res = res.add(coef[i].mul(index.duplicate().powZn(exp)));
        }
        return res;
    }

    public static Element lagrange(Element i, List<Element> s, Element x, Field zr){
        Element result = zr.newOneElement();
        for (Element element : s) {
            if (!i.equals(element)){
                result.mul(x.sub(element).div(i.sub(element)));
            }
        }
        return result.getImmutable();
    }

    public static Element hash(String att, Pairing bp) throws NoSuchAlgorithmException {
        // 使用 SHA-256 计算哈希
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        byte[] hashBytes = md.digest(att.getBytes(StandardCharsets.UTF_8));
        // 将哈希结果映射到 G1 群元素
        return bp.getG1().newElement().setFromHash(hashBytes, 0, hashBytes.length).getImmutable();
    }

    public static void storePropToFile(Properties prop, String fileName) {
        try (FileOutputStream out = new FileOutputStream(fileName)) {
            prop.store(out, null);
        } catch (IOException e) {
            throw new IllegalStateException("无法保存加密参数文件", e);
        }
    }

    public static Properties loadPropFromFile(String fileName) {
        Properties prop = new Properties();
        try (FileInputStream in = new FileInputStream(fileName)) {
            prop.load(in);
        } catch (IOException e) {
            throw new IllegalStateException("无法读取加密参数文件", e);
        }
        return prop;
    }

    public static SecretKey stringToKey(String keyStr) {
        try {
            MessageDigest sha = MessageDigest.getInstance("SHA-256");
            byte[] keyBytes = sha.digest(keyStr.getBytes(StandardCharsets.UTF_8));
            return new SecretKeySpec(keyBytes, 0, 16, "AES");
        } catch (Exception e) {
            Gson gson = new Gson();
            Main.Response response = new Main.Response();
            response.status = "error";
            response.result = e.toString();
            gson.toJson(response);
            return null;
        }
    }

//    public static void basicTest() throws Exception {
//        ArrayList<String> userAttList = new ArrayList<>(Arrays.asList("1", "2", "3", "4", "5"));
//
//        // 树中只能有 AND 或者 OR 节点, 并且为二叉树, 如果有任意门限值节点, 需要新增功能, 暂时未添加. (将任意门限值修改为只存在AND和OR的树)
//        // E∧(((A∧B)∨(C∧D))∨((A∨B)∧(C∨D)))
//        Node[] accessTree = new Node[17];
//        accessTree[0] = new Node(new int[]{2, 2}, new ArrayList<>(Arrays.asList(8, 1)));
//        accessTree[1] = new Node(new int[]{1, 2}, new ArrayList<>(Arrays.asList(2, 5)));
//        accessTree[2] = new Node(new int[]{1, 2}, new ArrayList<>(Arrays.asList(3, 4)));
//        accessTree[3] = new Node(new int[]{2, 2}, new ArrayList<>(Arrays.asList(9, 10)));
//        accessTree[4] = new Node(new int[]{2, 2}, new ArrayList<>(Arrays.asList(11, 12)));
//        accessTree[5] = new Node(new int[]{2, 2}, new ArrayList<>(Arrays.asList(6, 7)));
//        accessTree[6] = new Node(new int[]{1, 2}, new ArrayList<>(Arrays.asList(13, 14)));
//        accessTree[7] = new Node(new int[]{1, 2}, new ArrayList<>(Arrays.asList(15, 16)));
//        accessTree[8] = new Node("5"); // E (assuming E is attribute 5)
//        accessTree[9] = new Node("1"); // A
//        accessTree[10] = new Node("2"); // B
//        accessTree[11] = new Node("3"); // C
//        accessTree[12] = new Node("4"); // D
//        accessTree[13] = new Node("6"); // A
//        accessTree[14] = new Node("7"); // B
//        accessTree[15] = new Node("8"); // C
//        accessTree[16] = new Node("9"); // D
//        Tree tree = new Tree();
//        tree.setNodes(Arrays.asList(accessTree));
//        tree.setRoot(0);
//        tree.generateDFSSequence();
//
//        LSSS lsss = Util.convertTreeToLSSS(tree);
//
//        String dir = "src/main/resources/static/";
//        String pairingParametersFileName = "src/a.properties";
//        String pkFileName = dir + "pk.properties";
//        String mskFileName = dir + "msk.properties";
//        String skFileName = dir + "sk1.properties";
//        String ctFileName = dir + "ct.properties";
//
//        String message = "Hello world!";
//        System.out.println("明文消息:" + message);
//        encrypt(pairingParametersFileName, message, tree, pkFileName, ctFileName);
//
//        String res = decrypt(pairingParametersFileName, tree, ctFileName, skFileName, userAttList, "abc");
//        System.out.println("解密结果:" + res);
//    }

    public static void main(String[] args) throws Exception {
        String dir = "src/main/resources/static/";
        String pairingParametersFileName = "src/a.properties";
        String pkFileName = dir + "pk.properties";
        String mskFileName = dir + "msk.properties";
        String skFileName = dir + "sk.properties";
        String ctFileName = dir + "ct.properties";
//        basicTest();

        Gson gson = new Gson();

        Scanner scanner = new Scanner(System.in, StandardCharsets.UTF_8.name());
        while (scanner.hasNextLine()) {
            Response response = new Response();
            try {
                Request request = gson.fromJson(scanner.nextLine(), Request.class);
                response.id = request.id;
                // 获取方法参数类型列表
                Class<?>[] paramTypes = new Class<?>[request.params.size()];
                for (int i = 0; i < request.params.size(); i++) {
                    Object param = request.params.get(i);
                    if (param instanceof Double) {
                        paramTypes[i] = int.class;
                        request.params.set(i, ((Double) param).intValue());
                    } else {
                        paramTypes[i] = param.getClass();
                    }
                }
                // 反射获取方法
                Method method = Main.class.getMethod(request.method, paramTypes);

                Object result = method.invoke(null, request.params.toArray());
                response.status = "success";
                response.result = result;
                response.id = request.id;
            } catch (Exception e) {
                response.status = "error";
                Throwable cause = e instanceof InvocationTargetException ? e.getCause() : e;
                response.result = cause.getMessage() == null ? cause.toString() : cause.getMessage();
            }
            System.out.println(gson.toJson(response));
        }
    }
}
