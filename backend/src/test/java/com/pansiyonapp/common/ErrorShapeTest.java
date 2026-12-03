package com.pansiyonapp.common;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;

import com.pansiyonapp.IntegrationTest;
import com.pansiyonapp.testsupport.TestDb;

/** Every error, including framework-level ones, is a ProblemDetail with a machine-readable code. */
@ExtendWith(OutputCaptureExtension.class)
class ErrorShapeTest extends IntegrationTest {

    @Autowired JdbcTemplate jdbc;

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.CsvSource({ "jdbc,40P01", "jdbc,40001", "jpa,40P01", "jpa,40001" })
    void deadlockAndSerializationFailureAre409ConcurrentUpdate(String via, String code) throws Exception {
        mvc.perform(post("/api/test/sqlstate/" + via + "/" + code).header("Authorization", "Bearer " + token()))
                .andExpect(status().isConflict())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.code").value("CONCURRENT_UPDATE"))
                .andExpect(jsonPath("$.detail").doesNotExist());
    }

    private String token() {
        return tokenFor(new TestDb(jdbc).insertUser());
    }

    @Test
    void nonUuidPathVariableIs400ValidationFailed() throws Exception {
        mvc.perform(get("/api/pensions/not-a-uuid").header("Authorization", "Bearer " + token()))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    void nonBooleanQueryParamIs400ValidationFailed() throws Exception {
        UUID p = UUID.randomUUID();
        mvc.perform(patch("/api/pensions/" + p + "/rooms/" + UUID.randomUUID() + "?confirm=abc")
                .header("Authorization", "Bearer " + token()).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    void wrongMethodIs405() throws Exception {
        mvc.perform(delete("/api/config"))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(jsonPath("$.code").value("METHOD_NOT_ALLOWED"));
    }

    @Test
    void unsupportedMediaTypeIs415() throws Exception {
        mvc.perform(post("/api/pensions").header("Authorization", "Bearer " + token())
                .contentType(MediaType.TEXT_PLAIN).content("x"))
                .andExpect(status().isUnsupportedMediaType())
                .andExpect(jsonPath("$.code").value("UNSUPPORTED_MEDIA_TYPE"));
    }

    @Test
    void unknownRouteIs404NotFound() throws Exception {
        mvc.perform(get("/api/no-such-thing").header("Authorization", "Bearer " + token()))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    @Test
    void missingTokenIs401WithCodeAndChallengeHeader() throws Exception {
        mvc.perform(get("/api/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().exists("WWW-Authenticate"))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
    }

    @Test
    void invalidTokenIs401WithCode() throws Exception {
        mvc.perform(get("/api/me").header("Authorization", "Bearer abc.def.ghi"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
    }

    @Test
    void dataIntegrityViolationIs409ConflictWithoutDetail() {
        var pd = new ApiErrors().handleDataIntegrity(
                new org.springframework.dao.DataIntegrityViolationException("duplicate key (phone)=(+90555)"));
        org.junit.jupiter.api.Assertions.assertEquals(409, pd.getStatus());
        org.junit.jupiter.api.Assertions.assertEquals("CONFLICT", pd.getProperties().get("code"));
        org.junit.jupiter.api.Assertions.assertNull(pd.getDetail());
    }

    @Test
    void unexpectedErrorIs500WithCodeAndNoLeak(CapturedOutput out) throws Exception {
        mvc.perform(get("/api/test/boom").header("Authorization", "Bearer " + token()))
                .andExpect(status().isInternalServerError())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.code").value("INTERNAL_ERROR"))
                .andExpect(jsonPath("$.detail").doesNotExist())
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("+905321234567"))));
        org.assertj.core.api.Assertions.assertThat(out.getAll()).doesNotContain("+905321234567");
    }

    @Test
    void accessDeniedHandlerWritesProblem() throws Exception {
        var response = new MockHttpServletResponse();
        new ProblemAccessDeniedHandler().handle(new MockHttpServletRequest(), response, new AccessDeniedException("x"));
        org.junit.jupiter.api.Assertions.assertEquals(403, response.getStatus());
        org.junit.jupiter.api.Assertions.assertTrue(response.getContentType().startsWith("application/problem+json"));
        org.junit.jupiter.api.Assertions.assertEquals(
                "{\"type\":\"about:blank\",\"title\":\"Forbidden\",\"status\":403,\"code\":\"FORBIDDEN\"}",
                response.getContentAsString());
    }

    @Test
    void securityExceptionInsideMvcIs403Problem() throws Exception {
        mvc.perform(get("/api/test/denied").header("Authorization", "Bearer " + token()))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
    }
}
