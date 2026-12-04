package com.pansiyonapp.room;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.pansiyonapp.testsupport.TestDb;

class RoomManagementTest extends RoomTestBase {

    private static final ZoneId ISTANBUL = ZoneId.of("Europe/Istanbul");

    private String roomsUrl(Setup s) {
        return "/api/pensions/" + s.pensionId() + "/rooms";
    }

    private LocalDate today() {
        return LocalDate.ofInstant(clock.instant(), ISTANBUL);
    }

    private UUID stay(Setup s, UUID room, LocalDate in, LocalDate out, int guests, String status) {
        TestDb db = new TestDb(jdbc);
        if (status.equals("CANCELLED")) {
            return db.insertCancelledStay(s.pensionId(), db.insertBooking(s.pensionId()), room, in, out,
                    "CANCELLED", "CONFIRMED");
        }
        return db.insertStay(s.pensionId(), db.insertBooking(s.pensionId()), room, in, out, guests, status, null);
    }

    @Test
    void singleRoomGoesToDefaultGroup() throws Exception {
        Setup s = newPension();
        postJson(s.token(), roomsUrl(s), "{\"name\":\"Bahce evi\",\"beds\":4}")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.groupId").value(defaultGroupId(s.pensionId()).toString()))
                .andExpect(jsonPath("$.beds").value(4))
                .andExpect(jsonPath("$.sortOrder").value(0));
        postJson(s.token(), roomsUrl(s), "{\"name\":\"Ek\",\"beds\":1}")
                .andExpect(jsonPath("$.sortOrder").value(1));
    }

    @Test
    void duplicateRoomNameRejectedCaseInsensitively() throws Exception {
        Setup s = newPension();
        createRoom(s, "Bahce", 2);
        postJson(s.token(), roomsUrl(s), "{\"name\":\"BAHCE\",\"beds\":2}")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ROOM_NAME_TAKEN"));
    }

    @Test
    void roomBedsAndNameBounds() throws Exception {
        Setup s = newPension();
        postJson(s.token(), roomsUrl(s), "{\"name\":\"A\",\"beds\":0}").andExpect(status().isBadRequest());
        postJson(s.token(), roomsUrl(s), "{\"name\":\"A\",\"beds\":51}").andExpect(status().isBadRequest());
        postJson(s.token(), roomsUrl(s), "{\"name\":\"  \",\"beds\":2}").andExpect(status().isBadRequest());
        postJson(s.token(), roomsUrl(s), "{\"name\":\"" + "x".repeat(41) + "\",\"beds\":2}")
                .andExpect(status().isBadRequest());
    }

    @Test
    void groupIdOfAnotherPensionIs404() throws Exception {
        Setup a = newPension();
        Setup b = newPension();
        postJson(a.token(), roomsUrl(a),
                "{\"name\":\"X\",\"beds\":2,\"groupId\":\"" + defaultGroupId(b.pensionId()) + "\"}")
                .andExpect(status().isNotFound());
        assertThat(roomCount(a.pensionId())).isZero();
    }

