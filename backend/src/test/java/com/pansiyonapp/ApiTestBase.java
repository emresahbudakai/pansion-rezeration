package com.pansiyonapp;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.ResultActions;

import com.jayway.jsonpath.JsonPath;
import com.pansiyonapp.common.TextFold;
import com.pansiyonapp.testsupport.TestDb;

/** Base of all Plan 2 API tests: an API-created pension with an owner, request wrappers and clock helpers. */
public abstract class ApiTestBase extends IntegrationTest {

    protected static final ZoneId ISTANBUL = ZoneId.of("Europe/Istanbul");

    @Autowired
    protected JdbcTemplate jdbc;

    /** A pension created through the API; {@code token} is its owner's. */
    public record Setup(UUID pensionId, UUID ownerId, String token) {
    }

    protected TestDb testDb() {
        return new TestDb(jdbc);
    }

    protected Setup newPension() throws Exception {
        UUID owner = newUser();
        String token = tokenFor(owner);
        String json = mvc.perform(post("/api/pensions").header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"P\",\"countryCode\":\"TR\",\"timezone\":\"Europe/Istanbul\"}"))
                .andReturn().getResponse().getContentAsString();
        return new Setup(UUID.fromString(JsonPath.read(json, "$.id")), owner, token);
    }

    /** A user with the given role (OWNER, EDITOR, VIEWER) in the pension; returns its token. */
    protected String memberToken(UUID pensionId, String role) {
        UUID user = newUser();
        jdbc.update("insert into membership (user_id, pension_id, role, notifications_enabled) values (?, ?, ?, true)",
                user, pensionId, role);
        return tokenFor(user);
    }

    /** Creates rooms through the API: {@code rooms(s, "101:2", "102:3")}; returns room name to id. */
    protected Map<String, UUID> rooms(Setup s, String... nameColonBeds) throws Exception {
        Map<String, UUID> ids = new LinkedHashMap<>();
        for (String spec : nameColonBeds) {
            String[] parts = spec.split(":");
            String json = postJson(s.token(), "/api/pensions/" + s.pensionId() + "/rooms",
                    "{\"name\":\"%s\",\"beds\":%s}".formatted(parts[0], parts[1]))
                    .andReturn().getResponse().getContentAsString();
            ids.put(parts[0], UUID.fromString(JsonPath.read(json, "$.id")));
        }
        return ids;
    }

    protected ResultActions postJson(String token, String url, String json) throws Exception {
        return mvc.perform(post(url).header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON).content(json));
    }

    protected ResultActions patchJson(String token, String url, String json) throws Exception {
        return mvc.perform(patch(url).header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON).content(json));
    }

    protected ResultActions getJson(String token, String url) throws Exception {
        return mvc.perform(get(url).header("Authorization", "Bearer " + token));
    }

    /** The current day in Istanbul according to the test clock. */
    protected LocalDate today() {
        return LocalDate.now(clock.withZone(ISTANBUL));
    }

    /** Sets the test clock to the UTC date and time. Forward only: a past instant would expire the JWTs. */
    protected void setUtc(LocalDate date, LocalTime time) {
        Instant target = date.atTime(time).toInstant(ZoneOffset.UTC);
        if (target.isBefore(Instant.now())) {
            throw new IllegalArgumentException("setUtc only moves the clock forward: " + target);
        }
        clock.set(target);
    }

    /** Inserts a guest with {@code name_search} computed by {@link TextFold}, like the entity does. */
    protected UUID insertGuest(Setup s, String name, String phoneE164) {
        return jdbc.queryForObject(
                "insert into guest (pension_id, name, name_search, phone_e164) values (?, ?, ?, ?) returning id",
                UUID.class, s.pensionId(), name, TextFold.fold(name), phoneE164);
    }
}
