package com.pansiyonapp.common;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;

import org.springframework.beans.factory.config.BeanFactoryPostProcessor;
import org.springframework.beans.factory.config.ConfigurableListableBeanFactory;
import org.springframework.context.EnvironmentAware;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

/**
 * Fails startup in prod when a setting is unsafe or missing, so the healthcheck never goes green.
 * A BeanFactoryPostProcessor, so it runs before any regular bean (e.g. the jwtEncoder, which would
 * otherwise fail first without naming the variable). Messages name the environment variable, never its value.
 */
@Component
@Profile("prod")
public class ProdConfigCheck implements BeanFactoryPostProcessor, EnvironmentAware {

    static final String DEV_JWT_SECRET = "dev-only-secret-change-me-0123456789abcdef";
    /** HS256 needs a key of at least 256 bits; the key is the secret's UTF-8 bytes (see SecurityConfig). */
    static final int MIN_SECRET_BYTES = 32;

    private Environment env;

    @Override
    public void setEnvironment(Environment environment) {
        this.env = environment;
    }

    @Override
    public void postProcessBeanFactory(ConfigurableListableBeanFactory beanFactory) {
        if (env.matchesProfiles("dev")) {
            throw new IllegalStateException("The dev profile must not be active together with prod");
        }
        String secret = env.getProperty("app.jwt.secret", "");
        if (secret.getBytes(StandardCharsets.UTF_8).length < MIN_SECRET_BYTES) {
            throw new IllegalStateException("JWT_SECRET must be at least " + MIN_SECRET_BYTES + " bytes");
        }
        if (secret.equals(DEV_JWT_SECRET)) {
            throw new IllegalStateException("JWT_SECRET must not be the development secret");
        }
        String clientIds = env.getProperty("app.google.client-ids", "");
        if (Arrays.stream(clientIds.split(",")).allMatch(String::isBlank)) {
            throw new IllegalStateException("GOOGLE_CLIENT_IDS must not be empty");
        }
    }
}
