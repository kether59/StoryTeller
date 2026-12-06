package com.kether.storyteller;

import com.kether.storyteller.infrastructure.web.rest.dto.Requests.StoryCreate;
import com.kether.storyteller.infrastructure.web.rest.dto.Responses.StoryResponse;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.resttestclient.TestRestTemplate;
import org.springframework.boot.resttestclient.autoconfigure.AutoConfigureTestRestTemplate;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.jdbc.Sql;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@AutoConfigureTestRestTemplate
@Sql(statements = "DELETE FROM stories", executionPhase = Sql.ExecutionPhase.BEFORE_TEST_METHOD)
class StoryIntegrationTest {

    @Autowired
    private TestRestTemplate restTemplate;

    @Test
    @DisplayName("POST /api/stories should create a story and return 201")
    void createStoryShouldReturnCreated() {
        // Given
        StoryCreate request = new StoryCreate("Mon Roman Test", "Synopsis de test", "Blurb de test");

        // When
        var response = restTemplate.postForEntity("/api/stories", request, StoryResponse.class);

        // Then
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().title()).isEqualTo("Mon Roman Test");
        assertThat(response.getBody().synopsis()).isEqualTo("Synopsis de test");
        assertThat(response.getBody().blurb()).isEqualTo("Blurb de test");
        assertThat(response.getBody().id()).isNotNull();
    }

    @Test
    @DisplayName("GET /api/stories/{id} should return the created story")
    void getStoryShouldReturnCreatedStory() {
        // Given
        var createResponse = restTemplate.postForEntity("/api/stories",
                new StoryCreate("Deuxieme Roman", "Synopsis", "Blurb"),
                StoryResponse.class);
        Long storyId = createResponse.getBody().id();

        // When
        var getResponse = restTemplate.getForEntity("/api/stories/" + storyId, StoryResponse.class);

        // Then
        assertThat(getResponse.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(getResponse.getBody().id()).isEqualTo(storyId);
        assertThat(getResponse.getBody().title()).isEqualTo("Deuxieme Roman");
    }

    @Test
    @DisplayName("GET /api/stories should return empty list when no stories exist")
    void getAllStoriesShouldReturnEmptyList() {
        var response = restTemplate.exchange("/api/stories",
                HttpMethod.GET, null, new ParameterizedTypeReference<List<StoryResponse>>() {});

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody()).isEmpty();
    }

    @Test
    @DisplayName("GET /api/stories/{id} should return 404 when story not found")
    void getStoryNotFoundShouldReturn404() {
        var response = restTemplate.getForEntity("/api/stories/99999", StoryResponse.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    @DisplayName("PUT /api/stories/{id} should update an existing story")
    void updateStoryShouldSucceed() {
        // Given
        var createResponse = restTemplate.postForEntity("/api/stories",
                new StoryCreate("Roman a Modifier", "Old synopsis", "Old blurb"),
                StoryResponse.class);
        Long storyId = createResponse.getBody().id();

        // When
        org.springframework.http.HttpHeaders headers = new org.springframework.http.HttpHeaders();
        headers.setContentType(org.springframework.http.MediaType.APPLICATION_JSON);
        var updateResponse = restTemplate.exchange("/api/stories/" + storyId,
                HttpMethod.PUT,
                new org.springframework.http.HttpEntity<>("{\"title\":\"Roman Modifie\"}", headers),
                StoryResponse.class);

        // Then
        assertThat(updateResponse.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(updateResponse.getBody().title()).isEqualTo("Roman Modifie");
    }

    @Test
    @DisplayName("DELETE /api/stories/{id} should delete a story and return 200")
    void deleteStoryShouldSucceed() {
        // Given
        var createResponse = restTemplate.postForEntity("/api/stories",
                new StoryCreate("Roman a Supprimer", "Synopsis", "Blurb"),
                StoryResponse.class);
        Long storyId = createResponse.getBody().id();

        // When
        var deleteResponse = restTemplate.exchange("/api/stories/" + storyId,
                HttpMethod.DELETE,
                null,
                StoryResponse.class);

        // Then
        assertThat(deleteResponse.getStatusCode()).isEqualTo(HttpStatus.OK);
        var getResponse = restTemplate.getForEntity("/api/stories/" + storyId, StoryResponse.class);
        assertThat(getResponse.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }
}