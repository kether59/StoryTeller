package com.kether.storyteller;

import com.kether.storyteller.domain.model.ExtractedCharacter;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class ExtractedCharacterTest {

    @Test
    void shouldCreateValidCharacter() {
        var character = new ExtractedCharacter(
            "Alice", "Wonderland", "protagonist",
            25, "Small", "Curious", "Find way home", 0.95
        );
        assertAll("character",
            () -> assertEquals("Alice", character.name()),
            () -> assertEquals("Wonderland", character.surname()),
            () -> assertEquals("protagonist", character.role()),
            () -> assertEquals(Integer.valueOf(25), character.age()),
            () -> assertEquals("Small", character.physicalDescription()),
            () -> assertEquals("Curious", character.personality()),
            () -> assertEquals("Find way home", character.motivation()),
            () -> assertEquals(0.95, character.confidence(), 0.001)
        );
    }

    @Test
    void shouldThrowOnBlankName() {
        assertThrows(IllegalArgumentException.class, () ->
            new ExtractedCharacter("", "Hero", "protagonist", 25, "...", "...", "...", 0.5)
        );
    }

    @Test
    void shouldThrowOnInvalidConfidence() {
        assertThrows(IllegalArgumentException.class, () ->
            new ExtractedCharacter("Bob", "Builder", "hero", 30, "...", "...", "...", 1.5)
        );
        assertThrows(IllegalArgumentException.class, () ->
            new ExtractedCharacter("Bob", "Builder", "hero", 30, "...", "...", "...", -0.1)
        );
    }
}