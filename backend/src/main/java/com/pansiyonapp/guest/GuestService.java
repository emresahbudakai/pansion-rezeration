package com.pansiyonapp.guest;

import java.time.Clock;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.pansiyonapp.audit.AuditLogger;
import com.pansiyonapp.common.ApiException;
import com.pansiyonapp.common.TextFold;
import com.pansiyonapp.guest.GuestDtos.GuestDetail;
import com.pansiyonapp.guest.GuestDtos.GuestStay;
import com.pansiyonapp.guest.GuestDtos.GuestSummary;
import com.pansiyonapp.guest.GuestDtos.MergeRequest;
import com.pansiyonapp.guest.GuestDtos.UpdateGuestRequest;
import com.pansiyonapp.pension.PensionRepository;
import com.pansiyonapp.team.Membership;
import com.pansiyonapp.team.PensionAccess;
import com.pansiyonapp.team.Role;

/**
 * Guests of a pension: phone lookup, Turkish-insensitive search, edit, merge. Records of another pension
 * are 404. Phone and name never reach logs or audit values (the audit allowlist redacts them).
 */
@Service
public class GuestService {

    static final int MAX_NAME = 80;
    static final int MAX_NOTE = 200;
    static final int SEARCH_LIMIT = 20;
    static final int MIN_PHONE_DIGITS = 3;

    private static final String SUMMARY_SELECT = """
            select g.id, g.name, g.phone_e164, g.note,
                   (select count(*) from booking b
                    where b.contact_guest_id = g.id
                      and exists (select 1 from stay s where s.booking_id = b.id
                                  and s.status in ('CHECKED_IN', 'CHECKED_OUT'))) as visit_count
            from guest g
            """;

    private final PensionAccess access;
    private final AuditLogger audit;
    private final GuestRepository guests;
    private final PensionRepository pensions;
    private final JdbcTemplate jdbc;
    private final Clock clock;

