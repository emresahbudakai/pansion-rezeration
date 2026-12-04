package com.pansiyonapp.room;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.jspecify.annotations.Nullable;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;

/** Request and response shapes of the room endpoints. Text bounds are checked in {@link RoomService}. */
final class RoomDtos {

    private RoomDtos() {
    }

    record RoomDto(UUID id, String name, int beds, UUID groupId, int sortOrder) {
        static RoomDto of(Room r) {
            return new RoomDto(r.getId(), r.getName(), r.getBeds(), r.getGroupId(), r.getSortOrder());
        }
    }

    record ArchivedRoomDto(UUID id, String name, int beds, UUID groupId, Instant archivedAt) {
        static ArchivedRoomDto of(Room r) {
            return new ArchivedRoomDto(r.getId(), r.getName(), r.getBeds(), r.getGroupId(), r.getArchivedAt());
        }
    }

    record GroupDto(UUID id, String name, boolean isDefault, int sortOrder) {
        static GroupDto of(RoomGroup g) {
            return new GroupDto(g.getId(), g.getName(), g.isDefault(), g.getSortOrder());
        }
    }

    record GroupWithRooms(GroupDto group, List<RoomDto> rooms) {
    }

    record StructureGroup(UUID id, String name, boolean isDefault, int sortOrder, List<RoomDto> rooms) {
    }

    record Structure(List<StructureGroup> groups) {
    }

    /** Blank/missing {@code name}: the range goes into the pension's default group, no new group. */
    record CreateGroupRequest(@Nullable String name, @NotNull @PositiveOrZero Integer rangeStart,
            @NotNull @PositiveOrZero Integer rangeEnd, @NotNull @Min(1) @Max(50) Integer defaultBeds,
            java.util.Map<String, Integer> bedOverrides) {
    }

    record CreateRoomRequest(@NotNull String name, @NotNull @Min(1) @Max(50) Integer beds, UUID groupId) {
    }

    record UpdateGroupRequest(String name, @PositiveOrZero Integer sortOrder) {
    }

    record UpdateRoomRequest(String name, @Min(1) @Max(50) Integer beds, UUID groupId, @PositiveOrZero Integer sortOrder) {
    }
}
