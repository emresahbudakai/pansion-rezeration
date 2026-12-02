package com.pansiyonapp.team;

import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface MembershipRepository extends JpaRepository<Membership, UUID> {

    record MembershipView(UUID pensionId, String pensionName, Role role, boolean notificationsEnabled) {
    }

    /** The user's memberships in non-deleted pensions, oldest first; one query (no N+1). */
    @Query("""
            select new com.pansiyonapp.team.MembershipRepository$MembershipView(
                p.id, p.name, m.role, m.notificationsEnabled)
            from Membership m, Pension p
            where p.id = m.pensionId and m.userId = :userId and p.deletedAt is null
            order by m.createdAt, m.id
            """)
    List<MembershipView> findViewsByUserId(UUID userId);
}