    public GuestService(PensionAccess access, AuditLogger audit, GuestRepository guests, PensionRepository pensions,
            JdbcTemplate jdbc, Clock clock) {
        this.access = access;
        this.audit = audit;
        this.guests = guests;
        this.pensions = pensions;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public GuestSummary lookup(UUID pensionId, String rawPhone) {
        access.require(pensionId, Role.VIEWER);
        String phone = PhoneNumbers.toE164(rawPhone, countryCode(pensionId));
        List<GuestSummary> found = jdbc.query(SUMMARY_SELECT + " where g.pension_id = ? and g.phone_e164 = ?",
                GuestService::summary, pensionId, phone);
        return found.isEmpty() ? null : found.get(0);
    }

    /** Every non-anonymized guest of the pension, by name (the guest book). */
    @Transactional(readOnly = true)
    public List<GuestSummary> list(UUID pensionId) {
        access.require(pensionId, Role.VIEWER);
        return jdbc.query(SUMMARY_SELECT + " where g.pension_id = ? and g.anonymized_at is null"
                + " order by g.name_search, g.name, g.id", GuestService::summary, pensionId);
    }

    /**
     * Up to 20 non-anonymized guests, by name. Matches the folded name; when the query holds at least 3
     * digits it also matches phones containing the digits (leading zeros dropped, as typed nationally).
     */
    @Transactional(readOnly = true)
    public List<GuestSummary> search(UUID pensionId, String query) {
        access.require(pensionId, Role.VIEWER);
        String folded = TextFold.fold(query);
        if (folded.isEmpty()) {
            return List.of();
        }
        String digits = query.replaceAll("\\D", "");
        String phoneDigits = digits.length() >= MIN_PHONE_DIGITS ? digits.replaceFirst("^0+", "") : "";
        StringBuilder sql = new StringBuilder(SUMMARY_SELECT)
                .append(" where g.pension_id = ? and g.anonymized_at is null and (g.name_search like ? escape '\\'");
        List<Object> args = new java.util.ArrayList<>(List.of(pensionId, "%" + escapeLike(folded) + "%"));
        if (!phoneDigits.isEmpty()) {
            sql.append(" or g.phone_e164 like ? escape '\\'");
            args.add("%" + phoneDigits + "%"); // digits only, nothing to escape
        }
        sql.append(") order by g.name_search, g.name, g.id limit ").append(SEARCH_LIMIT);
        return jdbc.query(sql.toString(), GuestService::summary, args.toArray());
    }

    @Transactional(readOnly = true)
    public GuestDetail detail(UUID pensionId, UUID guestId) {
        access.require(pensionId, Role.VIEWER);
        Guest guest = ownedGuest(pensionId, guestId);
        List<GuestStay> stays = jdbc.query("""
                select s.id, s.booking_id, s.room_id, r.name as room_name, s.check_in, s.check_out,
                       s.guest_count, s.status, s.cancel_reason
                from stay s
                join booking b on b.id = s.booking_id
                join room r on r.id = s.room_id
                where b.contact_guest_id = ? and b.pension_id = ?
                order by s.check_in desc, s.id
                """, (rs, i) -> new GuestStay(rs.getObject("id", UUID.class), rs.getObject("booking_id", UUID.class),
                rs.getObject("room_id", UUID.class), rs.getString("room_name"),
                rs.getObject("check_in", java.time.LocalDate.class),
                rs.getObject("check_out", java.time.LocalDate.class), rs.getInt("guest_count"),
                rs.getString("status"), rs.getString("cancel_reason")), guestId, pensionId);
        return new GuestDetail(summaryOf(guest.getId()), stays);
    }

    /** Partial update. 409 PHONE_TAKEN (properties otherGuestId, otherGuestName) when the phone is another guest's. */
    @Transactional
    public GuestSummary update(UUID pensionId, UUID guestId, UpdateGuestRequest r) {
        Membership m = access.require(pensionId, Role.EDITOR);
        Guest guest = ownedGuest(pensionId, guestId);
        Map<String, Object> changes = new LinkedHashMap<>();
        if (r.name() != null) {
            String name = validName(r.name());
            if (!name.equals(guest.getName())) {
                changes.put("name", change(guest.getName(), name));
                guest.setName(name);
            }
        }
        if (r.phone() != null) {
            String phone = PhoneNumbers.toE164(r.phone(), countryCode(pensionId));
            if (!phone.equals(guest.getPhoneE164())) {
                guests.findByPensionIdAndPhoneE164(pensionId, phone).ifPresent(other -> {
                    throw new ApiException(409, "PHONE_TAKEN",
                            Map.of("otherGuestId", other.getId(), "otherGuestName", other.getName()));
                });
                changes.put("phone", change(guest.getPhoneE164(), phone));
                guest.setPhoneE164(phone);
            }
        }
        if (r.note() != null) {
            String note = validNote(r.note());
            if (!java.util.Objects.equals(note, guest.getNote())) {
                changes.put("note", change(guest.getNote(), note));
                guest.setNote(note);
            }
        }
        if (!changes.isEmpty()) {
            flush(guest);
            audit.record(pensionId, m.getUserId(), "guest", guestId, "UPDATE", changes);
        }
        return summaryOf(guestId);
    }

    /**
     * Merges {@code sourceGuestId} into {@code targetId}: the source's bookings move to the target, the source
     * row is deleted and the target takes its phone (when it has one). The target's note is replaced by the
     * source's when empty; explicit name/note in the request win.
     */
    @Transactional
    public GuestSummary merge(UUID pensionId, UUID targetId, MergeRequest r) {
        Membership m = access.require(pensionId, Role.EDITOR);
        if (targetId.equals(r.sourceGuestId())) {
            throw new ApiException(400, "SAME_GUEST");
        }
        Guest target = ownedGuest(pensionId, targetId);
        // Lock the source first: a concurrent booking for it waits, so the delete below cannot hit a new FK
        // reference. Filtering by pension makes another pension's guest simply not found (404).
        if (jdbc.queryForList("select id from guest where id = ? and pension_id = ? for update", UUID.class,
                r.sourceGuestId(), pensionId).isEmpty()) {
            throw notFound();
        }
        Guest source = ownedGuest(pensionId, r.sourceGuestId());
        String name = r.name() == null ? target.getName() : validName(r.name());
        String note = r.note() != null ? validNote(r.note())
                : target.getNote() == null ? source.getNote() : target.getNote();
        String phone = source.getPhoneE164() != null ? source.getPhoneE164() : target.getPhoneE164();

        jdbc.update("update booking set contact_guest_id = ? where contact_guest_id = ? and pension_id = ?",
                targetId, source.getId(), pensionId);
        // The source must be gone before the target takes its phone (unique per pension).
        jdbc.update("delete from guest where id = ? and pension_id = ?", source.getId(), pensionId);
        target.setName(name);
        target.setNote(note);
        target.setPhoneE164(phone);
        flush(target);
        audit.record(pensionId, m.getUserId(), "guest", targetId, "MERGE",
                Map.of("mergedGuestId", change(null, source.getId().toString())));
        return summaryOf(targetId);
    }

    /**
     * Finds the guest by phone (already E.164) or creates it; for booking creation. An existing guest whose
     * name or note differs is updated (the booking form pre-fills both, so a difference is deliberate).
     * No role check: the caller has done it. Must run inside a transaction.
     *
     * <p>Concurrent creates: the insert is {@code on conflict do nothing}, so losing the race does not abort the
     * transaction (a failed plain INSERT would, leaving no way to re-read); the winner's row is then read.
     */
    @Transactional
    public Guest findOrCreate(UUID pensionId, UUID userId, String phoneE164, String name, String note) {
        String cleanName = validName(name);
        String cleanNote = validNote(note);
        Guest existing = guests.findByPensionIdAndPhoneE164(pensionId, phoneE164).orElse(null);
        if (existing != null) {
            return updateIfChanged(pensionId, userId, existing, cleanName, cleanNote);
        }
        List<UUID> inserted = jdbc.queryForList("""
                insert into guest (pension_id, name, name_search, phone_e164, note, created_at)
                values (?, ?, ?, ?, ?, ?)
                on conflict (pension_id, phone_e164) do nothing
                returning id
                """, UUID.class, pensionId, cleanName, TextFold.fold(cleanName), phoneE164, cleanNote,
                java.sql.Timestamp.from(clock.instant()));
        if (inserted.isEmpty()) {
            Guest winner = guests.findByPensionIdAndPhoneE164(pensionId, phoneE164).orElseThrow(
                    () -> new ApiException(409, "CONFLICT"));
            return updateIfChanged(pensionId, userId, winner, cleanName, cleanNote);
        }
        Guest created = guests.findById(inserted.get(0)).orElseThrow();
        Map<String, Object> changes = new LinkedHashMap<>();
        changes.put("name", change(null, cleanName));
        changes.put("phone", change(null, phoneE164));
        changes.put("note", change(null, cleanNote));
        audit.record(pensionId, userId, "guest", created.getId(), "CREATE", changes);
        return created;
    }

    private Guest updateIfChanged(UUID pensionId, UUID userId, Guest guest, String name, String note) {
        Map<String, Object> changes = new LinkedHashMap<>();
        if (!name.equals(guest.getName())) {
            changes.put("name", change(guest.getName(), name));
            guest.setName(name);
        }
        if (!java.util.Objects.equals(note, guest.getNote())) {
            changes.put("note", change(guest.getNote(), note));
            guest.setNote(note);
        }
        if (!changes.isEmpty()) {
            audit.record(pensionId, userId, "guest", guest.getId(), "UPDATE", changes);
        }
        return guest;
    }

    private Guest ownedGuest(UUID pensionId, UUID guestId) {
        Guest guest = guests.findById(guestId).orElseThrow(GuestService::notFound);
        access.requireOwned(pensionId, guest.getPensionId());
        return guest;
    }

    private void flush(Guest guest) {
        try {
            guests.saveAndFlush(guest);
        } catch (DataIntegrityViolationException e) {
            // Lost a race on the phone; the transaction is unusable now, so no details of the other guest.
            throw new ApiException(409, "PHONE_TAKEN");
        }
    }

    private GuestSummary summaryOf(UUID guestId) {
        return jdbc.queryForObject(SUMMARY_SELECT + " where g.id = ?", GuestService::summary, guestId);
    }

    private String countryCode(UUID pensionId) {
        return pensions.findById(pensionId).orElseThrow(GuestService::notFound).getCountryCode();
    }

    private static GuestSummary summary(java.sql.ResultSet rs, int row) throws java.sql.SQLException {
        return new GuestSummary(rs.getObject("id", UUID.class), rs.getString("name"), rs.getString("phone_e164"),
                rs.getString("note"), rs.getInt("visit_count"));
    }

    /** Escapes the LIKE metacharacters for {@code like ? escape '\'}. */
    private static String escapeLike(String s) {
        return s.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }

    private static Map<String, Object> change(Object from, Object to) {
        Map<String, Object> change = new HashMap<>();
        change.put("from", from);
        change.put("to", to);
        return change;
    }

    private static String validName(String raw) {
        String name = raw == null ? "" : raw.strip();
        if (name.isEmpty() || name.length() > MAX_NAME) {
            throw new ApiException(400, "VALIDATION_FAILED");
        }
        return name;
    }

    /** Blank becomes null (no note). */
    private static String validNote(String raw) {
        String note = raw == null ? "" : raw.strip();
        if (note.length() > MAX_NOTE) {
            throw new ApiException(400, "VALIDATION_FAILED");
        }
        return note.isEmpty() ? null : note;
    }

    private static ApiException notFound() {
        return new ApiException(404, "NOT_FOUND");
    }
}
