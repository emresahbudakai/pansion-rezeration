package com.pansiyonapp.notification;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface DeviceTokenRepository extends JpaRepository<DeviceToken, UUID> {

    /** Single-statement upsert so concurrent registrations of one token cannot race. */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(value = """
            insert into device_token (user_id, expo_token, platform, last_seen_at, created_at)
            values (:userId, :token, :platform, :now, :now)
            on conflict (expo_token) do update
               set user_id = excluded.user_id, platform = excluded.platform, last_seen_at = excluded.last_seen_at
            """, nativeQuery = true)
    void upsert(@Param("userId") UUID userId, @Param("token") String token,
            @Param("platform") String platform, @Param("now") Instant now);

    List<DeviceToken> findByUserId(UUID userId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from DeviceToken d where d.expoToken = :token and d.userId = :userId")
    void deleteByExpoTokenAndUserId(@Param("token") String token, @Param("userId") UUID userId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from DeviceToken d where d.expoToken = :token")
    void deleteByExpoToken(@Param("token") String token);
}
