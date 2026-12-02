package com.pansiyonapp.auth;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import com.pansiyonapp.IntegrationTest;

class DevLoginDisabledTest extends IntegrationTest {

    @Test
    void withoutDevProfileEndpointIs404() throws Exception {
        mvc.perform(post("/api/auth/dev").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"a@b.com\",\"name\":\"X\"}"))
                .andExpect(status().isNotFound());
    }
}
