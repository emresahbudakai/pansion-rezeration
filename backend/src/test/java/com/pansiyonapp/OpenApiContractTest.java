package com.pansiyonapp;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

import org.junit.jupiter.api.Test;

import tools.jackson.databind.SerializationFeature;
import tools.jackson.databind.json.JsonMapper;

class OpenApiContractTest extends IntegrationTest {

    @Test
    void openApiContainsCoreOperations() throws Exception {
        String body = mvc.perform(get("/v3/api-docs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.openapi").value(org.hamcrest.Matchers.startsWith("3.")))
                .andExpect(jsonPath("$.paths['/api/auth/google']").exists())
                .andExpect(jsonPath("$.paths['/api/pensions']").exists())
                .andExpect(jsonPath("$.paths['/api/pensions/{pid}/groups']").exists())
                .andExpect(jsonPath("$.paths['/api/invites/accept']").exists())
                .andExpect(jsonPath("$.paths['/api/pensions/{pid}/bookings']").exists())
                .andExpect(jsonPath("$.paths['/api/pensions/{pid}/stays/{sid}']").exists())
                .andExpect(jsonPath("$.paths['/api/pensions/{pid}/stays/restore']").exists())
                .andExpect(jsonPath("$.paths['/api/pensions/{pid}/occupancy']").exists())
                .andExpect(jsonPath("$.paths['/api/pensions/{pid}/availability']").exists())
                .andExpect(jsonPath("$.paths['/api/pensions/{pid}/today']").exists())
                .andExpect(jsonPath("$.paths['/api/me/devices']").exists())
                .andExpect(jsonPath("$.paths['/api/me/devices/unregister']").exists())
                .andExpect(jsonPath("$.paths['/api/pensions/{pid}/guests/search']").exists())
                .andExpect(jsonPath("$.paths['/api/pensions/{pid}/rooms/{rid}/unarchive']").exists())
                .andExpect(jsonPath("$.components.securitySchemes.bearerAuth.scheme").value("bearer"))
                .andExpect(jsonPath("$.security[0].bearerAuth").exists())
                .andExpect(jsonPath("$.paths['/api/auth/google'].post.security").isEmpty())
                .andExpect(jsonPath("$.paths['/api/config'].get.security").isEmpty())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);

        org.junit.jupiter.api.Assertions.assertFalse(body.contains("/api/test"), "test-only endpoints must not leak into the contract");

        // Written for the mobile client generator (Plan 4); committed so contract changes show up in diffs.
        JsonMapper pretty = JsonMapper.builder().enable(SerializationFeature.INDENT_OUTPUT).build();
        // Always LF, regardless of OS (Jackson's pretty printer uses the system line separator).
        String json = pretty.writeValueAsString(pretty.readTree(body)).replace("\r\n", "\n") + "\n";
        Files.writeString(Path.of("openapi.json"), json, StandardCharsets.UTF_8);
    }

    @Test
    void everyOperationHasStableUniqueOperationId() throws Exception {
        String body = mvc.perform(get("/v3/api-docs")).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        java.util.List<String> ids = new java.util.ArrayList<>();
        JsonMapper mapper = JsonMapper.builder().build();
        mapper.readTree(body).get("paths").forEach(path -> path.forEach(op -> {
            org.junit.jupiter.api.Assertions.assertTrue(op.hasNonNull("operationId"), "operation without operationId: " + op);
            ids.add(op.get("operationId").asString());
        }));
        org.junit.jupiter.api.Assertions.assertFalse(ids.isEmpty());
        org.junit.jupiter.api.Assertions.assertEquals(ids.size(), ids.stream().distinct().count(), "duplicate ids: " + ids);
        ids.forEach(id -> org.junit.jupiter.api.Assertions.assertFalse(id.matches(".*_[0-9]+$"),
                "springdoc-numbered operationId (scan-order dependent): " + id));
    }
}
