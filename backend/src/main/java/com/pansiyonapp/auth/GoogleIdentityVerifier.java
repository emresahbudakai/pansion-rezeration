package com.pansiyonapp.auth;

import java.util.List;
import java.util.Set;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.stereotype.Component;

@Component
public class GoogleIdentityVerifier implements ExternalIdentityVerifier {

    static final String JWKS_URI = "https://www.googleapis.com/oauth2/v3/certs";
    private static final Set<String> ISSUERS = Set.of("accounts.google.com", "https://accounts.google.com");

    private final JwtDecoder decoder;
    private final List<String> clientIds;

    @Autowired
    public GoogleIdentityVerifier(@Value("${app.google.client-ids:}") List<String> clientIds) {
        this(IdTokens.jwksDecoder(JWKS_URI), clientIds);
    }

    /** The decoder checks signature and exp; issuer and audience are checked here. */
    public GoogleIdentityVerifier(JwtDecoder decoder, List<String> clientIds) {
        this.decoder = decoder;
        this.clientIds = clientIds.stream().map(String::trim).filter(s -> !s.isEmpty()).toList();
    }

    @Override
    public Provider provider() {
        return Provider.GOOGLE;
    }

    @Override
    public VerifiedIdentity verify(String idToken) {
        Jwt jwt = IdTokens.decode(decoder, idToken);
        String issuer = jwt.getClaimAsString("iss"); // bare "accounts.google.com" is not a URL, so not getIssuer()
        if (issuer == null || !ISSUERS.contains(issuer)
                || jwt.getAudience().stream().noneMatch(clientIds::contains)
                || jwt.getSubject() == null) {
            throw IdTokens.invalid();
        }
        return new VerifiedIdentity(Provider.GOOGLE, jwt.getSubject(),
                jwt.getClaimAsString("email"), jwt.getClaimAsString("name"));
    }
}
