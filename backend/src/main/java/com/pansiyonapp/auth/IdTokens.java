package com.pansiyonapp.auth;

import java.time.Duration;

import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.web.client.RestTemplate;

import com.nimbusds.jose.KeySourceException;
import com.pansiyonapp.common.ApiException;

/** What the Google and Apple ID token checks share. */
final class IdTokens {

    private static final Duration JWKS_TIMEOUT = Duration.ofSeconds(5);

    private IdTokens() {
    }

    /**
     * 5 s connect/read timeouts: the mobile gives up at 20 s, so a slow JWKS must fail
     * well before that and surface as 503, not as a client-side network error.
     * The JWKS is fetched lazily on first use, nothing happens at startup.
     */
    static JwtDecoder jwksDecoder(String jwkSetUri) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(JWKS_TIMEOUT);
        factory.setReadTimeout(JWKS_TIMEOUT);
        return NimbusJwtDecoder.withJwkSetUri(jwkSetUri).restOperations(new RestTemplate(factory)).build();
    }

    /** Checks signature and exp only; issuer and audience are up to the caller. */
    static Jwt decode(JwtDecoder decoder, String idToken) {
        try {
            return decoder.decode(idToken);
        } catch (JwtException e) {
            if (jwksUnavailable(e)) {
                throw new ApiException(503, "IDENTITY_PROVIDER_UNAVAILABLE");
            }
            throw invalid();
        }
    }

    static ApiException invalid() {
        return new ApiException(401, "ID_TOKEN_INVALID");
    }

    /** NimbusJwtDecoder wraps a failed JWKS fetch as JwtException caused by RemoteKeySourceException. */
    private static boolean jwksUnavailable(JwtException e) {
        for (Throwable t = e.getCause(); t != null; t = t.getCause()) {
            if (t instanceof KeySourceException) {
                return true;
            }
        }
        return false;
    }
}
