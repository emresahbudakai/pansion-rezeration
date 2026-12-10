package com.pansiyonapp.pension;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.format.ResolverStyle;
import java.util.HashMap;
import java.util.List;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.pansiyonapp.audit.AuditLogger;
import com.pansiyonapp.common.ApiException;
import com.pansiyonapp.notification.NotificationLog;
import com.pansiyonapp.room.RoomGroup;
import com.pansiyonapp.room.RoomGroupRepository;
import com.pansiyonapp.team.Membership;
import com.pansiyonapp.team.MembershipRepository;
import com.pansiyonapp.team.PensionAccess;
import com.pansiyonapp.team.Role;
import com.pansiyonapp.user.AppUserRepository;

@Service
public class PensionService {

    private static final Set<String> ISO_COUNTRIES = Set.of(Locale.getISOCountries());
    private static final DateTimeFormatter HH_MM =
            DateTimeFormatter.ofPattern("HH:mm").withResolverStyle(ResolverStyle.STRICT);
    private static final int MAX_URL_LENGTH = 500;

    private final PensionRepository pensions;
    private final MembershipRepository memberships;
    private final RoomGroupRepository groups;
    private final PensionAccess access;
    private final AuditLogger audit;
    private final NotificationLog notificationLog;
    private final AppUserRepository users;
    private final Clock clock;

    public PensionService(PensionRepository pensions, MembershipRepository memberships,
            RoomGroupRepository groups, PensionAccess access, AuditLogger audit, NotificationLog notificationLog,
            AppUserRepository users, Clock clock) {
        this.pensions = pensions;
        this.memberships = memberships;
        this.groups = groups;
        this.access = access;
        this.audit = audit;
        this.notificationLog = notificationLog;
        this.users = users;
        this.clock = clock;
    }

    /**
     * Creates the pension, makes the caller its OWNER and adds the default (unnamed) room group, in one
     * transaction. Errors: 400 VALIDATION_FAILED (name, countryCode), 400 INVALID_TIMEZONE.
     */
    @Transactional
    public PensionDto create(UUID userId, CreatePensionRequest r) {
        users.requireActive(userId);
        String name = validName(r.name());
        String country = validCountry(r.countryCode());
        String timezone = validTimezone(r.timezone());
        Instant now = clock.instant();
        Pension pension = pensions.save(new Pension(name, country, timezone, now));
        memberships.save(new Membership(userId, pension.getId(), Role.OWNER, true, now));
        groups.save(new RoomGroup(pension.getId(), "", 0, true, now));
        return PensionDto.of(pension, Role.OWNER);
    }

    /** Any member (VIEWER+); non-member or deleted pension: 404. */
    @Transactional(readOnly = true)
    public PensionDto get(UUID pensionId) {
        Membership m = access.require(pensionId, Role.VIEWER);
        return PensionDto.of(load(pensionId), m.getRole());
    }

