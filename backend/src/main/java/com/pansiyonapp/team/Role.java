package com.pansiyonapp.team;

public enum Role {
    OWNER, EDITOR, VIEWER;

    /** True if this role is at least as privileged as {@code r} (OWNER > EDITOR > VIEWER). */
    public boolean atLeast(Role r) {
        return ordinal() <= r.ordinal();
    }
}
