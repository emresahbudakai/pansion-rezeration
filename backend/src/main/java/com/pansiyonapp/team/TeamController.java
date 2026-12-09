package com.pansiyonapp.team;

import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.pansiyonapp.team.MembershipRepository.MemberView;
import com.pansiyonapp.team.TeamDtos.AcceptRequest;
import com.pansiyonapp.team.TeamDtos.CreateInviteRequest;
import com.pansiyonapp.team.TeamDtos.InviteDto;
import com.pansiyonapp.team.TeamDtos.JoinedDto;
import com.pansiyonapp.team.TeamDtos.RoleRequest;

import jakarta.validation.Valid;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

@Tag(name = "Team")
@RestController
public class TeamController {

    private final TeamService service;

    public TeamController(TeamService service) {
        this.service = service;
    }

    @Operation(operationId = "createInvite")
    @PostMapping("/api/pensions/{pid}/invites")
    @ResponseStatus(HttpStatus.CREATED)
    InviteDto createInvite(@PathVariable UUID pid, @Valid @RequestBody CreateInviteRequest request) {
        return service.createInvite(pid, request.role(), request.name());
    }

    @Operation(operationId = "listInvites")
    @GetMapping("/api/pensions/{pid}/invites")
    List<InviteDto> listInvites(@PathVariable UUID pid) {
        return service.listInvites(pid);
    }

    @Operation(operationId = "revokeInvite")
    @DeleteMapping("/api/pensions/{pid}/invites/{code}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void revokeInvite(@PathVariable UUID pid, @PathVariable String code) {
        service.revokeInvite(pid, code);
    }

    @Operation(operationId = "acceptInvite")
    @PostMapping("/api/invites/accept")
    JoinedDto accept(@Valid @RequestBody AcceptRequest request) {
        return service.accept(request.code());
    }

    @Operation(operationId = "listMembers")
    @GetMapping("/api/pensions/{pid}/members")
    List<MemberView> members(@PathVariable UUID pid) {
        return service.listMembers(pid);
    }

    @Operation(operationId = "updateMemberRole")
    @PatchMapping("/api/pensions/{pid}/members/{uid}")
    MemberView changeRole(@PathVariable UUID pid, @PathVariable UUID uid,
            @Valid @RequestBody RoleRequest request) {
        return service.changeRole(pid, uid, request.role());
    }

    @Operation(operationId = "removeMember")
    @DeleteMapping("/api/pensions/{pid}/members/{uid}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void remove(@PathVariable UUID pid, @PathVariable UUID uid) {
        service.remove(pid, uid);
    }

    @Operation(operationId = "leavePension")
    @DeleteMapping("/api/pensions/{pid}/members/me")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void leave(@PathVariable UUID pid) {
        service.leave(pid);
    }
}
