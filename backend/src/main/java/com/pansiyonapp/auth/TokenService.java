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

import org.springframework.beans.factory.annotation.Value;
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
    /** A revoked token presented again within this window is treated as a lost response, not theft. */
    private final Duration reuseGrace;
    private final SecureRandom random = new SecureRandom();

    public TokenService(JwtEncoder encoder, RefreshTokenRepository repo, Clock clock,
            @Value("${app.auth.refresh-reuse-grace:PT5M}") Duration reuseGrace) {
        this.encoder = encoder;
        this.repo = repo;
        this.clock = clock;
        this.reuseGrace = reuseGrace;
    }

    @Transactional
    public TokenPair issue(UUID userId) {
        return issueWithRecord(userId).pair();
    }

    private record Issued(TokenPair pair, RefreshToken record) {
    }

    private Issued issueWithRecord(UUID userId) {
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
        RefreshToken record = repo.save(new RefreshToken(userId, hash(refresh), now.plus(REFRESH_TTL), now));
        return new Issued(new TokenPair(access, refresh, accessExpiresAt), record);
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
            return reissueWithinGrace(stored, now);
        }
        if (!stored.getExpiresAt().isAfter(now)) {
            throw new ApiException(401, "REFRESH_INVALID");
        }
        stored.revoke(now);
        Issued issued = issueWithRecord(stored.getUserId());
        stored.setReplacedById(issued.record().getId());
        return issued.pair();
    }

    /**
     * The client may have lost the response of a rotation. Within the grace window, if the successor is still
     * unused, revoke it and hand out a fresh pair; anything else is real reuse and revokes all sessions.
     * The old row is already locked by the caller (findByTokenHash); the successor row is locked here,
     * so concurrent grace reissues and a refresh of the successor serialise.
     */
    private TokenPair reissueWithinGrace(RefreshToken stored, Instant now) {
        boolean withinGrace = !now.isAfter(stored.getRevokedAt().plus(reuseGrace));
        RefreshToken successor = withinGrace && stored.getReplacedById() != null
                ? repo.findByIdForUpdate(stored.getReplacedById()).orElse(null)
                : null;
        if (successor == null || successor.getRevokedAt() != null) {
            repo.revokeAllByUserId(stored.getUserId(), now);
            throw new ApiException(401, "REFRESH_REUSED");
        }
        successor.revoke(now);
        Issued issued = issueWithRecord(stored.getUserId());
        // successor.replacedById stays null on purpose: a grace-revoked successor is not grace-eligible itself
        stored.setReplacedById(issued.record().getId());
        return issued.pair();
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
