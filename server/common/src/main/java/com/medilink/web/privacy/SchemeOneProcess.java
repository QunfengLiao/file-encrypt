package com.medilink.web.privacy;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.medilink.core.exception.MediLinkBusinessException;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.Paths;
import java.util.concurrent.*;
import static com.medilink.web.privacy.SignedPackage.JSON;

/** 每个服务复用一个空闲的本角色密码进程。并发请求各自独占输入输出。 */
public final class SchemeOneProcess implements AutoCloseable {
    private final String jar, role;
    private final ExecutorService io;
    private Worker idle;

    public SchemeOneProcess(String jar, String role) {
        this.jar = jar;
        this.role = role;
        this.io = Executors.newCachedThreadPool(task -> {
            Thread thread = new Thread(task, "medilink-s1-" + role);
            thread.setDaemon(true);
            return thread;
        });
    }

    private static final class Worker {
        final Process child;
        final BufferedReader replies;
        final BufferedWriter requests;

        Worker(String jar, String role) throws IOException {
            String home = System.getenv("MEDILINK_S1_JAVA_HOME");
            String java = home == null ? "java" : Paths.get(home, "bin", "java").toString();
            child = new ProcessBuilder(java, "-Dfile.encoding=UTF-8", "-jar", jar, role)
                    .redirectError(new File(File.separatorChar == '\\' ? "NUL" : "/dev/null")).start();
            replies = new BufferedReader(new InputStreamReader(child.getInputStream(), StandardCharsets.UTF_8));
            requests = new BufferedWriter(new OutputStreamWriter(child.getOutputStream(), StandardCharsets.UTF_8));
        }

        JsonNode exchange(ObjectNode request) throws IOException {
            requests.write(JSON.writeValueAsString(request));
            requests.newLine();
            requests.flush();
            String line = replies.readLine();
            if (line == null) throw new EOFException();
            return JSON.readTree(line);
        }

        void stop() { child.destroyForcibly(); }
    }

    private synchronized Worker borrow() throws IOException {
        Worker worker = idle;
        idle = null;
        return worker != null && worker.child.isAlive() ? worker : new Worker(jar, role);
    }

    private synchronized void release(Worker worker) {
        if (idle == null && !io.isShutdown()) idle = worker;
        else worker.stop();
    }

    public JsonNode call(String method, Object... args) {
        ObjectNode request = JSON.createObjectNode().put("id", 1).put("method", method);
        request.set("params", JSON.valueToTree(args));
        Worker worker;
        try {
            worker = borrow();
        } catch (IOException e) {
            throw new MediLinkBusinessException("无法启动密码程序");
        }
        boolean replied = false;
        try {
            Future<JsonNode> exchange = io.submit(() -> worker.exchange(request));
            JsonNode reply = exchange.get(60, TimeUnit.SECONDS);
            replied = true;
            if (!"success".equals(reply.path("status").asText()))
                throw new MediLinkBusinessException(method.startsWith("s2.")
                        ? "未通过病历核验，请检查授权条件、版本和密钥" : "方案一密码运算失败，请核对参数和密钥版本");
            return reply.get("result");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new MediLinkBusinessException("密码运算已中断，可重新调阅");
        } catch (ExecutionException | TimeoutException | RejectedExecutionException e) {
            throw new MediLinkBusinessException("密码程序未完成，请重试");
        } finally {
            if (replied) release(worker);
            else worker.stop();
        }
    }

    @Override
    public synchronized void close() {
        io.shutdownNow();
        if (idle != null) idle.stop();
        idle = null;
    }
}
