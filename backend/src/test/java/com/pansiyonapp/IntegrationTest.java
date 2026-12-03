package com.pansiyonapp;

import java.time.Instant;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.testcontainers.postgresql.PostgreSQLContainer;

import io.swagger.v3.oas.annotations.Hidden;

import com.pansiyonapp.auth.TokenService;
import com.pansiyonapp.common.CurrentUser;
import com.pansiyonapp.testsupport.FakePushSender;
import com.pansiyonapp.testsupport.MutableClock;
import com.pansiyonapp.testsupport.TestDb;

@SpringBootTest(properties = {
        "app.jwt.secret=test-only-secret-0123456789abcdef0123456789",
        "app.google.client-ids=test-client-id",
        "app.scheduler.enabled=false"
})
@AutoConfigureMockMvc
@Import(IntegrationTest.SharedConfig.class)
public abstract class IntegrationTest {

    // Single shared container for the whole test JVM (started once, reaped by Ryuk).
    @ServiceConnection
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18-alpine");

    static {
        POSTGRES.start();
    }

    /** One shared config so all integration tests reuse a single Spring context. */
    @TestConfiguration
    static class SharedConfig {
        @Bean
        @Primary
        MutableClock testClock() {
            return new MutableClock();
        }

        @Bean
        @Primary
        FakePushSender fakePushSender() {
            return new FakePushSender();
        }
    }

    @Hidden
    @RestController
    static class WhoAmI {
        @GetMapping("/api/test/whoami")
        String whoami() {
            return CurrentUser.id().toString();
        }
    }

    /** Throws with a phone-like message to prove 500 bodies and logs never echo exception messages. */
    @Hidden
    @RestController
    static class Boom {
        @GetMapping("/api/test/boom")
        String boom() {
            throw new IllegalStateException("+905321234567");
        }
    }

    /** Security exception surfacing inside MVC must reach the security handlers (403), not become a 500. */
    @Hidden
    @RestController
    static class Denied {
        @GetMapping("/api/test/denied")
        String denied() {
            throw new org.springframework.security.access.AccessDeniedException("x");
        }
    }

    /**
     * Raises a real PostgreSQL error with a retryable SQLSTATE (40P01 deadlock, 40001 serialization failure)
     * through JdbcTemplate or through JPA (Hibernate), so the whole translation chain down to ApiErrors runs.
     */
    @Hidden
    @RestController
    static class RaiseSqlState {

        private final JdbcTemplate jdbc;
        private final jakarta.persistence.EntityManager em;

        RaiseSqlState(JdbcTemplate jdbc, jakarta.persistence.EntityManager em) {
            this.jdbc = jdbc;
            this.em = em;
        }

        private static String raise(String code) {
            if (!code.equals("40P01") && !code.equals("40001")) {
                throw new IllegalArgumentException("unsupported");
            }
            return "do $$ begin raise exception 'x' using errcode = '" + code + "'; end $$";
        }

        @org.springframework.web.bind.annotation.PostMapping("/api/test/sqlstate/jdbc/{code}")
        void viaJdbc(@org.springframework.web.bind.annotation.PathVariable String code) {
            jdbc.execute(raise(code));
        }

        @org.springframework.transaction.annotation.Transactional
        @org.springframework.web.bind.annotation.PostMapping("/api/test/sqlstate/jpa/{code}")
        public void viaJpa(@org.springframework.web.bind.annotation.PathVariable String code) {
            em.createNativeQuery(raise(code)).executeUpdate();
        }
    }

    @Autowired
    protected MockMvc mvc;

    @Autowired
    protected MutableClock clock;

    @Autowired
    private TokenService tokenService;

    @Autowired
    private JdbcTemplate baseJdbc;

    /** Inserts a fresh user row and returns its id. */
    protected UUID newUser() {
        return new TestDb(baseJdbc).insertUser();
    }

    /** Access JWT for the user (the bare token, without the "Bearer " prefix). */
    protected String tokenFor(UUID userId) {
        return tokenService.issue(userId).accessToken();
    }

    @BeforeEach
    void resetClock() {
        clock.set(Instant.now());
    }
}
