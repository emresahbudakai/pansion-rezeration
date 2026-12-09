package com.pansiyonapp.team;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import java.util.UUID;

import org.junit.jupiter.api.Test;

class InviteFlowTest extends TeamTestBase {

    private String url(Setup s, String suffix) {
        return "/api/pensions/" + s.pensionId() + suffix;
    }

    @Test
    void editorInviteFlow() throws Exception {
        Setup s = newPension();
        String code = createInvite(s, "EDITOR");
        UUID user = newUser();

        String messy = " " + code.substring(0, 3).toLowerCase() + " " + code.substring(3).toLowerCase() + " ";
        accept(tokenFor(user), messy).andExpect(status().isOk())
                .andExpect(jsonPath("$.pensionId").value(s.pensionId().toString()))
                .andExpect(jsonPath("$.pensionName").value("Pansiyon X"))
                .andExpect(jsonPath("$.role").value("EDITOR"));

        assertThat(jdbc.queryForObject(
                "select notifications_enabled from membership where user_id = ? and pension_id = ? and role = 'EDITOR'",
                Boolean.class, user, s.pensionId())).isTrue();
        assertThat(jdbc.queryForObject("select used_by from invite_code where code = ?", UUID.class, code))
                .isEqualTo(user);
    }

    @Test
    void createInviteResponseShape() throws Exception {
        Setup s = newPension();
        postJson(s.token(), url(s, "/invites"), "{\"role\":\"VIEWER\"}").andExpect(status().isCreated())
                .andExpect(jsonPath("$.code").value(org.hamcrest.Matchers.matchesPattern("[A-Z2-9]{6}")))
                .andExpect(jsonPath("$.role").value("VIEWER"))
                .andExpect(jsonPath("$.expiresAt").exists());
    }

