package com.pansiyonapp.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.RSAPublicKey;
import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;

import com.nimbusds.jose.JOSEObjectType;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.RemoteKeySourceException;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.pansiyonapp.common.ApiException;

class GoogleIdentityVerifierTest {

    private static final String CLIENT_ID = "test-client-id";

    private final KeyPair keys = generateKeys();
    private final JwtDecoder decoder = NimbusJwtDecoder
            .withPublicKey((RSAPublicKey) keys.getPublic()).signatureAlgorithm(SignatureAlgorithm.RS256).build();
    private final GoogleIdentityVerifier verifier = new GoogleIdentityVerifier(decoder, List.of(CLIENT_ID, "other-id"));

    private static KeyPair generateKeys() {
        try {
            KeyPairGenerator g = KeyPairGenerator.getInstance("RSA");
            g.initialize(2048);
            return g.generateKeyPair();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private String token(String issuer, String audience, Instant exp) throws Exception {
        JWTClaimsSet claims = new JWTClaimsSet.Builder()
                .issuer(issuer).audience(audience).subject("google-sub-1")
                .claim("email", "ali@example.com").claim("name", "Ali Veli")
                .issueTime(java.util.Date.from(exp.minusSeconds(3600)))
                .expirationTime(java.util.Date.from(exp)).build();
        SignedJWT jwt = new SignedJWT(new JWSHeader.Builder(JWSAlgorithm.RS256).type(JOSEObjectType.JWT).build(), claims);
        jwt.sign(new RSASSASigner(keys.getPrivate()));
        return jwt.serialize();
    }

    private void assertInvalid(String token) {
        assertThatThrownBy(() -> verifier.verify(token)).isInstanceOfSatisfying(ApiException.class, e -> {
            assertThat(e.getStatus()).isEqualTo(401);
            assertThat(e.getCode()).isEqualTo("ID_TOKEN_INVALID");
        });
    }

    @Test
    void validTokenReturnsIdentity() throws Exception {
        VerifiedIdentity id = verifier.verify(token("https://accounts.google.com", CLIENT_ID, Instant.now().plusSeconds(600)));
        assertThat(id).isEqualTo(new VerifiedIdentity(Provider.GOOGLE, "google-sub-1", "ali@example.com", "Ali Veli"));
    }

    @Test
    void bareIssuerAccepted() throws Exception {
        assertThat(verifier.verify(token("accounts.google.com", "other-id", Instant.now().plusSeconds(600))).subject())
                .isEqualTo("google-sub-1");
    }

    @Test
    void wrongAudienceRejected() throws Exception {
        assertInvalid(token("https://accounts.google.com", "baska-uygulama", Instant.now().plusSeconds(600)));
    }

    @Test
    void wrongIssuerRejected() throws Exception {
        assertInvalid(token("https://evil.example.com", CLIENT_ID, Instant.now().plusSeconds(600)));
    }

    @Test
    void expiredRejected() throws Exception {
        assertInvalid(token("https://accounts.google.com", CLIENT_ID, Instant.now().minusSeconds(3600)));
    }

    @Test
    void garbageRejected() {
        assertInvalid("not-a-jwt");
    }

    @Test
    void jwksOutageIs503() {
        GoogleIdentityVerifier down = new GoogleIdentityVerifier(token -> {
            throw new JwtException("x", new RemoteKeySourceException("JWKS unreachable", null));
        }, List.of(CLIENT_ID));
        assertThatThrownBy(() -> down.verify("any")).isInstanceOfSatisfying(ApiException.class, e -> {
            assertThat(e.getStatus()).isEqualTo(503);
            assertThat(e.getCode()).isEqualTo("IDENTITY_PROVIDER_UNAVAILABLE");
        });
    }

    @Test
    void unreachableJwksWithRealDecoderIs503() throws Exception {
        // Same build path as production, pointed at a port that refuses connections (fails fast).
        GoogleIdentityVerifier down = new GoogleIdentityVerifier(
                GoogleIdentityVerifier.jwksDecoder("http://127.0.0.1:1/certs"), List.of(CLIENT_ID));
        String token = token("https://accounts.google.com", CLIENT_ID, Instant.now().plusSeconds(600));
        assertThatThrownBy(() -> down.verify(token)).isInstanceOfSatisfying(ApiException.class, e -> {
            assertThat(e.getStatus()).isEqualTo(503);
            assertThat(e.getCode()).isEqualTo("IDENTITY_PROVIDER_UNAVAILABLE");
        });
    }

    @Test
    void badSignatureStays401() {
        GoogleIdentityVerifier bad = new GoogleIdentityVerifier(token -> {
            throw new JwtException("bad signature");
        }, List.of(CLIENT_ID));
        assertThatThrownBy(() -> bad.verify("any")).isInstanceOfSatisfying(ApiException.class, e -> {
            assertThat(e.getStatus()).isEqualTo(401);
            assertThat(e.getCode()).isEqualTo("ID_TOKEN_INVALID");
        });
    }

    @Test
    void tokenSignedWithOtherKeyRejected() throws Exception {
        KeyPair other = generateKeys();
        SignedJWT jwt = new SignedJWT(new JWSHeader(JWSAlgorithm.RS256), new JWTClaimsSet.Builder()
                .issuer("https://accounts.google.com").audience(CLIENT_ID).subject("x")
                .expirationTime(java.util.Date.from(Instant.now().plusSeconds(600))).build());
        jwt.sign(new RSASSASigner(other.getPrivate()));
        assertInvalid(jwt.serialize());
    }
}
