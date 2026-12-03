package com.pansiyonapp.notification;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.ResultActions;

import com.pansiyonapp.IntegrationTest;

class DeviceRegistrationTest extends IntegrationTest {

    @Autowired JdbcTemplate jdbc;

    private static String newToken() {
        return "ExponentPushToken[" + UUID.randomUUID() + "]";
    }

    private ResultActions register(UUID user, String token, String platform) throws Exception {
        return mvc.perform(put("/api/me/devices").header("Authorization", "Bearer " + tokenFor(user))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"expoToken\":\"%s\",\"platform\":\"%s\"}".formatted(token, platform)));
    }

    private ResultActions unregister(UUID user, String token) throws Exception {
        return mvc.perform(post("/api/me/devices/unregister").header("Authorization", "Bearer " + tokenFor(user))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"expoToken\":\"%s\"}".formatted(token)));
    }

    private List<Map<String, Object>> rows(String token) {
        return jdbc.queryForList("select user_id, platform, last_seen_at from device_token where expo_token = ?", token);
    }

    @Test
    void registerStoresToken() throws Exception {
        UUID user = newUser();
        String token = newToken();
        register(user, token, "ANDROID").andExpect(status().isNoContent());
        List<Map<String, Object>> rows = rows(token);
        assertEquals(1, rows.size());
        assertEquals(user, rows.get(0).get("user_id"));
        assertEquals("ANDROID", rows.get(0).get("platform"));
    }

    @Test
    void lowercasePlatformAccepted() throws Exception {
        String token = newToken();
        register(newUser(), token, "ios").andExpect(status().isNoContent());
        assertEquals("IOS", rows(token).get(0).get("platform"));
    }

    @Test
    void unknownPlatformRejected() throws Exception {
        String token = newToken();
        register(newUser(), token, "web").andExpect(status().isBadRequest());
        assertEquals(0, rows(token).size());
    }

    @Test
    void invalidTokenRejected() throws Exception {
        register(newUser(), "abc", "ANDROID")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_PUSH_TOKEN"));
    }

    @Test
    void reRegisterUpdatesLastSeen() throws Exception {
        UUID user = newUser();
        String token = newToken();
        register(user, token, "ANDROID").andExpect(status().isNoContent());
        Instant first = ((Timestamp) rows(token).get(0).get("last_seen_at")).toInstant();
        clock.set(clock.instant().plusSeconds(3600));
        register(user, token, "IOS").andExpect(status().isNoContent());
        List<Map<String, Object>> rows = rows(token);
        assertEquals(1, rows.size());
        Instant second = ((Timestamp) rows.get(0).get("last_seen_at")).toInstant();
        assertTrue(second.isAfter(first.plusSeconds(3000)));
        assertEquals("IOS", rows.get(0).get("platform"));
    }

    @Test
    void tokenMovesToNewUser() throws Exception {
        UUID a = newUser();
        UUID b = newUser();
        String token = newToken();
        register(a, token, "ANDROID").andExpect(status().isNoContent());
        register(b, token, "ANDROID").andExpect(status().isNoContent());
        List<Map<String, Object>> rows = rows(token);
        assertEquals(1, rows.size());
        assertEquals(b, rows.get(0).get("user_id"));
    }

    @Test
    void unregisterRemovesOnlyOwnToken() throws Exception {
        UUID a = newUser();
        UUID b = newUser();
        String token = newToken();
        register(a, token, "ANDROID").andExpect(status().isNoContent());
        unregister(b, token).andExpect(status().isNoContent());
        assertEquals(1, rows(token).size());
        unregister(a, token).andExpect(status().isNoContent());
        assertEquals(0, rows(token).size());
    }

    @Test
    void unregisterUnknownIs204() throws Exception {
        unregister(newUser(), newToken()).andExpect(status().isNoContent());
    }

    @Test
    void requiresAuth() throws Exception {
        mvc.perform(put("/api/me/devices").contentType(MediaType.APPLICATION_JSON)
                .content("{\"expoToken\":\"%s\",\"platform\":\"ANDROID\"}".formatted(newToken())))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/me/devices/unregister").contentType(MediaType.APPLICATION_JSON)
                .content("{\"expoToken\":\"%s\"}".formatted(newToken())))
                .andExpect(status().isUnauthorized());
    }
}
