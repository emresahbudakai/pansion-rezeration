package com.pansiyonapp.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.ResultActions;

import com.jayway.jsonpath.JsonPath;
import com.pansiyonapp.IntegrationTest;
import com.pansiyonapp.common.ApiException;

class AuthControllerTest extends IntegrationTest {

    @MockitoBean GoogleIdentityVerifier verifier;
    @MockitoBean AppleIdentityVerifier apple;
    @Autowired JdbcTemplate jdbc;

    private String sub;

    @BeforeEach
    void setUp() {
        sub = "sub-" + UUID.randomUUID();
        when(verifier.provider()).thenReturn(Provider.GOOGLE);
        when(verifier.verify("good")).thenReturn(new VerifiedIdentity(Provider.GOOGLE, sub, "a@b.com", "Ayse"));
        when(apple.provider()).thenReturn(Provider.APPLE);
        when(apple.verify("good")).thenReturn(new VerifiedIdentity(Provider.APPLE, sub, "x@privaterelay.appleid.com", null));
        when(verifier.verify("bad")).thenThrow(new ApiException(401, "ID_TOKEN_INVALID"));
    }

    private ResultActions postJson(String path, String json) throws Exception {
        return mvc.perform(post(path).contentType(MediaType.APPLICATION_JSON).content(json));
    }

    private ResultActions loginGoogle(String idToken) throws Exception {
        return postJson("/api/auth/google", "{\"idToken\":\"" + idToken + "\"}");
    }


    private int identities() {
        return jdbc.queryForObject("select count(*) from auth_identity where provider = 'GOOGLE' and provider_subject = ?",
                Integer.class, sub);
    }

    private int usersOfIdentity() {
        return jdbc.queryForObject("""
                select count(*) from app_user u join auth_identity i on i.user_id = u.id
                where i.provider_subject = ?""", Integer.class, sub);
    }

    @Test
    void firstLoginCreatesUser() throws Exception {
        loginGoogle("good").andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.refreshToken").isNotEmpty())
                .andExpect(jsonPath("$.accessExpiresAt").isNotEmpty());
        assertThat(identities()).isEqualTo(1);
        assertThat(usersOfIdentity()).isEqualTo(1);
        assertThat(jdbc.queryForObject("""
                select u.name from app_user u join auth_identity i on i.user_id = u.id
                where i.provider_subject = ?""", String.class, sub)).isEqualTo("Ayse");
    }

    @Test
    void secondLoginSameSubjectReusesUser() throws Exception {
        loginGoogle("good").andExpect(status().isOk());
        loginGoogle("good").andExpect(status().isOk());
        assertThat(identities()).isEqualTo(1);
        assertThat(usersOfIdentity()).isEqualTo(1);
    }

    @Test
    void missingNameFallsBackToEmail() throws Exception {
        when(verifier.verify("noname")).thenReturn(new VerifiedIdentity(Provider.GOOGLE, sub, "x@y.com", null));
        loginGoogle("noname").andExpect(status().isOk());
        assertThat(jdbc.queryForObject("""
                select u.name from app_user u join auth_identity i on i.user_id = u.id
                where i.provider_subject = ?""", String.class, sub)).isEqualTo("x@y.com");
    }

    @Test
    void invalidIdTokenGives401() throws Exception {
        loginGoogle("bad").andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("ID_TOKEN_INVALID"));
    }

    @Test
    void blankIdTokenGives400() throws Exception {
        loginGoogle("").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    void deletedAccountGives409() throws Exception {
        loginGoogle("good").andExpect(status().isOk());
        jdbc.update("""
                update app_user set deleted_at = now(), purge_after = now() where id = (select user_id from auth_identity
                where provider_subject = ?)""", sub);
        loginGoogle("good").andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ACCOUNT_PENDING_DELETION"));
    }

    private String nameOf(String provider) {
        return jdbc.queryForObject("""
                select u.name from app_user u join auth_identity i on i.user_id = u.id
                where i.provider = ? and i.provider_subject = ?""", String.class, provider, sub);
    }

    @Test
    void appleLoginTakesTheNameFromThePhoneOnlyWhenCreating() throws Exception {
        postJson("/api/auth/apple", "{\"idToken\":\"good\",\"name\":\"Ayşe Kaya\"}").andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isNotEmpty());
        assertThat(nameOf("APPLE")).isEqualTo("Ayşe Kaya");

        // Later sign-ins carry no name, and a different one must not rename the account.
        postJson("/api/auth/apple", "{\"idToken\":\"good\"}").andExpect(status().isOk());
        postJson("/api/auth/apple", "{\"idToken\":\"good\",\"name\":\"Baska\"}").andExpect(status().isOk());
        assertThat(nameOf("APPLE")).isEqualTo("Ayşe Kaya");
        assertThat(usersOfIdentity()).isEqualTo(1);
    }

    @Test
    void sameSubjectFromGoogleAndAppleAreTwoAccounts() throws Exception {
        loginGoogle("good").andExpect(status().isOk());
        postJson("/api/auth/apple", "{\"idToken\":\"good\",\"name\":\"Ayşe Kaya\"}").andExpect(status().isOk());
        assertThat(nameOf("GOOGLE")).isEqualTo("Ayse");
        assertThat(usersOfIdentity()).isEqualTo(2);
    }

    @Test
    void appleAccountHeldForDeletionIsRestored() throws Exception {
        postJson("/api/auth/apple", "{\"idToken\":\"good\"}").andExpect(status().isOk());
        jdbc.update("""
                update app_user set deleted_at = now(), purge_after = now() + interval '30 days'
                where id = (select user_id from auth_identity where provider_subject = ?)""", sub);
        postJson("/api/auth/apple", "{\"idToken\":\"good\"}").andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ACCOUNT_PENDING_DELETION"));
        postJson("/api/auth/apple/restore", "{\"idToken\":\"good\"}").andExpect(status().isOk());
        postJson("/api/auth/apple", "{\"idToken\":\"good\"}").andExpect(status().isOk());
    }

    @Test
    void refreshRotatesAndBlankRefreshGives400() throws Exception {
        String body = loginGoogle("good").andReturn().getResponse().getContentAsString();
        String refresh = JsonPath.read(body, "$.refreshToken");
        postJson("/api/auth/refresh", "{\"refreshToken\":\"" + refresh + "\"}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.accessToken").isNotEmpty());
        postJson("/api/auth/refresh", "{\"refreshToken\":\" \"}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    void logoutRevokesRefreshTokens() throws Exception {
        String body = loginGoogle("good").andReturn().getResponse().getContentAsString();
        String access = JsonPath.read(body, "$.accessToken");
        String refresh = JsonPath.read(body, "$.refreshToken");

        mvc.perform(post("/api/auth/logout").header("Authorization", "Bearer " + access))
                .andExpect(status().isNoContent());

        postJson("/api/auth/refresh", "{\"refreshToken\":\"" + refresh + "\"}")
                .andExpect(status().isUnauthorized());
    }
}
