package com.pansiyonapp.user;

import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.jspecify.annotations.Nullable;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.pansiyonapp.common.CurrentUser;
import com.pansiyonapp.team.MembershipRepository;
import com.pansiyonapp.team.MembershipRepository.MembershipView;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

@Tag(name = "Me")
@RestController
@RequestMapping("/api/me")
public class MeController {

    record MeDto(UUID id, String name, @Nullable String email, List<MembershipView> memberships) {
    }

    /** {@code ownedPensionIds}: the caller's own pensions, as confirmed by the user; they are deleted too. */
    record DeleteAccountRequest(@NotNull Set<UUID> ownedPensionIds) {
    }

    private final AppUserRepository users;
    private final MembershipRepository memberships;
    private final AccountDeletion deletion;

    public MeController(AppUserRepository users, MembershipRepository memberships, AccountDeletion deletion) {
        this.users = users;
        this.memberships = memberships;
        this.deletion = deletion;
    }

    @Operation(operationId = "getMe")
    @GetMapping
    @Transactional(readOnly = true)
    MeDto me() {
        UUID id = CurrentUser.id();
        AppUser user = users.requireActive(id);
        return new MeDto(user.getId(), user.getName(), user.getEmail(), memberships.findViewsByUserId(id));
    }

    @Operation(operationId = "deleteAccount")
    @PostMapping("/deletion")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@Valid @RequestBody DeleteAccountRequest req) {
        deletion.request(CurrentUser.id(), req.ownedPensionIds());
    }
}
