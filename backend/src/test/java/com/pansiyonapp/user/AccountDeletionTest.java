package com.pansiyonapp.user;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

import com.jayway.jsonpath.JsonPath;
import com.pansiyonapp.ApiTestBase;
import com.pansiyonapp.auth.ExternalIdentityVerifier;
import com.pansiyonapp.auth.Provider;
import com.pansiyonapp.auth.VerifiedIdentity;

class AccountDeletionTest extends ApiTestBase {

    private static final List<String> PENSION_TABLES = List.of("membership", "invite_code", "room_group", "room",
            "guest", "booking", "stay", "audit_log", "notification_log");

    @MockitoBean ExternalIdentityVerifier verifier;
    @Autowired AccountDeletion accounts;

    /** A user that signed in with Google; the id token is the user's own random string. */
    private record Login(String idToken, UUID userId, String access, String refresh) {
    }

    @BeforeEach
    void google() {
        when(verifier.provider()).thenReturn(Provider.GOOGLE);
    }

    private ResultActions postAnonymous(String url, String json) throws Exception {
        return mvc.perform(MockMvcRequestBuilders.post(url).contentType(MediaType.APPLICATION_JSON).content(json));
    }

    private ResultActions google(String path, String idToken) throws Exception {
        return postAnonymous("/api/auth/google" + path, "{\"idToken\":\"%s\"}".formatted(idToken));
    }

    private Login signIn() throws Exception {
        String idToken = "t-" + UUID.randomUUID();
        when(verifier.verify(idToken)).thenReturn(new VerifiedIdentity(Provider.GOOGLE, idToken, "a@b.com", "Ayse"));
        return signIn(idToken);
    }

    private Login signIn(String idToken) throws Exception {
        String json = google("", idToken).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        UUID userId = jdbc.queryForObject("select user_id from auth_identity where provider_subject = ?", UUID.class, idToken);
        return new Login(idToken, userId, JsonPath.read(json, "$.accessToken"), JsonPath.read(json, "$.refreshToken"));
    }

    /** The login's own pension with one of everything in it. */
    private Setup ownPension(Login owner) throws Exception {
        String json = postJson(owner.access(), "/api/pensions",
                "{\"name\":\"Köy Pansiyonu\",\"countryCode\":\"TR\",\"timezone\":\"Europe/Istanbul\"}")
                .andExpect(status().is2xxSuccessful()).andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        Setup s = new Setup(UUID.fromString(JsonPath.read(json, "$.id")), owner.userId(), owner.access());
        UUID room = rooms(s, "101:2").get("101");
        UUID booking = testDb().insertBooking(s.pensionId(), insertGuest(s, "Fatma", "+905321234567"), owner.userId());
        UUID stay = testDb().insertStay(s.pensionId(), booking, room, today(), today().plusDays(2), "CONFIRMED", null);
        jdbc.update("insert into audit_log (pension_id, user_id, entity_type, entity_id, action) values (?, ?, 'stay', ?, 'CREATE')",
                s.pensionId(), owner.userId(), stay);
        jdbc.update("insert into notification_log (pension_id, kind, ref_key) values (?, 'MORNING', 'x')", s.pensionId());
        postJson(owner.access(), "/api/pensions/" + s.pensionId() + "/invites", "{\"role\":\"EDITOR\"}");
        return s;
    }

    private ResultActions delete(String token, UUID... ownedPensionIds) throws Exception {
        String ids = String.join(",", java.util.Arrays.stream(ownedPensionIds).map(id -> "\"" + id + "\"").toList());
        return postJson(token, "/api/me/deletion", "{\"ownedPensionIds\":[" + ids + "]}");
    }

    private int count(String table, UUID pensionId) {
        return jdbc.queryForObject("select count(*) from " + table + " where pension_id = ?", Integer.class, pensionId);
    }

    private void join(UUID pensionId, UUID userId, String role) {
        testDb().insertMembership(pensionId, userId, role, true);
    }

