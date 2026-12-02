package com.pansiyonapp.team;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

import com.pansiyonapp.IntegrationTest;
import com.pansiyonapp.common.ApiException;
import com.pansiyonapp.testsupport.TestDb;

/**
 * {@code PensionAccess.require} reads {@code CurrentUser.id()}, so these tests set a
 * SecurityContext holding a JwtAuthenticationToken for the user and clear it after each test.
 */
class PensionAccessTest extends IntegrationTest {

    @Autowired PensionAccess access;
    @Autowired JdbcTemplate jdbc;

    @AfterEach
    void clearContext() {
        SecurityContextHolder.clearContext();
    }

    private void actAs(UUID userId) {
        Jwt jwt = Jwt.withTokenValue("t").header("alg", "none").subject(userId.toString())
                .issuedAt(Instant.now()).expiresAt(Instant.now().plusSeconds(60)).build();
        SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(jwt));
    }

    private UUID member(UUID pension, Role role) {
        UUID user = newUser();
        jdbc.update("insert into membership (user_id, pension_id, role, notifications_enabled) values (?, ?, ?, true)",
                user, pension, role.name());
        return user;
    }

    private void assertApi(Runnable r, int status, String code) {
        assertThatThrownBy(r::run).isInstanceOfSatisfying(ApiException.class, e -> {
            assertThat(e.getStatus()).isEqualTo(status);
            assertThat(e.getCode()).isEqualTo(code);
        });
    }

    @Test
    void nonMemberGets404() {
        UUID pension = new TestDb(jdbc).insertPension();
        actAs(newUser());
        assertApi(() -> access.require(pension, Role.VIEWER), 404, "NOT_FOUND");
    }

    @Test
    void viewerCannotDoEditorThings() {
        UUID pension = new TestDb(jdbc).insertPension();
        actAs(member(pension, Role.VIEWER));
        assertApi(() -> access.require(pension, Role.EDITOR), 403, "INSUFFICIENT_ROLE");
        assertThat(access.require(pension, Role.VIEWER).getRole()).isEqualTo(Role.VIEWER);
    }

    @Test
    void ownerPassesAnyMinimum() {
        UUID pension = new TestDb(jdbc).insertPension();
        UUID owner = member(pension, Role.OWNER);
        actAs(owner);
        for (Role min : Role.values()) {
            Membership m = access.require(pension, min);
            assertThat(m.getUserId()).isEqualTo(owner);
            assertThat(m.getRole()).isEqualTo(Role.OWNER);
        }
    }

    @Test
    void softDeletedPensionGets404EvenForOwner() {
        UUID pension = new TestDb(jdbc).insertPension();
        actAs(member(pension, Role.OWNER));
        jdbc.update("update pension set deleted_at = now() where id = ?", pension);
        assertApi(() -> access.require(pension, Role.VIEWER), 404, "NOT_FOUND");
    }

    @Test
    void requireOwnedThrows404OnDifferentPension() {
        UUID a = UUID.randomUUID();
        assertThatCode(() -> access.requireOwned(a, a)).doesNotThrowAnyException();
        assertApi(() -> access.requireOwned(a, UUID.randomUUID()), 404, "NOT_FOUND");
    }
}
