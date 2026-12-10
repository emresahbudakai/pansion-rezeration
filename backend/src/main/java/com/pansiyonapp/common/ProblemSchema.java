package com.pansiyonapp.common;

import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import com.pansiyonapp.booking.BookingDtos.FreeRoom;
import com.pansiyonapp.booking.BookingDtos.StayConflict;

import io.swagger.v3.core.converter.ModelConverters;
import io.swagger.v3.oas.models.media.JsonSchema;
import io.swagger.v3.oas.models.media.Schema;

/**
 * The {@code Problem} schema: the RFC 7807 body {@link ApiErrors} sends for every error, with the extra
 * properties of the 409 conflicts. Element types of the arrays come from the Java types the services put there
 * ({@code StayConflicts}, {@code RoomService.futureStays}).
 */
final class ProblemSchema {

    static final String NAME = "Problem";
    static final String REF = "#/components/schemas/" + NAME;

    private ProblemSchema() {
    }

    /** Component schemas the Problem schema refers to, by name. Add them to the document unless already there. */
    static Map<String, Schema> referenced() {
        Map<String, Schema> all = new LinkedHashMap<>();
        all.putAll(ModelConverters.getInstance(true).readAll(StayConflict.class));
        all.putAll(ModelConverters.getInstance(true).readAll(FreeRoom.class));
        return all;
    }

    static Schema<?> create() {
        Map<String, Schema> props = new LinkedHashMap<>();
        props.put("type", string().format("uri"));
        props.put("title", string());
        props.put("status", type("integer").format("int32"));
        props.put("detail", string());
        props.put("instance", string().format("uri"));
        props.put("code", string().description("Machine-readable error code, e.g. STAY_CONFLICT."));
        props.put("conflicts", array(ref(StayConflict.class.getSimpleName()))
                .description("STAY_CONFLICT: the stays blocking the requested range."));
        props.put("freeRooms", array(ref(FreeRoom.class.getSimpleName()))
                .description("STAY_CONFLICT: rooms free over the whole wanted span."));
        props.put("options", array(object(Map.of(
                "roomId", string().format("uuid"),
                "roomName", string(),
                "stayId", string().format("uuid"),
                "guestName", string(),
                "optionExpiresAt", string().format("date-time")),
                List.of("roomId", "roomName", "stayId", "guestName", "optionExpiresAt")))
                .description("OPTION_HELD: the option stays holding the requested range."));
        props.put("names", array(string())
                .description("ROOM_NAME_TAKEN: the names already in use. ACCOUNT_PENDING_DELETION: the pensions that go too."));
        props.put("purgeAfter", string().format("date-time")
                .description("ACCOUNT_PENDING_DELETION: when the account is destroyed."));
        props.put("stays", array(object(Map.of(
                "stayId", string().format("uuid"),
                "checkIn", string().format("date"),
                "guestCount", type("integer").format("int32")),
                List.of("stayId", "checkIn", "guestCount")))
                .description("BEDS_BELOW_GUEST_COUNT, ROOM_HAS_FUTURE_STAYS: the future stays in the way."));
        props.put("otherGuestId", string().format("uuid")
                .description("PHONE_TAKEN: the guest who already has this phone."));
        props.put("otherGuestName", string().description("PHONE_TAKEN: the guest who already has this phone."));
        Schema<?> problem = type("object");
        problem.setProperties(props);
        problem.setRequired(List.of("code"));
        return problem;
    }

    private static Schema<?> type(String type) {
        return new JsonSchema().types(new LinkedHashSet<>(Set.of(type)));
    }

    private static Schema<?> string() {
        return type("string");
    }

    private static Schema<?> ref(String name) {
        return new JsonSchema().$ref("#/components/schemas/" + name);
    }

    private static Schema<?> array(Schema<?> items) {
        Schema<?> array = type("array");
        array.setItems(items);
        return array;
    }

    /** Object with the given properties, listed in {@code order} (Map.of has none). */
    private static Schema<?> object(Map<String, Schema<?>> properties, List<String> order) {
        Schema<?> object = type("object");
        Map<String, Schema> ordered = new LinkedHashMap<>();
        order.forEach(name -> ordered.put(name, properties.get(name)));
        object.setProperties(ordered);
        object.setRequired(order);
        return object;
    }
}
