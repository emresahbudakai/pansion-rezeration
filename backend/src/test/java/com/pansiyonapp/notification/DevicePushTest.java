package com.pansiyonapp.notification;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.ResultActions;

import com.pansiyonapp.IntegrationTest;
import com.pansiyonapp.testsupport.FakePushSender;
import com.pansiyonapp.testsupport.TestDb;

class DevicePushTest extends IntegrationTest {

    @Autowired FakePushSender fake;
    @Autowired JdbcTemplate jdbc;

    TestDb db;

    @BeforeEach
    void setUp() {
        fake.reset();
        db = new TestDb(jdbc);
    }

    private static String newToken() {
        return "ExponentPushToken[" + UUID.randomUUID() + "]";
    }

    private ResultActions testPush(UUID user) throws Exception {
        return mvc.perform(post("/api/me/devices/test").header("Authorization", "Bearer " + tokenFor(user)));
    }

    @Test
    void testPushSendsToAllDevicesOfCaller() throws Exception {
        UUID user = newUser();
        UUID other = newUser();
        String a = newToken();
        String b = newToken();
        String foreign = newToken();
        db.insertDevice(user, a);
        db.insertDevice(user, b);
        db.insertDevice(other, foreign);
        int logRowsBefore = jdbc.queryForObject("select count(*) from notification_log", Integer.class);

        testPush(user).andExpect(status().isOk())
                .andExpect(jsonPath("$.sent").value(2))
                .andExpect(jsonPath("$.failed").value(0))
                .andExpect(jsonPath("$.error").doesNotExist());

        List<PushMessage> sent = fake.all();
        assertEquals(2, sent.size());
        assertEquals(java.util.Set.of(a, b), sent.stream().map(PushMessage::to).collect(java.util.stream.Collectors.toSet()));
        assertEquals("Deneme bildirimi", sent.get(0).title());
        assertEquals("Bildirimler bu telefonda çalışıyor.", sent.get(0).body());
        assertEquals(logRowsBefore, jdbc.queryForObject("select count(*) from notification_log", Integer.class));
    }

    @Test
    void testPushReportsFirstTicketError() throws Exception {
        UUID user = newUser();
        String token = newToken();
        db.insertDevice(user, token);
        fake.failFor(token, "InvalidCredentials");
        testPush(user).andExpect(status().isOk())
                .andExpect(jsonPath("$.sent").value(0))
                .andExpect(jsonPath("$.failed").value(1))
                .andExpect(jsonPath("$.error").value("InvalidCredentials"));
    }

    @Test
    void testPushWithoutDeviceIs409() throws Exception {
        testPush(newUser()).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("NO_DEVICE"));
    }

    @Test
    void testPushWhenExpoUnreachableIs503() throws Exception {
        UUID user = newUser();
        db.insertDevice(user, newToken());
        fake.throwForType("TEST");
        testPush(user).andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("PUSH_UNAVAILABLE"));
    }

    @Test
    void testPushTwiceIn30SecondsIs429() throws Exception {
        UUID user = newUser();
        db.insertDevice(user, newToken());
        testPush(user).andExpect(status().isOk());
        clock.set(clock.instant().plusSeconds(29));
        testPush(user).andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("TOO_MANY_REQUESTS"));
        clock.set(clock.instant().plusSeconds(1));
        testPush(user).andExpect(status().isOk());
    }

    @Test
    void requiresAuth() throws Exception {
        mvc.perform(post("/api/me/devices/test")).andExpect(status().isUnauthorized());
    }
}
