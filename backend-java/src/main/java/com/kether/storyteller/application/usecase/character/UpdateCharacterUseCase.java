package com.kether.storyteller.application.usecase.character;

import com.kether.storyteller.domain.model.Character;
import com.kether.storyteller.domain.model.PhysicalTraits;
import com.kether.storyteller.domain.model.PsychologicalProfile;
import com.kether.storyteller.domain.port.out.persistence.CharacterRepositoryPort;
import com.kether.storyteller.exception.ResourceNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class UpdateCharacterUseCase {

    private final CharacterRepositoryPort characterRepo;

    public Character execute(Long id, String name, String role, String personality,
                              String physicalDescription, Integer age, String motivation,
                              String goal, String flaw, String characterArc, String skills,
                              String notes, String surname, String born, String history) {
        Character existing = characterRepo.findById(id)
                .orElseThrow(() -> ResourceNotFoundException.of("Character", id));

        String newName = name != null ? name : existing.name();
        String newSurname = surname != null ? surname : existing.surname();
        String newRole = role != null ? role : existing.role();
        Integer newAge = age != null ? age : existing.age();
        String newBirthDate = born != null ? born : existing.birthDate();

        PhysicalTraits physical = existing.physical();
        if (physicalDescription != null) {
            physical = new PhysicalTraits(
                    physical.eyes(),
                    physical.hair(),
                    physical.height(),
                    physical.distinguishingFeature(),
                    physicalDescription);
        }

        PsychologicalProfile psy = existing.psychology();
        if (personality != null) {
            psy = new PsychologicalProfile(
                    psy.consciousDesire(),
                    psy.deepNeed(),
                    psy.flaw(),
                    psy.obstacles(),
                    personality,
                    psy.history(),
                    psy.motivation(),
                    psy.goal(),
                    psy.arc(),
                    psy.skills());
        }
        if (motivation != null) {
            psy = new PsychologicalProfile(
                    psy.consciousDesire(),
                    psy.deepNeed(),
                    psy.flaw(),
                    psy.obstacles(),
                    psy.personality(),
                    psy.history(),
                    motivation,
                    psy.goal(),
                    psy.arc(),
                    psy.skills());
        }
        if (goal != null) {
            psy = new PsychologicalProfile(
                    psy.consciousDesire(),
                    psy.deepNeed(),
                    psy.flaw(),
                    psy.obstacles(),
                    psy.personality(),
                    psy.history(),
                    psy.motivation(),
                    goal,
                    psy.arc(),
                    psy.skills());
        }
        if (flaw != null) {
            psy = new PsychologicalProfile(
                    psy.consciousDesire(),
                    psy.deepNeed(),
                    psy.flaw(),
                    psy.obstacles(),
                    psy.personality(),
                    psy.history(),
                    psy.motivation(),
                    psy.goal(),
                    psy.arc(),
                    psy.skills());
            psy = new PsychologicalProfile(psy.consciousDesire(), psy.deepNeed(), flaw, psy.obstacles(),
                    psy.personality(), psy.history(), psy.motivation(), psy.goal(), psy.arc(), psy.skills());
        }
        if (characterArc != null) {
            psy = new PsychologicalProfile(
                    psy.consciousDesire(),
                    psy.deepNeed(),
                    psy.flaw(),
                    psy.obstacles(),
                    psy.personality(),
                    psy.history(),
                    psy.motivation(),
                    psy.goal(),
                    characterArc,
                    psy.skills());
        }
        if (skills != null) {
            psy = new PsychologicalProfile(
                    psy.consciousDesire(),
                    psy.deepNeed(),
                    psy.flaw(),
                    psy.obstacles(),
                    psy.personality(),
                    psy.history(),
                    psy.motivation(),
                    psy.goal(),
                    psy.arc(),
                    skills);
        }
        if (history != null) {
            psy = new PsychologicalProfile(
                    psy.consciousDesire(),
                    psy.deepNeed(),
                    psy.flaw(),
                    psy.obstacles(),
                    psy.personality(),
                    history,
                    psy.motivation(),
                    psy.goal(),
                    psy.arc(),
                    psy.skills());
        }

        String newNotes = notes != null ? notes : existing.notes();

        Character updated = new Character(
                existing.id(),
                existing.storyId(),
                newName,
                newSurname,
                existing.aliases(),
                newRole,
                newAge,
                newBirthDate,
                physical,
                psy,
                newNotes,
                existing.tags(),
                existing.relations());

        return characterRepo.save(updated);
    }
}