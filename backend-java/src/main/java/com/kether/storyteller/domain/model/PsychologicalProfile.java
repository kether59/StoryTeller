package com.kether.storyteller.domain.model;

public record PsychologicalProfile(
        String consciousDesire,
        String deepNeed,
        String flaw,
        String obstacles,
        String personality,
        String history,
        String motivation,
        String goal,
        String arc,
        String skills
) {
    public static PsychologicalProfile empty() {
        return new PsychologicalProfile(null, null, null, null, null, null, null, null, null, null);
    }
}