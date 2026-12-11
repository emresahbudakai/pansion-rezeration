package com.pansiyonapp.guest;

import java.util.List;
import java.util.UUID;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.pansiyonapp.guest.GuestDtos.GuestDetail;
import com.pansiyonapp.guest.GuestDtos.GuestSummary;
import com.pansiyonapp.guest.GuestDtos.LookupRequest;
import com.pansiyonapp.guest.GuestDtos.LookupResponse;
import com.pansiyonapp.guest.GuestDtos.MergeRequest;
import com.pansiyonapp.guest.GuestDtos.SearchRequest;
import com.pansiyonapp.guest.GuestDtos.UpdateGuestRequest;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

/** Phone and name travel in POST bodies only: access logs record URLs. */
@Tag(name = "Guests")
@RestController
@RequestMapping("/api/pensions/{pid}/guests")
public class GuestController {

    private final GuestService service;

    public GuestController(GuestService service) {
        this.service = service;
    }

    @Operation(operationId = "listGuests")
    @GetMapping
    List<GuestSummary> list(@PathVariable UUID pid) {
        return service.list(pid);
    }

    @Operation(operationId = "lookupGuest")
    @PostMapping("/lookup")
    LookupResponse lookup(@PathVariable UUID pid, @Valid @RequestBody LookupRequest request) {
        return new LookupResponse(service.lookup(pid, request.phone()));
    }

    @Operation(operationId = "searchGuests")
    @PostMapping("/search")
    List<GuestSummary> search(@PathVariable UUID pid, @Valid @RequestBody SearchRequest request) {
        return service.search(pid, request.query());
    }

    @Operation(operationId = "getGuest")
    @GetMapping("/{gid}")
    GuestDetail detail(@PathVariable UUID pid, @PathVariable UUID gid) {
        return service.detail(pid, gid);
    }

    @Operation(operationId = "updateGuest")
    @PatchMapping("/{gid}")
    GuestSummary update(@PathVariable UUID pid, @PathVariable UUID gid,
            @Valid @RequestBody UpdateGuestRequest request) {
        return service.update(pid, gid, request);
    }

    @Operation(operationId = "mergeGuests")
    @PostMapping("/{gid}/merge")
    GuestSummary merge(@PathVariable UUID pid, @PathVariable UUID gid, @Valid @RequestBody MergeRequest request) {
        return service.merge(pid, gid, request);
    }
}
