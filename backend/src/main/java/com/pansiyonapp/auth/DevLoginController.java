package com.pansiyonapp.auth;

import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/** Test login without a real identity provider. Exists only under the "dev" profile. */
@Tag(name = "Auth (dev)")
@RestController
@Profile("dev")
@RequestMapping("/api/auth")
public class DevLoginController {

    record DevLoginRequest(@NotBlank String email, String name) {
    }

    private final AuthService auth;

    public DevLoginController(AuthService auth) {
        this.auth = auth;
    }

    @Operation(operationId = "loginDev")
    @PostMapping("/dev")
    TokenPair dev(@Valid @RequestBody DevLoginRequest req) {
        return auth.loginDev(req.email(), req.name());
    }
}
