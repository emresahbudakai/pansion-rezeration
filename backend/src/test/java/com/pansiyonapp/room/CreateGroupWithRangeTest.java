package com.pansiyonapp.room;

import static org.hamcrest.Matchers.contains;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;


import java.util.UUID;

import org.junit.jupiter.api.Test;

class CreateGroupWithRangeTest extends RoomTestBase {

    @Test
    void rangeCreatesTenRoomsWithOverrides() throws Exception {
        Setup s = newPension();
        createGroup(s, "Ana bina", 101, 110, 2, "{\"103\":3,\"106\":3,\"110\":3}")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.group.name").value("Ana bina"))
                .andExpect(jsonPath("$.group.isDefault").value(false))
                .andExpect(jsonPath("$.group.sortOrder").value(1))
                .andExpect(jsonPath("$.rooms.length()").value(10))
                .andExpect(jsonPath("$.rooms[?(@.name=='103')].beds").value(3))
                .andExpect(jsonPath("$.rooms[?(@.name=='104')].beds").value(2))
                .andExpect(jsonPath("$.rooms[0].name").value("101"))
                .andExpect(jsonPath("$.rooms[9].sortOrder").value(9));
        assertThat(roomCount(s.pensionId())).isEqualTo(10);
    }

    @Test
    void babaPansiyonuKurulumu() throws Exception {
        Setup s = newPension();
        createGroup(s, "Alt kat", 101, 110, 2, "{}").andExpect(status().isCreated());
        createGroup(s, "Ust kat", 201, 211, 2, "{\"211\":5}").andExpect(status().isCreated())
                .andExpect(jsonPath("$.group.sortOrder").value(2));
        assertThat(roomCount(s.pensionId())).isEqualTo(21);
        getJson(s.token(), "/api/pensions/" + s.pensionId() + "/structure")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.groups.length()").value(3))
                .andExpect(jsonPath("$.groups[0].isDefault").value(true))
                .andExpect(jsonPath("$.groups[0].rooms.length()").value(0))
                .andExpect(jsonPath("$.groups[1].name").value("Alt kat"))
                .andExpect(jsonPath("$.groups[2].rooms[?(@.name=='211')].beds").value(5));
    }

