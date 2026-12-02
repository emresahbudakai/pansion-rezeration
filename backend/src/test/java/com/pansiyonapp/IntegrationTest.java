package com.pansiyonapp;

import java.time.Instant;

import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.testcontainers.postgresql.PostgreSQLContainer;

import com.pansiyonapp.common.CurrentUser;
import com.pansiyonapp.testsupport.MutableClock;

@SpringBootTest(properties = {
        "app.jwt.secret=test-only-secret-0123456789abcdef0123456789",
        "app.google.client-ids=test-client-id"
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
    }

    @RestController
    static class WhoAmI {
        @GetMapping("/api/test/whoami")
        String whoami() {
            return CurrentUser.id().toString();
        }
    }

    @Autowired
    protected MockMvc mvc;

    @Autowired
    protected MutableClock clock;

    @BeforeEach
    void resetClock() {
        clock.set(Instant.now());
    }
}
