package com.pansiyonapp.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.ResultActions;

import com.jayway.jsonpath.JsonPath;
import com.pansiyonapp.IntegrationTest;

@ActiveProfiles("dev")
class DevLoginEnabledTest extends IntegrationTest {

    @Autowired JdbcTemplate jdbc;

    private ResultActions devLogin(String json) throws Exception {
        return mvc.perform(post("/api/auth/dev").contentType(MediaType.APPLICATION_JSON).content(json));
    }

    @Test
    void devProfileLoginWorks() throws Exception {
        String email = "dev-" + UUID.randomUUID() + "@example.com";
        String body = devLogin("{\"email\":\"" + email + "\",\"name\":\"Dev User\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.refreshToken").isNotEmpty())
                .andReturn().getResponse().getContentAsString();

        // Proves a real login: the token works on an authenticated endpoint.
        String access = JsonPath.read(body, "$.accessToken");
        mvc.perform(post("/api/auth/logout").header("Authorization", "Bearer " + access))
                .andExpect(status().isNoContent());

        assertThat(jdbc.queryForObject(
                "select count(*) from auth_identity where provider = 'DEV' and provider_subject = ?",
                Integer.class, email)).isEqualTo(1);
    }

    @Test
    void secondDevLoginReusesUser() throws Exception {
        String email = "dev-" + UUID.randomUUID() + "@example.com";
        devLogin("{\"email\":\"" + email + "\",\"name\":\"A\"}").andExpect(status().isOk());
        devLogin("{\"email\":\"" + email + "\",\"name\":\"A\"}").andExpect(status().isOk());
        assertThat(jdbc.queryForObject(
                "select count(*) from auth_identity where provider = 'DEV' and provider_subject = ?",
                Integer.class, email)).isEqualTo(1);
    }

    @Test
    void blankNameDefaultsToEmail() throws Exception {
        String email = "dev-" + UUID.randomUUID() + "@example.com";
        devLogin("{\"email\":\"" + email + "\",\"name\":\"\"}").andExpect(status().isOk());
        assertThat(jdbc.queryForObject("""
                select u.name from app_user u join auth_identity i on i.user_id = u.id
                where i.provider = 'DEV' and i.provider_subject = ?""", String.class, email)).isEqualTo(email);
    }

    @Test
    void blankEmailGives400() throws Exception {
        devLogin("{\"email\":\" \",\"name\":\"X\"}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }
}
