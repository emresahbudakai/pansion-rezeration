package com.pansiyonapp.pension;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.ResultActions;

import com.pansiyonapp.IntegrationTest;

import static org.assertj.core.api.Assertions.assertThat;

class CreatePensionTest extends IntegrationTest {

    @Autowired JdbcTemplate jdbc;

    private ResultActions create(String token, String json) throws Exception {
        return mvc.perform(post("/api/pensions").header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON).content(json));
    }

    private static String body(String name, String country, String tz) {
        return "{\"name\":\"%s\",\"countryCode\":\"%s\",\"timezone\":\"%s\"}".formatted(name, country, tz);
    }

    @Test
    void createPensionMakesCallerOwner() throws Exception {
        UUID user = newUser();
        String token = tokenFor(user);
        create(token, body("Koy Pansiyon", "TR", "Europe/Istanbul"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("Koy Pansiyon"))
                .andExpect(jsonPath("$.myRole").value("OWNER"));
        mvc.perform(get("/api/me").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.memberships.length()").value(1))
                .andExpect(jsonPath("$.memberships[0].role").value("OWNER"))
                .andExpect(jsonPath("$.memberships[0].notificationsEnabled").value(true))
                .andExpect(jsonPath("$.memberships[0].pensionName").value("Koy Pansiyon"));
    }

    @Test
    void defaultsApplied() throws Exception {
        create(tokenFor(newUser()), body("A", "tr", "Europe/Istanbul"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.morningTime").value("08:00"))
                .andExpect(jsonPath("$.eveningTime").value("21:00"))
                .andExpect(jsonPath("$.depositTracking").value(false))
                .andExpect(jsonPath("$.countryCode").value("TR"))
                .andExpect(jsonPath("$.timezone").value("Europe/Istanbul"))
                .andExpect(jsonPath("$.id").exists());
    }

    @Test
    void invalidTimezoneRejected() throws Exception {
        create(tokenFor(newUser()), body("A", "TR", "Mars/Olympus"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_TIMEZONE"));
    }

    @Test
    void blankNameRejected() throws Exception {
        create(tokenFor(newUser()), body("   ", "TR", "Europe/Istanbul"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    void tooLongNameRejected() throws Exception {
        create(tokenFor(newUser()), body("x".repeat(81), "TR", "Europe/Istanbul"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    void invalidCountryRejected() throws Exception {
        create(tokenFor(newUser()), body("A", "ZZ", "Europe/Istanbul"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    void nameIsTrimmed() throws Exception {
        create(tokenFor(newUser()), body("  Padded  ", "TR", "Europe/Istanbul"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("Padded"));
    }

    @Test
    void defaultGroupCreated() throws Exception {
        String token = tokenFor(newUser());
        String id = com.jayway.jsonpath.JsonPath.read(
                create(token, body("G", "TR", "Europe/Istanbul")).andReturn().getResponse().getContentAsString(),
                "$.id");
        List<Map<String, Object>> groups = jdbc.queryForList(
                "select name, is_default, sort_order from room_group where pension_id = ?", UUID.fromString(id));
        assertThat(groups).hasSize(1);
        assertThat(groups.get(0)).containsEntry("is_default", true).containsEntry("name", "")
                .containsEntry("sort_order", 0);
    }

    @Test
    void unauthenticatedRejected() throws Exception {
        mvc.perform(post("/api/pensions").contentType(MediaType.APPLICATION_JSON)
                .content(body("A", "TR", "Europe/Istanbul"))).andExpect(status().isUnauthorized());
    }
}
