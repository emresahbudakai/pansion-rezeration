/** Field lengths the backend accepts (GuestService, SearchRequest). */
export const GUEST_NAME_MAX = 80;
export const GUEST_NOTE_MAX = 200;
export const GUEST_SEARCH_MAX = 50;
/** A search answers with at most this many guests. */
export const GUEST_SEARCH_LIMIT = 20;
/** Longest stay the backend accepts (BookingService.MAX_NIGHTS). */
export const STAY_NIGHTS_MAX = 365;
/** A room takes at most this many guests over its beds (extra beds, a baby cot). */
export const maxGuests = (beds: number): number => beds + 2;
/** Most beds one room can have (RoomDtos @Max). */
export const BEDS_MAX = 20;
