package com.pansiyonapp.pension;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.ResultActions;

import com.pansiyonapp.IntegrationTest;

class PensionSettingsTest extends IntegrationTest {

    @Autowired JdbcTemplate jdbc;

    private record Setup(UUID pensionId, String ownerToken) {
    }

    private Setup newPension() throws Exception {
        String token = tokenFor(newUser());
        String json = mvc.perform(post("/api/pensions").header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"P\",\"countryCode\":\"TR\",\"timezone\":\"Europe/Istanbul\"}"))
                .andReturn().getResponse().getContentAsString();
        return new Setup(UUID.fromString(com.jayway.jsonpath.JsonPath.read(json, "$.id")), token);
    }

    private String memberToken(UUID pensionId, String role) {
        UUID user = newUser();
        jdbc.update("insert into membership (user_id, pension_id, role, notifications_enabled) values (?, ?, ?, true)",
                user, pensionId, role);
        return tokenFor(user);
    }

    private ResultActions patchJson(String token, String url, String json) throws Exception {
        return mvc.perform(patch(url).header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON).content(json));
    }

    private ResultActions getJson(String token, String url) throws Exception {
        return mvc.perform(get(url).header("Authorization", "Bearer " + token));
    }

    private int auditCount(UUID pensionId, String entityType) {
        return jdbc.queryForObject("select count(*) from audit_log where pension_id = ? and entity_type = ?",
                Integer.class, pensionId, entityType);
    }

    @Test
    void ownerUpdatesTimesAndDeposit() throws Exception {
        Setup s = newPension();
        String url = "/api/pensions/" + s.pensionId();
        patchJson(s.ownerToken(), url, "{\"morningTime\":\"07:30\",\"depositTracking\":true}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.morningTime").value("07:30"))
                .andExpect(jsonPath("$.eveningTime").value("21:00"))
                .andExpect(jsonPath("$.depositTracking").value(true));
        getJson(s.ownerToken(), url).andExpect(status().isOk())
                .andExpect(jsonPath("$.morningTime").value("07:30"))
                .andExpect(jsonPath("$.depositTracking").value(true))
                .andExpect(jsonPath("$.myRole").value("OWNER"));
        String changes = jdbc.queryForObject(
                "select changes::text from audit_log where pension_id = ? and entity_type = 'pension' and action = 'UPDATE'",
                String.class, s.pensionId());
        assertThat(changes).contains("morningTime", "depositTracking").doesNotContain("eveningTime");
    }

    @Test
    void auditRecordsOnlyChangedFieldsAndNothingWhenUnchanged() throws Exception {
        Setup s = newPension();
        String url = "/api/pensions/" + s.pensionId();
        patchJson(s.ownerToken(), url, "{\"morningTime\":\"08:00\",\"eveningTime\":\"21:00\"}")
                .andExpect(status().isOk());
        assertThat(auditCount(s.pensionId(), "pension")).isZero();
        patchJson(s.ownerToken(), url, "{\"morningTime\":\"07:30\",\"eveningTime\":\"21:00\"}")
                .andExpect(status().isOk());
        assertThat(auditCount(s.pensionId(), "pension")).isEqualTo(1);
        String changes = jdbc.queryForObject(
                "select changes::text from audit_log where pension_id = ? and entity_type = 'pension'",
                String.class, s.pensionId());
        assertThat(changes).contains("morningTime").doesNotContain("eveningTime");
    }

    @Test
    void editorCannotChangeSettings() throws Exception {
        Setup s = newPension();
        patchJson(memberToken(s.pensionId(), "EDITOR"), "/api/pensions/" + s.pensionId(),
                "{\"depositTracking\":true}")
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("INSUFFICIENT_ROLE"));
    }

    @Test
    void viewerCanReadAndNonMemberGets404() throws Exception {
        Setup s = newPension();
        String url = "/api/pensions/" + s.pensionId();
        getJson(memberToken(s.pensionId(), "VIEWER"), url).andExpect(status().isOk())
                .andExpect(jsonPath("$.myRole").value("VIEWER"));
        getJson(tokenFor(newUser()), url).andExpect(status().isNotFound());
        patchJson(tokenFor(newUser()), url, "{\"depositTracking\":true}").andExpect(status().isNotFound());
    }

    @Test
    void httpLocationUrlRejected() throws Exception {
        Setup s = newPension();
        patchJson(s.ownerToken(), "/api/pensions/" + s.pensionId(), "{\"locationUrl\":\"http://maps.example/x\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_URL"));
    }

    @Test
    void tooLongLocationUrlRejected() throws Exception {
        Setup s = newPension();
        patchJson(s.ownerToken(), "/api/pensions/" + s.pensionId(),
                "{\"locationUrl\":\"https://" + "a".repeat(493) + "\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_URL"));
    }

    @Test
    void httpsLocationUrlSavedThenEmptyClears() throws Exception {
        Setup s = newPension();
        String url = "/api/pensions/" + s.pensionId();
        patchJson(s.ownerToken(), url, "{\"locationUrl\":\"https://maps.example/x\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.locationUrl").value("https://maps.example/x"));
        patchJson(s.ownerToken(), url, "{\"locationUrl\":\"\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.locationUrl").doesNotExist());
        getJson(s.ownerToken(), url).andExpect(jsonPath("$.locationUrl").doesNotExist());
    }

    @Test
    void emptyLocationUrlClears() throws Exception {
        Setup s = newPension();
        jdbc.update("update pension set location_url = 'https://x.example' where id = ?", s.pensionId());
        patchJson(s.ownerToken(), "/api/pensions/" + s.pensionId(), "{\"locationUrl\":\"  \"}")
                .andExpect(status().isOk());
        assertThat(jdbc.queryForObject("select location_url from pension where id = ?", String.class,
                s.pensionId())).isNull();
    }

    @Test
    void absentFieldsUnchanged() throws Exception {
        Setup s = newPension();
        patchJson(s.ownerToken(), "/api/pensions/" + s.pensionId(), "{}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("P"))
                .andExpect(jsonPath("$.timezone").value("Europe/Istanbul"));
    }

    @Test
    void invalidTimeFormatsRejected() throws Exception {
        Setup s = newPension();
        String url = "/api/pensions/" + s.pensionId();
        for (String bad : new String[] { "7:30", "25:00", "07:60", "07:30:00", "abc", "" }) {
            patchJson(s.ownerToken(), url, "{\"morningTime\":\"" + bad + "\"}")
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        }
    }

    @Test
    void sharedValidationAppliesToUpdate() throws Exception {
        Setup s = newPension();
        String url = "/api/pensions/" + s.pensionId();
        patchJson(s.ownerToken(), url, "{\"name\":\"   \"}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        patchJson(s.ownerToken(), url, "{\"countryCode\":\"ZZ\"}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        patchJson(s.ownerToken(), url, "{\"timezone\":\"Mars/Olympus\"}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_TIMEZONE"));
        patchJson(s.ownerToken(), url, "{\"name\":\" New \",\"countryCode\":\"de\",\"timezone\":\"Europe/Berlin\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("New"))
                .andExpect(jsonPath("$.countryCode").value("DE"))
                .andExpect(jsonPath("$.timezone").value("Europe/Berlin"));
    }

    @Test
    void viewerCanToggleOwnNotifications() throws Exception {
        Setup s = newPension();
        String viewer = memberToken(s.pensionId(), "VIEWER");
        patchJson(viewer, "/api/pensions/" + s.pensionId() + "/me", "{\"notificationsEnabled\":false}")
                .andExpect(status().isNoContent());
        getJson(viewer, "/api/me")
                .andExpect(jsonPath("$.memberships[0].notificationsEnabled").value(false));
        assertThat(auditCount(s.pensionId(), "membership")).isEqualTo(1);
        // Owner's own flag is untouched.
        getJson(s.ownerToken(), "/api/me")
                .andExpect(jsonPath("$.memberships[0].notificationsEnabled").value(true));
        // No change, no audit row.
        patchJson(viewer, "/api/pensions/" + s.pensionId() + "/me", "{\"notificationsEnabled\":false}")
                .andExpect(status().isNoContent());
        assertThat(auditCount(s.pensionId(), "membership")).isEqualTo(1);
    }

    @Test
    void notificationToggleValidatesAndGatesMembership() throws Exception {
        Setup s = newPension();
        String url = "/api/pensions/" + s.pensionId() + "/me";
        patchJson(s.ownerToken(), url, "{}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        patchJson(s.ownerToken(), url, "{\"notificationsEnabled\":\"\"}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        patchJson(tokenFor(newUser()), url, "{\"notificationsEnabled\":false}").andExpect(status().isNotFound());
    }
}
