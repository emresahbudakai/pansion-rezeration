package com.pansiyonapp;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.SerializationFeature;
import tools.jackson.databind.json.JsonMapper;

class OpenApiContractTest extends ApiTestBase {

    private static final JsonMapper JSON = JsonMapper.builder().build();

    @Test
    void openApiContainsCoreOperations() throws Exception {
        String body = mvc.perform(get("/v3/api-docs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.openapi").value(org.hamcrest.Matchers.startsWith("3.")))
                .andExpect(jsonPath("$.paths['/api/auth/google']").exists())
                .andExpect(jsonPath("$.paths['/api/pensions']").exists())
                .andExpect(jsonPath("$.paths['/api/pensions/{pid}/groups']").exists())
                .andExpect(jsonPath("$.paths['/api/invites/accept']").exists())
                .andExpect(jsonPath("$.paths['/api/pensions/{pid}/bookings']").exists())
                .andExpect(jsonPath("$.paths['/api/pensions/{pid}/stays/{sid}']").exists())
                .andExpect(jsonPath("$.paths['/api/pensions/{pid}/stays/restore']").exists())
                .andExpect(jsonPath("$.paths['/api/pensions/{pid}/occupancy']").exists())
                .andExpect(jsonPath("$.paths['/api/pensions/{pid}/availability']").exists())
                .andExpect(jsonPath("$.paths['/api/pensions/{pid}/today']").exists())
                .andExpect(jsonPath("$.paths['/api/me/devices']").exists())
                .andExpect(jsonPath("$.paths['/api/me/devices/unregister']").exists())
                .andExpect(jsonPath("$.paths['/api/pensions/{pid}/guests/search']").exists())
                .andExpect(jsonPath("$.paths['/api/pensions/{pid}/rooms/{rid}/unarchive']").exists())
                .andExpect(jsonPath("$.components.securitySchemes.bearerAuth.scheme").value("bearer"))
                .andExpect(jsonPath("$.security[0].bearerAuth").exists())
                .andExpect(jsonPath("$.paths['/api/auth/google'].post.security").isEmpty())
                .andExpect(jsonPath("$.paths['/api/auth/apple'].post.security").isEmpty())
                .andExpect(jsonPath("$.paths['/api/config'].get.security").isEmpty())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);

        org.junit.jupiter.api.Assertions.assertFalse(body.contains("/api/test"), "test-only endpoints must not leak into the contract");

