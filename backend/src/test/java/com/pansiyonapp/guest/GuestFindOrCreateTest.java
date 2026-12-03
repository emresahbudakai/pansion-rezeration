package com.pansiyonapp.guest;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.support.TransactionTemplate;

import com.pansiyonapp.ApiTestBase;

class GuestFindOrCreateTest extends ApiTestBase {

    @Autowired GuestService service;
    @Autowired TransactionTemplate tx;

    private UUID call(Setup s, String name, String note) {
        return tx.execute(st -> service.findOrCreate(s.pensionId(), s.ownerId(), "+905321234567", name, note)).getId();
    }

    private int audits(UUID id, String action) {
        return jdbc.queryForObject("select count(*) from audit_log where entity_id = ? and action = ?",
                Integer.class, id, action);
    }

    @Test
    void createsThenReusesAndUpdatesChangedFields() throws Exception {
        Setup s = newPension();
        UUID id = call(s, "Ali", null);
        assertEquals(1, audits(id, "CREATE"));
        assertEquals(0, jdbc.queryForObject("select count(*) from audit_log where entity_id = ? and "
                + "(changes::text like '%Ali%' or changes::text like '%5321234567%')", Integer.class, id));
        assertEquals(id, call(s, "Ali", null));
        assertEquals(0, audits(id, "UPDATE"));
        assertEquals(id, call(s, "Ayşe", "not"));
        assertEquals(1, audits(id, "UPDATE"));
        assertEquals("ayse", jdbc.queryForObject("select name_search from guest where id = ?", String.class, id));
    }

    @Test
    void concurrentCreatesYieldOneGuest() throws Exception {
        Setup s = newPension();
        var pool = Executors.newFixedThreadPool(2);
        var start = new CountDownLatch(1);
        List<Future<UUID>> results = List.of(
                pool.submit(() -> { start.await(); return call(s, "Ali", null); }),
                pool.submit(() -> { start.await(); return call(s, "Ali", null); }));
        start.countDown();
        assertEquals(results.get(0).get(), results.get(1).get());
        pool.shutdown();
        assertEquals(1, jdbc.queryForObject("select count(*) from guest where pension_id = ?", Integer.class,
                s.pensionId()));
    }
}
