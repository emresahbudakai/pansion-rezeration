package com.pansiyonapp.team;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class InviteCodeGeneratorTest {

    @Test
    void codeAlphabetHasNoLookalikes() {
        InviteCodeGenerator generator = new InviteCodeGenerator();
        for (int i = 0; i < 1000; i++) {
            String code = generator.next();
            assertThat(code).hasSize(6).matches("[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}");
            assertThat(code).doesNotContain("O", "0", "I", "1");
        }
    }
}
