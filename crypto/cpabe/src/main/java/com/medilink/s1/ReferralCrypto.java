package com.medilink.s1;

import com.google.gson.Gson;
import com.google.gson.JsonArray;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

/** 按进程角色执行转诊命令。 */
public final class ReferralCrypto {
    private static final Gson JSON = new Gson();

    private ReferralCrypto() {}

    private static <T> T arg(JsonArray args, int index, Class<T> type) {
        return JSON.fromJson(args.get(index), type);
    }

    private static String text(JsonArray args, int index) { return args.get(index).getAsString(); }

    private static Integer titleRow(JsonArray args) { return args.size() > 2 ? arg(args, 2, Integer.class) : null; }

    public static Object run(String role, String method, JsonArray a) throws IOException {
        switch (role + "/" + method) {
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
                ReportArchive.saveNew(text(a, 3), sealed.body);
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
                ReportArchive.saveNew(text(a, 5), result);
                return true;
            default:
                throw new IllegalArgumentException("当前进程不提供此操作");
        }
    }
}
