package com.pansiyonapp.team;

import java.time.Instant;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

public interface InviteAttemptRepository extends JpaRepository<InviteAttempt, UUID> {

    long countByUserIdAndSuccessFalseAndAttemptedAtAfter(UUID userId, Instant since);
}
