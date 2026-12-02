package com.pansiyonapp.room;

import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface RoomGroupRepository extends JpaRepository<RoomGroup, UUID> {

    @Query("select coalesce(max(g.sortOrder), -1) from RoomGroup g where g.pensionId = :pensionId")
    int maxSortOrder(@Param("pensionId") UUID pensionId);

    List<RoomGroup> findByPensionIdOrderBySortOrderAscCreatedAtAsc(UUID pensionId);

    RoomGroup findByPensionIdAndIsDefaultTrue(UUID pensionId);
}
