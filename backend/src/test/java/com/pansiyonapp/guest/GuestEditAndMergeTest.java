package com.pansiyonapp.guest;

import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.pansiyonapp.ApiTestBase;

class GuestEditAndMergeTest extends ApiTestBase {

    private String url(Setup s, UUID guestId) {
        return "/api/pensions/" + s.pensionId() + "/guests/" + guestId;
    }

    @Test
    void editUpdatesNameAndSearch() throws Exception {
        Setup s = newPension();
        UUID id = insertGuest(s, "Ali", "+905321234567");
        patchJson(s.token(), url(s, id), "{\"name\":\"Ayşe\",\"note\":\"sessiz oda\"}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.name").value("Ayşe"))
                .andExpect(jsonPath("$.note").value("sessiz oda"));
        postJson(s.token(), "/api/pensions/" + s.pensionId() + "/guests/search", "{\"query\":\"ayse\"}")
                .andExpect(jsonPath("$", hasSize(1))).andExpect(jsonPath("$[0].id").value(id.toString()));
    }

    @Test
    void editChangesPhoneAndRejectsInvalid() throws Exception {
        Setup s = newPension();
        UUID id = insertGuest(s, "Ali", "+905321234567");
        patchJson(s.token(), url(s, id), "{\"phone\":\"0533 999 88 77\"}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.phone").value("+905339998877"));
        patchJson(s.token(), url(s, id), "{\"phone\":\"12\"}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_PHONE"));
        patchJson(s.token(), url(s, id), "{\"name\":\"" + "a".repeat(81) + "\"}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        patchJson(s.token(), url(s, id), "{\"note\":\"" + "a".repeat(201) + "\"}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    void phoneTakenIsExplicit() throws Exception {
        Setup s = newPension();
        UUID a = insertGuest(s, "Ali", "+905321234567");
        UUID b = insertGuest(s, "Veli", "+905331234567");
        patchJson(s.token(), url(s, a), "{\"phone\":\"0533 123 45 67\"}")
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("PHONE_TAKEN"))
                .andExpect(jsonPath("$.otherGuestId").value(b.toString()))
                .andExpect(jsonPath("$.otherGuestName").value("Veli"));
    }

    @Test
    void mergeMovesBookingsAndPhone() throws Exception {
        Setup s = newPension();
        UUID a = insertGuest(s, "Ali", "+905321234567");
        UUID b = insertGuest(s, "Ali Y", "+905331234567");
        jdbc.update("update guest set note = 'b notu' where id = ?", b);
        UUID booking = testDb().insertBooking(s.pensionId(), b, s.ownerId());
        postJson(s.token(), url(s, a) + "/merge", "{\"sourceGuestId\":\"%s\"}".formatted(b))
                .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(a.toString()))
                .andExpect(jsonPath("$.phone").value("+905331234567"))
                .andExpect(jsonPath("$.note").value("b notu"))
                .andExpect(jsonPath("$.name").value("Ali"));
        assertEquals(a, jdbc.queryForObject("select contact_guest_id from booking where id = ?", UUID.class, booking));
        assertEquals("+905331234567",
                jdbc.queryForObject("select phone_e164 from guest where id = ?", String.class, a));
        assertEquals(0, jdbc.queryForObject("select count(*) from guest where id = ?", Integer.class, b));
        assertEquals(1, jdbc.queryForObject(
                "select count(*) from audit_log where entity_type = 'guest' and action = 'MERGE' and entity_id = ?"
                        + " and changes -> 'mergedGuestId' ->> 'to' = ?", Integer.class, a, b.toString()));
    }

    @Test
    void mergeAppliesNameAndNoteOverrides() throws Exception {
        Setup s = newPension();
        UUID a = insertGuest(s, "Ali", "+905321234567");
        UUID b = insertGuest(s, "Ali Y", "+905331234567");
        postJson(s.token(), url(s, a) + "/merge",
                "{\"sourceGuestId\":\"%s\",\"name\":\"Ali Yılmaz\",\"note\":\"n\"}".formatted(b))
                .andExpect(status().isOk()).andExpect(jsonPath("$.name").value("Ali Yılmaz"))
                .andExpect(jsonPath("$.note").value("n"));
        assertEquals("ali yilmaz", jdbc.queryForObject("select name_search from guest where id = ?", String.class, a));
    }

    @Test
    void mergeWithSelfIs400() throws Exception {
        Setup s = newPension();
        UUID a = insertGuest(s, "Ali", "+905321234567");
        postJson(s.token(), url(s, a) + "/merge", "{\"sourceGuestId\":\"%s\"}".formatted(a))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("SAME_GUEST"));
    }

    @Test
    void mergeWithOtherPensionsGuestIs404() throws Exception {
        Setup a = newPension();
        Setup b = newPension();
        UUID inA = insertGuest(a, "Ali", "+905321234567");
        UUID inB = insertGuest(b, "Veli", "+905331234567");
        UUID booking = testDb().insertBooking(b.pensionId(), inB, b.ownerId());
        postJson(a.token(), url(a, inA) + "/merge", "{\"sourceGuestId\":\"%s\"}".formatted(inB))
                .andExpect(status().isNotFound());
        assertEquals(inB, jdbc.queryForObject("select contact_guest_id from booking where id = ?", UUID.class, booking));
        assertEquals("+905321234567",
                jdbc.queryForObject("select phone_e164 from guest where id = ?", String.class, inA));
        assertEquals(1, jdbc.queryForObject("select count(*) from guest where id = ?", Integer.class, inB));
    }

    @Test
    void viewerCannotEdit() throws Exception {
        Setup s = newPension();
        UUID a = insertGuest(s, "Ali", "+905321234567");
        UUID b = insertGuest(s, "Veli", "+905331234567");
        String viewer = memberToken(s.pensionId(), "VIEWER");
        patchJson(viewer, url(s, a), "{\"name\":\"X\"}").andExpect(status().isForbidden());
        postJson(viewer, url(s, a) + "/merge", "{\"sourceGuestId\":\"%s\"}".formatted(b))
                .andExpect(status().isForbidden());
        getJson(viewer, url(s, a)).andExpect(status().isOk());
    }

    @Test
    void guestAuditHasNoPersonalData() throws Exception {
        Setup s = newPension();
        UUID id = insertGuest(s, "Ali", "+905321234567");
        patchJson(s.token(), url(s, id), "{\"name\":\"Ayşe\",\"phone\":\"0533 999 88 77\"}").andExpect(status().isOk());
        assertEquals(1, jdbc.queryForObject(
                "select count(*) from audit_log where entity_id = ? and action = 'UPDATE'", Integer.class, id));
        assertEquals(0, jdbc.queryForObject(
                "select count(*) from audit_log where entity_id = ? and (changes::text like '%Ayşe%'"
                        + " or changes::text like '%5339998877%')", Integer.class, id));
    }
}
