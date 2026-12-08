package com.pansiyonapp.notification;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

class ExpoPushClientTest {

    private static final String BASE = "https://expo.test/push";

    private RestClient.Builder builder;
    private MockRestServiceServer server;

    @BeforeEach
    void setUp() {
        builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
    }

    private ExpoPushClient client(String accessToken) {
        return new ExpoPushClient(builder, BASE, accessToken);
    }

    private static PushMessage msg(String to) {
        return new PushMessage(to, "T", "B", Map.of("k", "v"));
    }

    @Test
    void sendsJsonBodyAndParsesTickets() {
        server.expect(requestTo(BASE + "/send"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(jsonPath("$[0].to").value("tok-a"))
                .andExpect(jsonPath("$[0].title").value("T"))
                .andExpect(jsonPath("$[0].body").value("B"))
                .andExpect(jsonPath("$[0].data.k").value("v"))
                .andExpect(jsonPath("$[0].sound").value("default"))
                .andExpect(jsonPath("$[0].channelId").value("reservations"))
                .andExpect(jsonPath("$[0].priority").value("high"))
                .andRespond(withSuccess("""
                        {"data":[{"status":"ok","id":"t-1"},
                                 {"status":"error","message":"x","details":{"error":"DeviceNotRegistered"}}]}
                        """, MediaType.APPLICATION_JSON));

        List<PushResult> results = client("").send(List.of(msg("tok-a"), msg("tok-b")));

        assertEquals(List.of(new PushResult("tok-a", true, "t-1", null),
                new PushResult("tok-b", false, null, "DeviceNotRegistered")), results);
        server.verify();
    }

    @Test
    void splitsIntoBatchesOf100() {
        List<PushMessage> messages = new ArrayList<>();
        for (int i = 0; i < 205; i++) {
            messages.add(msg("tok-" + i));
        }
        int[] sizes = { 100, 100, 5 };
        int offset = 0;
        for (int size : sizes) {
            StringBuilder data = new StringBuilder();
            for (int i = 0; i < size; i++) {
                data.append(i > 0 ? "," : "").append("{\"status\":\"ok\",\"id\":\"t-").append(offset + i).append("\"}");
            }
            offset += size;
            server.expect(jsonPath("$.length()").value(size))
                    .andRespond(withSuccess("{\"data\":[" + data + "]}", MediaType.APPLICATION_JSON));
        }

        List<PushResult> results = client("").send(messages);

        assertEquals(205, results.size());
        for (int i = 0; i < 205; i++) {
            assertEquals("tok-" + i, results.get(i).token());
            assertEquals("t-" + i, results.get(i).ticketId());
        }
        server.verify();
    }

    @Test
    void sendsAccessTokenWhenConfigured() {
        server.expect(requestTo(BASE + "/send"))
                .andExpect(header(HttpHeaders.AUTHORIZATION, "Bearer secret-token"))
                .andRespond(withSuccess("{\"data\":[{\"status\":\"ok\",\"id\":\"t\"}]}", MediaType.APPLICATION_JSON));
        client("secret-token").send(List.of(msg("a")));
        server.verify();
    }

    @Test
    void noAuthorizationHeaderWhenTokenBlank() {
        server.expect(requestTo(BASE + "/send"))
                .andExpect(request -> assertEquals(null, request.getHeaders().getFirst(HttpHeaders.AUTHORIZATION)))
                .andRespond(withSuccess("{\"data\":[{\"status\":\"ok\",\"id\":\"t\"}]}", MediaType.APPLICATION_JSON));
        client("").send(List.of(msg("a")));
        server.verify();
    }

    @Test
    void serverErrorThrows() {
        server.expect(requestTo(BASE + "/send")).andRespond(withServerError());
        assertThrows(PushSendException.class, () -> client("").send(List.of(msg("a"))));
    }

    @Test
    void receiptsAreRequestedInBatchesOf1000() {
        List<String> ids = new ArrayList<>();
        for (int i = 0; i < 1500; i++) {
            ids.add("t-" + i);
        }
        server.expect(requestTo(BASE + "/getReceipts"))
                .andExpect(jsonPath("$.ids.length()").value(1000))
                .andExpect(jsonPath("$.ids[0]").value("t-0"))
                .andRespond(withSuccess("{\"data\":{}}", MediaType.APPLICATION_JSON));
        server.expect(requestTo(BASE + "/getReceipts"))
                .andExpect(jsonPath("$.ids.length()").value(500))
                .andExpect(jsonPath("$.ids[0]").value("t-1000"))
                .andRespond(withSuccess("{\"data\":{}}", MediaType.APPLICATION_JSON));

        assertEquals(Map.of(), client("").receiptErrors(ids));
        server.verify();
    }

    @Test
    void receiptErrorsReturnsOnlyErrors() {
        server.expect(requestTo(BASE + "/getReceipts"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(jsonPath("$.ids[0]").value("a"))
                .andExpect(jsonPath("$.ids[1]").value("b"))
                .andRespond(withSuccess("""
                        {"data":{"a":{"status":"ok"},
                                 "b":{"status":"error","message":"x","details":{"error":"DeviceNotRegistered"}}}}
                        """, MediaType.APPLICATION_JSON));

        assertEquals(Map.of("b", "DeviceNotRegistered"), client("").receiptErrors(List.of("a", "b")));
        server.verify();
    }
}
