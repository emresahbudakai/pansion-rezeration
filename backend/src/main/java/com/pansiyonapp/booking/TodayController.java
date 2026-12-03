package com.pansiyonapp.booking;

import java.util.UUID;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.pansiyonapp.booking.BookingDtos.Today;
import com.pansiyonapp.team.PensionAccess;
import com.pansiyonapp.team.Role;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

@Tag(name = "Today")
@RestController
@RequestMapping("/api/pensions/{pid}")
public class TodayController {

    private final PensionAccess access;
    private final TodayService service;

    public TodayController(PensionAccess access, TodayService service) {
        this.access = access;
        this.service = service;
    }

    @Operation(operationId = "getToday")
    @GetMapping("/today")
    Today today(@PathVariable UUID pid) {
        access.require(pid, Role.VIEWER);
        return service.today(pid);
    }
}
