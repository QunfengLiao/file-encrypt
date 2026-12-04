//package com.example;
//
//import com.google.gson.Gson;
//import com.google.gson.JsonSyntaxException;
//import com.google.gson.internal.LinkedTreeMap;
//import it.unisa.dia.gas.jpbc.Element;
//import it.unisa.dia.gas.jpbc.Field;
//import it.unisa.dia.gas.jpbc.Pairing;
//import it.unisa.dia.gas.plaf.jpbc.pairing.PairingFactory;
//
//import java.io.FileInputStream;
//import java.io.FileOutputStream;
//import java.io.IOException;
//import java.lang.reflect.Method;
//import java.math.BigInteger;
//import java.nio.charset.StandardCharsets;
//import java.security.MessageDigest;
//import java.security.NoSuchAlgorithmException;
//import java.util.*;
//
//public class Main_BSW {
//    private static final String DEFAULT_PROPERTIES_FILE_NAME = "default.properties";
//
//    static class Request {
//        String method;
//        List<Object> params;
//        Integer id;
//    }
//
//    static class Response {
//        String status;
//        Object result;
//        Integer id;
//    }
//
//    public static void encrypt(String pairingParametersFileName, String messageString, LinkedTreeMap tree,
//                               String pkFileName, String ctFileName) throws NoSuchAlgorithmException {
//        Gson gson = new Gson();
//        Tree accessTree = new Tree();
//        try {
//            accessTree = gson.fromJson(String.valueOf(tree), Tree.class);
//        } catch (JsonSyntaxException e) {
//            Response response = new Response();
//            response.status = "error";
//            response.result = e.toString();
//            gson.toJson(response);
//        }
//
//        Pairing bp = PairingFactory.getPairing(pairingParametersFileName);
//        Properties pkProp = loadPropFromFile(pkFileName);
//
//        Element egg_a = bp.getGT().newElementFromBytes(Base64.getDecoder().decode(pkProp.getProperty("egg_alpha"))).getImmutable();
//        Element h = bp.getG1().newElementFromBytes(Base64.getDecoder().decode(pkProp.getProperty("h"))).getImmutable();
//        Element g = bp.getG1().newElementFromBytes(Base64.getDecoder().decode(pkProp.getProperty("g"))).getImmutable();
//
//        Node root = accessTree.getNodes().get(accessTree.getRoot());
//        //根节点的秘密数
//        Element s = bp.getZr().newRandomElement().getImmutable();
//        root.secretShare = s;
//
//        Properties ctProp = new Properties();
//        //1.设置密文第一部分
//        Element message = bp.getGT().newElement().set(new BigInteger(messageString.getBytes()));
//        Element C_ware = (message.mul(egg_a.powZn(s).getImmutable())).getImmutable();
//        ctProp.setProperty("C_ware", Base64.getEncoder().withoutPadding().encodeToString(C_ware.toBytes()));
//
//        //2.设置密文第二部分
//        Element c = h.powZn(s).getImmutable();
//        ctProp.setProperty("C", Base64.getEncoder().withoutPadding().encodeToString(c.toBytes()));
//
//        //3.递归设置子节点
//        compute(accessTree, root, g, ctProp, pairingParametersFileName);
//
//        storePropToFile(ctProp, ctFileName);
//    }
//
//    public static String decrypt(String pairingParametersFileName, LinkedTreeMap tree, String ctFileName, String skFileName,
//                                  ArrayList<String> attributes, String secretString) {
//        Gson gson = new Gson();
//        Tree accessTree = new Tree();
//        try {
//            accessTree = gson.fromJson(String.valueOf(tree), Tree.class);
//        } catch (JsonSyntaxException e) {
//            Response response = new Response();
//            response.status = "error";
//            response.result = e.toString();
//            gson.toJson(response);
//        }
//
//        Pairing bp = PairingFactory.getPairing(pairingParametersFileName);
//
//        decryptFile(skFileName, DEFAULT_PROPERTIES_FILE_NAME, secretString);
//        Properties skProp = loadPropFromFile(DEFAULT_PROPERTIES_FILE_NAME);
//        deleteFile(DEFAULT_PROPERTIES_FILE_NAME);
//
//        Properties ctProp = loadPropFromFile(ctFileName);
//        Element decryptNode = decryptNode(skProp, ctProp, accessTree, accessTree.getNodes().get(accessTree.getRoot()), attributes, bp);
//        if (decryptNode != null) {
//            Element D = bp.getG1().newElementFromBytes(Base64.getDecoder().decode(skProp.getProperty("D"))).getImmutable();
//            Element C = bp.getG1().newElementFromBytes(Base64.getDecoder().decode(ctProp.getProperty("C"))).getImmutable();
//            Element c_wave = bp.getGT().newElementFromBytes(Base64.getDecoder().decode(ctProp.getProperty("C_ware"))).getImmutable();
//            Element message = c_wave.div(bp.pairing(C, D).div(decryptNode));
//            return new String(message.toBigInteger().toByteArray());
//        }
//        return null;
//    }
//
//    public static void encryptFile(String fileName, String outputFileName, String secretString) {
//        Util.encrypt(fileName, outputFileName, secretString);
//    }
//
//    public static void decryptFile(String encryptedFileName, String outputFileName, String secretString) {
//        Util.decrypt(encryptedFileName, outputFileName, secretString);
//    }
//
//    public static void deleteFile(String filePath) {
//        Util.deleteFile(filePath);
//    }
//
//    private static void compute(Tree accessTree, Node node, Element g, Properties ctProp, String pairingParametersFileName) throws NoSuchAlgorithmException {
//        Pairing bp = PairingFactory.getPairing(pairingParametersFileName);
//
//        Element secretNumber = node.secretShare;
//        if (!node.isLeaf()) {
//            //节点选择的多项式
//            Element[] coef = randomP(node.gate[0], secretNumber, bp);
//            for (int child : node.children) {
//                Node childNode = accessTree.getNodes().get(child);
//                childNode.secretShare = qx(bp.getZr().newElement(child), coef, bp);
//                //递归去设置子节点
//                compute(accessTree, childNode, g, ctProp, pairingParametersFileName);
//            }
//        }
//
//        //节点是叶节点
//        if (node.isLeaf()) {
//            //属性
//            String attribute = node.att;
//
//            Element c_y = (g.powZn(node.secretShare)).getImmutable();
//            Element c_y_pie = (hash(
//                    attribute, bp
//            ).powZn(node.secretShare)).getImmutable();
//            ctProp.setProperty("C" + attribute, Base64.getEncoder().withoutPadding().encodeToString(c_y.toBytes()));
//            ctProp.setProperty("Cpie" + attribute, Base64.getEncoder().withoutPadding().encodeToString(c_y_pie.toBytes()));
//        }
//    }
//
//    public static Element decryptNode(Properties skProp, Properties ctProp, Tree accessTree, Node node, List<String> attributes, Pairing bp) {
//        //叶子节点
//        if (node.isLeaf()) {
//            String attribute = node.att;
//            if (attributes.contains(attribute)) {
//                Element cy = bp.getG1().newElementFromBytes(Base64.getDecoder().decode(ctProp.getProperty("C" + attribute))).getImmutable();
//                Element cyPie = bp.getG1().newElementFromBytes(Base64.getDecoder().decode(ctProp.getProperty("Cpie" + attribute))).getImmutable();
//                Element dj = bp.getG1().newElementFromBytes(Base64.getDecoder().decode(skProp.getProperty("D" + attribute)));
//                Element djPie = bp.getG1().newElementFromBytes(Base64.getDecoder().decode(skProp.getProperty("Dpie" + attribute)));
//                return bp.pairing(dj, cy).div(bp.pairing(djPie, cyPie)).getImmutable();
//            } else {
//                return null;
//            }
//        } else {
//            //内部节点
//            int threshold = node.gate[0];
//            int satisfyCount = 0;
//
//            //重建
//            Map<Element, Element> indexFzMap = new HashMap<>();
//            for (int child : node.children) {
//                Element decryptNode = decryptNode(skProp, ctProp, accessTree, accessTree.getNodes().get(child), attributes, bp);
//                if (decryptNode != null) {
//                    satisfyCount++;
//                    Element index = bp.getZr().newElement(child).getImmutable();
//                    indexFzMap.put(index, decryptNode);
//                }
//            }
////            System.out.println("satisfyCount:" + node + " " + satisfyCount);
//            if (satisfyCount < threshold) {
//                return null;
//            }
//
//            Element result = bp.getGT().newOneElement();
//            Element zero = bp.getZr().newZeroElement().getImmutable();
//            List<Element> Sx = new ArrayList<>(indexFzMap.keySet());
//            for (Map.Entry<Element, Element> entry : indexFzMap.entrySet()) {
//                Element curIndex = entry.getKey();
//                Element curFz = entry.getValue();
//                Element powZn = lagrange(curIndex, Sx, zero, bp.getZr());
//                result.mul((curFz.powZn(powZn)));
//            }
//            return result.getImmutable();
//        }
//    }
//
//    public static Element[] randomP(int d, Element s, Pairing bp) {
//        Element[] coef = new Element[d];
//        coef[0] = s;
//        for (int i = 1; i < d; i++) {
//            coef[i] = bp.getZr().newRandomElement().getImmutable();
//        }
//        return coef;
//    }
//
//    public static Element qx(Element index, Element[] coef, Pairing bp) {
//        Element res = coef[0].getImmutable();
//        for (int i = 1; i < coef.length; i++) {
//            Element exp = bp.getZr().newElement(i).getImmutable();
//            //index一定要使用duplicate复制使用，因为index在每一次循环中都要使用，如果不加duplicte，index的值会发生变化
//            res = res.add(coef[i].mul(index.duplicate().powZn(exp)));
//        }
//        return res;
//    }
//
//    public static Element lagrange(Element i, List<Element> s, Element x, Field zr){
//        Element result = zr.newOneElement();
//        for (Element element : s) {
//            if (!i.equals(element)){
//                result.mul(x.sub(element).div(i.sub(element)));
//            }
//        }
//        return result.getImmutable();
//    }
//
//    public static Element hash(String att, Pairing bp) throws NoSuchAlgorithmException {
//        // 使用 SHA-256 计算哈希
//        MessageDigest md = MessageDigest.getInstance("SHA-256");
//        byte[] hashBytes = md.digest(att.getBytes(StandardCharsets.UTF_8));
//        // 将哈希结果映射到 G1 群元素
//        return bp.getG1().newElement().setFromHash(hashBytes, 0, hashBytes.length).getImmutable();
//    }
//
//    public static void storePropToFile(Properties prop, String fileName) {
//        try (FileOutputStream out = new FileOutputStream(fileName)) {
//            prop.store(out, null);
//        } catch (IOException e) {
//            e.printStackTrace();
//            System.out.println(fileName + " save failed!");
//            System.exit(-1);
//        }
//    }
//
//    public static Properties loadPropFromFile(String fileName) {
//        Properties prop = new Properties();
//        try (FileInputStream in = new FileInputStream(fileName)) {
//            prop.load(in);
//        } catch (IOException e) {
//            e.printStackTrace();
//            System.out.println(fileName + " load failed!");
//            System.exit(-1);
//        }
//        return prop;
//    }
//
////    public static void basicTest() throws Exception {
////        List<String> userAttList = Arrays.asList("1", "2", "3", "4");
////        String dir = "src/main/resources/static/";
////        String pairingParametersFileName = "src/a.properties";
////        String pkFileName = dir + "pk.properties";
////        String mskFileName = dir + "msk.properties";
////        String skFileName = dir + "sk1.properties";
////        String ctFileName = dir + "ct.properties";
////
////        Node[] accessTree = new Node[5];
////        accessTree[0] = new Node(new int[]{4, 4}, Arrays.asList(1, 2, 3, 4));
////        accessTree[1] = new Node("1");
////        accessTree[2] = new Node("2");
////        accessTree[3] = new Node("3");
////        accessTree[4] = new Node("4");
////        Tree tree = new Tree();
////        tree.setNodes(Arrays.asList(accessTree));
////        tree.setRoot(0);
//////        tree.generateDFSSequence();
////
//////        setup(pairingParametersFileName, pkFileName, mskFileName);
//////        keygen(pairingParametersFileName, userAttList, pkFileName, mskFileName, skFileName);
////
////        int arraySize = 10; // 设置所需大小
////
////        // 创建Element数组
//////        Element[] message = new Element[arraySize];
////
////        // 初始化第0个元素为GT中的随机元素
////        String message = "hello world!!";
//////        Element message = PairingFactory.getPairing(pairingParametersFileName).getGT().newRandomElement().getImmutable();
////        System.out.println("明文消息:" + message);
////        encrypt(pairingParametersFileName, message, tree, pkFileName, ctFileName);
////
////        String res = decrypt(pairingParametersFileName, tree, ctFileName, skFileName, userAttList, "abc");
////        System.out.println("解密结果:" + res);
////    }
//    public static void basicTest() throws Exception {
//        int[] userAttList = {1, 2, 3, 4, 5};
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
//
//
//        LSSS lsss = Util.convertTreeToLSSS(accessTree);
//
//        String dir = "BSW-ABE/data/";
//        String pairingParametersFileName = "BSW-ABE/a.properties";
//        String pkFileName = dir + "pk.properties";
//        String mskFileName = dir + "msk.properties";
//        String skFileName = dir + "sk.properties";
//        String ctFileName = dir + "ct.properties";
//
//        setup(pairingParametersFileName, pkFileName, mskFileName);
//        keygen(pairingParametersFileName, userAttList, mskFileName, skFileName);
//
//        Element message = PairingFactory.getPairing(pairingParametersFileName).getGT().newRandomElement().getImmutable();
//        System.out.println("明文消息:" + message);
//        encrypt(pairingParametersFileName, message, lsss, pkFileName, ctFileName);
//
//        Element res = Decrypt(pairingParametersFileName, ctFileName, skFileName, lsss, userAttList);
//        System.out.println("解密结果:" + res);
//    }
//
//    public static void main(String[] args) throws Exception {
//        String dir = "src/main/resources/static/";
//        String pairingParametersFileName = "src/a.properties";
//        String pkFileName = dir + "pk.properties";
//        String mskFileName = dir + "msk.properties";
//        String skFileName = dir + "sk.properties";
//        String ctFileName = dir + "ct.properties";
////        basicTest();
//
//        Gson gson = new Gson();
//
//        Scanner scanner = new Scanner(System.in);
//        while (scanner.hasNextLine()) {
//            Response response = new Response();
//            Request request = gson.fromJson(scanner.nextLine(), Request.class);
////            System.out.println("调用方法：" + request.method + " " + Arrays.toString(request.params.toArray()));
//            try {
//                // 获取方法参数类型列表
//                Class<?>[] paramTypes = new Class<?>[request.params.size()];
//                for (int i = 0; i < request.params.size(); i++) {
//                    Object param = request.params.get(i);
//                    if (param instanceof Double) {
//                        paramTypes[i] = int.class;
//                        request.params.set(i, ((Double) param).intValue());
//                    } else {
//                        paramTypes[i] = param.getClass();
//                    }
//                }
//                // 反射获取方法
//                Method method = Main_BSW.class.getMethod(request.method, paramTypes);
//
//                Object result = method.invoke(null, request.params.toArray());
//                response.status = "success";
//                response.result = result;
//                response.id = request.id;
//            } catch (Exception e) {
//                response.status = "error";
//                response.result = e.toString();
//                response.id = request.id;
//            }
//            System.out.println(gson.toJson(response));
//        }
//    }
//}
