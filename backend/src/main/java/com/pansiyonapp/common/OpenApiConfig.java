package com.pansiyonapp.common;

import java.util.List;
import java.util.Set;

import org.springdoc.core.customizers.OpenApiCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;

/** OpenAPI contract: JWT bearer auth everywhere except the public endpoints (mirrors SecurityConfig). */
@Configuration
public class OpenApiConfig {

    private static final String BEARER = "bearerAuth";

    private static final Set<String> PUBLIC_PATHS = Set.of(
            "/api/auth/google", "/api/auth/google/restore", "/api/auth/apple", "/api/auth/apple/restore",
            "/api/auth/refresh", "/api/auth/dev", "/api/config");

    @Bean
    OpenAPI pansiyonOpenApi() {
        return new OpenAPI()
                .info(new Info().title("Pansiyon API").version("v1"))
                .components(new Components().addSecuritySchemes(BEARER, new SecurityScheme()
                        .type(SecurityScheme.Type.HTTP).scheme("bearer").bearerFormat("JWT")))
                .addSecurityItem(new SecurityRequirement().addList(BEARER));
    }

    @Bean
    OpenApiCustomizer contractCustomizer() {
        return new OpenApiContractCustomizer();
    }

    @Bean
    OpenApiCustomizer publicEndpointsCustomizer() {
        return openApi -> openApi.getPaths().forEach((path, item) -> {
            if (PUBLIC_PATHS.contains(path)) {
                item.readOperations().forEach(op -> op.setSecurity(List.of()));
            }
        });
    }
}
