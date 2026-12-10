package com.pansiyonapp.team;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.pansiyonapp.audit.AuditLogger;
import com.pansiyonapp.common.ApiException;
import com.pansiyonapp.common.CurrentUser;
import com.pansiyonapp.pension.Pension;
import com.pansiyonapp.pension.PensionRepository;
import com.pansiyonapp.team.MembershipRepository.MemberView;
import com.pansiyonapp.team.TeamDtos.InviteDto;
import com.pansiyonapp.team.TeamDtos.JoinedDto;
import com.pansiyonapp.user.AppUserRepository;

@Service
public class TeamService {

    static final Duration INVITE_LIFETIME = Duration.ofHours(48);
    static final Duration ATTEMPT_WINDOW = Duration.ofHours(1);
    static final int MAX_FAILED_ATTEMPTS = 10;
    private static final int CODE_RETRIES = 5;

    private final PensionAccess access;
    private final AuditLogger audit;
    private final Clock clock;
    private final InviteCodeGenerator generator;
    private final InviteCodeRepository codes;
    private final InviteAttemptRepository attempts;
    private final MembershipRepository memberships;
    private final PensionRepository pensions;
    private final AppUserRepository users;

    public TeamService(PensionAccess access, AuditLogger audit, Clock clock, InviteCodeGenerator generator,
            InviteCodeRepository codes, InviteAttemptRepository attempts, MembershipRepository memberships,
            PensionRepository pensions, AppUserRepository users) {
        this.access = access;
        this.audit = audit;
        this.clock = clock;
        this.generator = generator;
        this.codes = codes;
        this.attempts = attempts;
        this.memberships = memberships;
        this.pensions = pensions;
        this.users = users;
    }

    @Transactional
    public InviteDto createInvite(UUID pensionId, Role role, String name) {
        access.require(pensionId, Role.OWNER);
        requireAssignable(role);
        String code = null;
        for (int i = 0; i < CODE_RETRIES && code == null; i++) {
            String candidate = generator.next();
            if (!codes.existsByCode(candidate)) {
                code = candidate;
            }
        }
        if (code == null) {
            throw new IllegalStateException("Could not generate a unique invite code");
        }
        Instant now = clock.instant();
        InviteCode invite = codes.save(new InviteCode(pensionId, code, role, cleanName(name),
                now.plus(INVITE_LIFETIME), now));
        return toDto(invite);
    }

    @Transactional(readOnly = true)
    public List<InviteDto> listInvites(UUID pensionId) {
        access.require(pensionId, Role.OWNER);
        return codes.findByPensionIdAndUsedAtIsNullAndExpiresAtAfterOrderByExpiresAtAsc(pensionId, clock.instant())
                .stream()
                .map(TeamService::toDto)
                .toList();
    }

    @Transactional
    public void revokeInvite(UUID pensionId, String code) {
        Membership caller = access.require(pensionId, Role.OWNER);
        InviteCode invite = codes
                .findByPensionIdAndCodeAndUsedAtIsNullAndExpiresAtAfter(pensionId, code, clock.instant())
                .orElseThrow(() -> new ApiException(404, "INVITE_NOT_FOUND"));
        codes.delete(invite);
        audit.record(pensionId, caller.getUserId(), "invite_code", invite.getId(), "INVITE_REVOKED", null);
    }

