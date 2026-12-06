package com.kether.storyteller.application.usecase.character;

import com.kether.storyteller.domain.model.Character;
import com.kether.storyteller.domain.model.PsychologicalProfile;
import com.kether.storyteller.domain.port.out.persistence.CharacterRepositoryPort;
import com.kether.storyteller.domain.port.out.persistence.StoryRepositoryPort;
import com.kether.storyteller.exception.ResourceNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class CreateCharacterUseCase {

    private final StoryRepositoryPort storyRepo;
    private final CharacterRepositoryPort characterRepo;

    public Character execute(Long storyId, String name, String role, String personality) {
        storyRepo.findById(storyId)
                .orElseThrow(() -> ResourceNotFoundException.of("Story", storyId));

        Character character = new Character(
                null,
                storyId,
                name,
                null,
                null,
                role,
                null,
                null,
                null,
                new PsychologicalProfile(null, null, null, null, personality, null, null, null, null, null),
                null,
                null,
                null);

        return characterRepo.save(character);
    }
}