package com.pansiyonapp.team;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class RoleTest {

    @Test
    void atLeastOrdersOwnerEditorViewer() {
        assertThat(Role.OWNER.atLeast(Role.EDITOR)).isTrue();
        assertThat(Role.OWNER.atLeast(Role.OWNER)).isTrue();
        assertThat(Role.EDITOR.atLeast(Role.VIEWER)).isTrue();
        assertThat(Role.EDITOR.atLeast(Role.OWNER)).isFalse();
        assertThat(Role.VIEWER.atLeast(Role.EDITOR)).isFalse();
        assertThat(Role.VIEWER.atLeast(Role.VIEWER)).isTrue();
    }
}