    @Test
    void reversedRangeRejected() throws Exception {
        Setup s = newPension();
        createGroup(s, "G", 110, 101, 2, "{}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_RANGE"));
        assertThat(roomCount(s.pensionId())).isZero();
    }

    @Test
    void nonNumericRangeRejected() throws Exception {
        Setup s = newPension();
        postJson(s.token(), "/api/pensions/" + s.pensionId() + "/groups",
                "{\"name\":\"G\",\"rangeStart\":\"A1\",\"rangeEnd\":\"A9\",\"defaultBeds\":2,\"bedOverrides\":{}}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        assertThat(roomCount(s.pensionId())).isZero();
    }

    @Test
    void fractionalRangeRejected() throws Exception {
        Setup s = newPension();
        postJson(s.token(), "/api/pensions/" + s.pensionId() + "/groups",
                "{\"name\":\"G\",\"rangeStart\":101.5,\"rangeEnd\":105,\"defaultBeds\":2,\"bedOverrides\":{}}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        assertThat(roomCount(s.pensionId())).isZero();
    }

    @Test
    void tooLargeRangeRejected() throws Exception {
        Setup s = newPension();
        createGroup(s, "G", 1, 101, 2, "{}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("RANGE_TOO_LARGE"));
        createGroup(s, "G", 1, 100, 2, "{}").andExpect(status().isCreated());
        assertThat(roomCount(s.pensionId())).isEqualTo(100);
    }

    @Test
    void overlappingExistingNamesRejected() throws Exception {
        Setup s = newPension();
        createGroup(s, "A", 101, 110, 2, "{}").andExpect(status().isCreated());
        createGroup(s, "B", 105, 115, 2, "{}")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ROOM_NAME_TAKEN"))
                .andExpect(jsonPath("$.names").value(contains("105", "106", "107", "108", "109", "110")));
        assertThat(roomCount(s.pensionId())).isEqualTo(10);
        Integer groups = jdbc.queryForObject("select count(*) from room_group where pension_id = ?",
                Integer.class, s.pensionId());
        assertThat(groups).isEqualTo(2); // default + A only
    }

    @Test
    void existingNameClashIsCaseInsensitiveAndArchivedRoomsCount() throws Exception {
        Setup s = newPension();
        createRoom(s, "7", 2);
        jdbc.update("update room set archived_at = now() where pension_id = ?", s.pensionId());
        createGroup(s, "G", 5, 8, 2, "{}")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.names").value(contains("7")));
    }

    @Test
    void overrideOutsideRangeRejected() throws Exception {
        Setup s = newPension();
        createGroup(s, "G", 101, 110, 2, "{\"999\":3}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("OVERRIDE_OUT_OF_RANGE"));
        assertThat(roomCount(s.pensionId())).isZero();
    }

    @Test
    void invalidInputsRejected() throws Exception {
        Setup s = newPension();
        createGroup(s, "G", 1, 2, 0, "{}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        createGroup(s, "G", 1, 2, 51, "{}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        createGroup(s, "G", 1, 2, 2, "{\"1\":51}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        createGroup(s, "G", -1, 2, 2, "{}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        createGroup(s, "x".repeat(41), 1, 2, 2, "{}").andExpect(status().isBadRequest());
        assertThat(roomCount(s.pensionId())).isZero();
    }

    @Test
    void blankNameAddsRangeToDefaultGroup() throws Exception {
        Setup s = newPension();
        createGroup(s, "", 101, 103, 2, "{}")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.group.isDefault").value(true))
                .andExpect(jsonPath("$.group.id").value(defaultGroupId(s.pensionId()).toString()))
                .andExpect(jsonPath("$.rooms.length()").value(3));
        getJson(s.token(), "/api/pensions/" + s.pensionId() + "/structure")
                .andExpect(jsonPath("$.groups.length()").value(1))
                .andExpect(jsonPath("$.groups[0].rooms.length()").value(3));
    }

    @Test
    void nullNameAddsRangeToDefaultGroup() throws Exception {
        Setup s = newPension();
        postJson(s.token(), "/api/pensions/" + s.pensionId() + "/groups",
                "{\"rangeStart\":1,\"rangeEnd\":2,\"defaultBeds\":2}")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.group.isDefault").value(true))
                .andExpect(jsonPath("$.rooms.length()").value(2));
        assertThat(jdbc.queryForObject("select count(*) from room_group where pension_id = ?",
                Integer.class, s.pensionId())).isEqualTo(1);
        assertThat(jdbc.queryForObject("select count(*) from audit_log where pension_id = ? and entity_type = 'room_group'",
                Integer.class, s.pensionId())).isZero();
        assertThat(jdbc.queryForObject("select count(*) from audit_log where pension_id = ? and entity_type = 'room' and action = 'CREATE'",
                Integer.class, s.pensionId())).isEqualTo(2);
    }

    @Test
    void defaultGroupRangeAppendsAfterExistingRooms() throws Exception {
        Setup s = newPension();
        createRoom(s, "Bahce evi", 2);
        createGroup(s, "", 101, 102, 2, "{}").andExpect(status().isCreated());
        getJson(s.token(), "/api/pensions/" + s.pensionId() + "/structure")
                .andExpect(jsonPath("$.groups[0].rooms[0].name").value("Bahce evi"))
                .andExpect(jsonPath("$.groups[0].rooms[1].name").value("101"))
                .andExpect(jsonPath("$.groups[0].rooms[2].name").value("102"))
                .andExpect(jsonPath("$.groups[0].rooms[0].sortOrder").value(0))
                .andExpect(jsonPath("$.groups[0].rooms[1].sortOrder").value(1))
                .andExpect(jsonPath("$.groups[0].rooms[2].sortOrder").value(2));
    }

    @Test
    void defaultGroupRangeStillChecksClashes() throws Exception {
        Setup s = newPension();
        createRoom(s, "101", 2);
        createGroup(s, "", 101, 102, 2, "{}")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ROOM_NAME_TAKEN"))
                .andExpect(jsonPath("$.names").value(contains("101")));
        assertThat(roomCount(s.pensionId())).isEqualTo(1);
    }

    @Test
    void editorCannotCreateGroups() throws Exception {
        Setup s = newPension();
        String editor = memberToken(s.pensionId(), "EDITOR");
        postJson(editor, "/api/pensions/" + s.pensionId() + "/groups",
                "{\"name\":\"G\",\"rangeStart\":1,\"rangeEnd\":2,\"defaultBeds\":2,\"bedOverrides\":{}}")
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("INSUFFICIENT_ROLE"));
    }

    @Test
    void groupCreationIsAudited() throws Exception {
        Setup s = newPension();
        createGroup(s, "G", 1, 3, 2, "{}").andExpect(status().isCreated());
        assertThat(jdbc.queryForObject(
                "select count(*) from audit_log where pension_id = ? and action = 'CREATE' and entity_type = 'room'",
                Integer.class, s.pensionId())).isEqualTo(3);
        assertThat(jdbc.queryForObject(
                "select count(*) from audit_log where pension_id = ? and entity_type = 'room_group'",
                Integer.class, s.pensionId())).isEqualTo(1);
    }

    /** Fills the pension with {@code n} rooms (the first {@code archived} of them archived) straight in the database. */
    private void fillRooms(Setup s, int n, int archived) {
        jdbc.update("""
                insert into room (pension_id, group_id, name, bed_count, sort_order, archived_at)
                select ?, ?, 'F' || g, 2, g, case when g <= ? then now() end from generate_series(1, ?) g
                """, s.pensionId(), defaultGroupId(s.pensionId()), archived, n);
    }

    @Test
    void rangeOverRoomLimitRejectedAndCreatesNothing() throws Exception {
        Setup s = newPension();
        fillRooms(s, 450, 30);
        createGroup(s, "G", 1, 51, 2, "{}").andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ROOM_LIMIT"));
        assertThat(roomCount(s.pensionId())).isEqualTo(450);
        createGroup(s, "G", 1, 50, 2, "{}").andExpect(status().isCreated());
        assertThat(roomCount(s.pensionId())).isEqualTo(500);
        postJson(s.token(), "/api/pensions/" + s.pensionId() + "/rooms", "{\"name\":\"Z\",\"beds\":2}")
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("ROOM_LIMIT"));
        assertThat(roomCount(s.pensionId())).isEqualTo(500);
    }

    @Test
    void bedsOverTwentyRejectedButOldRoomsStayEditable() throws Exception {
        Setup s = newPension();
        createGroup(s, "G", 1, 2, 21, "{}").andExpect(status().isBadRequest());
        createGroup(s, "G", 1, 2, 2, "{\"1\":21}").andExpect(status().isBadRequest());
        UUID room = createRoom(s, "Eski", 2);
        jdbc.update("update room set bed_count = 30 where id = ?", room);
        String url = "/api/pensions/" + s.pensionId() + "/rooms/" + room;
        patchJson(s.token(), url, "{\"name\":\"Yeni\"}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.beds").value(30));
        patchJson(s.token(), url, "{\"beds\":21}").andExpect(status().isBadRequest());
    }
}
