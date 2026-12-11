package com.medilink.server.common.config;

import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.medilink.core.utils.IdUtil;
import com.medilink.core.utils.PasswordUtil;
import com.medilink.server.modules.privacy.service.SchemeOneConfig;
import com.medilink.server.modules.user.admin.service.AdminService;
import com.medilink.server.modules.user.context.UserRegisterContext;
import com.medilink.server.modules.user.entity.MlAttribute;
import com.medilink.server.modules.user.entity.MlUser;
import com.medilink.server.modules.user.entity.MlUserAttribute;
import com.medilink.server.modules.user.service.IAttributeService;
import com.medilink.server.modules.user.service.IUserService;
import com.medilink.server.modules.user.service.IUserAttributeService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.annotation.Profile;
import org.springframework.context.event.EventListener;
import org.springframework.core.annotation.Order;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.io.InputStream;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;

/** Synthetic clinical identities, exclusively for the isolated local profile. */
@Component
@Profile("local")
@RequiredArgsConstructor
@Slf4j
public class LocalDemoInitializer {
    private final AdminService adminService;
    private final IUserService userService;
    private final IAttributeService attributeService;
    private final IUserAttributeService userAttributeService;
    private final ObjectMapper objectMapper;
    private final SchemeOneConfig schemeOne;

    @Value("${medilink.local-demo-password}")
    private String demoPassword;

    @EventListener(ApplicationReadyEvent.class)
    @Order(1)
    @Transactional(rollbackFor = Exception.class)
    public void initialize() throws Exception {
        try (InputStream input = new ClassPathResource("demo/medical-demo.json").getInputStream()) {
            JsonNode catalog = objectMapper.readTree(input);
            for (JsonNode item : catalog.get("attributes")) ensureAttribute(item);
            for (JsonNode item : catalog.get("users")) ensureUser(item);
            if (schemeOne.getAdminHospitals().isEmpty()) {
                schemeOne.getAdminHospitals().put(findUser("medadmin").getUserId(),
                        java.util.Collections.singletonList(catalog.get("hospitals").get(0).asText()));
            }
            log.info("Medical demo identities ready: {} accounts, {} attributes; all fictional.",
                    catalog.get("users").size(), catalog.get("attributes").size());
        }
    }

    private void ensureAttribute(JsonNode item) {
        Long id = item.get("id").asLong();
        MlAttribute attribute = attributeService.getById(id);
        if (attribute != null) {
            // Migrate only the three known educational seeds, preserving their IDs and old ciphertext references.
            if (item.has("legacyName") && item.get("legacyName").asText().equals(attribute.getAttributeName())
                    && item.get("legacyValue").asText().equals(attribute.getAttributeValue())) {
                attribute.setAttributeName(item.get("name").asText());
                attribute.setAttributeValue(item.get("value").asText());
                if (!attributeService.updateById(attribute)) throw new IllegalStateException("Cannot migrate demo attribute");
            }
            return; // Keep subsequent administrator edits on restart.
        }
        attribute = new MlAttribute();
        attribute.setAttributeId(id);
        attribute.setAttributeName(item.get("name").asText());
        attribute.setAttributeValue(item.get("value").asText());
        attribute.setCreateUser(0L);
        attribute.setCreateTime(new Date());
        if (!attributeService.save(attribute)) throw new IllegalStateException("Cannot create medical attribute");
    }

    private void ensureUser(JsonNode item) {
        String username = item.get("username").asText();
        if (findUser(username) != null) return; // Never reset an existing account's password or attributes.
        List<String> ids = new ArrayList<>();
        for (JsonNode id : item.get("attributes")) ids.add(IdUtil.encrypt(id.asLong()));
        MlUser legacy = item.has("legacyUsername") ? findUser(item.get("legacyUsername").asText()) : null;
        if (legacy != null) {
            // Preserve the user ID, password, owned files and existing shares.
            legacy.setUsername(username);
            legacy.setUpdateTime(new Date());
            if (!userService.updateById(legacy)) throw new IllegalStateException("Cannot migrate demo account");
            userAttributeService.remove(new QueryWrapper<MlUserAttribute>().eq("user_id", legacy.getUserId()));
            for (JsonNode id : item.get("attributes")) {
                MlUserAttribute relation = new MlUserAttribute();
                relation.setUserId(legacy.getUserId());
                relation.setAttributeRealId(id.asLong());
                relation.setCreateUser(0L);
                relation.setCreateTime(new Date());
                if (!userAttributeService.save(relation)) throw new IllegalStateException("Cannot migrate demo membership");
            }
            return; // Login reissues the SK using the actual password and current attributes.
        }
        UserRegisterContext context = new UserRegisterContext();
        context.setUsername(username);
        context.setRole(item.get("role").asText());
        context.setAttributeID(ids);
        adminService.register(context);
        MlUser user = context.getEntity();
        user.setPassword(PasswordUtil.encryptPassword(user.getSalt(), demoPassword));
        if (!userService.updateById(user)) throw new IllegalStateException("Cannot set demo password");
    }

    private MlUser findUser(String username) {
        return userService.getOne(new QueryWrapper<MlUser>().eq("username", username));
    }
}
