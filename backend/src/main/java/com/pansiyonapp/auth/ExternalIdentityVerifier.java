package com.pansiyonapp.auth;

public interface ExternalIdentityVerifier {

    Provider provider();

    /** @throws com.pansiyonapp.common.ApiException 401 {@code ID_TOKEN_INVALID} when the token is not acceptable */
    VerifiedIdentity verify(String idToken);
}
