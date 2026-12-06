package com.pansiyonapp.auth;

import java.time.Duration;
import java.util.List;
import java.util.Set;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestTemplate;

import com.nimbusds.jose.KeySourceException;
import com.pansiyonapp.common.ApiException;

@Component
public class GoogleIdentityVerifier implements ExternalIdentityVerifier {

    static final String JWKS_URI = "https://www.googleapis.com/oauth2/v3/certs";
    private static final Duration JWKS_TIMEOUT = Duration.ofSeconds(5);
    private static final Set<String> ISSUERS = Set.of("accounts.google.com", "https://accounts.google.com");

    private final JwtDecoder decoder;
    private final List<String> clientIds;

    /** Production: the JWKS is fetched lazily on first use, nothing happens at startup. */
    @Autowired
    public GoogleIdentityVerifier(@Value("${app.google.client-ids:}") List<String> clientIds) {
        this(jwksDecoder(JWKS_URI), clientIds);
    }

    /**
     * 5 s connect/read timeouts: the mobile gives up at 20 s, so a slow JWKS must fail
     * well before that and surface as 503, not as a client-side network error.
     */
    static JwtDecoder jwksDecoder(String jwkSetUri) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(JWKS_TIMEOUT);
        factory.setReadTimeout(JWKS_TIMEOUT);
        return NimbusJwtDecoder.withJwkSetUri(jwkSetUri).restOperations(new RestTemplate(factory)).build();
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
        Jwt jwt;
        try {
            jwt = decoder.decode(idToken);
        } catch (JwtException e) {
            if (jwksUnavailable(e)) {
                throw new ApiException(503, "IDENTITY_PROVIDER_UNAVAILABLE");
            }
            throw invalid();
        }
        String issuer = jwt.getClaimAsString("iss"); // bare "accounts.google.com" is not a URL, so not getIssuer()
        if (issuer == null || !ISSUERS.contains(issuer)
                || jwt.getAudience().stream().noneMatch(clientIds::contains)
                || jwt.getSubject() == null) {
            throw invalid();
        }
        return new VerifiedIdentity(Provider.GOOGLE, jwt.getSubject(),
                jwt.getClaimAsString("email"), jwt.getClaimAsString("name"));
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

    private static ApiException invalid() {
        return new ApiException(401, "ID_TOKEN_INVALID");
    }
}
