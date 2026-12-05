package com.pansiyonapp.common;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.security.oauth2.jwt.JwtEncoder;

class ProdConfigCheckTest {

    private static final String VALID_SECRET = "prod-test-secret-0123456789abcdef0123456789abcd"; // 48 bytes

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withUserConfiguration(ProdConfigCheck.class);

    private ApplicationContextRunner withProfiles(String... profiles) {
        return runner.withInitializer(ctx -> ctx.getEnvironment().setActiveProfiles(profiles));
    }

    /** Like auth.TokenService: scanned before ProdConfigCheck and needs the jwtEncoder. */
    static class EarlyJwtUser {
        EarlyJwtUser(JwtEncoder encoder) {
        }
    }

    /** The check must run before any regular bean, e.g. the jwtEncoder that rejects a short key itself. */
    @Test
    void checkRunsBeforeJwtBeans() {
        new ApplicationContextRunner()
                .withUserConfiguration(EarlyJwtUser.class, SecurityConfig.class, ProdConfigCheck.class)
                .withInitializer(ctx -> ctx.getEnvironment().setActiveProfiles("prod"))
                .withPropertyValues("app.jwt.secret=kisa", "app.google.client-ids=client-1")
                .run(ctx -> {
                    assertThat(ctx).hasFailed();
                    assertThat(ctx.getStartupFailure())
                            .isInstanceOf(IllegalStateException.class)
                            .hasMessageContaining("JWT_SECRET")
                            .message().doesNotContain("kisa");
                });
    }

    @Test
    void shortSecretFailsNamingTheVariable() {
        withProfiles("prod")
                .withPropertyValues("app.jwt.secret=kisa", "app.google.client-ids=client-1")
                .run(ctx -> {
                    assertThat(ctx).hasFailed();
                    assertThat(ctx.getStartupFailure())
                            .isInstanceOf(IllegalStateException.class)
                            .hasMessageContaining("JWT_SECRET")
                            .message().doesNotContain("kisa");
                });
    }

    @Test
    void devSecretFails() {
        withProfiles("prod")
                .withPropertyValues("app.jwt.secret=dev-only-secret-change-me-0123456789abcdef",
                        "app.google.client-ids=client-1")
                .run(ctx -> {
                    assertThat(ctx).hasFailed();
                    assertThat(ctx.getStartupFailure())
                            .isInstanceOf(IllegalStateException.class)
                            .hasMessageContaining("JWT_SECRET")
                            .message().doesNotContain("dev-only-secret");
                });
    }

    @Test
    void missingGoogleClientIdsFails() {
        withProfiles("prod")
                .withPropertyValues("app.jwt.secret=" + VALID_SECRET, "app.google.client-ids= , ")
                .run(ctx -> {
                    assertThat(ctx).hasFailed();
                    assertThat(ctx.getStartupFailure())
                            .isInstanceOf(IllegalStateException.class)
                            .hasMessageContaining("GOOGLE_CLIENT_IDS");
                });
    }

    @Test
    void devProfileTogetherWithProdFails() {
        withProfiles("prod", "dev")
                .withPropertyValues("app.jwt.secret=" + VALID_SECRET, "app.google.client-ids=client-1")
                .run(ctx -> {
                    assertThat(ctx).hasFailed();
                    assertThat(ctx.getStartupFailure())
                            .isInstanceOf(IllegalStateException.class)
                            .hasMessageContaining("dev");
                });
    }

    @Test
    void validProdConfigStarts() {
        withProfiles("prod")
                .withPropertyValues("app.jwt.secret=" + VALID_SECRET, "app.google.client-ids=client-1,client-2")
                .run(ctx -> {
                    assertThat(ctx).hasNotFailed();
                    assertThat(ctx).hasSingleBean(ProdConfigCheck.class);
                });
    }

    @Test
    void checkIsInactiveWithoutProdProfile() {
        withProfiles("dev")
                .withPropertyValues("app.jwt.secret=kisa")
                .run(ctx -> {
                    assertThat(ctx).hasNotFailed();
                    assertThat(ctx).doesNotHaveBean(ProdConfigCheck.class);
                });
    }
}
