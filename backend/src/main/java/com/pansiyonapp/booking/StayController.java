package com.pansiyonapp.booking;

import java.util.List;
import java.util.UUID;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.pansiyonapp.booking.BookingDtos.CancelRequest;
import com.pansiyonapp.booking.BookingDtos.CancelResponse;
import com.pansiyonapp.booking.BookingDtos.CheckInManyRequest;
import com.pansiyonapp.booking.BookingDtos.OptionExpiryRequest;
import com.pansiyonapp.booking.BookingDtos.RestoreRequest;
import com.pansiyonapp.booking.BookingDtos.PaymentRequest;
import com.pansiyonapp.booking.BookingDtos.StayDetail;
import com.pansiyonapp.booking.BookingDtos.StayDto;
import com.pansiyonapp.booking.BookingDtos.UpdateStayRequest;
import com.pansiyonapp.booking.BookingDtos.UpdateStayResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

@Tag(name = "Stays")
@RestController
@RequestMapping("/api/pensions/{pid}/stays")
public class StayController {

    private final StayService service;

    public StayController(StayService service) {
        this.service = service;
    }

    @Operation(operationId = "getStay")
    @GetMapping("/{sid}")
    StayDetail get(@PathVariable UUID pid, @PathVariable UUID sid) {
        return service.detail(pid, sid);
    }

    @Operation(operationId = "updateStay")
    @PatchMapping("/{sid}")
    UpdateStayResponse update(@PathVariable UUID pid, @PathVariable UUID sid,
            @Valid @RequestBody UpdateStayRequest request) {
        return service.update(pid, sid, request);
    }

    @Operation(operationId = "checkInStay")
    @PostMapping("/{sid}/check-in")
    StayDto checkIn(@PathVariable UUID pid, @PathVariable UUID sid) {
        return service.checkIn(pid, sid);
    }

    @Operation(operationId = "checkInStays")
    @PostMapping("/check-in")
    List<StayDto> checkInMany(@PathVariable UUID pid, @Valid @RequestBody CheckInManyRequest request) {
        return service.checkInMany(pid, request.stayIds());
    }

    @Operation(operationId = "undoCheckInStays")
    @PostMapping("/undo-check-in")
    List<StayDto> undoCheckIn(@PathVariable UUID pid, @Valid @RequestBody CheckInManyRequest request) {
        return service.undoCheckIn(pid, request.stayIds());
    }

    @Operation(operationId = "setStayPayment")
    @PostMapping("/{sid}/payment")
    StayDto payment(@PathVariable UUID pid, @PathVariable UUID sid, @Valid @RequestBody PaymentRequest request) {
        return service.setPayment(pid, sid, request.received());
    }

    @Operation(operationId = "confirmOption")
    @PostMapping("/{sid}/confirm")
    StayDto confirm(@PathVariable UUID pid, @PathVariable UUID sid) {
        return service.confirm(pid, sid);
    }

    @Operation(operationId = "extendOption")
    @PostMapping("/{sid}/option-expiry")
    StayDto extendOption(@PathVariable UUID pid, @PathVariable UUID sid,
            @Valid @RequestBody OptionExpiryRequest request) {
        return service.extendOption(pid, sid, request.optionExpiresAt());
    }

    @Operation(operationId = "cancelStay")
    @PostMapping("/{sid}/cancel")
    CancelResponse cancel(@PathVariable UUID pid, @PathVariable UUID sid, @Valid @RequestBody CancelRequest request) {
        return service.cancel(pid, sid, request.reason(), request.scope());
    }

    @Operation(operationId = "restoreStays")
    @PostMapping("/restore")
    List<StayDto> restore(@PathVariable UUID pid, @Valid @RequestBody RestoreRequest request) {
        return service.restore(pid, request.stayIds());
    }
}
