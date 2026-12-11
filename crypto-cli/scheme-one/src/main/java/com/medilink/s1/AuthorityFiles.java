package com.medilink.s1;

import com.google.gson.Gson;
import java.io.IOException;
import java.nio.channels.FileChannel;
import java.nio.channels.FileLock;
import java.nio.file.*;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/** 可信端持久化一套参数。新增字典值只追加标记，已发出的私钥继续使用同一参数。 */
final class AuthorityFiles {
    private static final Gson JSON = new Gson();

    static SchemeOne.Setup parameters(Path directory, String expectedId, String[][] jobs, boolean initialize) throws IOException {
        Files.createDirectories(directory);
        Path file = directory.resolve("authority.json");
        try (FileChannel channel = FileChannel.open(directory.resolve("authority.lock"), StandardOpenOption.CREATE, StandardOpenOption.WRITE);
             FileLock ignored = channel.lock()) {
            boolean changed = !Files.exists(file);
            if (changed && !initialize) throw new IllegalArgumentException("请恢复原方案一 TA 参数文件");
            SchemeOne.Setup setup = changed ? SchemeOne.setup(new String[0]) : JSON.fromJson(Files.readString(file), SchemeOne.Setup.class);
            setup.masterKey.checkWith(setup.publicKey);
            if (expectedId != null && !expectedId.equals(setup.publicKey.paramsId)) throw new IllegalArgumentException("TA 参数与已登记版本不符");
            for (String[] job : jobs) {
                if (job.length != 3) throw new IllegalArgumentException("一项任职需要医院、科室和职称");
                for (int i = 0; i < job.length; i++) {
                    String attr = SchemeOne.attribute(i, job[i]);
                    if (!setup.masterKey.exponents.containsKey(attr)) {
                        SchemeOne.addAttribute(setup, attr);
                        changed = true;
                    }
                }
            }
            if (changed) {
                Path temp = Files.createTempFile(directory, ".authority-", ".tmp");
                try {
                    Files.writeString(temp, JSON.toJson(setup));
                    Files.move(temp, file, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
                } finally { Files.deleteIfExists(temp); }
            }
            return setup;
        }
    }

    static final class Bundle {
        String schemeType = "CPABE_S1", paramsId, subjectRef;
        long keyNo;
        String[][] appointments;
        List<SchemeOne.DoctorKey> keys = new ArrayList<>();
    }

    static SchemeOne.PublicKey forPolicy(Path directory, String expectedId, boolean initialize, String[] values) throws IOException {
        if (values.length < 3) throw new IllegalArgumentException("共享需要完整的任职条件");
        String[][] jobs = new String[values.length - 2][];
        java.util.Set<String> marks = new java.util.HashSet<>();
        for (int i = 2; i < values.length; i++) {
            jobs[i-2] = new String[]{values[0], values[1], values[i]};
            for (int j = 0; j < 3; j++) marks.add(SchemeOne.attribute(j, jobs[i-2][j]));
        }
        SchemeOne.PublicKey key = parameters(directory, expectedId, jobs, initialize).publicKey;
        key.marks.keySet().retainAll(marks);
        return key;
    }

    static boolean issue(Path directory, String paramsId, String subjectRef, long keyNo, String[][] jobs) throws IOException {
        Path folder = directory.resolve("keys").resolve(UUID.fromString(subjectRef).toString());
        Files.createDirectories(folder);
        Path file = folder.resolve(keyNo + ".s1.sk");
        if (Files.exists(file)) return true; // 服务在登记 issued_at 前核对该版本的文件。
        SchemeOne.Setup setup = parameters(directory, paramsId, jobs, false);
        Bundle bundle = new Bundle();
        bundle.paramsId = paramsId; bundle.subjectRef = subjectRef; bundle.keyNo = keyNo; bundle.appointments = jobs;
        for (String[] job : jobs) bundle.keys.add(SchemeOne.issue(setup.masterKey, job));
        Path temp = Files.createTempFile(folder, ".issue-", ".tmp");
        try {
            Files.writeString(temp, JSON.toJson(bundle));
            Files.move(temp, file, StandardCopyOption.ATOMIC_MOVE);
        } finally { Files.deleteIfExists(temp); }
        return true;
    }
}
