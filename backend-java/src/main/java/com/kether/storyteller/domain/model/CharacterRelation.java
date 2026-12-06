package com.kether.storyteller.domain.model;

public record CharacterRelation(
        Long id,
        Long storyId,
        Long sourceCharacterId,
        Long targetCharacterId,
        RelationType type,
        Integer strength,
        String notes
) {
    public CharacterRelation {
        if (sourceCharacterId == null || targetCharacterId == null) {
            throw new IllegalArgumentException("source et target sont obligatoires");
        }
        if (sourceCharacterId.equals(targetCharacterId)) {
            throw new IllegalArgumentException("un personnage ne peut pas être en relation avec lui-même");
        }
        if (type == null) {
            type = RelationType.OTHER;
        }
        if (strength != null && (strength < 1 || strength > 5)) {
            throw new IllegalArgumentException("strength doit être entre 1 et 5");
        }
    }
}