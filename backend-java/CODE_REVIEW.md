# Code Review - StoryTeller Backend

Generated on: 2026-11-27

## Table of Contents
1. [Executive Summary](#executive-summary)
2. [Architecture Analysis](#architecture-analysis)
3. [Issues and Bugs](#issues-and-bugs)
4. [Improvements](#improvements)
5. [Integration Test Plan](#integration-test-plan)
6. [End-to-End Test Plan](#end-to-end-test-plan)
7. [Test Implementation](#test-implementation)

---

## Executive Summary

The StoryTeller backend is a well-structured Spring Boot application using the **Hexagonal (Ports & Adapters) architecture**. The domain layer is clean with zero Spring dependencies, making it highly testable. The application manages novel writing with AI assistance, featuring story management, character/location/lore extraction, timeline management, and LLM-powered content generation.

**Strengths:**
- Clean architecture with proper layer separation
- Domain models as immutable records with validation
- Global exception handling with RFC 9457 ProblemDetail
- REST controllers are relatively thin (< 100 lines)
- Testcontainers configured for integration testing
- H2 in-memory database for unit tests

**Area for Improvement:**
- Missing unit tests and integration tests
- Some use cases have incomplete code (truncated in search results)
- LLM-dependent features need mock/test strategies
- Frontend-backend API contract needs verification
---

## Architecture Analysis

```
Interface Layer (Controllers)       <->   Application Layer (Use Cases)
         |                                   |
         v                                   v
      Domain Layer (Pure)                Infrastructure Layer (Adapters)
         |                                   |
   ZERO Spring  <-----------------------  implements Ports
```

### Layer Details:

**1. Domain Layer** (`com.kether.storyteller.domain`)
- Pure Java classes/records with zero Spring annotations
---

## Improvements

### 1. Add Unit Tests for Domain Layer

**Priority:** High
**Impact:** Verify business logic without Spring context

```java
@Test
void extractedCharacterValidation() {
    assertThrows(IllegalArgumentException.class, () ->
        new ExtractedCharacter("", "Hero", "protagonist", 25, "...", "...", "...", 0.5)
    );
}
```
---

## Integration Test Plan

### Test Framework: JUnit 5 + Spring Boot Testcontainers

#### 1. Test Environment Setup
- H2 in-memory database for unit tests
- PostgreSQL or SQLite via Testcontainers for integration tests
- LLM provider mocking (see section below)

#### 2. Integration Test Classes Needed

**A. Story Integration Tests**
```java
@SpringBootTest
@AutoConfigureTestContainers
class StoryIntegrationTest {
---

## Test Implementation

### 1. Unit Tests (Domain Layer)

Create under `backend-java/src/test/java/com/kether/storyteller/`:

**A. ExtractedCharacter Test**
```java
package com.kether.storyteller.domain;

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
### 5. Test Execution

```bash
# Unit tests only
mvn test

# Integration tests with Testcontainers
mvn integration-test

# Full tests including E2E (requires running app)
npm run start     # Start Electron app
cypress run       # Run E2E tests
```

---

## Summary of Changes Needed

### Critical (must fix before release):
1. Add unit tests for domain layer (ExtractedCharacter, StoryContext)
2. Add integration tests with Testcontainers
3. Create LLM mock/stub for deterministic testing
4. Fix truncated ValidateAndCreateUseCase code
5. Ensure all controllers use consistent exception handling

### Important (should fix):
6. Extract prompts to configuration/resources
7. Add @Transactional where needed
8. Fix null safety in AIController
9. Add database initialization on startup
10. Improve CORS configuration

### Nice to have:
11. API documentation with examples
12. Performance optimization for large manuscripts
13. Internationalization support for prompts
14. Caching for LLM responses
15. Comprehensive E2E test suite
            new ExtractedCharacter("Bob", "Builder", "hero", 30, "...", "...", "...", -0.1)
        );
    }
}
```

**B. StoryContext Test**
```java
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
```

### 2. Unit Tests (Application Layer - Use Cases)

**C. CreateStoryUseCase Test**
```java
@SpringBootTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
class CreateStoryUseCaseTest {

    @Autowired
    CreateStoryUseCase createStoryUseCase;
    
    @MockBean
    StoryRepositoryPort storyRepo;
    
    @Test
    void shouldCreateStory() {
        when(storyRepo.save(any())).thenAnswer(invocation -> {
            Story story = invocation.getArgument(0);
            story.setId(1L);
            return story;
        });
        
        var result = createStoryUseCase.execute("Title", "Synopsis", "Blurb");
        assertNotNull(result);
        // Verify story was saved with correct values
    }
}
```

**D. ExtractCharactersUseCase Test (with mocked LLM)**
```java
@SpringBootTest
class ExtractCharactersUseCaseTest {

    @MockBean
    StoryRepositoryPort storyRepo;
    @MockBean
    LLMGenerationPort llmPort;
    @MockBean
    CharacterExtractionParserPort parser;

    @Test
    void shouldExtractCharactersWhenLLMReturnsValidJson() {
        // Given
        when(storyRepo.findById(1L)).thenReturn(Optional.of(testStory));
        when(llmPort.generate(anyString(), anyString(), anyInt())).thenReturn(
            "{\"characters\": [{\"name\": \"Test\", \"surname\": \"User\", \"role\": \"protagonist\"}]}"
        );
        when(parser.parse(anyString())).thenReturn(List.of(testCharacter));
        
        // When
        var result = extractCharactersUseCase.execute(1L, "Some text");
        
        // Then
        assertThat(result).hasSize(1);
        assertThat(result.get(0).name()).isEqualTo("Test");
    }
}
```

### 3. Integration Tests

**E. Full Integration Test Class**
```java
@SpringBootTest
@AutoConfigureTestContainers
@ActiveProfile("test")
class FullIntegrationTest {

    @Container
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:13");

    @Autowired
    TestTestClient restTemplate;

    @Autowired
    LLMProviderRegistry llmRegistry;

    @MockBean
    LLMProvider testOllamaProvider;

    @BeforeEach
    void setupMocks() {
        when(testOllamaProvider.generate(anyString(), anyString(), anyInt()))
            .returnResponse("mocked LLM response");
        llmRegistry.register(testOllamaProvider);
    }

    @Test
    void endToEndStoryWithExtraction() {
        // 1. Create story
        // 2. Add manuscript text
        // 3. Extract characters
        // 4. Analyze script consistency
        // 5. Verify all data persisted correctly
    }
}
```

### 4. E2E Tests (Frontend + Backend)

**F. Cypress Test Example**
```javascript
describe('StoryTeller E2E', () => {
    before(() => {
        // Start the application
        cy.visit('/');
    });

    it('should create a new story', () => {
        cy.get('#storyTitle').type('Test Novel');
        cy.get('#storySynopsis').type('A test story');
        cy.get('#storyBlurb').type('Test blurb');
        cy.contains('Save').click();
        cy.contains('Test Novel').should('exist');
    });

    it('should extract characters from manuscript', () => {
        // Create story first
        // Upload text
        // Click extract characters
        // Verify characters appear
    });
});
```

### 5. Test Execution

```bash
# Unit tests only
mvn test

# Integration tests with Testcontainers
mvn integration-test

# Full tests including E2E (requires running app)
npm run start     # Start Electron app
cypress run       # Run E2E tests
```
    
    @Autowired
    TestTestClient restTemplate;
    
    @Test
    void createAndRetrieveStory() {
        // Given
        var storyCreate = new StoryCreate("Test Title", "Synopsis", "Blurb");
        
        // When
        var response = restTemplate.postForEntity("/api/stories", storyCreate, StoryResponse.class);
        
        // Then
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(response.getBody().getTitle()).isEqualTo("Test Title");
    }
}
```

**B. Extraction Integration Tests**
```java
@SpringBootTest
@AutoConfigureTestContainers
class ExtractionIntegrationTest {
    
    @MockBean
    LLMProvider mockProvider;
    
    @MockBean
    CharacterExtractionParserPort mockParser;
    
    @Test
    void extractCharactersSuccess() {
        // Given - mock LLM response
        when(mockProvider.generate(any(), any(), anyInt())).thenReturn(
            "{\"characters\": [{\"name\": \"Test\", \"surname\": \"User\", \"role\": \"protagonist\"}]}"
        );
        when(mockParser.parse(anyString())).thenReturn(List.of(testCharacter));
        
        // When
        var result = extractCharactersUseCase.execute(storyId, testText);
        
        // Then
        assertThat(result).hasSize(1);
        assertThat(result.get(0).name()).isEqualTo("Test");
    }
}
```

**C. AI Analysis Integration Tests**
```java
@SpringBootTest
@AutoConfigureTestContainers
class AIAnalysisIntegrationTest {
    
    @Test
    void checkScriptConsistency() {
        // Given story and manuscript text
        // When - use case executes with mocked LLM
        // Then - verify result format
    }
}
```

#### 3. Testcontainers Configuration

```java
@SpringBootTest
@Testcontainers
class IntegrationTestBase {
    
    @Container
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:13");
    
    @Container
    static GenericContainer<?> ollama = new GenericContainer<>("ollama/ollama:latest")
        .withExposedPorts(11434);
}
```

---

## End-to-End Test Plan

### Test Framework: Cypress (Frontend) + REST Assured (Backend)

#### 1. E2E Test Scenarios

**A. Story Management Flow**
```
1. Visit /#/stories
2. Click "Create Story"
3. Fill form: Title="Test Novel", Synopsis="A test story", Blurb="Test blurb"
4. Click Save
5. Verify story appears in list
6. Click Edit, modify title
7. Verify changes saved
8. Click Delete, verify removed
```

**B. Character Management Flow**
```
1. Create a story first
2. Navigate to characters panel
3. Add character: Name="Test Character", Role="Protagonist"
4. Verify character appears in list
5. Edit character details
6. Delete character
```

**C. LLM Writing Assistant Flow**
```
1. Create story with some text
2. Navigate to writing assistant
3. Select "Generate Chapter"
4. Fill parameters: chapter number, title, summary, style, length
5. Click Generate
6. Verify chapter text appears
7. Click "Continue Writing"
8. Verify continuation works
```

**D. Extraction Flow**
```
1. Create story with rich text containing characters and locations
2. Navigate to extraction panel
3. Select extract types: characters, locations, timeline, lore
4. Click "Analyze"
5. Verify extracted items appear
6. Verify confidence scores displayed
```

**E. LLM Configuration Flow**
```
1. Navigate to LLM config panel
2. Select provider: Ollama (local)
3. Test connection
4. Save configuration
5. Verify health endpoint returns "ready"
```

#### 2. API Contract Tests (Backend)

Use REST Assured to verify each endpoint:

```java
given()
    .contentType(MediaType.APPLICATION_JSON)
    .body(storyCreate)
.when()
    .post("/api/stories")
.then()
    .statusCode(HttpStatus.CREATED.value())
    .body("title", equalTo("Test Title"))
    .body("synopsis", equalTo("Synopsis"))
    .body("blurb", equalTo("Blurb"));
```

#### 3. Error Response Validation

Verify all error responses follow RFC 9457 format:

```java
given()
    .contentType(MediaType.APPLICATION_JSON)
    .body(invalidStory)
.when()
    .post("/api/stories")
.then()
    .statusCode(422)
    .body("type", equalTo("/errors/validation"))
    .body("title", equalTo("Unprocessable Entity"));
```

#### 4. Frontend-Backend Integration

Use Cypress to:
1. Start the application (`npm start` or `electron .`)
2. Intercept API calls via `cy.intercept()`
3. Verify request/response shapes match expectations
4. Test error handling for 404, 422, 503 responses
5. Test offline/online scenarios

### 2. Add Integration Tests with Testcontainers

**Priority:** High
**Impact:** Fullstack testing with real database and LLM mocking

Key test scenarios:
- CRUD operations for stories, characters, locations, lore, timeline events
- Extraction pipeline (characters, locations, timeline, lore)
- AI analysis (script consistency, character links, behavior, lore consistency)
- Validate-and-create flow

### 3. Create LLM Mock/Stub for Testing

**Priority:** High
**Impact:** Enable tests without requiring actual LLM API keys

Strategy:
- Create `MockLLMProvider` implementing `LLMProvider`
- Mock returns predefined JSON responses matching expected formats
- Use with `LLMProviderRegistry` for deterministic tests

### 4. Extract Prompts to Configuration

**Priority:** Medium
**Impact:** Easier maintenance and internationalization

Move prompt templates to:
- Properties files
- Or separate markdown/resources
- Use Mustache/Handlebars templating

### 5. Add Database Initialization

**Priority:** Medium
**Impact:** Ensure schema exists on first startup

Create `DatabaseInitializer` that runs `schema.sql` scripts on application startup.

### 6. Improve Error Handling Consistency

**Priority:** Medium
**Impact:** All errors return consistent JSON format

- Use `ResourceNotFoundException` instead of `RuntimeException`
- Ensure all controllers validate inputs before calling use cases
- Add missing `@Valid` annotations where needed

### 7. Add Maximum Length for Manuscript Text

**Priority:** Low
**Impact:** Prevent memory issues

Add `@Column(columnDefinition = "TEXT", length = 100000000)` or use `@Lob` with size limit.

### 8. Create API Documentation Examples

**Priority:** Low
**Impact:** Better developer experience

Add curl examples, request/response schemas for each endpoint.

### 8. Add @Transactional Annotation Where Missing

**Priority:** Medium
**Impact:** Ensure database consistency

Some use cases may need `@Transactional` for atomic operations. Verify:
- `ValidateAndCreateUseCase` - should be transactional
- `ValidateAndCreateUseCase.validateStory()` - reads only, OK
- Others - check read/write patterns

### 9. Fix Potential NullPointer in AIController

**Priority:** Medium
**Impact:** Crash prevention

Ensure `resolveManuscriptText()` handles edge cases and LLM prompts handle null text gracefully.
- Value Objects: `ExtractedCharacter`, `ExtractedLocation`, `ExtractedTimelineEvent`, `ExtractedLore`, `CharacterRelationship`, `TimelineConflict`
- Port interfaces: `LLMGenerationPort`, `CharacterRepositoryPort`, etc.
- Entities are in infrastructure package (mapped with JPA)

**2. Application Layer** (`com.kether.storyteller.application`)
- Use Cases: `CreateStoryUseCase`, `FindAllStoriesUseCase`, etc.
- Each use case implements a single responsibility
- Uses port interfaces, not concrete implementations
- DTOs bridge HTTP <-> Domain

**3. Infrastructure Layer** (`com.kether.storyteller.infrastructure`)
- JPA repository adapters: `SpringDataCharacterRepository`, `JpaLocationRepositoryAdapter`, etc.
- LLM providers: `OpenAILLMProvider`, `OpenRouterLLMProvider`, `LlamaCPPProvider`
- `LLMProviderRegistry` - dynamic provider resolution (Open/Closed Principle)
- `LLMHttpClient` - shared HTTP client with local/remote distinction
- `LLMConfigService` - config management with JSON file + env fallback

---

## Issues and Bugs

### 1. Truncated/Incomplete Code

**File:** `ValidateAndCreateUseCase.java`
- Multiple sections were truncated during code review (lines 78-126)
- The `validateAndCreateCharacter`, `validateAndCreateLocation`, `validateAndCreateLore`, `validateAndCreateTimeline` methods have visible code but some logic paths may be incomplete
- **Risk:** Potential NullPointerException or missing validation branches

### 2. LLM Provider Resolution Without Default

**File:** `LLMProviderRegistry.java`
- If `resolve()` is called with null/empty name, defaults to `""` lookup
- May throw `IllegalArgumentException("Provider inconnu : ")` in production
- **Risk:** Unhandled exception when no provider configured

### 3. Missing Validation in Extraction Controllers

**File:** `ExtractionController.java`
- The `analyze` endpoint directly accesses `manuscriptRepo.findById()` without proper null handling through the use case layer
- If manuscript not found, throws `RuntimeException` instead of the consistent `ResourceNotFoundException`
- **Risk:** Inconsistent error response format

### 4. AIController `resolveManuscriptText` Null Safety

**File:** `AIController.java`
- `resolveManuscriptText()` returns `null` if `manuscriptId` is null
- Passed to LLM prompts which may not handle null text gracefully
- **Risk:** Potential LLM API errors or unexpected behavior

### 5. Hardcoded Prompt Templates

Multiple use cases have hardcoded prompt strings that:
- Are difficult to internationalize
- Hard to test without actual LLM calls
- Version drift risk if API formats change

**Examples:**
- `ExtractCharactersUseCase.buildExtractionPrompt()`
- `CheckScriptConsistencyUseCase` prompt
- All extraction/use case prompts

### 6. Database Initialization Race Condition

**File:** `application.yml`
- `ddl-auto: update` - may not create schema correctly on first run
- No `DatabaseInitializer` observed running on startup (mentioned in README but not verified in code)
- **Risk:** Missing tables on fresh deployment

### 7. CORS Configuration May Be Too permissive

**File:** `application.yml`
- `allowed-origins: ${CORS_ORIGINS:http://localhost:5173,http://localhost:8080,http://localhost:3000,http://localhost:1234}`
- Allows multiple frontend ports simultaneously
- **Risk:** Potential security issue if origins should be more restricted

### 8. Test Configuration References Non-Existent Files

**File:** `application-test.yml`
- References `llm_config_test.json` - file exists but may have test-specific config
- Uses H2 in-memory database - good
- But no actual test classes exist yet
- **Risk:** Test configuration ready but no tests to run it

### 9. LLM Generation Without Fallback

**Files:** Multiple use cases (`ExtractCharactersUseCase`, etc.)
- All LLM calls go through `LLMPort.generate()`
- No fallback or cached response if LLM is unavailable
- **Risk:** Extraction/analysis fails completely when LLM unavailable

### 10. Manuscript Text Storage Without Size Limits

**Entity:** `Manuscript.text` column
- `columnDefinition = "TEXT"` - no length limit in SQLite
- Very large manuscripts could cause memory issues
- **Risk:** Memory/OOM issues with large novels