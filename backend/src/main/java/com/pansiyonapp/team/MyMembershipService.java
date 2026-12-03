package com.pansiyonapp.team;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.pansiyonapp.audit.AuditLogger;

@Service
public class MyMembershipService {

    private final PensionAccess access;
    private final AuditLogger audit;

    public MyMembershipService(PensionAccess access, AuditLogger audit) {
        this.access = access;
        this.audit = audit;
    }

    /** The caller's own notification flag in the pension; any role. Audited only when it changes. */
    @Transactional
    public void setNotificationsEnabled(UUID pensionId, boolean enabled) {
        Membership m = access.require(pensionId, Role.VIEWER);
        if (m.isNotificationsEnabled() == enabled) {
            return;
        }
        Map<String, Object> change = new HashMap<>();
        change.put("from", m.isNotificationsEnabled());
        change.put("to", enabled);
        m.setNotificationsEnabled(enabled);
        audit.record(pensionId, m.getUserId(), "membership", m.getId(), "UPDATE",
                Map.of("notificationsEnabled", change));
    }
}
