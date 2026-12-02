package com.pansiyonapp.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;

import com.pansiyonapp.IntegrationTest;
import com.pansiyonapp.common.ApiException;
import com.pansiyonapp.testsupport.MutableClock;
import com.pansiyonapp.testsupport.TestDb;

@Import(TokenServiceTest.ClockConfig.class)
class TokenServiceTest extends IntegrationTest {

    @TestConfiguration
    static class ClockConfig {
        @Bean
        @Primary
        MutableClock testClock() {
            return new MutableClock();
        }
    }

    @Autowired TokenService tokens;
    @Autowired JdbcTemplate jdbc;
    @Autowired MutableClock clock;

    private UUID newUser() {
        return new TestDb(jdbc).insertUser();
    }

    private void assertCode(Runnable call, String code) {
        assertThatThrownBy(call::run)
                .isInstanceOfSatisfying(ApiException.class, e -> {
                    assertThat(e.getStatus()).isEqualTo(401);
                    assertThat(e.getCode()).isEqualTo(code);
                });
    }

    @Test
    void refreshRotates() {
        UUID user = newUser();
        String r1 = tokens.issue(user).refreshToken();

        String r2 = tokens.refresh(r1).refreshToken();
        assertThat(r2).isNotEqualTo(r1);

        assertCode(() -> tokens.refresh(r1), "REFRESH_REUSED");
        // reuse revoked the whole family, committed despite the exception
        assertCode(() -> tokens.refresh(r2), "REFRESH_REUSED");
    }

    @Test
    void expiredRefreshRejected() {
        UUID user = newUser();
        String r = tokens.issue(user).refreshToken();
        jdbc.update("update refresh_token set expires_at = now() - interval '1 day' where user_id = ?", user);
        assertCode(() -> tokens.refresh(r), "REFRESH_INVALID");
    }

    @Test
    void refreshExpiresAfter60Days() {
        UUID user = newUser();
        String r = tokens.issue(user).refreshToken();
        clock.advance(Duration.ofDays(61));
        assertCode(() -> tokens.refresh(r), "REFRESH_INVALID");
    }

    @Test
    void unknownRefreshRejected() {
        assertCode(() -> tokens.refresh("nope"), "REFRESH_INVALID");
    }

    @Test
    void refreshTokenStoredHashed() {
        UUID user = newUser();
        String r = tokens.issue(user).refreshToken();
        String stored = jdbc.queryForObject("select token_hash from refresh_token where user_id = ?",
                String.class, user);
        assertThat(stored).isNotEqualTo(r).hasSize(64);
    }

    @Test
    void revokeAllInvalidatesTokens() {
        UUID user = newUser();
        String r = tokens.issue(user).refreshToken();
        tokens.revokeAll(user);
        assertCode(() -> tokens.refresh(r), "REFRESH_REUSED");
    }
}