    @Test
    void employeeIsErasedAtOnceAndTheRecordsStay() throws Exception {
        Setup s = newPension();
        Login employee = signIn();
        join(s.pensionId(), employee.userId(), "EDITOR");
        testDb().insertDevice(employee.userId(), "ExponentPushToken[" + UUID.randomUUID() + "]");
        UUID room = rooms(s, "101:2").get("101");
        UUID booking = testDb().insertBooking(s.pensionId(), insertGuest(s, "Fatma", "+905321234567"), employee.userId());
        UUID stay = testDb().insertStay(s.pensionId(), booking, room, today(), today().plusDays(2), "CONFIRMED", null);
        patchJson(employee.access(), "/api/pensions/" + s.pensionId() + "/stays/" + stay, "{\"guestCount\":1}");

        delete(employee.access()).andExpect(status().isNoContent());

        var row = jdbc.queryForMap("select * from app_user where id = ?", employee.userId());
        assertThat(row.get("name")).isEqualTo("Silinmiş kullanıcı");
        assertThat(row.get("email")).isNull();
        assertThat(row.get("deleted_at")).isNotNull();
        assertThat(row.get("purge_after")).isNull();
        for (String table : List.of("auth_identity", "refresh_token", "device_token", "invite_attempt", "membership")) {
            assertThat(jdbc.queryForObject("select count(*) from " + table + " where user_id = ?", Integer.class,
                    employee.userId())).as(table).isZero();
        }
        getJson(s.token(), "/api/pensions/" + s.pensionId() + "/stays/" + stay).andExpect(status().isOk());
        assertThat(jdbc.queryForObject("select count(*) from audit_log where pension_id = ? and action = 'LEAVE'",
                Integer.class, s.pensionId())).isEqualTo(1);
    }

    @Test
    void theDeletedAccountsTokensStopWorking() throws Exception {
        Setup s = newPension();
        Login employee = signIn();
        join(s.pensionId(), employee.userId(), "EDITOR");
        delete(employee.access()).andExpect(status().isNoContent());

        getJson(employee.access(), "/api/me").andExpect(status().isUnauthorized());
        getJson(employee.access(), "/api/pensions/" + s.pensionId()).andExpect(status().isNotFound());
        postJson(employee.access(), "/api/pensions", "{\"name\":\"Y\",\"countryCode\":\"TR\",\"timezone\":\"Europe/Istanbul\"}")
                .andExpect(status().isUnauthorized());
        postJson(employee.access(), "/api/invites/accept", "{\"code\":\"ABC123\"}").andExpect(status().isUnauthorized());
        postAnonymous("/api/auth/refresh", "{\"refreshToken\":\"" + employee.refresh() + "\"}")
                .andExpect(status().isUnauthorized());
    }

    @Test
    void anErasedEmployeeSignsInAsSomeoneNew() throws Exception {
        Login employee = signIn();
        delete(employee.access()).andExpect(status().isNoContent());
        Login again = signIn(employee.idToken());
        assertThat(again.userId()).isNotEqualTo(employee.userId());
    }

    @Test
    void theNameTypedOnTheInviteGoesToo() throws Exception {
        Setup s = newPension();
        Login employee = signIn();
        String json = postJson(s.token(), "/api/pensions/" + s.pensionId() + "/invites",
                "{\"role\":\"EDITOR\",\"name\":\"Ayse\"}").andReturn().getResponse().getContentAsString();
        String code = JsonPath.read(json, "$.code");
        postJson(employee.access(), "/api/invites/accept", "{\"code\":\"" + code + "\"}").andExpect(status().is2xxSuccessful());
        delete(employee.access()).andExpect(status().isNoContent());
        assertThat(jdbc.queryForObject("select name from invite_code where code = ?", String.class, code)).isNull();
    }

    @Test
    void ownerIsHeldFor30DaysAndEveryoneLosesAccess() throws Exception {
        Login owner = signIn();
        Setup s = ownPension(owner);
        String editor = memberToken(s.pensionId(), "EDITOR");

        delete(owner.access(), s.pensionId()).andExpect(status().isNoContent());

        getJson(editor, "/api/pensions/" + s.pensionId()).andExpect(status().isNotFound());
        getJson(owner.access(), "/api/me").andExpect(status().isUnauthorized());
        String body = google("", owner.idToken()).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ACCOUNT_PENDING_DELETION"))
                .andExpect(jsonPath("$.names[0]").value("Köy Pansiyonu"))
                .andReturn().getResponse().getContentAsString();
        Instant purgeAfter = Instant.parse(JsonPath.read(body, "$.purgeAfter"));
        assertThat(Duration.between(clock.instant(), purgeAfter).toMinutes()).isBetween(30 * 24 * 60 - 2L, 30 * 24 * 60L);
        assertThat(count("stay", s.pensionId())).isEqualTo(1);
    }

