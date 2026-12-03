package com.pansiyonapp.team;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.util.UUID;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.ResultActions;

import com.jayway.jsonpath.JsonPath;
import com.pansiyonapp.IntegrationTest;

abstract class TeamTestBase extends IntegrationTest {

    @Autowired JdbcTemplate jdbc;

    record Setup(UUID pensionId, UUID ownerId, String token) {
    }

    record Member(UUID userId, String token) {
    }

    Setup newPension() throws Exception {
        UUID owner = newUser();
        String token = tokenFor(owner);
        String json = mvc.perform(post("/api/pensions").header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Pansiyon X\",\"countryCode\":\"TR\",\"timezone\":\"Europe/Istanbul\"}"))
                .andReturn().getResponse().getContentAsString();
        return new Setup(UUID.fromString(JsonPath.read(json, "$.id")), owner, token);
    }

    Member newMember(UUID pensionId, String role) {
        UUID user = newUser();
        jdbc.update("insert into membership (user_id, pension_id, role, notifications_enabled) values (?, ?, ?, true)",
                user, pensionId, role);
        return new Member(user, tokenFor(user));
    }

    String createInvite(Setup s, String role) throws Exception {
        String json = postJson(s.token(), "/api/pensions/" + s.pensionId() + "/invites",
                "{\"role\":\"%s\"}".formatted(role)).andReturn().getResponse().getContentAsString();
        return JsonPath.read(json, "$.code");
    }

    ResultActions accept(String token, String code) throws Exception {
        return postJson(token, "/api/invites/accept", "{\"code\":\"%s\"}".formatted(code));
    }

    ResultActions postJson(String token, String url, String json) throws Exception {
        return mvc.perform(post(url).header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON).content(json));
    }

    ResultActions patchJson(String token, String url, String json) throws Exception {
        return mvc.perform(patch(url).header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON).content(json));
    }

    ResultActions getJson(String token, String url) throws Exception {
        return mvc.perform(get(url).header("Authorization", "Bearer " + token));
    }

    ResultActions deleteReq(String token, String url) throws Exception {
        return mvc.perform(delete(url).header("Authorization", "Bearer " + token));
    }
}
