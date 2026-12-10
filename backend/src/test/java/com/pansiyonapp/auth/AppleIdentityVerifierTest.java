package com.pansiyonapp.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.RSAPublicKey;
import java.time.Instant;
import java.util.Date;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.pansiyonapp.common.ApiException;

class AppleIdentityVerifierTest {

    private static final String ISSUER = "https://appleid.apple.com";
    private static final String CLIENT_ID = "com.example.app";

    private KeyPair keys;
    private AppleIdentityVerifier verifier;

    @BeforeEach
    void setUp() throws Exception {
        keys = newKeys();
        verifier = new AppleIdentityVerifier(
                NimbusJwtDecoder.withPublicKey((RSAPublicKey) keys.getPublic()).build(), CLIENT_ID);
    }

    private static KeyPair newKeys() throws Exception {
        KeyPairGenerator g = KeyPairGenerator.getInstance("RSA");
        g.initialize(2048);
        return g.generateKeyPair();
    }

    private static String token(KeyPair signer, String issuer, String audience, Instant exp) throws Exception {
        SignedJWT jwt = new SignedJWT(new JWSHeader(JWSAlgorithm.RS256), new JWTClaimsSet.Builder()
                .issuer(issuer).audience(audience).subject("apple-sub-1").claim("email", "x@privaterelay.appleid.com")
                .issueTime(Date.from(exp.minusSeconds(600))).expirationTime(Date.from(exp)).build());
        jwt.sign(new RSASSASigner(signer.getPrivate()));
        return jwt.serialize();
    }

    private static Instant later() {
        return Instant.now().plusSeconds(600);
    }

    private void assertInvalid(String token) {
        assertThatThrownBy(() -> verifier.verify(token)).isInstanceOfSatisfying(ApiException.class, e -> {
            assertThat(e.getStatus()).isEqualTo(401);
            assertThat(e.getCode()).isEqualTo("ID_TOKEN_INVALID");
        });
    }

    @Test
    void validTokenReturnsIdentityWithoutAName() throws Exception {
        assertThat(verifier.verify(token(keys, ISSUER, CLIENT_ID, later())))
                .isEqualTo(new VerifiedIdentity(Provider.APPLE, "apple-sub-1", "x@privaterelay.appleid.com", null));
    }

    @Test
    void tokenOfAnotherAppRejected() throws Exception {
        assertInvalid(token(keys, ISSUER, "com.example.other", later()));
    }

    @Test
    void wrongIssuerRejected() throws Exception {
        assertInvalid(token(keys, "https://accounts.google.com", CLIENT_ID, later()));
    }

    @Test
    void missingAudienceRejected() throws Exception {
        assertInvalid(token(keys, ISSUER, null, later()));
    }

    @Test
    void expiredRejected() throws Exception {
        assertInvalid(token(keys, ISSUER, CLIENT_ID, Instant.now().minusSeconds(3600)));
    }

    @Test
    void tokenSignedWithOtherKeyRejected() throws Exception {
        assertInvalid(token(newKeys(), ISSUER, CLIENT_ID, later()));
    }
}
