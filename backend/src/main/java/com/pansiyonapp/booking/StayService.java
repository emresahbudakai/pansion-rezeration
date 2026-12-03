package com.pansiyonapp.booking;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.pansiyonapp.audit.AuditLogger;
import com.pansiyonapp.booking.BookingDtos.StayDetail;
import com.pansiyonapp.booking.BookingDtos.RoomRange;
import com.pansiyonapp.booking.BookingDtos.StayDto;
import com.pansiyonapp.booking.BookingDtos.UpdateStayRequest;
import com.pansiyonapp.booking.BookingDtos.UpdateStayResponse;
import com.pansiyonapp.common.ApiException;
import com.pansiyonapp.pension.Pension;
import com.pansiyonapp.pension.PensionRepository;
import com.pansiyonapp.pension.PensionTime;
import com.pansiyonapp.room.Room;
import com.pansiyonapp.room.RoomRepository;
import com.pansiyonapp.team.Membership;
import com.pansiyonapp.team.PensionAccess;
import com.pansiyonapp.team.Role;

/** Stay detail and single-stay status actions. Every action stamps updated_at/by and writes a stay audit row. */
@Service
public class StayService {

    private final PensionAccess access;
    private final AuditLogger audit;
    private final PensionTime pensionTime;
    private final StayRepository stays;
    private final StayQueries queries;
    private final StayConflicts conflicts;
    private final RoomRepository rooms;
    private final PensionRepository pensions;
    private final Clock clock;

    public StayService(PensionAccess access, AuditLogger audit, PensionTime pensionTime, StayRepository stays,
            StayQueries queries, StayConflicts conflicts, RoomRepository rooms, PensionRepository pensions,
            Clock clock) {
        this.conflicts = conflicts;
        this.rooms = rooms;
        this.pensions = pensions;
        this.access = access;
        this.audit = audit;
        this.pensionTime = pensionTime;
        this.stays = stays;
        this.queries = queries;
        this.clock = clock;
    }

    /** The stay, or 404 when it does not exist or belongs to another pension. Callers check role first. */
    public Stay load(UUID pensionId, UUID stayId) {
        Stay stay = stays.findById(stayId).orElseThrow(() -> new ApiException(404, "NOT_FOUND"));
        access.requireOwned(pensionId, stay.getPensionId());
        return stay;
    }

    @Transactional(readOnly = true)
    public StayDetail detail(UUID pensionId, UUID stayId) {
        access.require(pensionId, Role.VIEWER);
        Stay s = load(pensionId, stayId);
        return StayDetail.of(StayDto.of(s), queries.roomName(s.getRoomId()), queries.guestOfBooking(s.getBookingId()),
                queries.siblings(s.getBookingId(), s.getId()), queries.lastChange(s.getId()));
    }

    /** CONFIRMED or OPTION becomes CHECKED_IN, only when the stay has begun in the pension's today. */
    @Transactional
    public StayDto checkIn(UUID pensionId, UUID stayId) {
        Membership m = access.require(pensionId, Role.EDITOR);
        Stay s = load(pensionId, stayId);
        if ((s.getStatus() != StayStatus.CONFIRMED && s.getStatus() != StayStatus.OPTION)
                || s.getCheckIn().isAfter(pensionTime.today(pensionId))) {
            throw new ApiException(409, "INVALID_TRANSITION");
        }
        Map<String, Object> changes = new LinkedHashMap<>();
        changes.put("status", change(s.getStatus().name(), StayStatus.CHECKED_IN.name()));
        if (s.getOptionExpiresAt() != null) {
            changes.put("optionExpiresAt", change(s.getOptionExpiresAt().toString(), null));
        }
        s.setStatus(StayStatus.CHECKED_IN);
        s.setOptionExpiresAt(null);
        return save(pensionId, m, s, "CHECK_IN", changes);
    }

    @Transactional
    public StayDto setPayment(UUID pensionId, UUID stayId, boolean received) {
        Membership m = access.require(pensionId, Role.EDITOR);
        Stay s = load(pensionId, stayId);
        if (s.getStatus() == StayStatus.CANCELLED) {
            throw new ApiException(409, "STAY_CANCELLED");
        }
        Map<String, Object> changes = new LinkedHashMap<>();
        changes.put("paymentReceived", change(s.isPaymentReceived(), received));
        s.setPaymentReceived(received);
        return save(pensionId, m, s, "PAYMENT", changes);
    }

    @Transactional
    public StayDto confirm(UUID pensionId, UUID stayId) {
        Membership m = access.require(pensionId, Role.EDITOR);
        Stay s = load(pensionId, stayId);
        requireOption(s);
        Map<String, Object> changes = new LinkedHashMap<>();
        changes.put("status", change(StayStatus.OPTION.name(), StayStatus.CONFIRMED.name()));
        changes.put("optionExpiresAt", change(s.getOptionExpiresAt().toString(), null));
        s.setStatus(StayStatus.CONFIRMED);
        s.setOptionExpiresAt(null);
        return save(pensionId, m, s, "CONFIRM", changes);
    }

