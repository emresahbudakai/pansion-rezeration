package com.pansiyonapp.team;

import java.util.UUID;

import org.springframework.stereotype.Component;

import com.pansiyonapp.common.ApiException;
import com.pansiyonapp.common.CurrentUser;

/**
 * Access gate for pension-scoped services: every such service method calls {@link #require} first.
 * Non-members get 404 (never 403, which would leak that the pension exists).
 */
@Component
public class PensionAccess {

    private final MembershipRepository memberships;

    public PensionAccess(MembershipRepository memberships) {
        this.memberships = memberships;
    }

    /**
     * Membership of the current user in the pension, which must have at least {@code minimum} role.
     * Not a member, or pension soft-deleted: 404 NOT_FOUND. Role too low: 403 INSUFFICIENT_ROLE.
     */
    public Membership require(UUID pensionId, Role minimum) {
        Membership m = memberships.findActive(pensionId, CurrentUser.id())
                .orElseThrow(PensionAccess::notFound);
        if (!m.getRole().atLeast(minimum)) {
            throw new ApiException(403, "INSUFFICIENT_ROLE");
        }
        return m;
    }

    /** Second check after loading a record by id: it must belong to the pension in the path, else 404. */
    public void requireOwned(UUID pensionId, UUID entityPensionId) {
        if (!pensionId.equals(entityPensionId)) {
            throw notFound();
        }
    }

    private static ApiException notFound() {
        return new ApiException(404, "NOT_FOUND");
    }
}