    @Test
    void inviteNameIsTrimmedStoredAndListed() throws Exception {
        Setup s = newPension();
        postJson(s.token(), url(s, "/invites"), "{\"role\":\"EDITOR\",\"name\":\"  Ayşe Hanım \"}")
                .andExpect(status().isCreated()).andExpect(jsonPath("$.name").value("Ayşe Hanım"));
        getJson(s.token(), url(s, "/invites")).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].name").value("Ayşe Hanım"));
    }

    @Test
    void inviteNameIsOptionalForTheOlderApp() throws Exception {
        Setup s = newPension();
        postJson(s.token(), url(s, "/invites"), "{\"role\":\"VIEWER\"}").andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").doesNotExist());
        postJson(s.token(), url(s, "/invites"), "{\"role\":\"VIEWER\",\"name\":\"   \"}")
                .andExpect(status().isCreated()).andExpect(jsonPath("$.name").doesNotExist());
        assertThat(jdbc.queryForObject("select count(*) from invite_code where pension_id = ? and name is null",
                Long.class, s.pensionId())).isEqualTo(2);
    }

    @Test
    void inviteNameLongerThan60IsRejected() throws Exception {
        Setup s = newPension();
        postJson(s.token(), url(s, "/invites"), "{\"role\":\"VIEWER\",\"name\":\"" + "a".repeat(61) + "\"}")
                .andExpect(status().isBadRequest());
        postJson(s.token(), url(s, "/invites"), "{\"role\":\"VIEWER\",\"name\":\"" + "a".repeat(60) + "\"}")
                .andExpect(status().isCreated());
    }

    @Test
    void viewerJoinsWithNotificationsOn() throws Exception {
        Setup s = newPension();
        String code = createInvite(s, "VIEWER");
        UUID user = newUser();
        accept(tokenFor(user), code).andExpect(status().isOk()).andExpect(jsonPath("$.role").value("VIEWER"));
        assertThat(jdbc.queryForObject(
                "select notifications_enabled from membership where user_id = ? and pension_id = ?",
                Boolean.class, user, s.pensionId())).isTrue();
    }

    @Test
    void migrationV6EnablesNotificationsForEveryone() throws Exception {
        Setup s = newPension();
        jdbc.update("update membership set notifications_enabled = false where pension_id = ?", s.pensionId());
        jdbc.execute(new String(new org.springframework.core.io.ClassPathResource(
                "db/migration/V6__notify_everyone.sql").getInputStream().readAllBytes(),
                java.nio.charset.StandardCharsets.UTF_8));
        assertThat(jdbc.queryForObject("select count(*) from membership where not notifications_enabled",
                Long.class)).isZero();
    }

    @Test
    void codeIsSingleUse() throws Exception {
        Setup s = newPension();
        String code = createInvite(s, "EDITOR");
        accept(tokenFor(newUser()), code).andExpect(status().isOk());
        accept(tokenFor(newUser()), code).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVITE_INVALID"));
    }

    @Test
    void unknownCodeRejected() throws Exception {
        accept(tokenFor(newUser()), "ZZZZZZ").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVITE_INVALID"));
    }

    @Test
    void expiredCodeRejected() throws Exception {
        Setup s = newPension();
        String code = createInvite(s, "EDITOR");
        clock.advance(Duration.ofHours(49));
        accept(tokenFor(newUser()), code).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVITE_INVALID"));
    }

    @Test
    void softDeletedPensionCodeRejected() throws Exception {
        Setup s = newPension();
        String code = createInvite(s, "EDITOR");
        jdbc.update("update pension set deleted_at = now() where id = ?", s.pensionId());
        accept(tokenFor(newUser()), code).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVITE_INVALID"));
    }

    @Test
    void alreadyMemberGets409AndCodeStaysUnused() throws Exception {
        Setup s = newPension();
        String code = createInvite(s, "EDITOR");
        accept(s.token(), code).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ALREADY_MEMBER"));
        assertThat(jdbc.queryForObject("select used_at is null from invite_code where code = ?",
                Boolean.class, code)).isTrue();
    }

    @Test
    void bruteForceLimited() throws Exception {
        Setup s = newPension();
        String code = createInvite(s, "EDITOR");
        UUID user = newUser();
        String token = tokenFor(user);
        for (int i = 0; i < 10; i++) {
            accept(token, "BAD" + i + "XY").andExpect(status().isBadRequest());
        }
        accept(token, code).andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("TOO_MANY_ATTEMPTS"));
        assertThat(jdbc.queryForObject("select count(*) from invite_attempt where user_id = ? and not success",
                Integer.class, user)).isEqualTo(11);
        // an hour later the window has passed
        clock.advance(Duration.ofMinutes(61));
        accept(token, code).andExpect(status().isOk());
    }

    @Test
    void overlongInviteCodeIs400() throws Exception {
        accept(tokenFor(newUser()), "A".repeat(17)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    void ownerInviteRoleRejected() throws Exception {
        Setup s = newPension();
        postJson(s.token(), url(s, "/invites"), "{\"role\":\"OWNER\"}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_ROLE"));
        postJson(s.token(), url(s, "/invites"), "{\"role\":\"BOSS\"}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        postJson(s.token(), url(s, "/invites"), "{}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    void editorCannotInvite() throws Exception {
        Setup s = newPension();
        Member editor = newMember(s.pensionId(), "EDITOR");
        postJson(editor.token(), url(s, "/invites"), "{\"role\":\"VIEWER\"}").andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("INSUFFICIENT_ROLE"));
    }

    @Test
    void listInvitesReturnsOnlyActiveCodesOfThisPension() throws Exception {
        Setup s = newPension();
        Setup other = newPension();
        String active = createInvite(s, "EDITOR");
        String used = createInvite(s, "VIEWER");
        accept(tokenFor(newUser()), used).andExpect(status().isOk());
        String expired = createInvite(s, "VIEWER");
        jdbc.update("update invite_code set expires_at = ? where code = ?",
                java.sql.Timestamp.from(clock.instant().minusSeconds(60)), expired);
        createInvite(other, "EDITOR");

        getJson(s.token(), url(s, "/invites")).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].code").value(active))
                .andExpect(jsonPath("$[0].role").value("EDITOR"))
                .andExpect(jsonPath("$[0].expiresAt").exists());
    }

    @Test
    void listInvitesRequiresOwner() throws Exception {
        Setup s = newPension();
        Member editor = newMember(s.pensionId(), "EDITOR");
        getJson(editor.token(), url(s, "/invites")).andExpect(status().isForbidden());
    }

    @Test
    void revokeInviteDeletesCodeAndItCanNoLongerBeAccepted() throws Exception {
        Setup s = newPension();
        String code = createInvite(s, "EDITOR");
        deleteReq(s.token(), url(s, "/invites/" + code)).andExpect(status().isNoContent());
        assertThat(jdbc.queryForObject("select count(*) from invite_code where code = ?", Integer.class, code))
                .isZero();
        assertThat(jdbc.queryForObject(
                "select count(*) from audit_log where pension_id = ? and action = 'INVITE_REVOKED'",
                Integer.class, s.pensionId())).isEqualTo(1);
        accept(tokenFor(newUser()), code).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVITE_INVALID"));
    }

    @Test
    void revokeInviteOfOtherPensionIs404AndKeepsCode() throws Exception {
        Setup s = newPension();
        Setup other = newPension();
        String code = createInvite(other, "EDITOR");
        deleteReq(s.token(), url(s, "/invites/" + code)).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("INVITE_NOT_FOUND"));
        assertThat(jdbc.queryForObject("select count(*) from invite_code where code = ?", Integer.class, code))
                .isEqualTo(1);
    }
}
