package com.pansiyonapp.common;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;

import com.pansiyonapp.IntegrationTest;

class ConfigTest extends IntegrationTest {

    @Test
    void configIsPublic() throws Exception {
        mvc.perform(get("/api/config"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.minSupportedVersion").value("1.0.0"));
    }
}
