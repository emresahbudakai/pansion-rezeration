package com.pansiyonapp.team;

import java.time.Instant;
import java.util.UUID;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

final class TeamDtos {

    private TeamDtos() {
    }

    record RoleRequest(@NotNull Role role) {
    }

    record AcceptRequest(@NotBlank String code) {
    }

    record InviteDto(String code, Role role, Instant expiresAt) {
    }

    record JoinedDto(UUID pensionId, String pensionName, Role role) {
    }
}