    @Test
    void editorCannotCreateRooms() throws Exception {
        Setup s = newPension();
        String editor = memberToken(s.pensionId(), "EDITOR");
        postJson(editor, roomsUrl(s), "{\"name\":\"X\",\"beds\":2}")
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("INSUFFICIENT_ROLE"));
    }

    @Test
    void viewerCanReadStructureButNotChange() throws Exception {
        Setup s = newPension();
        UUID room = createRoom(s, "1", 2);
        String viewer = memberToken(s.pensionId(), "VIEWER");
        getJson(viewer, "/api/pensions/" + s.pensionId() + "/structure")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.groups[0].rooms[0].name").value("1"));
        patchJson(viewer, roomsUrl(s) + "/" + room, "{\"beds\":3}").andExpect(status().isForbidden());
        postJson(viewer, roomsUrl(s) + "/" + room + "/archive", "").andExpect(status().isForbidden());
    }

    @Test
    void nonMemberGets404() throws Exception {
        Setup s = newPension();
        getJson(tokenFor(newUser()), "/api/pensions/" + s.pensionId() + "/structure")
                .andExpect(status().isNotFound());
    }

    @Test
    void otherPensionsRoomIs404() throws Exception {
        Setup a = newPension();
        Setup b = newPension();
        UUID bRoom = createRoom(b, "1", 2);
        patchJson(a.token(), roomsUrl(a) + "/" + bRoom, "{\"beds\":5}").andExpect(status().isNotFound());
        postJson(a.token(), roomsUrl(a) + "/" + bRoom + "/archive", "").andExpect(status().isNotFound());
        patchJson(a.token(), "/api/pensions/" + a.pensionId() + "/groups/" + defaultGroupId(b.pensionId()),
                "{\"name\":\"X\"}").andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("select bed_count from room where id = ?", Integer.class, bRoom)).isEqualTo(2);
    }

    @Test
    void patchRoomRenamesMovesAndAudits() throws Exception {
        Setup s = newPension();
        createGroup(s, "Ust", 201, 202, 2, "{}").andExpect(status().isCreated());
        UUID room = createRoom(s, "Eski", 2);
        UUID target = jdbc.queryForObject("select id from room_group where pension_id = ? and name = 'Ust'",
                UUID.class, s.pensionId());
        patchJson(s.token(), roomsUrl(s) + "/" + room,
                "{\"name\":\" Yeni \",\"groupId\":\"" + target + "\",\"beds\":3}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Yeni"))
                .andExpect(jsonPath("$.groupId").value(target.toString()))
                .andExpect(jsonPath("$.sortOrder").value(2))
                .andExpect(jsonPath("$.beds").value(3));
        assertThat(jdbc.queryForObject(
                "select changes->'beds'->>'to' from audit_log where entity_id = ? and action = 'UPDATE'",
                String.class, room)).isEqualTo("3");
    }

    @Test
    void renameOntoExistingNameRejectedButSelfRenameAllowed() throws Exception {
        Setup s = newPension();
        UUID a = createRoom(s, "A", 2);
        createRoom(s, "B", 2);
        patchJson(s.token(), roomsUrl(s) + "/" + a, "{\"name\":\"b\"}")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ROOM_NAME_TAKEN"));
        patchJson(s.token(), roomsUrl(s) + "/" + a, "{\"name\":\"a\"}").andExpect(status().isOk());
    }

    @Test
    void patchGroupRenamesAndReorders() throws Exception {
        Setup s = newPension();
        UUID def = defaultGroupId(s.pensionId());
        patchJson(s.token(), "/api/pensions/" + s.pensionId() + "/groups/" + def,
                "{\"name\":\"Odalar\",\"sortOrder\":5}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Odalar"))
                .andExpect(jsonPath("$.sortOrder").value(5))
                .andExpect(jsonPath("$.isDefault").value(true));
        patchJson(s.token(), "/api/pensions/" + s.pensionId() + "/groups/" + def, "{\"name\":\"\"}")
                .andExpect(status().isBadRequest());
    }

    @Test
    void bedReductionBelowFutureStayWarns() throws Exception {
        Setup s = newPension();
        UUID room = createRoom(s, "1", 3);
        UUID stayId = stay(s, room, today().plusDays(5), today().plusDays(8), 3, "CONFIRMED");
        patchJson(s.token(), roomsUrl(s) + "/" + room, "{\"beds\":2}")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("BEDS_BELOW_GUEST_COUNT"))
                .andExpect(jsonPath("$.stays[0].stayId").value(stayId.toString()))
                .andExpect(jsonPath("$.stays[0].checkIn").value(today().plusDays(5).toString()))
                .andExpect(jsonPath("$.stays[0].guestCount").value(3));
        assertThat(jdbc.queryForObject("select bed_count from room where id = ?", Integer.class, room)).isEqualTo(3);
        patchJson(s.token(), roomsUrl(s) + "/" + room + "?confirm=true", "{\"beds\":2}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.beds").value(2));
    }

    @Test
    void bedReductionIgnoresCancelledPastAndFittingStays() throws Exception {
        Setup s = newPension();
        UUID room = createRoom(s, "1", 3);
        stay(s, room, today().plusDays(1), today().plusDays(2), 3, "CANCELLED");
        stay(s, room, today().minusDays(5), today().minusDays(2), 3, "CHECKED_OUT");
        stay(s, room, today().plusDays(10), today().plusDays(12), 2, "CONFIRMED");
        patchJson(s.token(), roomsUrl(s) + "/" + room, "{\"beds\":2}").andExpect(status().isOk());
    }

    @Test
    void raisingBedsIsNotBlockedByAnAlreadyOversizedStay() throws Exception {
        Setup s = newPension();
        UUID room = createRoom(s, "1", 2);
        stay(s, room, today().plusDays(5), today().plusDays(8), 5, "CONFIRMED");
        patchJson(s.token(), roomsUrl(s) + "/" + room, "{\"beds\":3}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.beds").value(3));
    }

    @Test
    void stayEndingTodayDoesNotBlock() throws Exception {
        Setup s = newPension();
        UUID room = createRoom(s, "1", 3);
        stay(s, room, today().minusDays(2), today(), 3, "CHECKED_IN");
        patchJson(s.token(), roomsUrl(s) + "/" + room, "{\"beds\":1}").andExpect(status().isOk());
        postJson(s.token(), roomsUrl(s) + "/" + room + "/archive", "").andExpect(status().isOk());
    }

    @Test
    void archiveBlockedByFutureStay() throws Exception {
        Setup s = newPension();
        UUID room = createRoom(s, "1", 3);
        UUID stayId = stay(s, room, today().plusDays(1), today().plusDays(3), 2, "CONFIRMED");
        postJson(s.token(), roomsUrl(s) + "/" + room + "/archive", "")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ROOM_HAS_FUTURE_STAYS"))
                .andExpect(jsonPath("$.stays[0].stayId").value(stayId.toString()));
        assertThat(jdbc.queryForObject("select archived_at from room where id = ?", Object.class, room)).isNull();
    }

    @Test
    void archiveAllowedWithOnlyPastOrCancelledStaysAndIsIdempotent() throws Exception {
        Setup s = newPension();
        UUID room = createRoom(s, "1", 3);
        stay(s, room, today().minusDays(9), today().minusDays(6), 2, "CHECKED_OUT");
        stay(s, room, today().plusDays(1), today().plusDays(3), 2, "CANCELLED");
        postJson(s.token(), roomsUrl(s) + "/" + room + "/archive", "")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(room.toString()));
        postJson(s.token(), roomsUrl(s) + "/" + room + "/archive", "").andExpect(status().isOk());
        assertThat(jdbc.queryForObject(
                "select count(*) from audit_log where entity_id = ? and action = 'ARCHIVE'",
                Integer.class, room)).isEqualTo(1);
    }

    @Test
    void archivedRoomHiddenFromStructure() throws Exception {
        Setup s = newPension();
        UUID room = createRoom(s, "1", 2);
        createRoom(s, "2", 2);
        postJson(s.token(), roomsUrl(s) + "/" + room + "/archive", "").andExpect(status().isOk());
        getJson(s.token(), "/api/pensions/" + s.pensionId() + "/structure")
                .andExpect(jsonPath("$.groups[0].rooms.length()").value(1))
                .andExpect(jsonPath("$.groups[0].rooms[0].name").value("2"));
        patchJson(s.token(), roomsUrl(s) + "/" + room, "{\"beds\":3}").andExpect(status().isNotFound());
    }

    @Test
    void unarchivedRoomBackInStructure() throws Exception {
        Setup s = newPension();
        createRoom(s, "1", 2);
        UUID room = createRoom(s, "2", 4);
        UUID group = jdbc.queryForObject("select group_id from room where id = ?", UUID.class, room);
        postJson(s.token(), roomsUrl(s) + "/" + room + "/archive", "").andExpect(status().isOk());
        postJson(s.token(), roomsUrl(s) + "/" + room + "/unarchive", "")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(room.toString()))
                .andExpect(jsonPath("$.groupId").value(group.toString()))
                .andExpect(jsonPath("$.sortOrder").value(1));
        getJson(s.token(), "/api/pensions/" + s.pensionId() + "/structure")
                .andExpect(jsonPath("$.groups[0].rooms.length()").value(2))
                .andExpect(jsonPath("$.groups[0].rooms[1].name").value("2"))
                .andExpect(jsonPath("$.groups[0].rooms[1].beds").value(4));
        assertThat(jdbc.queryForObject("select archived_at from room where id = ?", Object.class, room)).isNull();
        assertThat(jdbc.queryForObject(
                "select count(*) from audit_log where entity_id = ? and action = 'UNARCHIVE'"
                        + " and changes->'archivedAt'->>'from' is not null and changes->'archivedAt'->'to' = 'null'::jsonb",
                Integer.class, room)).isEqualTo(1);
    }

    @Test
    void unarchiveActiveRoomIsNoop() throws Exception {
        Setup s = newPension();
        UUID room = createRoom(s, "1", 2);
        int before = jdbc.queryForObject("select count(*) from audit_log where pension_id = ?", Integer.class,
                s.pensionId());
        postJson(s.token(), roomsUrl(s) + "/" + room + "/unarchive", "")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(room.toString()));
        assertThat(jdbc.queryForObject("select count(*) from audit_log where pension_id = ?", Integer.class,
                s.pensionId())).isEqualTo(before);
    }

    @Test
    void editorCannotUnarchive() throws Exception {
        Setup s = newPension();
        UUID room = createRoom(s, "1", 2);
        postJson(s.token(), roomsUrl(s) + "/" + room + "/archive", "").andExpect(status().isOk());
        postJson(memberToken(s.pensionId(), "EDITOR"), roomsUrl(s) + "/" + room + "/unarchive", "")
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("INSUFFICIENT_ROLE"));
    }

    @Test
    void otherPensionsRoomUnarchiveIs404() throws Exception {
        Setup a = newPension();
        Setup b = newPension();
        UUID bRoom = createRoom(b, "1", 2);
        postJson(b.token(), roomsUrl(b) + "/" + bRoom + "/archive", "").andExpect(status().isOk());
        postJson(a.token(), roomsUrl(a) + "/" + bRoom + "/unarchive", "").andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("select archived_at from room where id = ?", Object.class, bRoom)).isNotNull();
    }

    @Test
    void futureStayRuleUsesPensionTimezoneNotUtc() throws Exception {
        // 22:30 UTC is already the next calendar day in Istanbul (UTC+3).
        clock.set(Instant.parse("2030-06-10T22:30:00Z"));
        assertThat(today()).isEqualTo(LocalDate.parse("2030-06-11"));
        Setup s = newPension();
        UUID room = createRoom(s, "1", 3);
        stay(s, room, today().minusDays(2), today(), 3, "CHECKED_IN"); // ends Istanbul-today
        patchJson(s.token(), roomsUrl(s) + "/" + room, "{\"beds\":1}").andExpect(status().isOk());
        postJson(s.token(), roomsUrl(s) + "/" + room + "/archive", "").andExpect(status().isOk());

        UUID room2 = createRoom(s, "2", 3);
        stay(s, room2, today().minusDays(1), today().plusDays(1), 3, "CHECKED_IN"); // ends Istanbul-tomorrow
        patchJson(s.token(), roomsUrl(s) + "/" + room2, "{\"beds\":1}").andExpect(status().isConflict());
        postJson(s.token(), roomsUrl(s) + "/" + room2 + "/archive", "").andExpect(status().isConflict());
    }

    @Test
    void roomOfOwnPensionCannotMoveToGroupOfAnotherPension() throws Exception {
        Setup a = newPension();
        Setup b = newPension();
        UUID room = createRoom(a, "1", 2);
        UUID before = jdbc.queryForObject("select group_id from room where id = ?", UUID.class, room);
        patchJson(a.token(), roomsUrl(a) + "/" + room, "{\"groupId\":\"" + defaultGroupId(b.pensionId()) + "\"}")
                .andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("select group_id from room where id = ?", UUID.class, room)).isEqualTo(before);
    }

    @Test
    void archivedRoomsListedNewestFirst() throws Exception {
        Setup s = newPension();
        UUID first = createRoom(s, "1", 2);
        UUID second = createRoom(s, "2", 3);
        createRoom(s, "3", 2);
        postJson(s.token(), roomsUrl(s) + "/" + first + "/archive", "").andExpect(status().isOk());
        clock.advance(java.time.Duration.ofMinutes(5));
        postJson(s.token(), roomsUrl(s) + "/" + second + "/archive", "").andExpect(status().isOk());
        getJson(s.token(), roomsUrl(s) + "/archived")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].id").value(second.toString()))
                .andExpect(jsonPath("$[0].name").value("2"))
                .andExpect(jsonPath("$[0].beds").value(3))
                .andExpect(jsonPath("$[0].groupId").value(defaultGroupId(s.pensionId()).toString()))
                .andExpect(jsonPath("$[0].archivedAt").isNotEmpty())
                .andExpect(jsonPath("$[1].id").value(first.toString()));
    }

    @Test
    void archivedRoomsOwnerOnly() throws Exception {
        Setup s = newPension();
        getJson(memberToken(s.pensionId(), "EDITOR"), roomsUrl(s) + "/archived")
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("INSUFFICIENT_ROLE"));
    }

    @Test
    void archivedRoomsOtherPensionNotVisible() throws Exception {
        Setup a = newPension();
        Setup b = newPension();
        UUID bRoom = createRoom(b, "1", 2);
        postJson(b.token(), roomsUrl(b) + "/" + bRoom + "/archive", "").andExpect(status().isOk());
        getJson(a.token(), roomsUrl(a) + "/archived")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
        getJson(a.token(), roomsUrl(b) + "/archived").andExpect(status().isNotFound());
    }

    @Test
    void unarchivedRoomLeavesArchivedList() throws Exception {
        Setup s = newPension();
        UUID room = createRoom(s, "1", 2);
        postJson(s.token(), roomsUrl(s) + "/" + room + "/archive", "").andExpect(status().isOk());
        getJson(s.token(), roomsUrl(s) + "/archived").andExpect(jsonPath("$.length()").value(1));
        postJson(s.token(), roomsUrl(s) + "/" + room + "/unarchive", "").andExpect(status().isOk());
        getJson(s.token(), roomsUrl(s) + "/archived").andExpect(jsonPath("$.length()").value(0));
    }
}
