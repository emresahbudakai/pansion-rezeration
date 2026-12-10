package com.pansiyonapp.booking;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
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
import com.pansiyonapp.booking.BookingDtos.CancelRequestReason;
import com.pansiyonapp.booking.BookingDtos.CancelResponse;
import com.pansiyonapp.booking.BookingDtos.CancelScope;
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

    /**
     * The stay, or 404 when it does not exist or belongs to another pension. Callers check role first. Read
     * without a lock: writers flush through {@link StayConflicts#flushOrConflict}, so a write based on this read
     * that lost to a concurrent change gives 409 STAY_CHANGED (stay version).
     */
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
        return applyCheckIn(pensionId, m, load(pensionId, stayId));
    }

    /**
     * Checks in several stays in one transaction, same rule and audit as {@link #checkIn}. All or nothing: one
     * ineligible stay gives 409 INVALID_TRANSITION and the transaction rolls back. Duplicate ids count once; rows
     * are locked in id order.
     */
    @Transactional
    public List<StayDto> checkInMany(UUID pensionId, List<UUID> stayIds) {
        Membership m = access.require(pensionId, Role.EDITOR);
        return lockOwned(pensionId, stayIds).stream().map(s -> applyCheckIn(pensionId, m, s)).toList();
    }

    private StayDto applyCheckIn(UUID pensionId, Membership m, Stay s) {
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

    /**
     * Undoes a mistaken check-in: CHECKED_IN becomes CONFIRMED (also for a stay that was an option, so the room stays
     * held). All or nothing, like {@link #checkInMany}; any other status gives 409 INVALID_TRANSITION.
     */
    @Transactional
    public List<StayDto> undoCheckIn(UUID pensionId, List<UUID> stayIds) {
        Membership m = access.require(pensionId, Role.EDITOR);
        return lockOwned(pensionId, stayIds).stream().map(s -> {
            if (s.getStatus() != StayStatus.CHECKED_IN) {
                throw new ApiException(409, "INVALID_TRANSITION");
            }
            Map<String, Object> changes = new LinkedHashMap<>();
            changes.put("status", change(StayStatus.CHECKED_IN.name(), StayStatus.CONFIRMED.name()));
            s.setStatus(StayStatus.CONFIRMED);
            return save(pensionId, m, s, "UNDO_CHECK_IN", changes);
        }).toList();
    }

    /** The stays without duplicates, row-locked in id order; 404 when one is missing or belongs to another pension. */
    private List<Stay> lockOwned(UUID pensionId, List<UUID> stayIds) {
        List<UUID> ids = stayIds.stream().distinct().toList();
        List<Stay> found = stays.lockAllById(ids);
        if (found.size() != ids.size()) {
            throw new ApiException(404, "NOT_FOUND");
        }
        for (Stay s : found) {
            access.requireOwned(pensionId, s.getPensionId());
        }
        return found;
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
        StayStatus status = s.getStatus();
        if (!checkIn.equals(s.getCheckIn()) || !checkOut.equals(s.getCheckOut())) {
            status = statusAfterDateChange(s.getStatus(), s.getCheckIn(), checkIn, checkOut,
                    pensionTime.today(pensionId));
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
        addChange(changes, "status", s.getStatus().name(), status.name());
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
        s.setStatus(status);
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

    /**
     * Cancels the stay, or all non-cancelled stays of its booking (scope BOOKING), all or none. The reason must fit
     * the current status of every target: CANCELLED any, NO_SHOW only CONFIRMED, OPTION_RELEASED only OPTION
     * (409 INVALID_TRANSITION). A stay that is already cancelled gives 409 STAY_CANCELLED for either scope.
     * option_expires_at is kept so a restored option still satisfies the OPTION check constraint.
     */
    @Transactional
    public CancelResponse cancel(UUID pensionId, UUID stayId, CancelRequestReason requested, CancelScope scope) {
        Membership m = access.require(pensionId, Role.EDITOR);
        // Lock first, then check ownership and status on the locked rows: reading the stay before the lock would
        // leave a stale managed copy that the lock query does not refresh.
        UUID bookingId = stays.findBookingId(stayId).orElseThrow(() -> new ApiException(404, "NOT_FOUND"));
        List<Stay> locked = scope == CancelScope.BOOKING ? stays.lockByBookingId(bookingId)
                : stays.lockAllById(List.of(stayId));
        Stay requestedStay = locked.stream().filter(s -> s.getId().equals(stayId)).findFirst()
                .orElseThrow(() -> new ApiException(404, "NOT_FOUND"));
        access.requireOwned(pensionId, requestedStay.getPensionId());
        if (requestedStay.getStatus() == StayStatus.CANCELLED) {
            throw new ApiException(409, "STAY_CANCELLED");
        }
        List<Stay> targets = scope == CancelScope.BOOKING
                ? locked.stream().filter(s -> s.getStatus() != StayStatus.CANCELLED).toList()
                : List.of(requestedStay);
        CancelReason reason = CancelReason.valueOf(requested.name());
        for (Stay s : targets) {
            boolean fits = switch (reason) {
                case NO_SHOW -> s.getStatus() == StayStatus.CONFIRMED;
                case OPTION_RELEASED -> s.getStatus() == StayStatus.OPTION;
                default -> true;
            };
            if (!fits) {
                throw new ApiException(409, "INVALID_TRANSITION");
            }
        }
        Instant now = clock.instant();
        List<UUID> ids = new ArrayList<>();
        for (Stay s : targets) {
            Map<String, Object> changes = new LinkedHashMap<>();
            changes.put("status", change(s.getStatus().name(), StayStatus.CANCELLED.name()));
            changes.put("cancelReason", change(null, reason.name()));
            s.setStatusBeforeCancel(s.getStatus());
            s.setStatus(StayStatus.CANCELLED);
            s.setCancelReason(reason);
            s.setUpdatedAt(now);
            s.setUpdatedBy(m.getUserId());
            ids.add(s.getId());
            audit.record(pensionId, m.getUserId(), "stay", s.getId(), "CANCEL", changes);
        }
        stays.flush();
        return new CancelResponse(ids);
    }

    /**
     * Undoes cancellations, all or none: every id must belong to this pension (404) and be CANCELLED with a reason
     * other than OPTION_OVERRIDDEN (409 NOT_RESTORABLE), and no room may be archived (409 ROOM_ARCHIVED). Each stay returns to its status before cancelling; the
     * rooms are re-checked once for all stays without overriding options (409 STAY_CONFLICT / OPTION_HELD).
     */
    @Transactional
    public List<StayDto> restore(UUID pensionId, List<UUID> stayIds) {
        Membership m = access.require(pensionId, Role.EDITOR);
        List<UUID> ids = stayIds.stream().distinct().toList();
        List<Stay> found = stays.lockAllById(ids);
        if (found.size() != ids.size()) {
            throw new ApiException(404, "NOT_FOUND");
        }
        for (Stay s : found) {
            access.requireOwned(pensionId, s.getPensionId());
        }
        for (Stay s : found) {
            if (s.getStatus() != StayStatus.CANCELLED || s.getCancelReason() == CancelReason.OPTION_OVERRIDDEN) {
                throw new ApiException(409, "NOT_RESTORABLE");
            }
        }
        Set<UUID> roomIds = found.stream().map(Stay::getRoomId).collect(java.util.stream.Collectors.toSet());
        for (Room room : rooms.findAllById(roomIds)) {
            if (room.getArchivedAt() != null) {
                throw new ApiException(409, "ROOM_ARCHIVED");
            }
        }
        conflicts.resolve(pensionId, m.getUserId(),
                found.stream().map(s -> new RoomRange(s.getRoomId(), s.getCheckIn(), s.getCheckOut(),
                        s.getGuestCount())).toList(),
                Set.copyOf(ids), false);
        Instant now = clock.instant();
        Map<UUID, Map<String, Object>> audits = new LinkedHashMap<>();
        for (Stay s : found) {
            Map<String, Object> changes = new LinkedHashMap<>();
            changes.put("status", change(StayStatus.CANCELLED.name(), s.getStatusBeforeCancel().name()));
            changes.put("cancelReason", change(s.getCancelReason().name(), null));
            audits.put(s.getId(), changes);
            s.setStatus(s.getStatusBeforeCancel());
            s.setCancelReason(null);
            s.setStatusBeforeCancel(null);
            s.setUpdatedAt(now);
            s.setUpdatedBy(m.getUserId());
        }
        StayConflicts.flushOrConflict(stays::flush);
        audits.forEach((id, changes) -> audit.record(pensionId, m.getUserId(), "stay", id, "RESTORE", changes));
        Map<UUID, Stay> byId = new HashMap<>();
        found.forEach(s -> byId.put(s.getId(), s));
        return ids.stream().map(id -> StayDto.of(byId.get(id))).toList();
    }

    /**
     * The status a stay gets when its dates change to the given ones. OPTION cannot be moved to start before today (400
     * OPTION_IN_PAST; an already expired option may still change its check-out). CHECKED_IN cannot start after today (409 INVALID_TRANSITION) and becomes CHECKED_OUT when it
     * now ends today or earlier. CHECKED_OUT ending after today becomes CHECKED_IN, unless it starts after today
     * (409). Other statuses are unchanged.
     */
    static StayStatus statusAfterDateChange(StayStatus current, LocalDate previousCheckIn, LocalDate checkIn,
            LocalDate checkOut,
            LocalDate today) {
        switch (current) {
            case OPTION:
                if (!checkIn.equals(previousCheckIn) && checkIn.isBefore(today)) {
                    throw new ApiException(400, "OPTION_IN_PAST");
                }
                return current;
            case CHECKED_IN:
                if (checkIn.isAfter(today)) {
                    throw new ApiException(409, "INVALID_TRANSITION");
                }
                return checkOut.isAfter(today) ? StayStatus.CHECKED_IN : StayStatus.CHECKED_OUT;
            case CHECKED_OUT:
                if (!checkOut.isAfter(today)) {
                    return current;
                }
                if (checkIn.isAfter(today)) {
                    throw new ApiException(409, "INVALID_TRANSITION");
                }
                return StayStatus.CHECKED_IN;
            default:
                return current;
        }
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
        StayConflicts.flushOrConflict(() -> stays.saveAndFlush(s));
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
