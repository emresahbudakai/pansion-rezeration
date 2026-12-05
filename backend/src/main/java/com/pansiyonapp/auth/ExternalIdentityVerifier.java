package com.pansiyonapp.auth;

public interface ExternalIdentityVerifier {

    Provider provider();

    /**
     * @throws com.pansiyonapp.common.ApiException 401 {@code ID_TOKEN_INVALID} when the token is not acceptable,
     *         503 {@code IDENTITY_PROVIDER_UNAVAILABLE} when the provider's signing keys cannot be fetched
     */
    VerifiedIdentity verify(String idToken);
}
