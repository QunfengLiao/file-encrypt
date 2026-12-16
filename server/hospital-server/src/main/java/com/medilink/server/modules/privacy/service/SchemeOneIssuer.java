package com.medilink.server.modules.privacy.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.medilink.core.exception.MediLinkBusinessException;
import com.medilink.server.common.config.SystemInitializer;
import com.medilink.server.modules.privacy.entity.MlKeyVersion;
import java.io.IOException;
import java.nio.file.*;
import java.util.List;
import com.medilink.web.privacy.SchemeOneProcess;
import javax.annotation.PreDestroy;
import org.springframework.stereotype.Component;

@Component
public class SchemeOneIssuer {
    private final SchemeOneProcess crypto;
    private final ObjectMapper json;
    private final Path directory = Paths.get(SystemInitializer.DEFAULT_DATA_STORE_PATH, "scheme-one").toAbsolutePath();

    public SchemeOneIssuer(SchemeOneConfig config, ObjectMapper json) {
        this.json = json;
        this.crypto = new SchemeOneProcess(config.getJar(), "ta");
    }

    @PreDestroy
    public void close() { crypto.close(); }

    public String initialize() { return call("authorityId", directory.toString()).asText(); }
    public String currentId() { return call("currentId", directory.toString()).asText(); }
    public JsonNode policyKey(String expected, boolean initialize, List<String> values) {
        return call("policyKey", directory.toString(), expected, initialize, values);
    }

    public JsonNode bundle(MlKeyVersion version, List<List<String>> jobs) {
        if (version.getIssuedAt() == null)
            call("issueBatch", directory.toString(), version.getParamsId(), version.getSubjectRef(), version.getKeyNo(), jobs);
        Path file = directory.resolve("keys").resolve(version.getSubjectRef()).resolve(version.getKeyNo() + ".s1.sk");
        try {
            JsonNode data = json.readTree(file.toFile());
            if (data == null || !"CPABE_S1".equals(data.path("schemeType").asText())
                    || !version.getParamsId().equals(data.path("paramsId").asText())
                    || !version.getSubjectRef().equals(data.path("subjectRef").asText()) || version.getKeyNo() != data.path("keyNo").asLong()
                    || !data.path("appointments").equals(json.valueToTree(jobs)) || data.path("keys").size() != jobs.size())
                throw new MediLinkBusinessException("方案一私钥文件与当前任职登记不一致");
            return data;
        } catch (IOException e) { throw new MediLinkBusinessException("无法读取该版本的方案一私钥文件"); }
    }

    private JsonNode call(String method, Object... args) {
        return crypto.call(method, args);
    }
}
