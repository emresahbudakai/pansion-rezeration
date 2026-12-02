package com.pansiyonapp.auth;

import java.time.Instant;

public record TokenPair(String accessToken, String refreshToken, Instant accessExpiresAt) {
}