    @Transactional
    public StayDto extendOption(UUID pensionId, UUID stayId, Instant optionExpiresAt) {
        Membership m = access.require(pensionId, Role.EDITOR);
        Stay s = load(pensionId, stayId);
        requireOption(s);
        if (!optionExpiresAt.isAfter(clock.instant())) {
            throw new ApiException(400, "OPTION_EXPIRY_IN_PAST");
        }
        Map<String, Object> changes = new LinkedHashMap<>();
        changes.put("optionExpiresAt", change(s.getOptionExpiresAt().toString(), optionExpiresAt.toString()));
        s.setOptionExpiresAt(optionExpiresAt);
        return save(pensionId, m, s, "OPTION_EXPIRY", changes);
    }

    /**
     * Edits a stay in place; fields that are absent or equal to the current value change nothing. Check order:
     * cancelled, dates, room (404 foreign, 409 archived), conflicts (only when room or dates changed). Writes one
     * audit row with the changed fields, none when nothing changed.
     */
    @Transactional
    public UpdateStayResponse update(UUID pensionId, UUID stayId, UpdateStayRequest r) {
        Membership m = access.require(pensionId, Role.EDITOR);
        Stay s = load(pensionId, stayId);
        if (s.getStatus() == StayStatus.CANCELLED) {
            throw new ApiException(409, "STAY_CANCELLED");
        }
        LocalDate checkIn = r.checkIn() != null ? r.checkIn() : s.getCheckIn();
        LocalDate checkOut = r.checkOut() != null ? r.checkOut() : s.getCheckOut();
        if (r.checkIn() != null || r.checkOut() != null) {
            BookingService.requireValidDates(checkIn, checkOut);
        }
        UUID roomId = r.roomId() != null ? r.roomId() : s.getRoomId();
        if (!roomId.equals(s.getRoomId())) {
            Room room = rooms.findById(roomId).orElseThrow(() -> new ApiException(404, "NOT_FOUND"));
            access.requireOwned(pensionId, room.getPensionId());
            if (room.getArchivedAt() != null) {
                throw new ApiException(409, "ROOM_ARCHIVED");
            }
        }
        int guestCount = r.guestCount() != null ? r.guestCount() : s.getGuestCount();

        Map<String, Object> changes = new LinkedHashMap<>();
        addChange(changes, "roomId", s.getRoomId(), roomId);
        addChange(changes, "checkIn", s.getCheckIn(), checkIn);
        addChange(changes, "checkOut", s.getCheckOut(), checkOut);
        addChange(changes, "guestCount", s.getGuestCount(), guestCount);
        if (r.depositReceived() != null) {
            addChange(changes, "depositReceived", s.isDepositReceived(), r.depositReceived());
        }
        if (r.depositAmountMinor() != null) {
            addChange(changes, "depositAmountMinor", s.getDepositAmountMinor(), r.depositAmountMinor());
        }
        if (changes.isEmpty()) {
            return new UpdateStayResponse(StayDto.of(s), List.of());
        }

        List<UUID> overridden = List.of();
        if (changes.containsKey("roomId") || changes.containsKey("checkIn") || changes.containsKey("checkOut")) {
            overridden = conflicts.resolve(pensionId, m.getUserId(),
                    List.of(new RoomRange(roomId, checkIn, checkOut, guestCount)), Set.of(stayId),
                    r.overrideOptions());
        }
        s.setRoomId(roomId);
        s.setCheckIn(checkIn);
        s.setCheckOut(checkOut);
        s.setGuestCount(guestCount);
        if (r.depositReceived() != null) {
            s.setDepositReceived(r.depositReceived());
        }
        if (r.depositAmountMinor() != null) {
            s.setDepositAmountMinor(r.depositAmountMinor());
            if (s.getCurrency() == null) {
                Pension pension = pensions.findById(pensionId).orElseThrow(() -> new ApiException(404, "NOT_FOUND"));
                s.setCurrency(pension.getDefaultCurrency());
            }
        }
        s.setUpdatedAt(clock.instant());
        s.setUpdatedBy(m.getUserId());
        stays.save(s);
        StayConflicts.flushOrConflict(stays::flush);
        audit.record(pensionId, m.getUserId(), "stay", s.getId(), "UPDATE", changes);
        return new UpdateStayResponse(StayDto.of(s), overridden);
    }

    private static void addChange(Map<String, Object> changes, String field, Object from, Object to) {
        if (!Objects.equals(from, to)) {
            changes.put(field, change(from instanceof LocalDate ? from.toString() : from,
                    to instanceof LocalDate ? to.toString() : to));
        }
    }

    private static void requireOption(Stay s) {
        if (s.getStatus() != StayStatus.OPTION) {
            throw new ApiException(409, "INVALID_TRANSITION");
        }
    }

    private StayDto save(UUID pensionId, Membership m, Stay s, String action, Map<String, Object> changes) {
        s.setUpdatedAt(clock.instant());
        s.setUpdatedBy(m.getUserId());
        stays.saveAndFlush(s);
        audit.record(pensionId, m.getUserId(), "stay", s.getId(), action, changes);
        return StayDto.of(s);
    }

    private static Map<String, Object> change(Object from, Object to) {
        Map<String, Object> change = new HashMap<>();
        change.put("from", from);
        change.put("to", to);
        return change;
    }
}
