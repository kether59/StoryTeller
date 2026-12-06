package com.kether.storyteller.infrastructure.persistence.jpa.entity;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.HashSet;
import java.util.Set;

/**
 * Entity JPA des personnages.
 * Renommé StoryCharacter pour éviter la collision avec java.lang.Character.
 * Exposition REST conservée sous /api/characters.
 *
 * Mapping domain : voir CharacterMapper → domain.model.Character
 */
@Entity
@Table(name = "characters")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class StoryCharacter {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "story_id", nullable = false)
    private Story story;

    // ── Identité ──────────────────────────────────────────
    @Column(length = 255)
    private String name;

    @Column(length = 255)
    private String surname;

    /** Alias séparés par | (ex: "Alice|A.D.|La Rousse") */
    @Column(columnDefinition = "TEXT")
    private String aliases;

    @Column(length = 255)
    private String role;

    private Integer age;

    /** Date de naissance ou indication libre (ex: "Printemps 1247") */
    @Column(length = 100)
    private String born;

    // ── Physique structuré ────────────────────────────────
    @Column(length = 100)
    private String eyes;

    @Column(length = 100)
    private String hair;

    @Column(length = 50)
    private String height;

    @Column(name = "distinguishing_feature", length = 255)
    private String distinguishingFeature;

    /** Description physique libre (complément) */
    @Column(name = "physical_description", columnDefinition = "TEXT")
    private String physicalDescription;

    // ── Psychologie ───────────────────────────────────────
    @Column(name = "conscious_desire", columnDefinition = "TEXT")
    private String consciousDesire;

    @Column(name = "deep_need", columnDefinition = "TEXT")
    private String deepNeed;

    @Column(columnDefinition = "TEXT")
    private String flaw;

    @Column(columnDefinition = "TEXT")
    private String obstacles;

    @Column(columnDefinition = "TEXT")
    private String personality;

    @Column(columnDefinition = "TEXT")
    private String history;

    @Column(columnDefinition = "TEXT")
    private String motivation;

    @Column(columnDefinition = "TEXT")
    private String goal;

    @Column(name = "character_arc", columnDefinition = "TEXT")
    private String characterArc;

    @Column(columnDefinition = "TEXT")
    private String skills;

    // ── Métadonnées ───────────────────────────────────────
    @Column(columnDefinition = "TEXT")
    private String notes;

    /** Tags séparés par | */
    @Column(columnDefinition = "TEXT")
    private String tags;

    // ── Relations timeline (existant) ─────────────────────
    @ManyToMany(mappedBy = "characters", fetch = FetchType.LAZY)
    @Builder.Default
    private Set<TimelineEvent> timelineEvents = new HashSet<>();
}