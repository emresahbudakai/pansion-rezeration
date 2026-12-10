package com.pansiyonapp.auth;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.stereotype.Component;

@Component
public class AppleIdentityVerifier implements ExternalIdentityVerifier {

    static final String JWKS_URI = "https://appleid.apple.com/auth/keys";
    private static final String ISSUER = "https://appleid.apple.com";

    private final JwtDecoder decoder;
    private final String clientId;

    @Autowired
    public AppleIdentityVerifier(@Value("${app.apple.client-id}") String clientId) {
        this(IdTokens.jwksDecoder(JWKS_URI), clientId);
    }

    /** The decoder checks signature and exp; issuer and audience are checked here. */
    AppleIdentityVerifier(JwtDecoder decoder, String clientId) {
        this.decoder = decoder;
        this.clientId = clientId;
    }

    @Override
    public Provider provider() {
        return Provider.APPLE;
    }

    /** Apple never puts the name in the token: the phone gets it once, at the first sign-in, and sends it along. */
    @Override
    public VerifiedIdentity verify(String idToken) {
        Jwt jwt = IdTokens.decode(decoder, idToken);
        if (!ISSUER.equals(jwt.getClaimAsString("iss"))
                || jwt.getAudience() == null || !jwt.getAudience().contains(clientId)
                || jwt.getSubject() == null) {
            throw IdTokens.invalid();
        }
        return new VerifiedIdentity(Provider.APPLE, jwt.getSubject(), jwt.getClaimAsString("email"), null);
    }
}
