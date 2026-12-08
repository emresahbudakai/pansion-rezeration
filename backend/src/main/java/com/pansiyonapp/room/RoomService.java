package com.pansiyonapp.room;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.pansiyonapp.audit.AuditLogger;
import com.pansiyonapp.common.ApiException;
import com.pansiyonapp.pension.Pension;
import com.pansiyonapp.pension.PensionRepository;
import com.pansiyonapp.room.RoomDtos.ArchivedRoomDto;
import com.pansiyonapp.room.RoomDtos.CreateGroupRequest;
import com.pansiyonapp.room.RoomDtos.CreateRoomRequest;
import com.pansiyonapp.room.RoomDtos.GroupDto;
import com.pansiyonapp.room.RoomDtos.GroupWithRooms;
import com.pansiyonapp.room.RoomDtos.RoomDto;
import com.pansiyonapp.room.RoomDtos.Structure;
import com.pansiyonapp.room.RoomDtos.StructureGroup;
import com.pansiyonapp.room.RoomDtos.UpdateGroupRequest;
import com.pansiyonapp.room.RoomDtos.UpdateRoomRequest;
import com.pansiyonapp.team.Membership;
import com.pansiyonapp.team.PensionAccess;
import com.pansiyonapp.team.Role;

/**
 * Room groups and rooms. Everything except {@link #structure} needs OWNER; structure needs VIEWER.
 * Records of another pension (path pid vs. entity's pension) are 404, never 403.
 */
@Service
public class RoomService {

    static final int MAX_RANGE = 100;
    static final int MAX_NAME = 40;
    static final int MAX_BEDS = 20;
    /** Active and archived rooms of one pension together. */
    static final int MAX_ROOMS = 500;

    private final PensionAccess access;
    private final AuditLogger audit;
    private final RoomRepository rooms;
    private final RoomGroupRepository groups;
    private final PensionRepository pensions;
    private final JdbcTemplate jdbc;
    private final Clock clock;

