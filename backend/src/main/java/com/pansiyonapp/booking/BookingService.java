package com.pansiyonapp.booking;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.pansiyonapp.audit.AuditLogger;
import com.pansiyonapp.booking.BookingDtos.BookingRoom;
import com.pansiyonapp.booking.BookingDtos.CreateBookingRequest;
import com.pansiyonapp.booking.BookingDtos.CreateBookingResponse;
import com.pansiyonapp.booking.BookingDtos.RoomRange;
import com.pansiyonapp.booking.BookingDtos.StayDto;
import com.pansiyonapp.common.ApiException;
import com.pansiyonapp.guest.Guest;
import com.pansiyonapp.guest.GuestService;
import com.pansiyonapp.guest.PhoneNumbers;
import com.pansiyonapp.pension.Pension;
import com.pansiyonapp.pension.PensionRepository;
import com.pansiyonapp.pension.PensionTime;
import com.pansiyonapp.room.Room;
import com.pansiyonapp.room.RoomRepository;
import com.pansiyonapp.team.Membership;
import com.pansiyonapp.team.PensionAccess;
import com.pansiyonapp.team.Role;

/** Booking writes. Everything a request creates (guest, booking, stays, audit) commits or rolls back together. */
@Service
public class BookingService {

    static final int MAX_NIGHTS = 365;

    private final PensionAccess access;
    private final AuditLogger audit;
    private final GuestService guests;
    private final PensionRepository pensions;
    private final PensionTime pensionTime;
    private final RoomRepository rooms;
    private final BookingRepository bookings;
    private final StayRepository stays;
    private final StayConflicts conflicts;
    private final Clock clock;

    public BookingService(PensionAccess access, AuditLogger audit, GuestService guests, PensionRepository pensions,
            PensionTime pensionTime, RoomRepository rooms, BookingRepository bookings, StayRepository stays,
            StayConflicts conflicts, Clock clock) {
        this.access = access;
        this.audit = audit;
        this.guests = guests;
        this.pensions = pensions;
        this.pensionTime = pensionTime;
        this.rooms = rooms;
        this.bookings = bookings;
        this.stays = stays;
        this.conflicts = conflicts;
        this.clock = clock;
    }

