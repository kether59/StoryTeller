package com.kether.storyteller.infrastructure.persistence.jpa;

import com.kether.storyteller.domain.model.CharacterRelation;
import com.kether.storyteller.domain.model.PhysicalTraits;
import com.kether.storyteller.domain.model.PsychologicalProfile;
import com.kether.storyteller.domain.model.RelationType;
import com.kether.storyteller.infrastructure.persistence.jpa.entity.CharacterRelationEntity;
import com.kether.storyteller.infrastructure.persistence.jpa.entity.StoryCharacter;

import java.util.Arrays;
import java.util.List;

/**
 * Mapping JPA ↔ domain.
 * Attention : le modèle domain s'appelle Character → toujours utiliser le FQCN
 * ou un import explicite pour éviter le conflit avec java.lang.Character.
 */
public final class CharacterMapper {

    private CharacterMapper() {}

    public static com.kether.storyteller.domain.model.Character toDomain(
            StoryCharacter e,
            List<CharacterRelation> relations
    ) {
        if (e == null) return null;

        PhysicalTraits physical = new PhysicalTraits(
                e.getEyes(),
                e.getHair(),
                e.getHeight(),
                e.getDistinguishingFeature(),
                e.getPhysicalDescription()
        );

        PsychologicalProfile psychology = new PsychologicalProfile(
                e.getConsciousDesire(),
                e.getDeepNeed(),
                e.getFlaw(),
                e.getObstacles(),
                e.getPersonality(),
                e.getHistory(),
                e.getMotivation(),
                e.getGoal(),
                e.getCharacterArc(),
                e.getSkills()
        );

        Long storyId = e.getStory() != null ? e.getStory().getId() : null;

        return new com.kether.storyteller.domain.model.Character(
                e.getId(),
                storyId,
                e.getName(),
                e.getSurname(),
                splitList(e.getAliases()),
                e.getRole(),
                e.getAge(),
                e.getBorn(),
                physical,
                psychology,
                e.getNotes(),
                splitList(e.getTags()),
                relations != null ? relations : List.of()
        );
    }

    public static void applyDomain(
            StoryCharacter e,
            com.kether.storyteller.domain.model.Character c
    ) {
        e.setName(c.name());
        e.setSurname(c.surname());
        e.setRole(c.role());
        e.setAge(c.age());
        e.setBorn(c.birthDate());
        e.setNotes(c.notes());
        e.setAliases(joinList(c.aliases()));
        e.setTags(joinList(c.tags()));

        if (c.physical() != null) {
            e.setEyes(c.physical().eyes());
            e.setHair(c.physical().hair());
            e.setHeight(c.physical().height());
            e.setDistinguishingFeature(c.physical().distinguishingFeature());
            e.setPhysicalDescription(c.physical().freeDescription());
        }

        if (c.psychology() != null) {
            e.setConsciousDesire(c.psychology().consciousDesire());
            e.setDeepNeed(c.psychology().deepNeed());
            e.setFlaw(c.psychology().flaw());
            e.setObstacles(c.psychology().obstacles());
            e.setPersonality(c.psychology().personality());
            e.setHistory(c.psychology().history());
            e.setMotivation(c.psychology().motivation());
            e.setGoal(c.psychology().goal());
            e.setCharacterArc(c.psychology().arc());
            e.setSkills(c.psychology().skills());
        }
    }

    public static CharacterRelation toDomain(CharacterRelationEntity e) {
        return new CharacterRelation(
                e.getId(),
                e.getStoryId(),
                e.getSourceCharacterId(),
                e.getTargetCharacterId(),
                parseType(e.getRelationType()),
                e.getStrength(),
                e.getNotes()
        );
    }

    public static CharacterRelationEntity toEntity(CharacterRelation r) {
        return CharacterRelationEntity.builder()
                .id(r.id())
                .storyId(r.storyId())
                .sourceCharacterId(r.sourceCharacterId())
                .targetCharacterId(r.targetCharacterId())
                .relationType(r.type() != null ? r.type().name() : RelationType.OTHER.name())
                .strength(r.strength())
                .notes(r.notes())
                .build();
    }

    private static List<String> splitList(String raw) {
        if (raw == null || raw.isBlank()) return List.of();
        return Arrays.stream(raw.split("\\|"))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .toList();
    }

    private static String joinList(List<String> list) {
        if (list == null || list.isEmpty()) return null;
        return String.join("|", list);
    }

    private static RelationType parseType(String raw) {
        if (raw == null || raw.isBlank()) return RelationType.OTHER;
        try {
            return RelationType.valueOf(raw.trim().toUpperCase());
        } catch (IllegalArgumentException ex) {
            return RelationType.OTHER;
        }
    }
}