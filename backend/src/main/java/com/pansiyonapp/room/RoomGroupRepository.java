package com.pansiyonapp.room;

import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

public interface RoomGroupRepository extends JpaRepository<RoomGroup, UUID> {
}
