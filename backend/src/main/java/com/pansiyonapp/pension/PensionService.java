package com.pansiyonapp.pension;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.pansiyonapp.common.ApiException;
import com.pansiyonapp.room.RoomGroup;
import com.pansiyonapp.room.RoomGroupRepository;
import com.pansiyonapp.team.Membership;
import com.pansiyonapp.team.MembershipRepository;
import com.pansiyonapp.team.Role;

@Service
public class PensionService {

    private static final Set<String> ISO_COUNTRIES = Set.of(Locale.getISOCountries());

    private final PensionRepository pensions;
    private final MembershipRepository memberships;
    private final RoomGroupRepository groups;
    private final Clock clock;

    public PensionService(PensionRepository pensions, MembershipRepository memberships,
            RoomGroupRepository groups, Clock clock) {
        this.pensions = pensions;
        this.memberships = memberships;
        this.groups = groups;
        this.clock = clock;
    }

    /**
     * Creates the pension, makes the caller its OWNER and adds the default (unnamed) room group, in one
     * transaction. Errors: 400 VALIDATION_FAILED (name, countryCode), 400 INVALID_TIMEZONE.
     */
    @Transactional
    public PensionDto create(UUID userId, CreatePensionRequest r) {
        String name = r.name().strip();
        if (name.isEmpty() || name.length() > 80) {
            throw new ApiException(400, "VALIDATION_FAILED");
        }
        String country = r.countryCode().strip().toUpperCase(Locale.ROOT);
        if (!ISO_COUNTRIES.contains(country)) {
            throw new ApiException(400, "VALIDATION_FAILED");
        }
        // Exact IANA region ids only: rejects offsets ("+03:00") and malformed ids that ZoneId.of would accept.
        if (!ZoneId.getAvailableZoneIds().contains(r.timezone())) {
            throw new ApiException(400, "INVALID_TIMEZONE");
        }
        Instant now = clock.instant();
        Pension pension = pensions.save(new Pension(name, country, r.timezone(), now));
        memberships.save(new Membership(userId, pension.getId(), Role.OWNER, true, now));
        groups.save(new RoomGroup(pension.getId(), "", 0, true, now));
        return PensionDto.of(pension, Role.OWNER);
    }
}
