package com.kether.storyteller.infrastructure.persistence.jpa.entity;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "character_relations")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CharacterRelationEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "story_id", nullable = false)
    private Long storyId;

    @Column(name = "source_character_id", nullable = false)
    private Long sourceCharacterId;

    @Column(name = "target_character_id", nullable = false)
    private Long targetCharacterId;

    @Column(name = "relation_type", length = 50, nullable = false)
    private String relationType;  // stocke RelationType.name()

    private Integer strength;

    @Column(columnDefinition = "TEXT")
    private String notes;
}