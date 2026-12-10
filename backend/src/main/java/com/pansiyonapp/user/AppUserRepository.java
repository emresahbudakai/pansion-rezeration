package com.pansiyonapp.user;

import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import com.pansiyonapp.common.ApiException;

public interface AppUserRepository extends JpaRepository<AppUser, UUID> {

    /** A valid token can outlive its user (account deleted): report a dead session, not a server error. */
    default AppUser requireActive(UUID id) {
        return findById(id).filter(u -> u.getDeletedAt() == null)
                .orElseThrow(() -> new ApiException(401, "UNAUTHENTICATED"));
    }
}
