package com.kether.storyteller.infrastructure.persistence.jpa;

import com.kether.storyteller.domain.model.Character;
import com.kether.storyteller.domain.model.CharacterRelation;
import com.kether.storyteller.domain.port.out.persistence.CharacterRepositoryPort;
import com.kether.storyteller.infrastructure.persistence.jpa.entity.Story;
import com.kether.storyteller.infrastructure.persistence.jpa.entity.StoryCharacter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Optional;

@Component
@RequiredArgsConstructor
public class JpaCharacterRepositoryAdapter implements CharacterRepositoryPort {

    private final SpringDataCharacterRepository characterRepo;
    private final SpringDataCharacterRelationRepository relationRepo;
    private final SpringDataStoryRepository storyRepo; // repo JPA, pas le port domain

    @Override
    public Optional<Character> findById(Long id) {
        return characterRepo.findById(id).map(this::toDomainWithRelations);
    }

    @Override
    public List<Character> findByStoryId(Long storyId) {
        return characterRepo.findByStoryId(storyId).stream()
                .map(this::toDomainWithRelations)
                .toList();
    }

    @Override
    public List<Character> findByStoryIdOrderByNameAsc(Long storyId) {
        return characterRepo.findByStoryIdOrderByNameAsc(storyId).stream()
                .map(this::toDomainWithRelations)
                .toList();
    }

    @Override
    public Character save(Character character) {
        Story story = storyRepo.findById(character.storyId())
                .orElseThrow(() -> new IllegalArgumentException("Story introuvable : " + character.storyId()));

        StoryCharacter entity;
        if (character.id() != null) {
            entity = characterRepo.findById(character.id())
                    .orElseThrow(() -> new IllegalArgumentException("Character introuvable : " + character.id()));
        } else {
            entity = new StoryCharacter();
            entity.setStory(story);
        }

        CharacterMapper.applyDomain(entity, character);
        entity.setStory(story);

        StoryCharacter saved = characterRepo.save(entity);

        // Relations gérées à part (pas embarquées dans le save du personnage)
        // → à brancher plus tard via un CharacterRelationRepositoryPort

        return toDomainWithRelations(saved);
    }

    @Override
    public void deleteById(Long id) {
        relationRepo.deleteBySourceCharacterIdOrTargetCharacterId(id, id);
        characterRepo.deleteById(id);
    }

    private Character toDomainWithRelations(StoryCharacter entity) {
        List<CharacterRelation> relations = relationRepo
                .findBySourceCharacterId(entity.getId())
                .stream()
                .map(CharacterMapper::toDomain)
                .toList();
        // Optionnel : ajouter aussi les relations où il est target
        return CharacterMapper.toDomain(entity, relations);
    }
}