package com.pansiyonapp.auth;

public record VerifiedIdentity(Provider provider, String subject, String email, String name) {
}
