export interface ICalEvent {
  uid: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  summary: string;
}

export function generateIcalString(
  propertyName: string,
  bookings: Array<{
    id: string;
    bookingReference?: string;
    checkIn: string; // YYYY-MM-DD
    checkOut: string; // YYYY-MM-DD
    guestName?: string;
  }>,
): string {
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//StayCo Technologies Private Limited//StayCo Calendar 1.0//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${propertyName} - StayCo Calendar`,
    `X-WR-TIMEZONE:Asia/Kolkata`,
  ];

  const nowTimestamp = new Date()
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");

  for (const b of bookings) {
    const startStr = b.checkIn.replace(/-/g, "");
    const endStr = b.checkOut.replace(/-/g, "");
    const uid = `${b.id}@stayco.in`;
    const summary = `Reserved (StayCo - ${b.bookingReference || b.id.slice(0, 8)})`;

    lines.push(
      "BEGIN:VEVENT",
      `UID:${uid}`,
      `DTSTAMP:${nowTimestamp}`,
      `DTSTART;VALUE=DATE:${startStr}`,
      `DTEND;VALUE=DATE:${endStr}`,
      `SUMMARY:${summary}`,
      `DESCRIPTION:StayCo Reservation ${b.bookingReference || b.id}`,
      "STATUS:CONFIRMED",
      "END:VEVENT",
    );
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

export function parseIcalString(icsContent: string): ICalEvent[] {
  const events: ICalEvent[] = [];
  const eventRegex = /BEGIN:VEVENT([\s\S]*?)END:VEVENT/gi;
  let match: RegExpExecArray | null;

  while ((match = eventRegex.exec(icsContent)) !== null) {
    const block = match[1];

    const uidMatch = /UID:(.+)/i.exec(block);
    const summaryMatch = /SUMMARY:(.+)/i.exec(block);
    const dtstartMatch = /DTSTART(?:;VALUE=DATE)?:(\d{8})/i.exec(block);
    const dtendMatch = /DTEND(?:;VALUE=DATE)?:(\d{8})/i.exec(block);

    if (dtstartMatch && dtendMatch) {
      const rawStart = dtstartMatch[1].trim();
      const rawEnd = dtendMatch[1].trim();

      const startDate = `${rawStart.slice(0, 4)}-${rawStart.slice(4, 6)}-${rawStart.slice(6, 8)}`;
      const endDate = `${rawEnd.slice(0, 4)}-${rawEnd.slice(4, 6)}-${rawEnd.slice(6, 8)}`;

      events.push({
        uid: uidMatch ? uidMatch[1].trim() : `evt_${Math.random().toString(36).slice(2)}`,
        startDate,
        endDate,
        summary: summaryMatch ? summaryMatch[1].trim() : "External Booking (Airbnb / Booking.com)",
      });
    }
  }

  return events;
}

export function getDateRangeArray(startDateStr: string, endDateStr: string): string[] {
  const dates: string[] = [];
  const start = new Date(`${startDateStr}T00:00:00Z`);
  const end = new Date(`${endDateStr}T00:00:00Z`);

  let current = new Date(start);
  while (current < end) {
    const yyyy = current.getUTCFullYear();
    const mm = String(current.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(current.getUTCDate()).padStart(2, "0");
    dates.push(`${yyyy}-${mm}-${dd}`);
    current.setUTCDate(current.getUTCDate() + 1);
  }

  return dates;
}