        // Written for the mobile client generator (Plan 4); committed so contract changes show up in diffs.
        JsonMapper pretty = JsonMapper.builder().enable(SerializationFeature.INDENT_OUTPUT).build();
        // Always LF, regardless of OS (Jackson's pretty printer uses the system line separator).
        String json = pretty.writeValueAsString(pretty.readTree(body)).replace("\r\n", "\n") + "\n";
        Files.writeString(Path.of("openapi.json"), json, StandardCharsets.UTF_8);
    }

    @Test
    void everyOperationHasStableUniqueOperationId() throws Exception {
        String body = mvc.perform(get("/v3/api-docs")).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        java.util.List<String> ids = new java.util.ArrayList<>();
        JsonMapper mapper = JsonMapper.builder().build();
        mapper.readTree(body).get("paths").forEach(path -> path.forEach(op -> {
            org.junit.jupiter.api.Assertions.assertTrue(op.hasNonNull("operationId"), "operation without operationId: " + op);
            ids.add(op.get("operationId").asString());
        }));
        org.junit.jupiter.api.Assertions.assertFalse(ids.isEmpty());
        org.junit.jupiter.api.Assertions.assertEquals(ids.size(), ids.stream().distinct().count(), "duplicate ids: " + ids);
        ids.forEach(id -> org.junit.jupiter.api.Assertions.assertFalse(id.matches(".*_[0-9]+$"),
                "springdoc-numbered operationId (scan-order dependent): " + id));
    }

    @Test
    void responseFieldsAreRequiredUnlessNullable() throws Exception {
        JsonNode schemas = apiDocs().get("components").get("schemas");

        JsonNode pension = schemas.get("PensionDto");
        Assertions.assertTrue(texts(pension.get("required")).containsAll(List.of("id", "name", "countryCode",
                "timezone", "morningTime", "eveningTime", "depositTracking", "myRole")));
        Assertions.assertFalse(texts(pension.get("required")).contains("locationUrl"));
        Assertions.assertEquals(List.of("string", "null"),
                texts(pension.get("properties").get("locationUrl").get("type")));

        Assertions.assertTrue(texts(schemas.get("MeDto").get("required"))
                .containsAll(List.of("id", "name", "memberships")));
        Assertions.assertFalse(texts(schemas.get("MeDto").get("required")).contains("email"));
        Assertions.assertEquals(List.of("string", "null"),
                texts(schemas.get("MeDto").get("properties").get("email").get("type")));

        // Request schemas keep the required lists that bean validation produces.
        Assertions.assertEquals(List.of("defaultBeds", "rangeEnd", "rangeStart"),
                texts(schemas.get("CreateGroupRequest").get("required")));
    }

    @Test
    void everyOperationHasProblemDefault() throws Exception {
        int[] count = {0};
        apiDocs().get("paths").forEach(path -> path.forEach(op -> {
            count[0]++;
            Assertions.assertEquals("#/components/schemas/Problem", op.get("responses").get("default").get("content")
                    .get("application/problem+json").get("schema").get("$ref").asString(), op.toString());
        }));
        Assertions.assertTrue(count[0] > 30);
    }

    @Test
    void problemSchemaDescribesConflicts() throws Exception {
        JsonNode problem = apiDocs().get("components").get("schemas").get("Problem");
        Assertions.assertEquals(List.of("code"), texts(problem.get("required")));
        List<String> props = new ArrayList<>(problem.get("properties").propertyNames());
        Assertions.assertTrue(props.containsAll(List.of("type", "title", "status", "detail", "instance", "code",
                "conflicts", "freeRooms", "options", "names", "stays")), props.toString());
    }

    @Test
    void problemSchemaDocumentsPhoneTaken() throws Exception {
        JsonNode problem = apiDocs().get("components").get("schemas").get("Problem");
        JsonNode props = problem.get("properties");
        Assertions.assertEquals("uuid", props.get("otherGuestId").get("format").asString());
        Assertions.assertEquals("string", props.get("otherGuestName").get("type").asString());
        Assertions.assertEquals(List.of("code"), texts(problem.get("required")));
    }

    @Test
    void nullsAppearOnlyInNullableFields() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2", "102:2", "103:2");
        LocalDate d = today();
        UUID guest = insertGuest(s, "Fatma Yilmaz", "+905321234567");
        UUID booking = testDb().insertBooking(s.pensionId(), guest, s.ownerId());
        UUID confirmed = testDb().insertStay(s.pensionId(), booking, r.get("101"), d, d.plusDays(2), "CONFIRMED", null);
        testDb().insertStay(s.pensionId(), booking, r.get("102"), d.plusDays(5), d.plusDays(7), "OPTION",
                clock.instant().plusSeconds(86400));
        UUID cancelled = testDb().insertCancelledStay(s.pensionId(), booking, r.get("103"), d, d.plusDays(1),
                "CANCELLED", "CONFIRMED");
        UUID noPhoneGuest = insertGuest(s, "Ali Veli", null);
        UUID noPhoneBooking = testDb().insertBooking(s.pensionId(), noPhoneGuest, s.ownerId());
        UUID noPhoneStay = testDb().insertStay(s.pensionId(), noPhoneBooking, r.get("102"), d, d.plusDays(1),
                "CONFIRMED", null);

        String p = "/api/pensions/" + s.pensionId();
        record Call(String operationId, String url, String body, String token) {
        }
        List<Call> calls = List.of(
                new Call("getMe", "/api/me", null, s.token()),
                new Call("getPension", p, null, s.token()),
                new Call("getStructure", p + "/structure", null, s.token()),
                new Call("listMembers", p + "/members", null, s.token()),
                new Call("getToday", p + "/today", null, s.token()),
                new Call("getOccupancy", p + "/occupancy?from=" + d + "&days=7", null, s.token()),
                new Call("getStay", p + "/stays/" + confirmed, null, s.token()),
                new Call("getStay", p + "/stays/" + cancelled, null, s.token()),
                new Call("getStay", p + "/stays/" + noPhoneStay, null, s.token()),
                new Call("getGuest", p + "/guests/" + guest, null, s.token()),
                new Call("getGuest", p + "/guests/" + noPhoneGuest, null, s.token()),
                new Call("lookupGuest", p + "/guests/lookup", "{\"phone\":\"+905550000000\"}", s.token()),
                new Call("getMe", "/api/me", null, tokenFor(testDb().insertUserWithoutEmail())));

        JsonNode doc = apiDocs();
        Set<String> nullsSeen = new HashSet<>();
        for (Call c : calls) {
            var req = c.body() == null ? MockMvcRequestBuilders.get(c.url())
                    : MockMvcRequestBuilders.post(c.url()).contentType(MediaType.APPLICATION_JSON).content(c.body());
            String json = mvc.perform(req.header("Authorization", "Bearer " + c.token())).andExpect(status().isOk())
                    .andReturn().getResponse()
                    .getContentAsString(StandardCharsets.UTF_8);
            Assertions.assertFalse(json.isEmpty(), "empty response: " + c);
            checkAgainstSchema(doc, JSON.readTree(json), responseSchema(doc, c.operationId()), c.operationId(),
                    nullsSeen);
        }
        // The scenario really produced nulls (guards against a test that passes vacuously).
        Assertions.assertTrue(nullsSeen.containsAll(Set.of("PensionDto.locationUrl", "StayDetail.cancelReason",
                "StayDetail.optionExpiresAt", "StayDetail.depositAmountMinor", "StayDetail.currency",
                "StayDetail.lastChange", "StayGuest.phone", "StayGuest.note", "GuestSummary.note",
                "GuestSummary.phone", "TodayItem.optionExpiresAt", "TodayItem.guestPhone",
                "OccupancyStay.optionExpiresAt", "LookupResponse.guest", "MeDto.email")), nullsSeen.toString());
    }

    private JsonNode apiDocs() throws Exception {
        return JSON.readTree(mvc.perform(get("/v3/api-docs")).andReturn().getResponse()
                .getContentAsString(StandardCharsets.UTF_8));
    }

    private static List<String> texts(JsonNode array) {
        List<String> out = new ArrayList<>();
        array.forEach(n -> out.add(n.asString()));
        return out;
    }

    private static JsonNode responseSchema(JsonNode doc, String operationId) {
        for (JsonNode path : doc.get("paths")) {
            for (JsonNode op : path) {
                if (op.has("operationId") && op.get("operationId").asString().equals(operationId)) {
                    // springdoc names the media type "*/*" for annotation-less controllers
                    return op.get("responses").get("200").get("content").values().iterator().next().get("schema");
                }
            }
        }
        throw new AssertionError("no operation " + operationId);
    }

    private static boolean isNullType(JsonNode schema) {
        return schema.has("type") && schema.get("type").isString() && schema.get("type").asString().equals("null");
    }

    private static boolean allowsNull(JsonNode schema) {
        JsonNode type = schema.get("type");
        if (type != null && type.isArray() && texts(type).contains("null")) {
            return true;
        }
        if (isNullType(schema)) {
            return true;
        }
        for (String key : List.of("oneOf", "anyOf")) {
            if (schema.has(key)) {
                for (JsonNode branch : schema.get(key)) {
                    if (allowsNull(branch)) {
                        return true;
                    }
                }
            }
        }
        return false;
    }

    /** Follows $ref and picks the non-null branch of a nullable oneOf/anyOf. */
    private static JsonNode concrete(JsonNode doc, JsonNode schema) {
        if (schema.has("$ref")) {
            return concrete(doc, doc.get("components").get("schemas").get(refName(schema)));
        }
        for (String key : List.of("oneOf", "anyOf")) {
            if (schema.has(key)) {
                for (JsonNode branch : schema.get(key)) {
                    if (!isNullType(branch)) {
                        return concrete(doc, branch);
                    }
                }
            }
        }
        return schema;
    }

    private static String refName(JsonNode schema) {
        String ref = schema.get("$ref").asString();
        return ref.substring(ref.lastIndexOf('/') + 1);
    }

    private static String schemaName(JsonNode schema) {
        if (schema.has("$ref")) {
            return refName(schema);
        }
        for (String key : List.of("oneOf", "anyOf")) {
            if (schema.has(key)) {
                for (JsonNode branch : schema.get(key)) {
                    if (branch.has("$ref")) {
                        return refName(branch);
                    }
                }
            }
        }
        return "?";
    }

    private static void checkAgainstSchema(JsonNode doc, JsonNode value, JsonNode schema, String where,
            Set<String> nullsSeen) {
        if (value.isNull()) {
            Assertions.assertTrue(allowsNull(schema), "null where schema is not nullable: " + where);
            return;
        }
        JsonNode actual = concrete(doc, schema);
        if (value.isArray()) {
            for (JsonNode item : value) {
                checkAgainstSchema(doc, item, actual.get("items"), where + "[]", nullsSeen);
            }
            return;
        }
        if (!value.isObject() || !actual.has("properties")) {
            return;
        }
        String owner = schemaName(schema);
        if (actual.has("required")) {
            for (String req : texts(actual.get("required"))) {
                Assertions.assertTrue(value.has(req), "required field missing: " + where + "." + req);
            }
        }
        for (var entry : value.properties()) {
            JsonNode propSchema = actual.get("properties").get(entry.getKey());
            Assertions.assertNotNull(propSchema, "field not in schema: " + where + "." + entry.getKey());
            if (entry.getValue().isNull()) {
                nullsSeen.add(owner + "." + entry.getKey());
            }
            checkAgainstSchema(doc, entry.getValue(), propSchema, where + "." + entry.getKey(), nullsSeen);
        }
    }
}
