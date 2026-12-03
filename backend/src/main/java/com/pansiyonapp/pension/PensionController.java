package com.pansiyonapp.pension;

import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.pansiyonapp.common.CurrentUser;

import jakarta.validation.Valid;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

@Tag(name = "Pensions")
@RestController
@RequestMapping("/api/pensions")
public class PensionController {

    private final PensionService service;

    public PensionController(PensionService service) {
        this.service = service;
    }

    @Operation(operationId = "createPension")
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    PensionDto create(@Valid @RequestBody CreatePensionRequest request) {
        return service.create(CurrentUser.id(), request);
    }

    @Operation(operationId = "getPension")
    @GetMapping("/{pid}")
    PensionDto get(@PathVariable UUID pid) {
        return service.get(pid);
    }

    @Operation(operationId = "updatePension")
    @PatchMapping("/{pid}")
    PensionDto update(@PathVariable UUID pid, @RequestBody UpdatePensionRequest request) {
        return service.update(pid, request);
    }
}
