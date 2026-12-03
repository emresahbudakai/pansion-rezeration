package com.pansiyonapp.audit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionTemplate;

import com.pansiyonapp.IntegrationTest;
import com.pansiyonapp.testsupport.TestDb;

class AuditLoggerTest extends IntegrationTest {

    @Autowired AuditLogger audit;
    @Autowired AuditLogRepository repo;
    @Autowired TransactionTemplate tx;
    @Autowired JdbcTemplate jdbc;

    private static Map<String, Object> change(Object from, Object to) {
        return Map.of("from", from, "to", to);
    }

    @SuppressWarnings("unchecked")
    private Map<String, Map<String, Object>> record(String type, Map<String, Object> changes) {
        UUID pension = new TestDb(jdbc).insertPension();
        UUID user = newUser();
        UUID entity = UUID.randomUUID();
        tx.executeWithoutResult(s -> audit.record(pension, user, type, entity, "UPDATE", changes));
        List<AuditLog> rows = repo.findAll().stream().filter(l -> l.getPensionId().equals(pension)).toList();
        assertThat(rows).hasSize(1);
        AuditLog row = rows.get(0);
        assertThat(row.getUserId()).isEqualTo(user);
        assertThat(row.getEntityType()).isEqualTo(type);
        assertThat(row.getEntityId()).isEqualTo(entity);
        assertThat(row.getAction()).isEqualTo("UPDATE");
        return (Map<String, Map<String, Object>>) (Map<?, ?>) row.getChanges();
    }

    @Test
    void auditRedactsGuestFields() {
        var saved = record("guest", Map.of(
                "name", change("Ali", "Veli"),
                "note", change("a", "b")));
        assertThat(saved.get("name")).containsEntry("from", "<redacted>").containsEntry("to", "<redacted>");
        assertThat(saved.get("note")).containsEntry("from", "<redacted>").containsEntry("to", "<redacted>");
    }

    @Test
    void roomAndPensionNamesKept() {
        var saved = record("room", Map.of("name", change("101", "102")));
        assertThat(saved.get("name")).containsEntry("from", "101").containsEntry("to", "102");
    }

    @Test
    void unknownFieldRedacted() {
        var saved = record("stay", Map.of("phone", change("+905321234567", "+905321234568")));
        assertThat(saved.get("phone")).containsEntry("from", "<redacted>").containsEntry("to", "<redacted>");
    }

    @Test
    void unknownEntityTypeFullyRedacted() {
        var saved = record("widget", Map.of("beds", change(1, 2)));
        assertThat(saved.get("beds")).containsEntry("from", "<redacted>").containsEntry("to", "<redacted>");
    }

    @Test
    void nullChangesStoredAsNull() {
        UUID pension = new TestDb(jdbc).insertPension();
        tx.executeWithoutResult(s -> audit.record(pension, newUser(), "room", UUID.randomUUID(), "DELETE", null));
        assertThat(jdbc.queryForObject("select changes is null from audit_log where pension_id = ?",
                Boolean.class, pension)).isTrue();
    }

    @Test
    void requiresExistingTransaction() {
        assertThatThrownBy(() -> audit.record(UUID.randomUUID(), UUID.randomUUID(), "room",
                UUID.randomUUID(), "CREATE", Map.of()))
                .isInstanceOf(org.springframework.transaction.IllegalTransactionStateException.class);
    }
}
