package com.pansiyonapp.room;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.util.UUID;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.ResultActions;

import com.pansiyonapp.IntegrationTest;

/** Shared helpers: an owner with an API-created pension, and thin request wrappers. */
abstract class RoomTestBase extends IntegrationTest {

    @Autowired JdbcTemplate jdbc;

    /** A pension created through the API; {@code token} is its owner's. */
    record Setup(UUID pensionId, UUID ownerId, String token) {
    }

    Setup newPension() throws Exception {
        UUID owner = newUser();
        String token = tokenFor(owner);
        String json = mvc.perform(post("/api/pensions").header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"P\",\"countryCode\":\"TR\",\"timezone\":\"Europe/Istanbul\"}"))
                .andReturn().getResponse().getContentAsString();
        return new Setup(UUID.fromString(com.jayway.jsonpath.JsonPath.read(json, "$.id")), owner, token);
    }

    /** A user with the given role in the pension; returns its token. */
    String memberToken(UUID pensionId, String role) {
        UUID user = newUser();
        jdbc.update("insert into membership (user_id, pension_id, role, notifications_enabled) values (?, ?, ?, true)",
                user, pensionId, role);
        return tokenFor(user);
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

    ResultActions createGroup(Setup s, String name, int start, int end, int defaultBeds, String overridesJson)
            throws Exception {
        return postJson(s.token(), "/api/pensions/" + s.pensionId() + "/groups",
                "{\"name\":\"%s\",\"rangeStart\":%d,\"rangeEnd\":%d,\"defaultBeds\":%d,\"bedOverrides\":%s}"
                        .formatted(name, start, end, defaultBeds, overridesJson));
    }

    /** Creates a single room through the API and returns its id. */
    UUID createRoom(Setup s, String name, int beds) throws Exception {
        String json = postJson(s.token(), "/api/pensions/" + s.pensionId() + "/rooms",
                "{\"name\":\"%s\",\"beds\":%d}".formatted(name, beds)).andReturn().getResponse().getContentAsString();
        return UUID.fromString(com.jayway.jsonpath.JsonPath.read(json, "$.id"));
    }

    int roomCount(UUID pensionId) {
        return jdbc.queryForObject("select count(*) from room where pension_id = ?", Integer.class, pensionId);
    }

    UUID defaultGroupId(UUID pensionId) {
        return jdbc.queryForObject("select id from room_group where pension_id = ? and is_default",
                UUID.class, pensionId);
    }
}
