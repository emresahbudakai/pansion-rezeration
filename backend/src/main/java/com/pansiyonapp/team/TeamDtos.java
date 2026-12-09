package com.pansiyonapp.team;

import java.time.Instant;
import java.util.UUID;

import org.jspecify.annotations.Nullable;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

final class TeamDtos {

    private TeamDtos() {
    }

    record RoleRequest(@NotNull Role role) {
    }

    /** Codes are 6 characters; 16 leaves room for spaces the user typed around them. */
    record AcceptRequest(@NotBlank @Size(min = 1, max = 16) String code) {
    }

    /** name is who the invite is for; optional so the older app, which does not send it, keeps working. */
    record CreateInviteRequest(@NotNull Role role, @Size(max = 60) String name) {
    }

    record InviteDto(String code, Role role, @Nullable String name, Instant expiresAt) {
    }

    record JoinedDto(UUID pensionId, String pensionName, Role role) {
    }
}
