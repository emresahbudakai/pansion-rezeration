package com.pansiyonapp.guest;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.pansiyonapp.ApiTestBase;

class GuestLookupAndSearchTest extends ApiTestBase {

    private String base(Setup s) {
        return "/api/pensions/" + s.pensionId() + "/guests";
    }

    private void search(Setup s, String query, int expected) throws Exception {
        postJson(s.token(), base(s) + "/search", "{\"query\":\"%s\"}".formatted(query))
                .andExpect(status().isOk()).andExpect(jsonPath("$", hasSize(expected)));
    }

    @Test
    void lookupFindsByAnyFormat() throws Exception {
        Setup s = newPension();
        UUID id = insertGuest(s, "Ali", "+905321234567");
        postJson(s.token(), base(s) + "/lookup", "{\"phone\":\"0532 123 45 67\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.guest.id").value(id.toString()))
                .andExpect(jsonPath("$.guest.phone").value("+905321234567"));
        postJson(s.token(), base(s) + "/lookup", "{\"phone\":\"+90 (532) 123-45-67\"}")
                .andExpect(jsonPath("$.guest.id").value(id.toString()));
        postJson(s.token(), base(s) + "/lookup", "{\"phone\":\"abc\"}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_PHONE"));
    }

    @Test
    void lookupUnknownReturnsNull() throws Exception {
        Setup s = newPension();
        postJson(s.token(), base(s) + "/lookup", "{\"phone\":\"0532 123 45 67\"}")
                .andExpect(status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.content()
                        .json("{\"guest\":null}", true));
    }

    @Test
    void visitCountCountsArrivedBookings() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        UUID guest = insertGuest(s, "Ali", "+905321234567");
        LocalDate d = today();
        var db = testDb();
        UUID b1 = db.insertBooking(s.pensionId(), guest, s.ownerId());
        db.insertStay(s.pensionId(), b1, room, d, d.plusDays(1), "CHECKED_OUT", null);
        UUID b2 = db.insertBooking(s.pensionId(), guest, s.ownerId());
        db.insertStay(s.pensionId(), b2, room, d.plusDays(2), d.plusDays(3), "CHECKED_OUT", null);
        UUID b3 = db.insertBooking(s.pensionId(), guest, s.ownerId());
        db.insertStay(s.pensionId(), b3, room, d.plusDays(4), d.plusDays(5), "CONFIRMED", null);
        UUID b4 = db.insertBooking(s.pensionId(), guest, s.ownerId());
        db.insertCancelledStay(s.pensionId(), b4, room, d.plusDays(6), d.plusDays(7), "CANCELLED", "CONFIRMED");
        postJson(s.token(), base(s) + "/lookup", "{\"phone\":\"+905321234567\"}")
                .andExpect(jsonPath("$.guest.visitCount").value(2));
    }

    @Test
    void searchIsTurkishInsensitive() throws Exception {
        Setup s = newPension();
        UUID id = insertGuest(s, "Mehmet Şahin", "+905321234567");
        for (String q : new String[] { "sahin", "ŞAHİN", "Şah", "mehmet sahin" }) {
            postJson(s.token(), base(s) + "/search", "{\"query\":\"%s\"}".formatted(q))
                    .andExpect(status().isOk()).andExpect(jsonPath("$", hasSize(1)))
                    .andExpect(jsonPath("$[0].id").value(id.toString()));
        }
    }

    @Test
    void searchDottedAndDotlessI() throws Exception {
        Setup s = newPension();
        insertGuest(s, "Işık Kaya", "+905321234567");
        insertGuest(s, "İsmail Er", "+905331234567");
        postJson(s.token(), base(s) + "/search", "{\"query\":\"isik\"}")
                .andExpect(jsonPath("$", hasSize(1))).andExpect(jsonPath("$[0].name").value("Işık Kaya"));
        postJson(s.token(), base(s) + "/search", "{\"query\":\"ismail\"}")
                .andExpect(jsonPath("$", hasSize(1))).andExpect(jsonPath("$[0].name").value("İsmail Er"));
    }

    @Test
    void searchByPhoneDigits() throws Exception {
        Setup s = newPension();
        UUID id = insertGuest(s, "Ali", "+905321234567");
        postJson(s.token(), base(s) + "/search", "{\"query\":\"0532 12\"}")
                .andExpect(jsonPath("$", hasSize(1))).andExpect(jsonPath("$[0].id").value(id.toString()));
        search(s, "05 3", 1);
        search(s, "99", 0);
    }

    @Test
    void searchEscapesLikeWildcards() throws Exception {
        Setup s = newPension();
        insertGuest(s, "Ali", "+905321234567");
        insertGuest(s, "Ay_e 100%", "+905331234567");
        search(s, "%", 1); // only the literal percent sign matches
        search(s, "_", 1);
        search(s, "\\\\", 0); // JSON for a single backslash
    }

    @Test
    void searchOnlyOwnPensionAndSkipsAnonymized() throws Exception {
        Setup a = newPension();
        Setup b = newPension();
        UUID inA = insertGuest(a, "Ali Veli", "+905321234567");
        insertGuest(b, "Ali Veli", "+905331234567");
        UUID gone = insertGuest(a, "Ali Gone", null);
        jdbc.update("update guest set anonymized_at = now() where id = ?", gone);
        postJson(a.token(), base(a) + "/search", "{\"query\":\"ali\"}")
                .andExpect(jsonPath("$", hasSize(1))).andExpect(jsonPath("$[0].id").value(inA.toString()));
    }

    @Test
    void listShowsEveryGuestOfThePensionByName() throws Exception {
        Setup a = newPension();
        Setup b = newPension();
        for (int i = 10; i < 35; i++) {
            insertGuest(a, "Misafir " + i, "+9053212345" + i);
        }
        insertGuest(a, "Şule", null);
        insertGuest(a, "Ali", "+905331234567");
        insertGuest(b, "Başka Pansiyon", "+905321234567");
        UUID gone = insertGuest(a, "Ali Gone", null);
        jdbc.update("update guest set anonymized_at = now() where id = ?", gone);
        getJson(a.token(), base(a)).andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(27))) // not cut at the search limit
                .andExpect(jsonPath("$[0].name").value("Ali"))
                .andExpect(jsonPath("$[0].phone").value("+905331234567"))
                .andExpect(jsonPath("$[26].name").value("Şule"));
        getJson(b.token(), base(a)).andExpect(status().isNotFound());
    }

    @Test
    void searchValidatesQueryLength() throws Exception {
        Setup s = newPension();
        postJson(s.token(), base(s) + "/search", "{\"query\":\"\"}").andExpect(status().isBadRequest());
        postJson(s.token(), base(s) + "/search", "{\"query\":\"" + "a".repeat(51) + "\"}")
                .andExpect(status().isBadRequest());
    }

    @Test
    void detailListsStaysNewestFirst() throws Exception {
        Setup s = newPension();
        var rooms = rooms(s, "101:2", "102:2");
        UUID guest = insertGuest(s, "Ali", "+905321234567");
        LocalDate d = today();
        var db = testDb();
        UUID b1 = db.insertBooking(s.pensionId(), guest, s.ownerId());
        db.insertStay(s.pensionId(), b1, rooms.get("101"), d, d.plusDays(2), "CHECKED_OUT", null);
        UUID b2 = db.insertBooking(s.pensionId(), guest, s.ownerId());
        db.insertCancelledStay(s.pensionId(), b2, rooms.get("102"), d.plusDays(10), d.plusDays(12), "NO_SHOW",
                "CONFIRMED");
        UUID b3 = db.insertBooking(s.pensionId(), guest, s.ownerId());
        db.insertStay(s.pensionId(), b3, rooms.get("101"), d.plusDays(5), d.plusDays(6), "CONFIRMED", null);
        getJson(s.token(), base(s) + "/" + guest).andExpect(status().isOk())
                .andExpect(jsonPath("$.guest.id").value(guest.toString()))
                .andExpect(jsonPath("$.stays", hasSize(3)))
                .andExpect(jsonPath("$.stays[0].checkIn").value(d.plusDays(10).toString()))
                .andExpect(jsonPath("$.stays[0].status").value("CANCELLED"))
                .andExpect(jsonPath("$.stays[0].cancelReason").value("NO_SHOW"))
                .andExpect(jsonPath("$.stays[0].roomName").value("102"))
                .andExpect(jsonPath("$.stays[0].bookingId").value(b2.toString()))
                .andExpect(jsonPath("$.stays[1].checkIn").value(d.plusDays(5).toString()))
                .andExpect(jsonPath("$.stays[2].checkIn").value(d.toString()));
    }

    @Test
    void detailOfOtherPensionsGuestIs404() throws Exception {
        Setup a = newPension();
        Setup b = newPension();
        UUID inB = insertGuest(b, "Ali", "+905321234567");
        getJson(a.token(), base(a) + "/" + inB).andExpect(status().isNotFound());
    }
}