    @Test
    void restoringBringsEverythingBack() throws Exception {
        Login owner = signIn();
        Setup s = ownPension(owner);
        String editor = memberToken(s.pensionId(), "EDITOR");
        delete(owner.access(), s.pensionId()).andExpect(status().isNoContent());

        String json = google("/restore", owner.idToken()).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        getJson(JsonPath.read(json, "$.accessToken"), "/api/me").andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Ayse"))
                .andExpect(jsonPath("$.memberships[0].role").value("OWNER"));
        getJson(editor, "/api/pensions/" + s.pensionId()).andExpect(status().isOk());

        clock.advance(Duration.ofDays(31));
        accounts.run(clock.instant());
        assertThat(count("stay", s.pensionId())).isEqualTo(1);
        google("", owner.idToken()).andExpect(status().isOk());
    }

    @Test
    void after30DaysThePensionAndTheOwnerAreGoneAndOthersStay() throws Exception {
        Login owner = signIn();
        Setup s = ownPension(owner);
        Setup other = newPension();
        join(other.pensionId(), owner.userId(), "VIEWER");
        UUID editor = newUser();
        join(s.pensionId(), editor, "EDITOR");
        delete(owner.access(), s.pensionId()).andExpect(status().isNoContent());

        accounts.run(clock.instant().plus(Duration.ofDays(29)));
        assertThat(count("stay", s.pensionId())).isEqualTo(1);

        accounts.run(clock.instant().plus(Duration.ofDays(30)));
        for (String table : PENSION_TABLES) {
            assertThat(count(table, s.pensionId())).as(table).isZero();
        }
        assertThat(jdbc.queryForObject("select count(*) from pension where id = ?", Integer.class, s.pensionId())).isZero();
        assertThat(jdbc.queryForObject("select name from app_user where id = ?", String.class, owner.userId()))
                .isEqualTo("Silinmiş kullanıcı");
        assertThat(jdbc.queryForObject("select count(*) from auth_identity where user_id = ?", Integer.class, owner.userId())).isZero();
        assertThat(jdbc.queryForObject("select name from app_user where id = ?", String.class, editor)).isEqualTo("Test User");
        assertThat(count("membership", other.pensionId())).isEqualTo(1);
    }

    @Test
    void aPendingOwnerIsNotListedInOtherTeams() throws Exception {
        Login owner = signIn();
        Setup s = ownPension(owner);
        Setup other = newPension();
        join(other.pensionId(), owner.userId(), "EDITOR");
        delete(owner.access(), s.pensionId()).andExpect(status().isNoContent());
        getJson(other.token(), "/api/pensions/" + other.pensionId() + "/members")
                .andExpect(jsonPath("$.length()").value(1));
        getJson(owner.access(), "/api/pensions/" + other.pensionId()).andExpect(status().isNotFound());
    }

    @Test
    void ownedPensionsMustBeTheOnesTheUserConfirmed() throws Exception {
        Login owner = signIn();
        Setup s = ownPension(owner);
        delete(owner.access()).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("OWNED_PENSIONS_CHANGED"));
        getJson(owner.access(), "/api/pensions/" + s.pensionId()).andExpect(status().isOk());
        postJson(owner.access(), "/api/me/deletion", "{}").andExpect(status().isBadRequest());
    }

    /** A new table with pension data must be added to the purge (and to the list above). */
    @Test
    void thePurgeCoversEveryPensionTable() {
        assertThat(jdbc.queryForList("select table_name from information_schema.columns"
                + " where column_name = 'pension_id' and table_schema = 'public'", String.class))
                .containsExactlyInAnyOrderElementsOf(PENSION_TABLES);
    }
}
