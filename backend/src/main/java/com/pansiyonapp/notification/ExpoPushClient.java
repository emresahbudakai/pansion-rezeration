package com.pansiyonapp.notification;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import tools.jackson.databind.JsonNode;

/**
 * Expo push service client. The 10 s connect/read timeouts come from {@code spring.http.clients.*}, applied by
 * Spring Boot to the auto-configured {@link RestClient.Builder}.
 */
@Component
public class ExpoPushClient implements PushSender {

    /** Expo limits: 100 messages per send request, 1000 ids per receipts request. */
    static final int SEND_BATCH = 100;
    static final int RECEIPT_BATCH = 1000;

    private final RestClient client;

    public ExpoPushClient(RestClient.Builder builder,
            @Value("${app.expo.base-url}") String baseUrl,
            @Value("${app.expo.access-token:}") String accessToken) {
        builder.baseUrl(baseUrl).defaultHeader(HttpHeaders.ACCEPT, MediaType.APPLICATION_JSON_VALUE);
        if (accessToken != null && !accessToken.isBlank()) {
            builder.defaultHeader(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken);
        }
        this.client = builder.build();
    }

    @Override
    public List<PushResult> send(List<PushMessage> messages) {
        List<PushResult> results = new ArrayList<>(messages.size());
        for (int from = 0; from < messages.size(); from += SEND_BATCH) {
            List<PushMessage> batch = messages.subList(from, Math.min(from + SEND_BATCH, messages.size()));
            JsonNode data = post("/send", batch.stream().map(ExpoPushClient::payload).toList());
            if (data == null || !data.isArray() || data.size() != batch.size()) {
                throw new PushSendException("unexpected push response");
            }
            for (int i = 0; i < batch.size(); i++) {
                JsonNode ticket = data.get(i);
                String token = batch.get(i).to();
                if ("ok".equals(ticket.path("status").asString())) {
                    results.add(new PushResult(token, true, ticket.path("id").asString(null), null));
                } else {
                    results.add(new PushResult(token, false, null, errorOf(ticket)));
                }
            }
        }
        return results;
    }

    @Override
    public Map<String, String> receiptErrors(List<String> ticketIds) {
        Map<String, String> errors = new LinkedHashMap<>();
        for (int from = 0; from < ticketIds.size(); from += RECEIPT_BATCH) {
            List<String> batch = ticketIds.subList(from, Math.min(from + RECEIPT_BATCH, ticketIds.size()));
            JsonNode data = post("/getReceipts", Map.of("ids", batch));
            if (data == null || !data.isObject()) {
                throw new PushSendException("unexpected receipts response");
            }
            for (Map.Entry<String, JsonNode> e : data.properties()) {
                if (!"ok".equals(e.getValue().path("status").asString())) {
                    errors.put(e.getKey(), errorOf(e.getValue()));
                }
            }
        }
        return errors;
    }

    private JsonNode post(String path, Object body) {
        try {
            JsonNode response = client.post().uri(path).contentType(MediaType.APPLICATION_JSON).body(body)
                    .retrieve().body(JsonNode.class);
            return response == null ? null : response.get("data");
        } catch (RestClientException e) {
            // the exception message may echo the response body; keep only the type
            throw new PushSendException("push request failed: " + e.getClass().getSimpleName());
        }
    }

    private static String errorOf(JsonNode node) {
        String error = node.path("details").path("error").asString(null);
        return error != null ? error : "Unknown";
    }

    private static Map<String, Object> payload(PushMessage m) {
        Map<String, Object> p = new LinkedHashMap<>();
        p.put("to", m.to());
        p.put("title", m.title());
        p.put("body", m.body());
        p.put("data", m.data() == null ? Map.of() : m.data());
        p.put("sound", "default");
        p.put("channelId", "reservations");
        p.put("priority", "high");
        return p;
    }
}
