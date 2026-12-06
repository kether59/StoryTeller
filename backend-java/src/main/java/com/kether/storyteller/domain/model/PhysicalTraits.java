package com.kether.storyteller.domain.model;

public record PhysicalTraits(
        String eyes,
        String hair,
        String height,
        String distinguishingFeature,
        String freeDescription
) {
    public static PhysicalTraits empty() {
        return new PhysicalTraits(null, null, null, null, null);
    }

    public PhysicalTraits withFreeDescription(String description) {
        return new PhysicalTraits(eyes, hair, height, distinguishingFeature, description);
    }
}