package com.medilink.cli;

import com.google.gson.Gson;
import com.google.gson.JsonArray;
import com.google.gson.JsonParseException;
import com.medilink.abe.Groups;
import com.medilink.s1.ReferralCrypto;
import com.medilink.s2.ArchiveCrypto;
import java.io.*;
import java.nio.charset.StandardCharsets;

/** 复用桌面端逐行 JSON 协议，每个进程按启动角色提供相应操作。 */
public final class AbeCli {
    private static final Gson JSON = new Gson();

    private static class Request { Integer id; String method; JsonArray params; }
    private static class Response { Integer id; String status; Object result; int pairings; }

    private static Object dispatch(String role, Request request) throws IOException {
        JsonArray a = request.params;
        if (request.method.startsWith("s2.")) {
            try {
                return ArchiveCrypto.run(role, request.method.substring(3), a);
            } catch (RuntimeException e) {
                throw new IllegalArgumentException("归档核验失败，请核对病历版本、授权条件和密钥");
            }
        }
        return ReferralCrypto.run(role, request.method, a);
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
                response.status = "error"; response.result = "密码程序请求格式不正确";
            } catch (IllegalArgumentException e) {
                response.status = "error"; response.result = e.getMessage();
            }
            response.pairings = Groups.pairingCount() - before;
            output.println(JSON.toJson(response));
        }
    }
}
