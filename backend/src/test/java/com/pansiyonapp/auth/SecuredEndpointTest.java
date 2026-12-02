package com.pansiyonapp.auth;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import com.pansiyonapp.IntegrationTest;
import com.pansiyonapp.common.CurrentUser;
import com.pansiyonapp.testsupport.TestDb;

@Import(SecuredEndpointTest.TestEndpoints.class)
class SecuredEndpointTest extends IntegrationTest {

    @TestConfiguration
    static class TestEndpoints {
        @Bean
        WhoAmI whoAmI() {
            return new WhoAmI();
        }
    }

    @RestController
    static class WhoAmI {
        @GetMapping("/api/test/whoami")
        String whoami() {
            return CurrentUser.id().toString();
        }
    }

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
        // no handler yet -> 404, but not 401: security let it through
        mvc.perform(post("/api/auth/google")).andExpect(status().isNotFound());
    }
}
