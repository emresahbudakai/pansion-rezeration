package com.pansiyonapp.booking;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.transaction.support.TransactionTemplate;

import com.jayway.jsonpath.JsonPath;
import com.pansiyonapp.ApiTestBase;
import com.pansiyonapp.common.ApiException;

/**
 * Optimistic locking of stays (I1): a write based on a stale read must not undo a concurrent cancel or edit; it
 * gets 409 STAY_CHANGED instead.
 */
class StayConcurrencyTest extends ApiTestBase {

    @Autowired TransactionTemplate tx;
    @Autowired StayService service;
    @Autowired StayRepository stays;

    @AfterEach
    void clearContext() {
        SecurityContextHolder.clearContext();
    }

    private void actAs(UUID userId) {
        Jwt jwt = Jwt.withTokenValue("t").header("alg", "none").subject(userId.toString())
                .issuedAt(Instant.now()).expiresAt(Instant.now().plusSeconds(60)).build();
        SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(jwt));
    }

    private String stayUrl(Setup s, UUID id) {
        return "/api/pensions/" + s.pensionId() + "/stays/" + id;
    }

    private UUID book(Setup s, UUID room) throws Exception {
        LocalDate d = today();
        String json = postJson(s.token(), CreateBookingTest.url(s), CreateBookingTest.body("Ali", d.plusDays(1),
                d.plusDays(3), "[" + CreateBookingTest.room(room, 2) + "]", ""))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return UUID.fromString(JsonPath.read(json, "$.stays[0].id"));
    }

    private int count(String sql, Object... args) {
        return jdbc.queryForObject(sql, Integer.class, args);
    }

    /** Runs {@code call} on another thread (its own transaction) and waits for it. */
    private static <T> T elsewhere(Callable<T> call) throws Exception {
        ExecutorService pool = Executors.newSingleThreadExecutor();
        try {
            return pool.submit(call).get(30, TimeUnit.SECONDS);
        } finally {
            pool.shutdownNow();
        }
    }

    /**
     * Reads the stay in an open transaction, lets {@code concurrent} commit on another thread, then runs the
     * payment write on the stale copy: it must get STAY_CHANGED.
     */
    private void staleWriteAfter(Setup s, UUID id, Callable<Integer> concurrent) throws Exception {
        actAs(s.ownerId());
        Exception[] failure = new Exception[1];
        tx.executeWithoutResult(status -> {
            try {
                stays.findById(id).orElseThrow(); // the stale copy the service will load from the context
                assertEquals(200, elsewhere(concurrent));
                ApiException e = assertThrows(ApiException.class, () -> service.setPayment(s.pensionId(), id, true));
                assertEquals(409, e.getStatus());
                assertEquals("STAY_CHANGED", e.getCode());
            } catch (Exception e) {
                failure[0] = e;
            }
            status.setRollbackOnly();
        });
        if (failure[0] != null) {
            throw failure[0];
        }
    }

    @Test
    void staleWriteLosesToConcurrentCancel() throws Exception {
        Setup s = newPension();
        UUID id = book(s, rooms(s, "101:2").get("101"));
        staleWriteAfter(s, id, () -> postJson(s.token(), stayUrl(s, id) + "/cancel",
                "{\"reason\":\"CANCELLED\",\"scope\":\"STAY\"}").andReturn().getResponse().getStatus());
        assertEquals("CANCELLED", jdbc.queryForObject("select status from stay where id = ?", String.class, id));
        assertEquals(false, jdbc.queryForObject("select payment_received from stay where id = ?", Boolean.class, id));
        assertEquals(0, count("select count(*) from audit_log where entity_id = ? and action = 'PAYMENT'", id));
    }

    @Test
    void staleWriteLosesToConcurrentEdit() throws Exception {
        Setup s = newPension();
        UUID id = book(s, rooms(s, "101:2").get("101"));
        staleWriteAfter(s, id, () -> patchJson(s.token(), stayUrl(s, id),
                "{\"guestCount\":1,\"overrideOptions\":false}").andReturn().getResponse().getStatus());
        // Exactly one winner, and its field survives: the edit, not the stale payment write.
        assertEquals(1, jdbc.queryForObject("select guest_count from stay where id = ?", Integer.class, id));
        assertEquals(false, jdbc.queryForObject("select payment_received from stay where id = ?", Boolean.class, id));
        assertEquals(1, jdbc.queryForObject("select version from stay where id = ?", Long.class, id));
    }

    @Test
    void concurrentCancelAndPaymentNeverRevivesTheStay() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        int rounds = 10;
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            for (int i = 0; i < rounds; i++) {
                UUID id = book(s, room);
                CountDownLatch ready = new CountDownLatch(2);
                CountDownLatch go = new CountDownLatch(1);
                Future<MockHttpServletResponse> cancel = pool.submit(() -> {
                    ready.countDown();
                    assertTrue(go.await(10, TimeUnit.SECONDS), "start signal timed out");
                    return postJson(s.token(), stayUrl(s, id) + "/cancel",
                            "{\"reason\":\"CANCELLED\",\"scope\":\"STAY\"}").andReturn().getResponse();
                });
                Future<MockHttpServletResponse> payment = pool.submit(() -> {
                    ready.countDown();
                    assertTrue(go.await(10, TimeUnit.SECONDS), "start signal timed out");
                    return postJson(s.token(), stayUrl(s, id) + "/payment", "{\"received\":true}")
                            .andReturn().getResponse();
                });
                assertTrue(ready.await(10, TimeUnit.SECONDS));
                go.countDown();
                assertEquals(200, cancel.get(60, TimeUnit.SECONDS).getStatus());
                MockHttpServletResponse p = payment.get(60, TimeUnit.SECONDS);
                if (p.getStatus() == 409) {
                    String code = JsonPath.read(p.getContentAsString(), "$.code");
                    assertTrue(code.equals("STAY_CHANGED") || code.equals("STAY_CANCELLED"), code);
                } else {
                    assertEquals(200, p.getStatus());
                }
                assertEquals("CANCELLED", jdbc.queryForObject("select status from stay where id = ?", String.class, id));
                // No lost field: the payment is stored exactly when it was answered 200.
                assertEquals(p.getStatus() == 200,
                        jdbc.queryForObject("select payment_received from stay where id = ?", Boolean.class, id));
            }
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void concurrentEditsLoseNoField() throws Exception {
        Setup s = newPension();
        List<UUID> roomIds = List.copyOf(rooms(s, java.util.stream.IntStream.range(0, 10)
                .mapToObj(i -> (101 + i) + ":2").toArray(String[]::new)).values());
        int rounds = 10;
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            for (int i = 0; i < rounds; i++) {
                UUID id = book(s, roomIds.get(i));
                CountDownLatch ready = new CountDownLatch(2);
                CountDownLatch go = new CountDownLatch(1);
                Future<MockHttpServletResponse> payment = pool.submit(() -> {
                    ready.countDown();
                    assertTrue(go.await(10, TimeUnit.SECONDS), "start signal timed out");
                    return postJson(s.token(), stayUrl(s, id) + "/payment", "{\"received\":true}")
                            .andReturn().getResponse();
                });
                Future<MockHttpServletResponse> edit = pool.submit(() -> {
                    ready.countDown();
                    assertTrue(go.await(10, TimeUnit.SECONDS), "start signal timed out");
                    return patchJson(s.token(), stayUrl(s, id), "{\"depositReceived\":true,\"overrideOptions\":false}")
                            .andReturn().getResponse();
                });
                assertTrue(ready.await(10, TimeUnit.SECONDS));
                go.countDown();
                MockHttpServletResponse p = payment.get(60, TimeUnit.SECONDS);
                MockHttpServletResponse e = edit.get(60, TimeUnit.SECONDS);
                int winners = 0;
                for (MockHttpServletResponse r : List.of(p, e)) {
                    if (r.getStatus() == 409) {
                        assertEquals("STAY_CHANGED", JsonPath.read(r.getContentAsString(), "$.code"));
                    } else {
                        assertEquals(200, r.getStatus());
                        winners++;
                    }
                }
                assertTrue(winners >= 1, "at least one edit wins");
                // Every edit answered 200 is in the row; every 409 left nothing behind.
                assertEquals(p.getStatus() == 200,
                        jdbc.queryForObject("select payment_received from stay where id = ?", Boolean.class, id));
                assertEquals(e.getStatus() == 200,
                        jdbc.queryForObject("select deposit_received from stay where id = ?", Boolean.class, id));
                assertEquals(winners, jdbc.queryForObject("select version from stay where id = ?", Long.class, id));
            }
        } finally {
            pool.shutdownNow();
        }
    }
}
