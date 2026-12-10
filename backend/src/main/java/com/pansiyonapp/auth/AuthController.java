package com.pansiyonapp.auth;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.pansiyonapp.common.CurrentUser;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

@Tag(name = "Auth")
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    record GoogleLoginRequest(@NotBlank String idToken) {
    }

    record RefreshRequest(@NotBlank String refreshToken) {
    }

    private final AuthService auth;
    private final TokenService tokens;

    public AuthController(AuthService auth, TokenService tokens) {
        this.auth = auth;
        this.tokens = tokens;
    }

    @Operation(operationId = "loginGoogle")
    @PostMapping("/google")
    TokenPair google(@Valid @RequestBody GoogleLoginRequest req) {
        return auth.login(Provider.GOOGLE, req.idToken());
    }

    /** Cancels a pending account deletion (see 409 ACCOUNT_PENDING_DELETION of the login) and signs in. */
    @Operation(operationId = "restoreGoogle")
    @PostMapping("/google/restore")
    TokenPair restoreGoogle(@Valid @RequestBody GoogleLoginRequest req) {
        return auth.restore(Provider.GOOGLE, req.idToken());
    }

    @Operation(operationId = "refreshToken")
    @PostMapping("/refresh")
    TokenPair refresh(@Valid @RequestBody RefreshRequest req) {
        return tokens.refresh(req.refreshToken());
    }

    @Operation(operationId = "logout")
    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void logout() {
        tokens.revokeAll(CurrentUser.id());
    }
}