    /**
     * OWNER only. Null fields stay unchanged; blank locationUrl clears it. Only changed fields are audited.
     * Errors: 400 VALIDATION_FAILED (name, countryCode, times), 400 INVALID_TIMEZONE, 400 INVALID_URL.
     */
    @Transactional
    public PensionDto update(UUID pensionId, UpdatePensionRequest r) {
        Membership m = access.require(pensionId, Role.OWNER);
        Pension p = load(pensionId);
        Map<String, Object> changes = new LinkedHashMap<>();

        if (r.name() != null) {
            String name = validName(r.name());
            if (!name.equals(p.getName())) {
                changes.put("name", change(p.getName(), name));
                p.setName(name);
            }
        }
        if (r.countryCode() != null) {
            String country = validCountry(r.countryCode());
            if (!country.equals(p.getCountryCode())) {
                changes.put("countryCode", change(p.getCountryCode(), country));
                p.setCountryCode(country);
            }
        }
        if (r.timezone() != null) {
            String timezone = validTimezone(r.timezone());
            if (!timezone.equals(p.getTimezone())) {
                changes.put("timezone", change(p.getTimezone(), timezone));
                p.setTimezone(timezone);
            }
        }
        if (r.locationUrl() != null) {
            String url = validLocationUrl(r.locationUrl());
            if (!Objects.equals(url, p.getLocationUrl())) {
                changes.put("locationUrl", change(p.getLocationUrl(), url));
                p.setLocationUrl(url);
            }
        }
        if (r.morningTime() != null) {
            LocalTime t = validTime(r.morningTime());
            if (!t.equals(p.getMorningTime())) {
                changes.put("morningTime", change(HH_MM.format(p.getMorningTime()), HH_MM.format(t)));
                p.setMorningTime(t);
                releaseTodayIfLater(p, t, List.of("MORNING"));
            }
        }
        if (r.eveningTime() != null) {
            LocalTime t = validTime(r.eveningTime());
            if (!t.equals(p.getEveningTime())) {
                changes.put("eveningTime", change(HH_MM.format(p.getEveningTime()), HH_MM.format(t)));
                p.setEveningTime(t);
                releaseTodayIfLater(p, t, List.of("EVENING", "UNPAID"));
            }
        }
        if (r.depositTracking() != null && r.depositTracking() != p.isDepositTracking()) {
            changes.put("depositTracking", change(p.isDepositTracking(), r.depositTracking()));
            p.setDepositTracking(r.depositTracking());
        }
        if (!changes.isEmpty()) {
            audit.record(pensionId, m.getUserId(), "pension", pensionId, "UPDATE", changes);
        }
        return PensionDto.of(p, m.getRole());
    }

    /**
     * A notification time moved to later today: forget today's notification so it goes out at the new time.
     * (If it was already sent at the old time it may go out a second time; the owner did this on purpose.)
     */
    private void releaseTodayIfLater(Pension p, LocalTime newTime, List<String> kinds) {
        ZonedDateTime now = clock.instant().atZone(ZoneId.of(p.getTimezone()));
        if (newTime.isAfter(now.toLocalTime())) {
            LocalDate today = now.toLocalDate();
            notificationLog.release(p.getId(), kinds, today.toString());
        }
    }

    private Pension load(UUID pensionId) {
        return pensions.findById(pensionId).orElseThrow(() -> new ApiException(404, "NOT_FOUND"));
    }

    private static String validName(String raw) {
        String name = raw.strip();
        if (name.isEmpty() || name.length() > 80) {
            throw new ApiException(400, "VALIDATION_FAILED");
        }
        return name;
    }

    private static String validCountry(String raw) {
        String country = raw.strip().toUpperCase(Locale.ROOT);
        if (!ISO_COUNTRIES.contains(country)) {
            throw new ApiException(400, "VALIDATION_FAILED");
        }
        return country;
    }

    /** Exact IANA region ids only: rejects offsets ("+03:00") and malformed ids that ZoneId.of would accept. */
    private static String validTimezone(String timezone) {
        if (!ZoneId.getAvailableZoneIds().contains(timezone)) {
            throw new ApiException(400, "INVALID_TIMEZONE");
        }
        return timezone;
    }

    /** Blank clears (null); otherwise https:// and at most 500 chars. */
    private static String validLocationUrl(String raw) {
        String url = raw.strip();
        if (url.isEmpty()) {
            return null;
        }
        if (!url.startsWith("https://") || url.length() > MAX_URL_LENGTH) {
            throw new ApiException(400, "INVALID_URL");
        }
        return url;
    }

    private static LocalTime validTime(String raw) {
        try {
            return LocalTime.parse(raw, HH_MM);
        } catch (DateTimeParseException e) {
            throw new ApiException(400, "VALIDATION_FAILED");
        }
    }

    private static Map<String, Object> change(Object from, Object to) {
        Map<String, Object> change = new HashMap<>();
        change.put("from", from);
        change.put("to", to);
        return change;
    }
}
