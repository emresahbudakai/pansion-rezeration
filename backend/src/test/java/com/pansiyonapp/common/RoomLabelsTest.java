package com.pansiyonapp.common;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

class RoomLabelsTest {

    @Test
    void numericAndLetterNumberNamesGetOdaPrefix() {
        assertEquals("Oda 101", RoomLabels.label("101"));
        assertEquals("Oda A3", RoomLabels.label("A3"));
        assertEquals("Oda 12b", RoomLabels.label("12b"));
        assertEquals("Oda Ç4", RoomLabels.label("Ç4"));
    }

    @Test
    void otherNamesStayUnchanged() {
        assertEquals("Bahçe evi", RoomLabels.label("Bahçe evi"));
        assertEquals("oda 5", RoomLabels.label("oda 5"));
    }

    @Test
    void surroundingWhitespaceIsTrimmed() {
        assertEquals("Oda 101", RoomLabels.label("  101 "));
        assertEquals("Bahçe evi", RoomLabels.label(" Bahçe evi "));
    }
}