    /**
     * Creates a booking with one stay per requested room, all on the same dates. Check order: dates, duplicate
     * room, room ownership (404) and archive (409), phone, status rules, conflicts. The status follows the
     * pension's today: finished stays are CHECKED_OUT, ongoing ones need {@code guestPresent}, and an option
     * cannot lie in the past.
     */
    @Transactional
    public CreateBookingResponse create(UUID pensionId, CreateBookingRequest r) {
        Membership m = access.require(pensionId, Role.EDITOR);
        if (!r.checkOut().isAfter(r.checkIn())) {
            throw new ApiException(400, "INVALID_DATES");
        }
        if (ChronoUnit.DAYS.between(r.checkIn(), r.checkOut()) > MAX_NIGHTS) {
            throw new ApiException(400, "STAY_TOO_LONG");
        }
        Set<UUID> roomIds = new HashSet<>();
        for (BookingRoom room : r.rooms()) {
            if (!roomIds.add(room.roomId())) {
                throw new ApiException(400, "DUPLICATE_ROOM");
            }
        }
        Map<UUID, Room> found = new HashMap<>();
        rooms.findAllById(roomIds).forEach(room -> found.put(room.getId(), room));
        for (UUID id : roomIds) {
            Room room = found.get(id);
            if (room == null) {
                throw new ApiException(404, "NOT_FOUND");
            }
            access.requireOwned(pensionId, room.getPensionId());
        }
        if (found.values().stream().anyMatch(room -> room.getArchivedAt() != null)) {
            throw new ApiException(409, "ROOM_ARCHIVED");
        }
        Pension pension = pensions.findById(pensionId).orElseThrow(() -> new ApiException(404, "NOT_FOUND"));
        String phone = PhoneNumbers.toE164(r.phone(), pension.getCountryCode());

        StayStatus status = initialStatus(pensionId, r);
        Instant optionExpiresAt = null;
        if (status == StayStatus.OPTION) {
            optionExpiresAt = r.optionExpiresAt() != null ? r.optionExpiresAt()
                    : pensionTime.defaultOptionExpiry(pensionId);
            if (!optionExpiresAt.isAfter(clock.instant())) {
                throw new ApiException(400, "OPTION_EXPIRY_IN_PAST");
            }
        }

        List<RoomRange> wanted = r.rooms().stream()
                .map(room -> new RoomRange(room.roomId(), r.checkIn(), r.checkOut(), room.guestCount())).toList();
        List<UUID> overridden = conflicts.resolve(pensionId, m.getUserId(), wanted, Set.of(), r.overrideOptions());

        Guest guest = guests.findOrCreate(pensionId, m.getUserId(), phone, r.name(), r.note());
        Instant now = clock.instant();
        Booking booking = bookings.save(new Booking(pensionId, guest.getId(), m.getUserId(), now));

        List<Stay> created = new ArrayList<>();
        for (BookingRoom room : r.rooms()) {
            created.add(new Stay(pensionId, booking.getId(), room.roomId(), r.checkIn(), r.checkOut(),
                    room.guestCount(), status, optionExpiresAt, now, m.getUserId()));
        }
        Stay first = created.get(0);
        first.setDepositReceived(r.depositReceived());
        if (r.depositAmountMinor() != null) {
            first.setDepositAmountMinor(r.depositAmountMinor());
            first.setCurrency(pension.getDefaultCurrency());
        }
        // Insert in room id order: two concurrent multi-room bookings then wait on each other in the same
        // order instead of deadlocking, and the loser gets the exclusion violation.
        created.stream().sorted(Comparator.comparing(Stay::getRoomId)).forEach(stays::save);
        StayConflicts.flushOrConflict(stays::flush);

        audit.record(pensionId, m.getUserId(), "booking", booking.getId(), "CREATE",
                Map.of("contactGuestId", change(null, guest.getId())));
        for (Stay stay : created) {
            audit.record(pensionId, m.getUserId(), "stay", stay.getId(), "CREATE", createChanges(stay));
        }
        return new CreateBookingResponse(booking.getId(), guest.getId(), created.stream().map(StayDto::of).toList(),
                overridden);
    }

    private StayStatus initialStatus(UUID pensionId, CreateBookingRequest r) {
        LocalDate today = pensionTime.today(pensionId);
        if (!r.checkOut().isAfter(today)) {
            if (r.option()) {
                throw new ApiException(400, "OPTION_IN_PAST");
            }
            return StayStatus.CHECKED_OUT;
        }
        if (r.checkIn().isBefore(today)) {
            if (r.option()) {
                throw new ApiException(400, "OPTION_IN_PAST");
            }
            if (r.guestPresent() == null) {
                throw new ApiException(400, "GUEST_PRESENT_REQUIRED");
            }
            return r.guestPresent() ? StayStatus.CHECKED_IN : StayStatus.CONFIRMED;
        }
        return r.option() ? StayStatus.OPTION : StayStatus.CONFIRMED;
    }

    private static Map<String, Object> createChanges(Stay s) {
        Map<String, Object> changes = new LinkedHashMap<>();
        changes.put("roomId", change(null, s.getRoomId()));
        changes.put("checkIn", change(null, s.getCheckIn().toString()));
        changes.put("checkOut", change(null, s.getCheckOut().toString()));
        changes.put("guestCount", change(null, s.getGuestCount()));
        changes.put("status", change(null, s.getStatus().name()));
        if (s.getOptionExpiresAt() != null) {
            changes.put("optionExpiresAt", change(null, s.getOptionExpiresAt().toString()));
        }
        if (s.isDepositReceived()) {
            changes.put("depositReceived", change(null, true));
        }
        if (s.getDepositAmountMinor() != null) {
            changes.put("depositAmountMinor", change(null, s.getDepositAmountMinor()));
        }
        return changes;
    }

    private static Map<String, Object> change(Object from, Object to) {
        Map<String, Object> change = new HashMap<>();
        change.put("from", from);
        change.put("to", to);
        return change;
    }
}
