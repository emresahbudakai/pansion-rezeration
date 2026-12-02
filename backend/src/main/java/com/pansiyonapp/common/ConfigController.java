package com.pansiyonapp.common;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** Public (see SecurityConfig): lets the app check whether its version is still supported. */
@RestController
public class ConfigController {

    record ConfigDto(String minSupportedVersion) {
    }

    private final String minSupportedVersion;

    public ConfigController(@Value("${app.min-supported-version}") String minSupportedVersion) {
        this.minSupportedVersion = minSupportedVersion;
    }

    @GetMapping("/api/config")
    ConfigDto config() {
        return new ConfigDto(minSupportedVersion);
    }
}
