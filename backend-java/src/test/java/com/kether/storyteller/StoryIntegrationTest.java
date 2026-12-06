package com.kether.storyteller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.kether.storyteller.infrastructure.web.rest.dto.Requests.StoryCreate;
import com.kether.storyteller.infrastructure.web.rest.dto.Responses.StoryResponse;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Sql(statements = "DELETE FROM stories", executionPhase = Sql.ExecutionPhase.BEFORE_TEST_METHOD)
class StoryIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    @DisplayName("POST /api/stories should create a story and return 201")
    void createStoryShouldReturnCreated() throws Exception {
        StoryCreate request = new StoryCreate("Mon Roman Test", "Synopsis de test", "Blurb de test");

        MvcResult result = mockMvc.perform(post("/api/stories")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andReturn();

        StoryResponse body = objectMapper.readValue(result.getResponse().getContentAsString(), StoryResponse.class);
        assertThat(body.title()).isEqualTo("Mon Roman Test");
        assertThat(body.synopsis()).isEqualTo("Synopsis de test");
        assertThat(body.blurb()).isEqualTo("Blurb de test");
        assertThat(body.id()).isNotNull();
    }

    @Test
    @DisplayName("GET /api/stories/{id} should return the created story")
    void getStoryShouldReturnCreatedStory() throws Exception {
        StoryResponse created = createStory("Deuxieme Roman", "Synopsis", "Blurb");

        mockMvc.perform(get("/api/stories/{id}", created.id()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(created.id()))
                .andExpect(jsonPath("$.title").value("Deuxieme Roman"));
    }

    @Test
    @DisplayName("GET /api/stories should return empty list when no stories exist")
    void getAllStoriesShouldReturnEmptyList() throws Exception {
        mockMvc.perform(get("/api/stories"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").isArray())
                .andExpect(jsonPath("$").isEmpty());
    }

    @Test
    @DisplayName("GET /api/stories/{id} should return 404 when story not found")
    void getStoryNotFoundShouldReturn404() throws Exception {
        mockMvc.perform(get("/api/stories/{id}", 99999))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("PUT /api/stories/{id} should update an existing story")
    void updateStoryShouldSucceed() throws Exception {
        StoryResponse created = createStory("Roman a Modifier", "Old synopsis", "Old blurb");

        mockMvc.perform(put("/api/stories/{id}", created.id())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Roman Modifie\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Roman Modifie"));
    }

    @Test
    @DisplayName("DELETE /api/stories/{id} should delete a story and return 200")
    void deleteStoryShouldSucceed() throws Exception {
        StoryResponse created = createStory("Roman a Supprimer", "Synopsis", "Blurb");

        mockMvc.perform(delete("/api/stories/{id}", created.id()))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/stories/{id}", created.id()))
                .andExpect(status().isNotFound());
    }

    private StoryResponse createStory(String title, String synopsis, String blurb) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/stories")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new StoryCreate(title, synopsis, blurb))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readValue(result.getResponse().getContentAsString(), StoryResponse.class);
    }
}