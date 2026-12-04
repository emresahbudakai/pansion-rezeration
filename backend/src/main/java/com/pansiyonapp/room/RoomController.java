package com.pansiyonapp.room;

import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.pansiyonapp.room.RoomDtos.ArchivedRoomDto;
import com.pansiyonapp.room.RoomDtos.CreateGroupRequest;
import com.pansiyonapp.room.RoomDtos.CreateRoomRequest;
import com.pansiyonapp.room.RoomDtos.GroupDto;
import com.pansiyonapp.room.RoomDtos.GroupWithRooms;
import com.pansiyonapp.room.RoomDtos.RoomDto;
import com.pansiyonapp.room.RoomDtos.Structure;
import com.pansiyonapp.room.RoomDtos.UpdateGroupRequest;
import com.pansiyonapp.room.RoomDtos.UpdateRoomRequest;

import jakarta.validation.Valid;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

@Tag(name = "Rooms")
@RestController
@RequestMapping("/api/pensions/{pid}")
public class RoomController {

    private final RoomService service;

    public RoomController(RoomService service) {
        this.service = service;
    }

    @Operation(operationId = "getStructure")
    @GetMapping("/structure")
    Structure structure(@PathVariable UUID pid) {
        return service.structure(pid);
    }

    @Operation(operationId = "listArchivedRooms")
    @GetMapping("/rooms/archived")
    List<ArchivedRoomDto> archivedRooms(@PathVariable UUID pid) {
        return service.archivedRooms(pid);
    }

    @Operation(operationId = "createGroupWithRange")
    @PostMapping("/groups")
    @ResponseStatus(HttpStatus.CREATED)
    GroupWithRooms createGroup(@PathVariable UUID pid, @Valid @RequestBody CreateGroupRequest request) {
        return service.createGroup(pid, request);
    }

    @Operation(operationId = "updateGroup")
    @PatchMapping("/groups/{gid}")
    GroupDto updateGroup(@PathVariable UUID pid, @PathVariable UUID gid,
            @Valid @RequestBody UpdateGroupRequest request) {
        return service.updateGroup(pid, gid, request);
    }

    @Operation(operationId = "createRoom")
    @PostMapping("/rooms")
    @ResponseStatus(HttpStatus.CREATED)
    RoomDto createRoom(@PathVariable UUID pid, @Valid @RequestBody CreateRoomRequest request) {
        return service.createRoom(pid, request);
    }

    @Operation(operationId = "updateRoom")
    @PatchMapping("/rooms/{rid}")
    RoomDto updateRoom(@PathVariable UUID pid, @PathVariable UUID rid,
            @RequestParam(defaultValue = "false") boolean confirm, @Valid @RequestBody UpdateRoomRequest request) {
        return service.updateRoom(pid, rid, confirm, request);
    }

    /** Idempotent: archiving an already archived room returns 200 with the room and writes no audit row. */
    @Operation(operationId = "archiveRoom")
    @PostMapping("/rooms/{rid}/archive")
    RoomDto archiveRoom(@PathVariable UUID pid, @PathVariable UUID rid) {
        return service.archiveRoom(pid, rid);
    }

    /** Idempotent: unarchiving an active room returns 200 with the room and writes no audit row. */
    @Operation(operationId = "unarchiveRoom")
    @PostMapping("/rooms/{rid}/unarchive")
    RoomDto unarchiveRoom(@PathVariable UUID pid, @PathVariable UUID rid) {
        return service.unarchiveRoom(pid, rid);
    }
}
