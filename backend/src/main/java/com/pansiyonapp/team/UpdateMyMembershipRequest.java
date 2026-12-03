package com.pansiyonapp.team;

import jakarta.validation.constraints.NotNull;

public record UpdateMyMembershipRequest(@NotNull Boolean notificationsEnabled) {
}
