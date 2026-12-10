package com.pansiyonapp.booking;

import java.time.LocalDate;
import java.util.Set;
import java.util.UUID;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.pansiyonapp.booking.BookingDtos.AvailabilityResponse;
import com.pansiyonapp.booking.BookingDtos.OccupancyResponse;
import com.pansiyonapp.common.ApiException;
import com.pansiyonapp.team.PensionAccess;
import com.pansiyonapp.team.Role;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

@Tag(name = "Occupancy")
@RestController
@RequestMapping("/api/pensions/{pid}")
public class OccupancyController {

    private final PensionAccess access;
    private final StayQueries queries;

    public OccupancyController(PensionAccess access, StayQueries queries) {
        this.access = access;
        this.queries = queries;
    }

    @Operation(operationId = "getOccupancy")
    @GetMapping("/occupancy")
    OccupancyResponse occupancy(@PathVariable UUID pid,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(defaultValue = "7") @Min(1) @Max(31) int days) {
        access.require(pid, Role.VIEWER);
        LocalDate to = from.plusDays(days);
        return new OccupancyResponse(from, to, queries.occupancy(pid, from, to));
    }

    @Operation(operationId = "searchAvailability")
    @GetMapping("/availability")
    AvailabilityResponse availability(@PathVariable UUID pid,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate checkIn,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate checkOut,
            @RequestParam @Min(1) @Max(50) int guests) {
        access.require(pid, Role.VIEWER);
        if (!checkOut.isAfter(checkIn)) {
            throw new ApiException(400, "INVALID_DATES");
        }
        int nights = (int) java.time.temporal.ChronoUnit.DAYS.between(checkIn, checkOut);
        return new AvailabilityResponse(nights,
                queries.freeRooms(pid, checkIn, checkOut, guests, Set.of(), Set.of()),
                queries.optionOnlyRooms(pid, checkIn, checkOut));
    }
}
