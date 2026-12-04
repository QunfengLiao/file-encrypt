package com.medilink.web.serializer;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;
import com.fasterxml.jackson.databind.JsonNode;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;

public class CPABETreeDeserializer extends JsonDeserializer<CPABETree> {
    @Override
    public CPABETree deserialize(JsonParser jsonParser, DeserializationContext deserializationContext) throws IOException, JsonProcessingException {
        JsonNode treeNode = jsonParser.getCodec().readTree(jsonParser);

        CPABETree cpabeTree = new CPABETree();
        cpabeTree.setRoot(treeNode.get("root").asLong());

        // 解析 nodes
        List<CPABENode> nodes = new ArrayList<>();
        JsonNode nodesArray = treeNode.get("nodes");
        for (JsonNode node : nodesArray) {
            CPABENode cpabeNode = new CPABENode();

            // 解析 gate
            if (node.has("gate") && !node.get("gate").isNull()) {
                List<Integer> gateList = new ArrayList<>();
                for (JsonNode gateValue : node.get("gate")) {
                    gateList.add(gateValue.asInt());
                }
                cpabeNode.gate = gateList.stream().mapToInt(i -> i).toArray();
            }

            // 解析 children
            if (node.has("children")) {
                List<Integer> childrenList = new ArrayList<>();
                for (JsonNode childNode : node.get("children")) {
                    childrenList.add(childNode.asInt());
                }
                cpabeNode.children = new ArrayList<>(childrenList);
            }

            cpabeNode.att = node.has("att") ? node.get("att").asText() : null;
            cpabeNode.valid = node.get("valid").asBoolean();
            cpabeNode.father = node.get("father").asInt();

            nodes.add(cpabeNode);
        }
        cpabeTree.setNodes(nodes);

        // 解析 dfsNodesSequence
        List<Long> dfsSequence = new ArrayList<>();
        JsonNode dfsNodes = treeNode.get("dfsNodesSequence");
        for (JsonNode seqNode : dfsNodes) {
            dfsSequence.add(seqNode.asLong());
        }
        cpabeTree.setDfsNodesSequence(dfsSequence);

        return cpabeTree;
    }
}