    /** Failed attempts must commit even though the request ends with an exception, hence noRollbackFor. */
    @Transactional(noRollbackFor = ApiException.class)
    public JoinedDto accept(String rawCode) {
        UUID userId = CurrentUser.id();
        users.requireActive(userId);
        Instant now = clock.instant();
        long failed = attempts.countByUserIdAndSuccessFalseAndAttemptedAtAfter(userId, now.minus(ATTEMPT_WINDOW));
        if (failed >= MAX_FAILED_ATTEMPTS) {
            attempts.save(new InviteAttempt(userId, now, false));
            throw new ApiException(429, "TOO_MANY_ATTEMPTS");
        }
        String normalized = rawCode.replaceAll("\\s+", "").toUpperCase(Locale.ROOT);
        InviteCode invite = codes.findByCode(normalized).orElse(null);
        Pension pension = invite == null ? null : pensions.findById(invite.getPensionId()).orElse(null);
        if (invite == null || pension == null || pension.getDeletedAt() != null || invite.getUsedAt() != null
                || !invite.getExpiresAt().isAfter(now)) {
            attempts.save(new InviteAttempt(userId, now, false));
            throw new ApiException(400, "INVITE_INVALID");
        }
        if (memberships.findActive(pension.getId(), userId).isPresent()) {
            throw new ApiException(409, "ALREADY_MEMBER");
        }
        Role role = invite.getRole();
        Membership m = memberships.save(
                new Membership(userId, pension.getId(), role, true, now));
        invite.markUsed(userId, now);
        attempts.save(new InviteAttempt(userId, now, true));
        audit.record(pension.getId(), userId, "membership", m.getId(), "JOIN", null);
        return new JoinedDto(pension.getId(), pension.getName(), role);
    }

    @Transactional(readOnly = true)
    public List<MemberView> listMembers(UUID pensionId) {
        access.require(pensionId, Role.VIEWER);
        return memberships.findMembers(pensionId).stream()
                .sorted(Comparator.comparingInt(v -> v.role().ordinal())) // stable: keeps join order within a role
                .toList();
    }

    @Transactional
    public MemberView changeRole(UUID pensionId, UUID targetUserId, Role newRole) {
        Membership caller = access.require(pensionId, Role.OWNER);
        Membership target = memberships.findByPensionIdAndUserId(pensionId, targetUserId)
                .orElseThrow(() -> new ApiException(404, "NOT_FOUND"));
        requireAssignable(newRole);
        if (target.getRole() == Role.OWNER) {
            throw new ApiException(400, "CANNOT_CHANGE_OWNER");
        }
        if (target.getRole() != newRole) {
            Map<String, Object> change = new HashMap<>();
            change.put("from", target.getRole().name());
            change.put("to", newRole.name());
            target.setRole(newRole);
            audit.record(pensionId, caller.getUserId(), "membership", target.getId(), "UPDATE",
                    Map.of("role", change));
        }
        String name = users.findById(targetUserId).orElseThrow().getName();
        return new MemberView(targetUserId, name, target.getRole(), target.isNotificationsEnabled());
    }

    @Transactional
    public void remove(UUID pensionId, UUID targetUserId) {
        Membership caller = access.require(pensionId, Role.OWNER);
        Membership target = memberships.findByPensionIdAndUserId(pensionId, targetUserId)
                .orElseThrow(() -> new ApiException(404, "NOT_FOUND"));
        if (target.getRole() == Role.OWNER) {
            throw new ApiException(400, "CANNOT_REMOVE_OWNER");
        }
        memberships.delete(target);
        audit.record(pensionId, caller.getUserId(), "membership", target.getId(), "REMOVE", null);
    }

    @Transactional
    public void leave(UUID pensionId) {
        Membership m = access.require(pensionId, Role.VIEWER);
        if (m.getRole() == Role.OWNER) {
            throw new ApiException(400, "OWNER_CANNOT_LEAVE");
        }
        memberships.delete(m);
        audit.record(pensionId, m.getUserId(), "membership", m.getId(), "LEAVE", null);
    }

    private static InviteDto toDto(InviteCode i) {
        return new InviteDto(i.getCode(), i.getRole(), i.getName(), i.getExpiresAt());
    }

    /** Trimmed; blank means no name. */
    private static String cleanName(String name) {
        String trimmed = name == null ? "" : name.strip();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private static void requireAssignable(Role role) {
        if (role == Role.OWNER) {
            throw new ApiException(400, "INVALID_ROLE");
        }
    }
}
