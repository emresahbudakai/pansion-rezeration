package com.pansiyonapp.user;

import java.util.List;
import java.util.UUID;

import org.jspecify.annotations.Nullable;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.pansiyonapp.common.ApiException;
import com.pansiyonapp.common.CurrentUser;
import com.pansiyonapp.team.MembershipRepository;
import com.pansiyonapp.team.MembershipRepository.MembershipView;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

@Tag(name = "Me")
@RestController
@RequestMapping("/api/me")
public class MeController {

    record MeDto(UUID id, String name, @Nullable String email, List<MembershipView> memberships) {
    }

    private final AppUserRepository users;
    private final MembershipRepository memberships;

    public MeController(AppUserRepository users, MembershipRepository memberships) {
        this.users = users;
        this.memberships = memberships;
    }

    @Operation(operationId = "getMe")
    @GetMapping
    @Transactional(readOnly = true)
    MeDto me() {
        UUID id = CurrentUser.id();
        // A valid token can outlive its user (account deleted): report a dead session, not a server error.
        AppUser user = users.findById(id).orElseThrow(() -> new ApiException(401, "UNAUTHENTICATED"));
        return new MeDto(user.getId(), user.getName(), user.getEmail(), memberships.findViewsByUserId(id));
    }
}
