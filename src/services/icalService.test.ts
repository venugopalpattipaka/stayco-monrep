import { describe, expect, it } from "vitest";
import {
  generateIcalString,
  parseIcalString,
  getDateRangeArray,
} from "./icalService";

describe("icalService", () => {
  it("generates valid RFC 5545 iCalendar format with reservations", () => {
    const propertyName = "StayCo Seaside Villa";
    const bookings = [
      {
        id: "res_abc123",
        bookingReference: "STAY-9988",
        checkIn: "2026-12-01",
        checkOut: "2026-12-05",
        guestName: "Rajesh Kumar",
      },
      {
        id: "res_def456",
        checkIn: "2026-12-10",
        checkOut: "2026-12-12",
      },
    ];

    const icsContent = generateIcalString(propertyName, bookings);

    expect(icsContent).toContain("BEGIN:VCALENDAR");
    expect(icsContent).toContain("VERSION:2.0");
    expect(icsContent).toContain(`X-WR-CALNAME:${propertyName} - StayCo Calendar`);
    expect(icsContent).toContain("UID:res_abc123@stayco.in");
    expect(icsContent).toContain("DTSTART;VALUE=DATE:20261201");
    expect(icsContent).toContain("DTEND;VALUE=DATE:20261205");
    expect(icsContent).toContain("SUMMARY:Reserved (StayCo - STAY-9988)");
    expect(icsContent).toContain("UID:res_def456@stayco.in");
    expect(icsContent).toContain("DTSTART;VALUE=DATE:20261210");
    expect(icsContent).toContain("DTEND;VALUE=DATE:20261212");
    expect(icsContent).toContain("END:VCALENDAR");
  });

  it("correctly parses external iCalendar feeds from Airbnb/Booking.com", () => {
    const rawIcs = [
      "BEGIN:VCALENDAR",
      "PRODID:-//Airbnb Inc//Hosting Calendar 0.8//EN",
      "VERSION:2.0",
      "BEGIN:VEVENT",
      "DTSTAMP:20261115T093000Z",
      "UID:airbnb-res-12345@airbnb.com",
      "DTSTART;VALUE=DATE:20261215",
      "DTEND;VALUE=DATE:20261218",
      "SUMMARY:Airbnb (Not available)",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "DTSTAMP:20261115T093000Z",
      "UID:booking-com-98765@booking.com",
      "DTSTART:20261220",
      "DTEND:20261225",
      "SUMMARY:Booking.com CLOSED",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    const events = parseIcalString(rawIcs);

    expect(events).toHaveLength(2);
    expect(events[0].startDate).toBe("2026-12-15");
    expect(events[0].endDate).toBe("2026-12-18");
    expect(events[0].summary).toBe("Airbnb (Not available)");
    expect(events[0].uid).toBe("airbnb-res-12345@airbnb.com");

    expect(events[1].startDate).toBe("2026-12-20");
    expect(events[1].endDate).toBe("2026-12-25");
    expect(events[1].summary).toBe("Booking.com CLOSED");
  });

  it("calculates sequential date arrays between check-in and check-out", () => {
    const dates = getDateRangeArray("2026-12-01", "2026-12-04");
    expect(dates).toEqual(["2026-12-01", "2026-12-02", "2026-12-03"]);
  });
});

