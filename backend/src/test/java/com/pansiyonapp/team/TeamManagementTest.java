package com.pansiyonapp.team;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;

class TeamManagementTest extends TeamTestBase {

    private String members(Setup s) {
        return "/api/pensions/" + s.pensionId() + "/members";
    }

    @Test
    void listOrderedByRoleAndViewerMayList() throws Exception {
        Setup s = newPension();
        Member viewer = newMember(s.pensionId(), "VIEWER");
        newMember(s.pensionId(), "EDITOR");
        getJson(viewer.token(), members(s)).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[0].role").value("OWNER"))
                .andExpect(jsonPath("$[0].userId").value(s.ownerId().toString()))
                .andExpect(jsonPath("$[0].name").exists())
                .andExpect(jsonPath("$[0].notificationsEnabled").exists())
                .andExpect(jsonPath("$[1].role").value("EDITOR"))
                .andExpect(jsonPath("$[2].role").value("VIEWER"));
    }

    @Test
    void ownerChangesRoleAndAudits() throws Exception {
        Setup s = newPension();
        Member editor = newMember(s.pensionId(), "EDITOR");
        patchJson(s.token(), members(s) + "/" + editor.userId(), "{\"role\":\"VIEWER\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.userId").value(editor.userId().toString()))
                .andExpect(jsonPath("$.role").value("VIEWER"));
        assertThat(jdbc.queryForObject("select role from membership where user_id = ?", String.class,
                editor.userId())).isEqualTo("VIEWER");
        assertThat(jdbc.queryForObject(
                "select count(*) from audit_log where pension_id = ? and entity_type = 'membership' and action = 'UPDATE'",
                Integer.class, s.pensionId())).isEqualTo(1);
    }

    @Test
    void roleChangeRules() throws Exception {
        Setup s = newPension();
        Member editor = newMember(s.pensionId(), "EDITOR");
        patchJson(s.token(), members(s) + "/" + editor.userId(), "{\"role\":\"OWNER\"}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_ROLE"));
        patchJson(s.token(), members(s) + "/" + s.ownerId(), "{\"role\":\"EDITOR\"}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("CANNOT_CHANGE_OWNER"));
        patchJson(s.token(), members(s) + "/" + newUser(), "{\"role\":\"EDITOR\"}")
                .andExpect(status().isNotFound());
        patchJson(editor.token(), members(s) + "/" + editor.userId(), "{\"role\":\"VIEWER\"}")
                .andExpect(status().isForbidden());
    }

    @Test
    void ownerCannotLeaveOrBeRemoved() throws Exception {
        Setup s = newPension();
        deleteReq(s.token(), members(s) + "/me").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("OWNER_CANNOT_LEAVE"));
        deleteReq(s.token(), members(s) + "/" + s.ownerId()).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("CANNOT_REMOVE_OWNER"));
    }

    @Test
    void removedMemberLosesAccess() throws Exception {
        Setup s = newPension();
        Member editor = newMember(s.pensionId(), "EDITOR");
        getJson(editor.token(), "/api/pensions/" + s.pensionId()).andExpect(status().isOk());
        deleteReq(s.token(), members(s) + "/" + editor.userId()).andExpect(status().isNoContent());
        getJson(editor.token(), "/api/pensions/" + s.pensionId()).andExpect(status().isNotFound());
        deleteReq(s.token(), members(s) + "/" + editor.userId()).andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject(
                "select count(*) from audit_log where pension_id = ? and action = 'REMOVE'",
                Integer.class, s.pensionId())).isEqualTo(1);
    }

    @Test
    void memberCanLeaveViaMeRoute() throws Exception {
        Setup s = newPension();
        Member viewer = newMember(s.pensionId(), "VIEWER");
        deleteReq(viewer.token(), members(s) + "/me").andExpect(status().isNoContent());
        getJson(viewer.token(), "/api/pensions/" + s.pensionId()).andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject(
                "select count(*) from audit_log where pension_id = ? and action = 'LEAVE'",
                Integer.class, s.pensionId())).isEqualTo(1);
    }

    @Test
    void editorCannotRemoveOthers() throws Exception {
        Setup s = newPension();
        Member editor = newMember(s.pensionId(), "EDITOR");
        Member viewer = newMember(s.pensionId(), "VIEWER");
        deleteReq(editor.token(), members(s) + "/" + viewer.userId()).andExpect(status().isForbidden());
    }
}
