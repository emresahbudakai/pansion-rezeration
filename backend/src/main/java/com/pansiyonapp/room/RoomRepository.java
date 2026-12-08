package com.pansiyonapp.room;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface RoomRepository extends JpaRepository<Room, UUID> {

    /** Lower-cased names among {@code lowerNames} already used in the pension (archived rooms included). */
    @Query("select lower(r.name) from Room r where r.pensionId = :pensionId and lower(r.name) in :lowerNames")
    List<String> findTakenLowerNames(@Param("pensionId") UUID pensionId,
            @Param("lowerNames") Collection<String> lowerNames);

    @Query("select count(r) > 0 from Room r where r.pensionId = :pensionId and lower(r.name) = lower(:name) and r.id <> :excludeId")
    boolean nameTakenByOther(@Param("pensionId") UUID pensionId, @Param("name") String name,
            @Param("excludeId") UUID excludeId);

    @Query("select coalesce(max(r.sortOrder), -1) from Room r where r.groupId = :groupId")
    int maxSortOrder(@Param("groupId") UUID groupId);

    long countByPensionId(UUID pensionId);

    List<Room> findByPensionIdAndArchivedAtIsNullOrderBySortOrderAscNameAsc(UUID pensionId);

    List<Room> findByPensionIdAndArchivedAtIsNotNullOrderByArchivedAtDesc(UUID pensionId);
}
