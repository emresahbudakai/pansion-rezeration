package com.pansiyonapp.auth;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.pansiyonapp.common.ApiException;
import com.pansiyonapp.user.AccountDeletion;
import com.pansiyonapp.user.AppUser;
import com.pansiyonapp.user.AppUserRepository;

@Service
public class AuthService {

    private final List<ExternalIdentityVerifier> verifiers;
    private final AuthIdentityRepository identities;
    private final AppUserRepository users;
    private final TokenService tokens;
    private final AccountDeletion deletion;
    private final Clock clock;

    public AuthService(List<ExternalIdentityVerifier> verifiers, AuthIdentityRepository identities,
            AppUserRepository users, TokenService tokens, AccountDeletion deletion, Clock clock) {
        this.verifiers = verifiers;
        this.identities = identities;
        this.users = users;
        this.tokens = tokens;
        this.deletion = deletion;
        this.clock = clock;
    }

    /** @param name used for a new account when the token carries none (Apple); may be null */
    @Transactional
    public TokenPair login(Provider provider, String idToken, String name) {
        VerifiedIdentity id = verify(provider, idToken);
        return loginVerified(id.name() != null ? id
                : new VerifiedIdentity(id.provider(), id.subject(), id.email(), name));
    }

    /** Brings an account held for deletion back, then signs in. */
    @Transactional
    public TokenPair restore(Provider provider, String idToken) {
        VerifiedIdentity id = verify(provider, idToken);
        identities.findByProviderAndProviderSubject(id.provider(), id.subject())
                .ifPresent(i -> deletion.restore(i.getUserId()));
        return loginVerified(id);
    }

    private VerifiedIdentity verify(Provider provider, String idToken) {
        ExternalIdentityVerifier verifier = verifiers.stream()
                .filter(v -> v.provider() == provider).findFirst()
                .orElseThrow(() -> new ApiException(400, "PROVIDER_NOT_SUPPORTED"));
        return verifier.verify(idToken);
    }

    /** Dev-profile test login; only DevLoginController calls this. */
    @Transactional
    public TokenPair loginDev(String email, String name) {
        return loginVerified(new VerifiedIdentity(Provider.DEV, email, email, name));
    }

    private TokenPair loginVerified(VerifiedIdentity id) {
        UUID userId = identities.findByProviderAndProviderSubject(id.provider(), id.subject())
                .map(AuthIdentity::getUserId)
                .orElseGet(() -> createUser(id));
        AppUser user = users.findById(userId).orElseThrow();
        if (user.getDeletedAt() != null) {
            AccountDeletion.Pending pending = deletion.pending(userId);
            throw new ApiException(409, "ACCOUNT_PENDING_DELETION",
                    Map.of("purgeAfter", pending.purgeAfter(), "names", pending.names()));
        }
        return tokens.issue(userId);
    }

    private UUID createUser(VerifiedIdentity id) {
        Instant now = clock.instant();
        // app_user.name is NOT NULL; the name may be missing.
        String name = id.name() != null && !id.name().isBlank() ? id.name()
                : id.email() != null ? id.email() : "";
        UUID userId = users.save(new AppUser(name, id.email(), now)).getId();
        identities.save(new AuthIdentity(userId, id.provider(), id.subject(), now));
        return userId;
    }
}
