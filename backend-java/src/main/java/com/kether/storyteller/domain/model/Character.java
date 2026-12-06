package com.kether.storyteller.domain.model;

import java.util.List;

public record Character(
        Long id,
        Long storyId,
        String name,
        String surname,
        List<String> aliases,
        String role,
        Integer age,
        String birthDate,
        PhysicalTraits physical,
        PsychologicalProfile psychology,
        String notes,
        List<String> tags,
        List<CharacterRelation> relations
) {
    public Character {
        if (name == null || name.isBlank()) {
            throw new IllegalArgumentException("Un personnage doit avoir un nom");
        }
        if (storyId == null) {
            throw new IllegalArgumentException("storyId obligatoire");
        }
        if (aliases == null) aliases = List.of();
        if (tags == null) tags = List.of();
        if (relations == null) relations = List.of();
        if (physical == null) physical = PhysicalTraits.empty();
        if (psychology == null) psychology = PsychologicalProfile.empty();
    }

    /** Compatibilité avec l’ancien ExtractedCharacter / entity. */
    public String physicalDescription() {
        return physical != null ? physical.freeDescription() : null;
    }
}