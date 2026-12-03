package com.pansiyonapp.common;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class TextFoldTest {

    @Test
    void foldsTurkishLetters() {
        assertThat(TextFold.fold("ŞAHİN Işık")).isEqualTo("sahin isik");
        assertThat(TextFold.fold("İsmail")).isEqualTo("ismail");
        assertThat(TextFold.fold("çğıöşü ÇĞİÖŞÜ")).isEqualTo("cgiosu cgiosu");
    }

    @Test
    void foldsCircumflexAndSpaces() {
        assertThat(TextFold.fold("  Kâzım   Çelik ")).isEqualTo("kazim celik");
    }

    @Test
    void nullFoldsToEmpty() {
        assertThat(TextFold.fold(null)).isEmpty();
    }
}
