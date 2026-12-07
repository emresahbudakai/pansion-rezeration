package com.pansiyonapp.notification;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.pansiyonapp.common.CurrentUser;
import com.pansiyonapp.notification.DeviceDtos.RegisterDeviceRequest;
import com.pansiyonapp.notification.DeviceDtos.TestPushResponse;
import com.pansiyonapp.notification.DeviceDtos.UnregisterDeviceRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

@Tag(name = "Devices")
@RestController
@RequestMapping("/api/me/devices")
public class DeviceController {

    private final DeviceService service;

    public DeviceController(DeviceService service) {
        this.service = service;
    }

    @Operation(operationId = "registerDevice")
    @PutMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void register(@Valid @RequestBody RegisterDeviceRequest request) {
        service.register(CurrentUser.id(), request.expoToken(), request.platform());
    }

    /** POST with a body, not DELETE with the token in the URL: push tokens must not end up in access logs. */
    @Operation(operationId = "unregisterDevice")
    @PostMapping("/unregister")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void unregister(@Valid @RequestBody UnregisterDeviceRequest request) {
        service.unregister(CurrentUser.id(), request.expoToken());
    }

    /** Test notification to all devices of the caller: 409 NO_DEVICE, 429 TOO_MANY_REQUESTS, 503 PUSH_UNAVAILABLE. */
    @Operation(operationId = "sendTestPush")
    @PostMapping("/test")
    TestPushResponse test() {
        return service.sendTest(CurrentUser.id());
    }
}
