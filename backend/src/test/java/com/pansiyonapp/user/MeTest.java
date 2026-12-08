package com.pansiyonapp.user;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

import com.pansiyonapp.IntegrationTest;
import com.pansiyonapp.testsupport.TestDb;

class MeTest extends IntegrationTest {

    @Autowired JdbcTemplate jdbc;

    private void member(UUID user, UUID pension, String role) {
        jdbc.update("insert into membership (user_id, pension_id, role, notifications_enabled) values (?, ?, ?, false)",
                user, pension, role);
    }

    @Test
    void returnsProfileAndEmptyMemberships() throws Exception {
        UUID user = newUser();
        mvc.perform(get("/api/me").header("Authorization", "Bearer " + tokenFor(user)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(user.toString()))
                .andExpect(jsonPath("$.name").value("Test User"))
                .andExpect(jsonPath("$.email").exists())
                .andExpect(jsonPath("$.memberships.length()").value(0));
    }

    @Test
    void excludesDeletedPensionsAndOrdersByJoinTime() throws Exception {
        TestDb db = new TestDb(jdbc);
        UUID user = newUser();
        UUID first = db.insertPension();
        UUID deleted = db.insertPension();
        UUID second = db.insertPension();
        member(user, first, "VIEWER");
        member(user, deleted, "OWNER");
        member(user, second, "EDITOR");
        jdbc.update("update pension set deleted_at = now() where id = ?", deleted);
        mvc.perform(get("/api/me").header("Authorization", "Bearer " + tokenFor(user)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.memberships.length()").value(2))
                .andExpect(jsonPath("$.memberships[0].pensionId").value(first.toString()))
                .andExpect(jsonPath("$.memberships[0].role").value("VIEWER"))
                .andExpect(jsonPath("$.memberships[0].notificationsEnabled").value(false))
                .andExpect(jsonPath("$.memberships[1].pensionId").value(second.toString()));
    }

    @Test
    void deletedUserWithValidTokenIsUnauthenticated() throws Exception {
        UUID user = newUser();
        String token = tokenFor(user);
        jdbc.update("delete from app_user where id = ?", user);
        mvc.perform(get("/api/me").header("Authorization", "Bearer " + token))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
    }

    @Test
    void requiresAuthentication() throws Exception {
        mvc.perform(get("/api/me")).andExpect(status().isUnauthorized());
    }
}
