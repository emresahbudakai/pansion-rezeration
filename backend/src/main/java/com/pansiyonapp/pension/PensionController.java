package com.pansiyonapp.pension;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.pansiyonapp.common.CurrentUser;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/pensions")
public class PensionController {

    private final PensionService service;

    public PensionController(PensionService service) {
        this.service = service;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    PensionDto create(@Valid @RequestBody CreatePensionRequest request) {
        return service.create(CurrentUser.id(), request);
    }
}
