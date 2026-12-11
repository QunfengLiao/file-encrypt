package com.medilink.web.privacy;

import com.fasterxml.jackson.databind.JsonNode;
import com.medilink.core.exception.MediLinkBusinessException;
import org.springframework.http.*;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

/** 两端的内部请求使用独立服务凭据，医生的登录令牌只交给可信端。 */
public final class PrivacyPeer {
    public static final String HEADER = "X-MediLink-Service";
    private final String endpoint, secret;
    private final RestTemplate http;

    public PrivacyPeer(String endpoint, String secret) {
        this.endpoint = endpoint;
        this.secret = secret;
        SimpleClientHttpRequestFactory request = new SimpleClientHttpRequestFactory();
        request.setConnectTimeout(4000);
        request.setReadTimeout(15000);
        http = new RestTemplate(request);
    }

    public void authenticate(String supplied) {
        SignedPackage.require(
                secret != null
                        && !secret.isEmpty()
                        && supplied != null
                        && MessageDigest.isEqual(
                                secret.getBytes(StandardCharsets.UTF_8),
                                supplied.getBytes(StandardCharsets.UTF_8)),
                "需要服务身份");
    }

    public JsonNode post(String path, JsonNode input) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set(HEADER, secret);
        try {
            JsonNode reply =
                    http.postForObject(
                            endpoint + path, new HttpEntity<>(input, headers), JsonNode.class);
            SignedPackage.require(
                    reply != null && reply.path("code").asInt(-1) == 0,
                    reply == null ? "对端服务没有返回结果" : reply.path("message").asText("对端拒绝本次请求"));
            return reply.path("data");
        } catch (RestClientException e) {
            throw new MediLinkBusinessException("暂时无法核对对端服务，请重试");
        }
    }
}
