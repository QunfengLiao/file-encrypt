package com.medilink.s1;

import com.google.gson.Gson;
import com.google.gson.JsonArray;
import com.google.gson.JsonParseException;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

/** 复用桌面端逐行 JSON 协议，每个进程按启动角色提供相应操作。 */
public final class SchemeOneCli {
    private static final Gson JSON = new Gson();

    private static class Request { Integer id; String method; JsonArray params; }
    private static class Response { Integer id; String status; Object result; int pairings; }

    private static <T> T arg(JsonArray args, int index, Class<T> type) {
        return JSON.fromJson(args.get(index), type);
    }

    private static String text(JsonArray args, int index) { return args.get(index).getAsString(); }

    private static Integer titleRow(JsonArray args) { return args.size() > 2 ? arg(args, 2, Integer.class) : null; }

    static void saveNew(String name, byte[] content) throws IOException {
        Path target = Path.of(name).toAbsolutePath();
        Path temp = Files.createTempFile(target.getParent(), ".s1-", ".tmp");
        try {
            Files.write(temp, content);
            Files.move(temp, target);
        } finally {
            Files.deleteIfExists(temp);
        }
    }

    private static Object dispatch(String role, Request request) throws IOException {
        JsonArray a = request.params;
        if (request.method.startsWith("s2.")) {
            try {
                return com.medilink.s2.ArchiveCrypto.run(role, request.method.substring(3), a);
            } catch (RuntimeException e) {
                throw new IllegalArgumentException("归档核验失败，请核对病历版本、授权条件和密钥");
            }
        }
        switch (role + "/" + request.method) {
            case "ta/setup":
                return SchemeOne.setup(arg(a, 0, String[].class));
            case "ta/issue":
                return SchemeOne.issue(arg(a, 0, SchemeOne.MasterKey.class), arg(a, 1, String[].class));
            case "ta/authorityId":
                return AuthorityFiles.parameters(Path.of(text(a, 0)), null, new String[0][], true).publicKey.paramsId;
            case "ta/publicKey":
                return AuthorityFiles.parameters(Path.of(text(a, 0)), null, new String[0][], false).publicKey;
            case "ta/currentId":
                return AuthorityFiles.parameters(Path.of(text(a, 0)), null, new String[0][], false).publicKey.paramsId;
            case "ta/policyKey":
                return AuthorityFiles.forPolicy(Path.of(text(a, 0)), a.get(1).isJsonNull() ? null : text(a, 1),
                        a.get(2).getAsBoolean(), arg(a, 3, String[].class));
            case "ta/issueBatch":
                return AuthorityFiles.issue(Path.of(text(a, 0)), text(a, 1), text(a, 2), a.get(3).getAsLong(), arg(a, 4, String[][].class));
            case "client/reportHash":
                return ReportArchive.files(arg(a, 0, String[].class), null);
            case "client/sealReport":
                return ReportArchive.seal(arg(a,0,SchemeOne.PublicKey.class),arg(a,1,String[].class),
                        arg(a,2,String[].class),a.get(3).getAsJsonObject(),text(a,4),Path.of(text(a,5)));
            case "client/encrypt":
                SchemeOne.Sealed sealed = SchemeOne.encrypt(arg(a, 0, SchemeOne.PublicKey.class),
                        arg(a, 1, String[].class), Files.readAllBytes(Path.of(text(a, 2))));
                saveNew(text(a, 3), sealed.body);
                return sealed;
            case "client/precheckToken":
                return SchemeOne.precheckToken(arg(a, 0, SchemeOne.DoctorKey.class));
            case "cloud/precheck":
                return SchemeOne.precheck(arg(a, 0, SchemeOne.Header.class), arg(a, 1, SchemeOne.Token.class), titleRow(a));
            case "client/verify":
                return SchemeOne.verify(arg(a, 0, SchemeOne.Verification.class), text(a, 1), text(a, 2));
            case "client/decryptToken":
                return SchemeOne.decryptToken(arg(a, 0, SchemeOne.DoctorKey.class));
            case "cloud/transform":
                return SchemeOne.transform(arg(a, 0, SchemeOne.Header.class), arg(a, 1, SchemeOne.Token.class), titleRow(a));
            case "client/open":
                byte[] result = SchemeOne.open(arg(a, 0, SchemeOne.Header.class),
                        arg(a, 1, SchemeOne.Verification.class), text(a, 2), text(a, 3),
                        Files.readAllBytes(Path.of(text(a, 4))));
                saveNew(text(a, 5), result);
                return true;
            default:
                throw new IllegalArgumentException("当前进程不提供此操作");
        }
    }

    public static void main(String[] args) throws IOException {
        if (args.length != 1 || !java.util.Set.of("ta", "client", "cloud").contains(args[0]))
            throw new IllegalArgumentException("启动参数为 ta、client 或 cloud");
        BufferedReader input = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8));
        PrintWriter output = new PrintWriter(new OutputStreamWriter(System.out, StandardCharsets.UTF_8), true);
        for (String line; (line = input.readLine()) != null;) {
            Response response = new Response();
            int before = Groups.pairingCount();
            try {
                Request request = JSON.fromJson(line, Request.class);
                response.id = request.id;
                response.result = dispatch(args[0], request);
                response.status = "success";
            } catch (IOException e) {
                response.status = "error"; response.result = "无法读写文件，请检查输入路径和输出文件是否已存在";
            } catch (JsonParseException | IllegalStateException | NullPointerException | IndexOutOfBoundsException e) {
                response.status = "error"; response.result = "方案一请求格式不正确";
            } catch (IllegalArgumentException e) {
                response.status = "error"; response.result = e.getMessage();
            }
            response.pairings = Groups.pairingCount() - before;
            output.println(JSON.toJson(response));
        }
    }
}
