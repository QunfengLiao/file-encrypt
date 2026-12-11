package com.medilink.server.modules.privacy.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.*;
import com.medilink.core.utils.IdUtil;
import com.medilink.server.modules.privacy.po.GrantPO;
import com.medilink.server.modules.user.entity.MlAttribute;
import com.medilink.server.modules.user.service.IAttributeService;
import java.nio.charset.StandardCharsets;
import java.util.*;
import static com.medilink.web.privacy.SignedPackage.*;

/** 任职字典的 ID 用于去重，发布时的名称和值供发起人回看。 */
final class GrantPolicy {
    final ObjectNode tree = JSON.createObjectNode().put("op", "AND");
    final String fingerprint;
    final List<String> values = new ArrayList<>();

    GrantPolicy(GrantPO in, IAttributeService dictionary) {
        require(
                in.getHospitalId() != null
                        && in.getDepartmentId() != null
                        && in.getTitleIds() != null
                        && !in.getTitleIds().isEmpty(),
                "请选择医院、科室和至少一个具体职称");
        long hospital = IdUtil.decrypt(in.getHospitalId()),
                department = IdUtil.decrypt(in.getDepartmentId());
        SortedSet<Long> titles = new TreeSet<>();
        for (String id : in.getTitleIds()) {
            require(id != null, "职称无效");
            titles.add(IdUtil.decrypt(id));
        }
        ArrayNode children = tree.putArray("children");
        children.add(leaf(dictionary, hospital, "医院"));
        children.add(leaf(dictionary, department, "科室"));
        ArrayNode options = children.addObject().put("op", "OR").putArray("children");
        StringBuilder ids = new StringBuilder().append(hospital).append('/').append(department);
        for (Long id : titles) {
            options.add(leaf(dictionary, id, "职称"));
            ids.append('/').append(id);
        }
        fingerprint = hash(ids.toString().getBytes(StandardCharsets.US_ASCII));
    }

    private JsonNode leaf(IAttributeService dictionary, long id, String name) {
        MlAttribute a = dictionary.getById(id);
        require(a != null && name.equals(a.getAttributeName()), "所选条件不在当前任职字典中");
        values.add(a.getAttributeValue());
        return JSON.createObjectNode()
                .put("id", IdUtil.encrypt(id))
                .put("name", name)
                .put("value", a.getAttributeValue());
    }
}
