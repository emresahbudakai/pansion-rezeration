package com.pansiyonapp.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

import com.pansiyonapp.IntegrationTest;
import com.pansiyonapp.common.ApiException;
class TokenServiceTest extends IntegrationTest {


    @Autowired TokenService tokens;
    @Autowired JdbcTemplate jdbc;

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

        clock.advance(Duration.ofMinutes(5).plusSeconds(1)); // past the grace window
        assertCode(() -> tokens.refresh(r1), "REFRESH_REUSED");
        // reuse revoked the whole family, committed despite the exception
        assertCode(() -> tokens.refresh(r2), "REFRESH_REUSED");
    }

    private long activeTokens(UUID user) {
        return jdbc.queryForObject(
                "select count(*) from refresh_token where user_id = ? and revoked_at is null", Long.class, user);
    }

    @Test
    void lostResponseWithinFiveMinutesReissues() {
        UUID user = newUser();
        String other = tokens.issue(user).refreshToken(); // a second session of the same user
        String a = tokens.issue(user).refreshToken();
        String b = tokens.refresh(a).refreshToken();

        clock.advance(Duration.ofMinutes(4).plusSeconds(59));
        String c = tokens.refresh(a).refreshToken();

        assertThat(c).isNotIn(a, b);
        // only the other session and C are active: B was revoked by the reissue
        assertThat(activeTokens(user)).isEqualTo(2);
        assertThat(jdbc.queryForObject("select revoked_at is not null from refresh_token where token_hash = ?",
                Boolean.class, TokenService.hash(b))).isTrue();
        // the other session survives
        assertThat(tokens.refresh(other).refreshToken()).isNotBlank();
    }

    @Test
    void reuseAfterFiveMinutesRevokesAll() {
        UUID user = newUser();
        String a = tokens.issue(user).refreshToken();
        tokens.refresh(a);

        clock.advance(Duration.ofMinutes(5).plusSeconds(1));
        assertCode(() -> tokens.refresh(a), "REFRESH_REUSED");
        assertThat(activeTokens(user)).isZero(); // B revoked too
    }

    @Test
    void reuseAfterSuccessorUsedRevokesAll() {
        UUID user = newUser();
        String a = tokens.issue(user).refreshToken();
        String b = tokens.refresh(a).refreshToken();
        tokens.refresh(b); // C

        clock.advance(Duration.ofSeconds(10));
        assertCode(() -> tokens.refresh(a), "REFRESH_REUSED");
        assertThat(activeTokens(user)).isZero();
    }

    @Test
    void graceRevokedSuccessorIsNotGraceEligible() {
        UUID user = newUser();
        String a = tokens.issue(user).refreshToken();
        String b = tokens.refresh(a).refreshToken();

        clock.advance(Duration.ofSeconds(10));
        tokens.refresh(a); // C, revokes B
        clock.advance(Duration.ofSeconds(10));
        assertCode(() -> tokens.refresh(b), "REFRESH_REUSED");
        assertThat(activeTokens(user)).isZero(); // C revoked too
    }

    @Test
    void graceReissueKeepsWorking() {
        UUID user = newUser();
        String a = tokens.issue(user).refreshToken();
        tokens.refresh(a);

        clock.advance(Duration.ofSeconds(10));
        String c = tokens.refresh(a).refreshToken();
        String d = tokens.refresh(c).refreshToken();
        assertThat(d).isNotIn(a, c);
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
