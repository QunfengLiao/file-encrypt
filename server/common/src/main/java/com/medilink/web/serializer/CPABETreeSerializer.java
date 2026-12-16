package com.medilink.web.serializer;

import com.fasterxml.jackson.core.JsonGenerator;
import com.fasterxml.jackson.databind.JsonSerializer;
import com.fasterxml.jackson.databind.SerializerProvider;

import java.io.IOException;
import java.util.List;

public class CPABETreeSerializer extends JsonSerializer<CPABETree> {
    @Override
    public void serialize(CPABETree cpabeTree, JsonGenerator jsonGenerator, SerializerProvider serializerProvider) throws IOException {
        jsonGenerator.writeStartObject();

        jsonGenerator.writeNumberField("root", cpabeTree.getRoot());

        jsonGenerator.writeArrayFieldStart("nodes");
        for (CPABENode node : cpabeTree.getNodes()) {
            jsonGenerator.writeStartObject();

            if (node.gate != null) {
                jsonGenerator.writeArrayFieldStart("gate");
                for (int g : node.gate) {
                    jsonGenerator.writeNumber(g);
                }
                jsonGenerator.writeEndArray();
            } else {
                jsonGenerator.writeNullField("gate");
            }

            jsonGenerator.writeArrayFieldStart("children");
            if (node.children != null) {
                for (int child : node.children) {
                    jsonGenerator.writeNumber(child);
                }
            }
            jsonGenerator.writeEndArray();

            jsonGenerator.writeStringField("att", node.att);
            jsonGenerator.writeBooleanField("valid", node.valid);
            jsonGenerator.writeNumberField("father", node.father);

            jsonGenerator.writeEndObject();
        }
        jsonGenerator.writeEndArray();

        jsonGenerator.writeArrayFieldStart("dfsNodesSequence");
        for (Long seq : cpabeTree.getDfsNodesSequence()) {
            jsonGenerator.writeNumber(seq);
        }
        jsonGenerator.writeEndArray();

        jsonGenerator.writeEndObject();
    }
}
