package com.pansiyonapp.auth;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

import com.pansiyonapp.IntegrationTest;
import com.pansiyonapp.testsupport.TestDb;

class SecuredEndpointTest extends IntegrationTest {

    @Autowired TokenService tokens;
    @Autowired JdbcTemplate jdbc;

    @Test
    void issuedAccessTokenIsAccepted() throws Exception {
        UUID user = new TestDb(jdbc).insertUser();
        String access = tokens.issue(user).accessToken();
        mvc.perform(get("/api/test/whoami").header("Authorization", "Bearer " + access))
                .andExpect(status().isOk())
                .andExpect(content().string(user.toString()));
    }

    @Test
    void missingTokenGives401() throws Exception {
        mvc.perform(get("/api/test/whoami")).andExpect(status().isUnauthorized());
    }

    @Test
    void garbageTokenGives401() throws Exception {
        mvc.perform(get("/api/test/whoami").header("Authorization", "Bearer abc.def.ghi"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void logoutRequiresAuthentication() throws Exception {
        mvc.perform(post("/api/auth/logout")).andExpect(status().isUnauthorized());
    }

    @Test
    void otherAuthPathsArePublic() throws Exception {
        // no handler -> 404, but not 401: security let it through
        mvc.perform(post("/api/auth/nonexistent")).andExpect(status().isNotFound());
    }
}
