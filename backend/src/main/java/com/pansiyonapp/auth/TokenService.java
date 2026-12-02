package com.pansiyonapp.auth;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.UUID;

import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.pansiyonapp.common.ApiException;

@Service
public class TokenService {

    static final Duration ACCESS_TTL = Duration.ofMinutes(15);
    static final Duration REFRESH_TTL = Duration.ofDays(60);

    private final JwtEncoder encoder;
    private final RefreshTokenRepository repo;
    private final Clock clock;
    private final SecureRandom random = new SecureRandom();

    public TokenService(JwtEncoder encoder, RefreshTokenRepository repo, Clock clock) {
        this.encoder = encoder;
        this.repo = repo;
        this.clock = clock;
    }

    @Transactional
    public TokenPair issue(UUID userId) {
        Instant now = clock.instant();
        Instant accessExpiresAt = now.plus(ACCESS_TTL);
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .subject(userId.toString())
                .issuedAt(now)
                .expiresAt(accessExpiresAt)
                .build();
        String access = encoder.encode(
                JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims)).getTokenValue();

        byte[] raw = new byte[32];
        random.nextBytes(raw);
        String refresh = Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
        repo.save(new RefreshToken(userId, hash(refresh), now.plus(REFRESH_TTL), now));
        return new TokenPair(access, refresh, accessExpiresAt);
    }

    /**
     * Rotates a refresh token. noRollbackFor: on reuse the "revoke everything" update must commit
     * even though this method then throws.
     */
    @Transactional(noRollbackFor = ApiException.class)
    public TokenPair refresh(String refreshToken) {
        RefreshToken stored = repo.findByTokenHash(hash(refreshToken))
                .orElseThrow(() -> new ApiException(401, "REFRESH_INVALID"));
        Instant now = clock.instant();
        if (stored.getRevokedAt() != null) {
            repo.revokeAllByUserId(stored.getUserId(), now);
            throw new ApiException(401, "REFRESH_REUSED");
        }
        if (!stored.getExpiresAt().isAfter(now)) {
            throw new ApiException(401, "REFRESH_INVALID");
        }
        stored.revoke(now);
        return issue(stored.getUserId());
    }

    @Transactional
    public void revokeAll(UUID userId) {
        repo.revokeAllByUserId(userId, clock.instant());
    }

    static String hash(String token) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
