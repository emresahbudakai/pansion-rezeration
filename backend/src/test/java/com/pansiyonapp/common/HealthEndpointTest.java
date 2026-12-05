package com.pansiyonapp.common;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;

import com.pansiyonapp.IntegrationTest;

class HealthEndpointTest extends IntegrationTest {

    @Test
    void healthIsPublicAndUp() throws Exception {
        mvc.perform(get("/actuator/health"))
                .andExpect(status().isOk())
                .andExpect(content().json("{\"status\":\"UP\"}", JsonCompareMode.STRICT));
    }

    @Test
    void otherActuatorEndpointsAreClosed() throws Exception {
        for (String url : new String[] {"/actuator/env", "/actuator/beans", "/actuator"}) {
            int code = mvc.perform(get(url)).andReturn().getResponse().getStatus();
            assertTrue(code == 401 || code == 404, url + " -> " + code);
        }
    }

    /** Prod profile on the Testcontainers database (the service connection replaces the PG* datasource). */
    @Nested
    @ActiveProfiles("prod")
    @TestPropertySource(properties = "spring.datasource.url=jdbc:postgresql://replaced-by-service-connection/unused")
    class ProdProfile {

        @Autowired
        MockMvc prodMvc;

        @Test
        void swaggerIsOffInProd() throws Exception {
            prodMvc.perform(get("/v3/api-docs")).andExpect(status().isNotFound());
            prodMvc.perform(get("/swagger-ui.html")).andExpect(status().isNotFound());
        }
    }
}
