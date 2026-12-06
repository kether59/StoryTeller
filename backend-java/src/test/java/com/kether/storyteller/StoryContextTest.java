package com.kether.storyteller.domain;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class StoryContextTest {

    @Test
    void emptyContextHasNoElements() {
        var context = StoryContext.empty();
        assertAll("empty context",
            () -> assertTrue(context.characters().isEmpty()),
            () -> assertTrue(context.locations().isEmpty()),
            () -> assertTrue(context.timelineEvents().isEmpty()),
            () -> assertTrue(context.loreEntries().isEmpty())
        );
    }
}