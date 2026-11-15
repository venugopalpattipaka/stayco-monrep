import { useState } from "react";
import { Modal } from "./Modal";
import {
  generateIcalString,
  parseIcalString,
  getDateRangeArray,
  type ICalEvent,
} from "@/services/icalService";
import { saveAvailabilityDay } from "@/services/calendarService";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Loader2,
  RefreshCw,
  Upload,
} from "lucide-react";
import { toast } from "sonner";

interface ICalSyncModalProps {
  propertyId: string;
  propertyName: string;
  unitId: string;
  unitName: string;
  onClose: () => void;
  onSyncComplete: () => void;
}

export function ICalSyncModal({
  propertyId,
  propertyName,
  unitId,
  unitName,
  onClose,
  onSyncComplete,
}: ICalSyncModalProps) {
  const [activeTab, setActiveTab] = useState<"export" | "import">("export");
  const [copied, setCopied] = useState(false);
  const [rawIcsInput, setRawIcsInput] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [parsedPreview, setParsedPreview] = useState<ICalEvent[]>([]);

  // Generated calendar content
  const icalContent = generateIcalString(propertyName, []);
  const sampleExportUrl = `https://stayco.in/api/calendar/${propertyId}/${unitId}.ics`;

  const handleCopyLink = () => {
    void navigator.clipboard.writeText(sampleExportUrl);
    setCopied(true);
    toast.success("StayCo iCal calendar link copied to clipboard!");
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadIcs = () => {
    const blob = new Blob([icalContent], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `${propertyName.replace(/\s+/g, "_")}_calendar.ics`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Downloaded calendar .ics file!");
  };

  const handleParseInput = (content: string) => {
    setRawIcsInput(content);
    if (!content.trim()) {
      setParsedPreview([]);
      return;
    }
    const events = parseIcalString(content);
    setParsedPreview(events);
  };

  const handleSyncImport = async () => {
    if (!parsedPreview.length) {
      toast.error("No valid calendar events detected in the iCal content.");
      return;
    }

    try {
      setSyncing(true);
      let blockedCount = 0;

      for (const event of parsedPreview) {
        const datesToBlock = getDateRangeArray(event.startDate, event.endDate);
        for (const dateStr of datesToBlock) {
          await saveAvailabilityDay(propertyId, unitId, dateStr, {
            status: "held",
            price: null,
            minimumStay: null,
            bookingDetailsName: event.summary || "iCal External Reservation",
            bookingPurpose: "External OTA Sync (Airbnb/Booking.com)",
          });
          blockedCount += 1;
        }
      }

      toast.success(
        `Successfully synced ${parsedPreview.length} external reservation(s)! Blocked ${blockedCount} date(s) on StayCo.`,
      );
      onSyncComplete();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to sync calendar dates.");
    } finally {
      setSyncing(false);
    }
  };

  return (
    <Modal title={`Calendar Sync (iCal) — ${propertyName}`} onClose={onClose}>
      <div className="space-y-5 text-slate-800 pt-1">
        {/* Unit Identifier */}
        <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 text-xs text-slate-600 flex items-center justify-between">
          <span>Active Accommodation Unit:</span>
          <span className="font-bold text-slate-900">{unitName}</span>
        </div>

        {/* Tab Switcher */}
        <div className="flex border-b border-slate-200">
          <button
            type="button"
            onClick={() => setActiveTab("export")}
            className={`flex-1 pb-3 text-xs sm:text-sm font-bold border-b-2 transition ${
              activeTab === "export"
                ? "border-[#1b2e4b] text-[#1b2e4b]"
                : "border-transparent text-slate-400 hover:text-slate-700"
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <ArrowDownToLine className="h-4 w-4" />
              <span>Export StayCo Calendar</span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("import")}
            className={`flex-1 pb-3 text-xs sm:text-sm font-bold border-b-2 transition ${
              activeTab === "import"
                ? "border-[#1b2e4b] text-[#1b2e4b]"
                : "border-transparent text-slate-400 hover:text-slate-700"
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <ArrowUpFromLine className="h-4 w-4" />
              <span>Import from Airbnb / Booking.com</span>
            </span>
          </button>
        </div>

        {activeTab === "export" ? (
          <div className="space-y-4">
            <p className="text-xs text-slate-600 leading-relaxed">
              Export your StayCo bookings to <strong>Airbnb</strong>, <strong>Booking.com</strong>, or <strong>Google Calendar</strong> so external platforms automatically block dates booked on StayCo.
            </p>

            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600">
                Your StayCo iCal Calendar Link
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={sampleExportUrl}
                  className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-700 select-all outline-none"
                />
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-3.5 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-[#243d64] transition active:scale-98 cursor-pointer"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? "Copied" : "Copy"}</span>
                </button>
              </div>

              <div className="pt-2 border-t border-slate-200/80">
                <button
                  type="button"
                  onClick={handleDownloadIcs}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1b2e4b] hover:underline"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download .ics file directly</span>
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3 text-xs text-blue-900 leading-relaxed">
              <strong>How to connect to Airbnb:</strong><br />
              1. Log into your Airbnb Host account.<br />
              2. Go to Listing &rarr; Pricing and availability &rarr; Calendar sync.<br />
              3. Click <strong>Import calendar</strong> and paste the link copied above.
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-xs text-slate-600 leading-relaxed">
              Paste the iCalendar (.ics) export link or raw .ics file contents from your <strong>Airbnb</strong> or <strong>Booking.com</strong> listing. StayCo will block those dates immediately so no guest can double-book them.
            </p>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                Paste iCalendar (.ics) Content or URL
              </label>
              <textarea
                rows={5}
                value={rawIcsInput}
                onChange={(e) => handleParseInput(e.target.value)}
                placeholder={`BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART;VALUE=DATE:20261220\r\nDTEND;VALUE=DATE:20261225\r\nSUMMARY:Airbnb Reserved\r\nEND:VEVENT\r\nEND:VCALENDAR`}
                className="w-full rounded-2xl border border-slate-300 p-3.5 text-xs font-mono text-slate-800 placeholder:text-slate-400 outline-none focus:border-[#1b2e4b]"
              />
            </div>

            {parsedPreview.length > 0 && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3.5 space-y-2">
                <p className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span>Detected {parsedPreview.length} external reservation(s):</span>
                </p>
                <div className="max-h-32 overflow-y-auto space-y-1.5 pr-1">
                  {parsedPreview.map((ev, idx) => (
                    <div
                      key={`${ev.uid}-${idx}`}
                      className="rounded-lg bg-white p-2 text-[11px] border border-emerald-200/80 flex items-center justify-between"
                    >
                      <span className="font-semibold text-slate-800">{ev.summary}</span>
                      <span className="text-slate-500 font-mono">
                        {ev.startDate} &rarr; {ev.endDate}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={onClose}
                disabled={syncing}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSyncImport}
                disabled={syncing || parsedPreview.length === 0}
                className="inline-flex items-center gap-2 rounded-xl bg-[#1b2e4b] px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#243d64] disabled:opacity-40 cursor-pointer"
              >
                {syncing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Syncing Dates...</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-4 w-4" />
                    <span>Sync & Block {parsedPreview.length} Reservation(s)</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
