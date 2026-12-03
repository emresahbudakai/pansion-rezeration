package com.pansiyonapp.guest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.pansiyonapp.common.ApiException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class PhoneNumbersTest {

    @ParameterizedTest
    @ValueSource(strings = {"0532 123 45 67", "+90 (532) 123-45-67", "5321234567", "0090 532 123 4567"})
    void turkishFormatsNormalize(String raw) {
        assertThat(PhoneNumbers.toE164(raw, "TR")).isEqualTo("+905321234567");
    }

    @Test
    void foreignNumberKeepsCountry() {
        assertThat(PhoneNumbers.toE164("+44 20 7946 0958", "TR")).isEqualTo("+442079460958");
    }

    @ParameterizedTest
    @ValueSource(strings = {"123", "", "abc", "   "})
    void garbageRejected(String raw) {
        assertThatThrownBy(() -> PhoneNumbers.toE164(raw, "TR"))
                .isInstanceOfSatisfying(ApiException.class, e -> {
                    assertThat(e.getStatus()).isEqualTo(400);
                    assertThat(e.getCode()).isEqualTo("INVALID_PHONE");
                });
    }

    @Test
    void nullRejected() {
        assertThatThrownBy(() -> PhoneNumbers.toE164(null, "TR"))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getCode()).isEqualTo("INVALID_PHONE"));
    }
}
