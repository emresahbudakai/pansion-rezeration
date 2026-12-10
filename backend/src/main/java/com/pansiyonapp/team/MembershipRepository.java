package com.pansiyonapp.team;

import java.util.List;
import java.util.Optional;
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

    /** The user's membership in the pension, only if neither of them is soft-deleted; one query. */
    @Query("""
            select m from Membership m, Pension p, AppUser u
            where p.id = m.pensionId and m.pensionId = :pensionId and m.userId = :userId
              and p.deletedAt is null and u.id = m.userId and u.deletedAt is null
            """)
    Optional<Membership> findActive(UUID pensionId, UUID userId);

    record MemberView(UUID userId, String name, Role role, boolean notificationsEnabled) {
    }

    /** All members of the pension (without those deleting their account) with their user names, oldest membership first; one query. */
    @Query("""
            select new com.pansiyonapp.team.MembershipRepository$MemberView(
                u.id, u.name, m.role, m.notificationsEnabled)
            from Membership m, AppUser u
            where u.id = m.userId and m.pensionId = :pensionId and u.deletedAt is null
            order by m.createdAt, m.id
            """)
    List<MemberView> findMembers(UUID pensionId);

    Optional<Membership> findByPensionIdAndUserId(UUID pensionId, UUID userId);
}
