package com.pansiyonapp.common;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springdoc.core.customizers.OpenApiCustomizer;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.Operation;
import io.swagger.v3.oas.models.media.Content;
import io.swagger.v3.oas.models.media.MediaType;
import io.swagger.v3.oas.models.media.Schema;
import io.swagger.v3.oas.models.responses.ApiResponse;
import io.swagger.v3.oas.models.responses.ApiResponses;

/**
 * Makes the document precise enough for client generators (openapi-typescript): response fields are
 * {@code required} unless nullable ({@code @Nullable} adds "null" to the type, see springdoc's
 * java-nullable-property-customizer), and every operation has the {@code Problem} schema as its default response.
 * Request schemas are left alone: their {@code required} lists come from bean validation.
 */
public class OpenApiContractCustomizer implements OpenApiCustomizer {

    private static final String SCHEMA_PREFIX = "#/components/schemas/";

    @Override
    public void customise(OpenAPI openApi) {
        Components components = openApi.getComponents();
        Map<String, Schema> schemas = components.getSchemas();
        ProblemSchema.referenced().forEach(schemas::putIfAbsent);
        schemas.put(ProblemSchema.NAME, ProblemSchema.create());

        Set<String> inResponses = new HashSet<>();
        Set<String> inRequests = new HashSet<>();
        openApi.getPaths().values().forEach(item -> item.readOperations().forEach(op -> {
            collectResponses(op, schemas, inResponses);
            if (op.getRequestBody() != null) {
                collect(op.getRequestBody().getContent(), schemas, inRequests);
            }
            addProblemDefault(op);
        }));
        collect(schemas.get(ProblemSchema.NAME), schemas, inResponses);

        inResponses.stream().filter(name -> !inRequests.contains(name) && !name.equals(ProblemSchema.NAME))
                .forEach(name -> requireNonNullable(schemas.get(name)));
    }

    private static void addProblemDefault(Operation op) {
        if (op.getResponses() == null) {
            op.setResponses(new ApiResponses());
        }
        op.getResponses().addApiResponse("default", new ApiResponse().description("Error")
                .content(new Content().addMediaType("application/problem+json",
                        new MediaType().schema(new Schema<>().$ref(ProblemSchema.REF)))));
    }

    private static void collectResponses(Operation op, Map<String, Schema> schemas, Set<String> out) {
        if (op.getResponses() == null) {
            return;
        }
        op.getResponses().forEach((code, response) -> {
            if (code.startsWith("2")) {
                collect(response.getContent(), schemas, out);
            }
        });
    }

    private static void collect(Content content, Map<String, Schema> schemas, Set<String> out) {
        if (content != null) {
            content.values().forEach(media -> collect(media.getSchema(), schemas, out));
        }
    }

    /** Adds the names of all component schemas reachable from {@code schema} to {@code out}. */
    private static void collect(Schema<?> schema, Map<String, Schema> schemas, Set<String> out) {
        if (schema == null) {
            return;
        }
        if (schema.get$ref() != null) {
            String name = schema.get$ref().substring(SCHEMA_PREFIX.length());
            if (out.add(name)) {
                collect(schemas.get(name), schemas, out);
            }
            return;
        }
        if (schema.getProperties() != null) {
            schema.getProperties().values().forEach(p -> collect((Schema<?>) p, schemas, out));
        }
        collect(schema.getItems(), schemas, out);
        if (schema.getAdditionalProperties() instanceof Schema<?> additional) {
            collect(additional, schemas, out);
        }
        for (List<Schema> branches : Arrays.asList(schema.getOneOf(), schema.getAnyOf(), schema.getAllOf())) {
            if (branches != null) {
                branches.forEach(b -> collect(b, schemas, out));
            }
        }
    }

    /** Every non-nullable property is required; a nullable enum also lists null among its values. */
    private static void requireNonNullable(Schema<?> schema) {
        if (schema == null || schema.getProperties() == null) {
            return;
        }
        List<String> required = new ArrayList<>();
        Map<String, Schema> properties = new LinkedHashMap<>(schema.getProperties());
        properties.forEach((name, property) -> {
            if (allowsNull(property)) {
                if (property.getEnum() != null && !property.getEnum().contains(null)) {
                    List<Object> values = new ArrayList<>(property.getEnum());
                    values.add(null);
                    property.setEnum(values);
                }
            } else {
                required.add(name);
            }
        });
        schema.setRequired(required.isEmpty() ? null : required);
    }

    private static boolean allowsNull(Schema<?> schema) {
        if (schema.getTypes() != null && schema.getTypes().contains("null")) {
            return true;
        }
        for (List<Schema> branches : Arrays.asList(schema.getOneOf(), schema.getAnyOf())) {
            if (branches != null && branches.stream().anyMatch(OpenApiContractCustomizer::allowsNull)) {
                return true;
            }
        }
        return false;
    }
}
