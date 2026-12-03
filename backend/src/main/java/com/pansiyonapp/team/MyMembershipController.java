package com.pansiyonapp.team;

import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import jakarta.validation.Valid;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

@Tag(name = "My membership")
@RestController
@RequestMapping("/api/pensions/{pid}/me")
public class MyMembershipController {

    private final MyMembershipService service;

    public MyMembershipController(MyMembershipService service) {
        this.service = service;
    }

    @Operation(operationId = "updateMyMembership")
    @PatchMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void update(@PathVariable UUID pid, @Valid @RequestBody UpdateMyMembershipRequest request) {
        service.setNotificationsEnabled(pid, request.notificationsEnabled());
    }
}
