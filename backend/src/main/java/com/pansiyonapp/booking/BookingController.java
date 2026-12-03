package com.pansiyonapp.booking;

import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.pansiyonapp.booking.BookingDtos.CreateBookingRequest;
import com.pansiyonapp.booking.BookingDtos.CreateBookingResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

@Tag(name = "Bookings")
@RestController
@RequestMapping("/api/pensions/{pid}/bookings")
public class BookingController {

    private final BookingService service;

    public BookingController(BookingService service) {
        this.service = service;
    }

    @Operation(operationId = "createBooking")
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    CreateBookingResponse create(@PathVariable UUID pid, @Valid @RequestBody CreateBookingRequest request) {
        return service.create(pid, request);
    }
}