    public RoomService(PensionAccess access, AuditLogger audit, RoomRepository rooms, RoomGroupRepository groups,
            PensionRepository pensions, JdbcTemplate jdbc, Clock clock) {
        this.access = access;
        this.audit = audit;
        this.rooms = rooms;
        this.groups = groups;
        this.pensions = pensions;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public Structure structure(UUID pensionId) {
        access.require(pensionId, Role.VIEWER);
        Map<UUID, List<RoomDto>> byGroup = rooms.findByPensionIdAndArchivedAtIsNullOrderBySortOrderAscNameAsc(pensionId)
                .stream().map(RoomDto::of).collect(Collectors.groupingBy(RoomDto::groupId));
        List<StructureGroup> result = groups.findByPensionIdOrderBySortOrderAscCreatedAtAsc(pensionId).stream()
                .map(g -> new StructureGroup(g.getId(), g.getName(), g.isDefault(), g.getSortOrder(),
                        byGroup.getOrDefault(g.getId(), List.of())))
                .toList();
        return new Structure(result);
    }

    /** Archived rooms of the pension, most recently archived first. OWNER only. */
    @Transactional(readOnly = true)
    public List<ArchivedRoomDto> archivedRooms(UUID pensionId) {
        access.require(pensionId, Role.OWNER);
        return rooms.findByPensionIdAndArchivedAtIsNotNullOrderByArchivedAtDesc(pensionId).stream()
                .map(ArchivedRoomDto::of).toList();
    }

    /**
     * Creates a group with rooms named after each number of the range. Check order: validation (400
     * VALIDATION_FAILED), 400 INVALID_RANGE, 400 RANGE_TOO_LARGE, 400 OVERRIDE_OUT_OF_RANGE, 409
     * ROOM_NAME_TAKEN (properties.names), 409 ROOM_LIMIT. All or nothing. A blank name adds the rooms to the default group
     * instead (after its existing rooms; no group is created or audited).
     */
    @Transactional
    public GroupWithRooms createGroup(UUID pensionId, CreateGroupRequest r) {
        Membership m = access.require(pensionId, Role.OWNER);
        boolean intoDefault = r.name() == null || r.name().isBlank();
        String name = intoDefault ? null : validName(r.name());
        Map<String, Integer> overrides = r.bedOverrides() == null ? Map.of() : r.bedOverrides();
        for (Integer beds : overrides.values()) {
            if (beds == null || beds < 1 || beds > MAX_BEDS) {
                throw validationFailed();
            }
        }
        int start = r.rangeStart();
        int end = r.rangeEnd();
        if (start > end) {
            throw new ApiException(400, "INVALID_RANGE");
        }
        if ((long) end - start + 1 > MAX_RANGE) {
            throw new ApiException(400, "RANGE_TOO_LARGE");
        }
        List<String> names = new ArrayList<>();
        for (int n = start; n <= end; n++) {
            names.add(Integer.toString(n));
        }
        for (String key : overrides.keySet()) {
            if (!names.contains(key)) {
                throw new ApiException(400, "OVERRIDE_OUT_OF_RANGE");
            }
        }
        Set<String> taken = Set.copyOf(rooms.findTakenLowerNames(pensionId, names));
        List<String> clashes = names.stream().filter(taken::contains).toList();
        if (!clashes.isEmpty()) {
            throw new ApiException(409, "ROOM_NAME_TAKEN", Map.of("names", clashes));
        }
        requireRoomCapacity(pensionId, names.size());

        var now = clock.instant();
        RoomGroup group = intoDefault ? groups.findByPensionIdAndIsDefaultTrue(pensionId)
                : groups.save(new RoomGroup(pensionId, name, groups.maxSortOrder(pensionId) + 1, false, now));
        int firstOrder = intoDefault ? rooms.maxSortOrder(group.getId()) + 1 : 0;
        List<Room> created = new ArrayList<>();
        for (int i = 0; i < names.size(); i++) {
            String roomName = names.get(i);
            created.add(new Room(pensionId, group.getId(), roomName, overrides.getOrDefault(roomName, r.defaultBeds()),
                    firstOrder + i, now));
        }
        try {
            created = rooms.saveAllAndFlush(created);
        } catch (DataIntegrityViolationException e) {
            throw new ApiException(409, "ROOM_NAME_TAKEN", Map.of("names", List.of()));
        }

        if (!intoDefault) {
            audit.record(pensionId, m.getUserId(), "room_group", group.getId(), "CREATE",
                    Map.of("name", change(null, name)));
        }
        for (Room room : created) {
            audit.record(pensionId, m.getUserId(), "room", room.getId(), "CREATE", createChanges(room));
        }
        return new GroupWithRooms(GroupDto.of(group), created.stream().map(RoomDto::of).toList());
    }

    @Transactional
    public GroupDto updateGroup(UUID pensionId, UUID groupId, UpdateGroupRequest r) {
        Membership m = access.require(pensionId, Role.OWNER);
        RoomGroup group = groups.findById(groupId).orElseThrow(RoomService::notFound);
        access.requireOwned(pensionId, group.getPensionId());
        Map<String, Object> changes = new LinkedHashMap<>();
        if (r.name() != null) {
            String name = validName(r.name());
            if (!name.equals(group.getName())) {
                changes.put("name", change(group.getName(), name));
                group.setName(name);
            }
        }
        if (r.sortOrder() != null && r.sortOrder() != group.getSortOrder()) {
            changes.put("sortOrder", change(group.getSortOrder(), r.sortOrder()));
            group.setSortOrder(r.sortOrder());
        }
        if (!changes.isEmpty()) {
            audit.record(pensionId, m.getUserId(), "room_group", groupId, "UPDATE", changes);
        }
        return GroupDto.of(group);
    }

    /** 409 ROOM_LIMIT when {@code adding} more rooms would take the pension past {@link #MAX_ROOMS}. */
    private void requireRoomCapacity(UUID pensionId, int adding) {
        if (rooms.countByPensionId(pensionId) + adding > MAX_ROOMS) {
            throw new ApiException(409, "ROOM_LIMIT");
        }
    }

    @Transactional
    public RoomDto createRoom(UUID pensionId, CreateRoomRequest r) {
        Membership m = access.require(pensionId, Role.OWNER);
        String name = validName(r.name());
        RoomGroup group = r.groupId() == null ? groups.findByPensionIdAndIsDefaultTrue(pensionId)
                : groups.findById(r.groupId()).orElseThrow(RoomService::notFound);
        access.requireOwned(pensionId, group.getPensionId());
        if (!rooms.findTakenLowerNames(pensionId, List.of(name.toLowerCase(Locale.ROOT))).isEmpty()) {
            throw new ApiException(409, "ROOM_NAME_TAKEN", Map.of("names", List.of(name)));
        }
        requireRoomCapacity(pensionId, 1);
        Room room = new Room(pensionId, group.getId(), name, r.beds(), rooms.maxSortOrder(group.getId()) + 1,
                clock.instant());
        room = saveRoom(room);
        audit.record(pensionId, m.getUserId(), "room", room.getId(), "CREATE", createChanges(room));
        return RoomDto.of(room);
    }

    /**
     * Partial update. Lowering beds under the guest count of a future stay is 409 BEDS_BELOW_GUEST_COUNT
     * (properties.stays) unless {@code confirm}. Archived rooms are 404. Moving to another group without an
     * explicit sortOrder puts the room last in the new group.
     */
    @Transactional
    public RoomDto updateRoom(UUID pensionId, UUID roomId, boolean confirm, UpdateRoomRequest r) {
        Membership m = access.require(pensionId, Role.OWNER);
        Room room = activeRoom(pensionId, roomId);
        Map<String, Object> changes = new LinkedHashMap<>();

        if (r.name() != null) {
            String name = validName(r.name());
            if (!name.equals(room.getName())) {
                if (rooms.nameTakenByOther(pensionId, name, roomId)) {
                    throw new ApiException(409, "ROOM_NAME_TAKEN", Map.of("names", List.of(name)));
                }
                changes.put("name", change(room.getName(), name));
                room.setName(name);
            }
        }
        if (r.beds() != null && r.beds() != room.getBeds()) {
            if (!confirm && r.beds() < room.getBeds()) {
                List<Map<String, Object>> stays = futureStays(pensionId, roomId, r.beds());
                if (!stays.isEmpty()) {
                    throw new ApiException(409, "BEDS_BELOW_GUEST_COUNT", Map.of("stays", stays));
                }
            }
            changes.put("beds", change(room.getBeds(), r.beds()));
            room.setBeds(r.beds());
        }
        if (r.groupId() != null && !r.groupId().equals(room.getGroupId())) {
            RoomGroup group = groups.findById(r.groupId()).orElseThrow(RoomService::notFound);
            access.requireOwned(pensionId, group.getPensionId());
            changes.put("groupId", change(room.getGroupId(), group.getId()));
            room.setGroupId(group.getId());
            if (r.sortOrder() == null) {
                int last = rooms.maxSortOrder(group.getId()) + 1;
                changes.put("sortOrder", change(room.getSortOrder(), last));
                room.setSortOrder(last);
            }
        }
        if (r.sortOrder() != null && r.sortOrder() != room.getSortOrder()) {
            changes.put("sortOrder", change(room.getSortOrder(), r.sortOrder()));
            room.setSortOrder(r.sortOrder());
        }
        if (!changes.isEmpty()) {
            room = saveRoom(room);
            audit.record(pensionId, m.getUserId(), "room", roomId, "UPDATE", changes);
        }
        return RoomDto.of(room);
    }

    /**
     * 409 ROOM_HAS_FUTURE_STAYS (properties.stays) while a non-cancelled stay ends after today. Idempotent. Takes
     * the same room-row lock as the stay writers ({@code StayConflicts}) before reading the room and its stays, so
     * a concurrent booking either lands first (and blocks the archive) or sees the room archived.
     */
    @Transactional
    public RoomDto archiveRoom(UUID pensionId, UUID roomId) {
        Membership m = access.require(pensionId, Role.OWNER);
        jdbc.query("select id from room where id = ? and pension_id = ? for no key update", rs -> {
        }, roomId, pensionId);
        Room room = rooms.findById(roomId).orElseThrow(RoomService::notFound);
        access.requireOwned(pensionId, room.getPensionId());
        if (room.getArchivedAt() != null) {
            return RoomDto.of(room);
        }
        List<Map<String, Object>> stays = futureStays(pensionId, roomId, null);
        if (!stays.isEmpty()) {
            throw new ApiException(409, "ROOM_HAS_FUTURE_STAYS", Map.of("stays", stays));
        }
        room.setArchivedAt(clock.instant());
        audit.record(pensionId, m.getUserId(), "room", roomId, "ARCHIVE",
                Map.of("archivedAt", change(null, room.getArchivedAt().toString())));
        return RoomDto.of(room);
    }

    /** Restores an archived room with its group and sort order. Idempotent: an active room is returned as is. */
    @Transactional
    public RoomDto unarchiveRoom(UUID pensionId, UUID roomId) {
        Membership m = access.require(pensionId, Role.OWNER);
        Room room = rooms.findById(roomId).orElseThrow(RoomService::notFound);
        access.requireOwned(pensionId, room.getPensionId());
        if (room.getArchivedAt() == null) {
            return RoomDto.of(room);
        }
        String archivedAt = room.getArchivedAt().toString();
        room.setArchivedAt(null);
        audit.record(pensionId, m.getUserId(), "room", roomId, "UNARCHIVE",
                Map.of("archivedAt", change(archivedAt, null)));
        return RoomDto.of(room);
    }

    private Room activeRoom(UUID pensionId, UUID roomId) {
        Room room = rooms.findById(roomId).orElseThrow(RoomService::notFound);
        access.requireOwned(pensionId, room.getPensionId());
        if (room.getArchivedAt() != null) {
            throw notFound();
        }
        return room;
    }

    private Room saveRoom(Room room) {
        try {
            return rooms.saveAndFlush(room);
        } catch (DataIntegrityViolationException e) {
            throw new ApiException(409, "ROOM_NAME_TAKEN", Map.of("names", List.of(room.getName())));
        }
    }

    /**
     * Non-cancelled stays of the room ending after today (pension time zone), by check-in; when
     * {@code bedsBelow} is given, only those with more guests than that.
     */
    private List<Map<String, Object>> futureStays(UUID pensionId, UUID roomId, Integer bedsBelow) {
        Pension pension = pensions.findById(pensionId).orElseThrow(RoomService::notFound);
        LocalDate today = LocalDate.now(clock.withZone(ZoneId.of(pension.getTimezone())));
        return jdbc.query("""
                select id, check_in, guest_count from stay
                where room_id = ? and status <> 'CANCELLED' and check_out > ? and guest_count > ?
                order by check_in, id
                """, (rs, i) -> {
                    Map<String, Object> stay = new LinkedHashMap<>();
                    stay.put("stayId", rs.getObject("id", UUID.class).toString());
                    stay.put("checkIn", rs.getObject("check_in", LocalDate.class).toString());
                    stay.put("guestCount", rs.getInt("guest_count"));
                    return stay;
                }, roomId, today, bedsBelow == null ? 0 : bedsBelow);
    }

    private static Map<String, Object> createChanges(Room room) {
        Map<String, Object> changes = new LinkedHashMap<>();
        changes.put("name", change(null, room.getName()));
        changes.put("beds", change(null, room.getBeds()));
        changes.put("groupId", change(null, room.getGroupId()));
        changes.put("sortOrder", change(null, room.getSortOrder()));
        return changes;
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
            throw validationFailed();
        }
        return name;
    }

    private static ApiException validationFailed() {
        return new ApiException(400, "VALIDATION_FAILED");
    }

    private static ApiException notFound() {
        return new ApiException(404, "NOT_FOUND");
    }
}
