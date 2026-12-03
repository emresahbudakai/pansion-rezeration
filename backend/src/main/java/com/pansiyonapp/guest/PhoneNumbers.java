package com.pansiyonapp.guest;

import com.google.i18n.phonenumbers.NumberParseException;
import com.google.i18n.phonenumbers.PhoneNumberUtil;
import com.google.i18n.phonenumbers.PhoneNumberUtil.PhoneNumberFormat;
import com.google.i18n.phonenumbers.Phonenumber.PhoneNumber;
import com.pansiyonapp.common.ApiException;

/** Normalizes user-entered phone numbers to E.164 so the same guest is found however the number was typed. */
public final class PhoneNumbers {

    private static final PhoneNumberUtil UTIL = PhoneNumberUtil.getInstance();

    private PhoneNumbers() {}

    /** @throws ApiException 400 {@code INVALID_PHONE} when {@code raw} is blank or not a valid number */
    public static String toE164(String raw, String countryCode) {
        if (raw == null || raw.isBlank()) {
            throw new ApiException(400, "INVALID_PHONE");
        }
        try {
            PhoneNumber number = UTIL.parse(raw, countryCode);
            if (!UTIL.isValidNumber(number)) {
                throw new ApiException(400, "INVALID_PHONE");
            }
            return UTIL.format(number, PhoneNumberFormat.E164);
        } catch (NumberParseException e) {
            throw new ApiException(400, "INVALID_PHONE");
        }
    }
}
