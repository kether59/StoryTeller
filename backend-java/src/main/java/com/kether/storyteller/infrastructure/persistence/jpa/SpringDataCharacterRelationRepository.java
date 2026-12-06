package com.kether.storyteller.infrastructure.persistence.jpa;

import com.kether.storyteller.infrastructure.persistence.jpa.entity.CharacterRelationEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface SpringDataCharacterRelationRepository extends JpaRepository<CharacterRelationEntity, Long> {

    List<CharacterRelationEntity> findByStoryId(Long storyId);

    List<CharacterRelationEntity> findBySourceCharacterId(Long sourceCharacterId);

    List<CharacterRelationEntity> findByTargetCharacterId(Long targetCharacterId);

    void deleteBySourceCharacterIdOrTargetCharacterId(Long sourceId, Long targetId);
}