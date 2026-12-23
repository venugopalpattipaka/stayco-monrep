# StayCo – Reservation PDF & Print Report

**Files Modified:** [`BookingDetailsPage.tsx`](file:///c:/Users/lgane/stayco-monrep/src/pages/BookingDetailsPage.tsx), [`index.css`](file:///c:/Users/lgane/stayco-monrep/src/index.css)

## Root Cause Fix & Document Behaviour

1. **Print Header Drop Resolved**
   - Previously, the booking confirmation hero used `<header>`, which `@media print` in [`index.css`](file:///c:/Users/lgane/stayco-monrep/src/index.css) globally hides (`header, footer, nav { display: none !important; }`).
   - Replaced the hero element with `<div className="booking-confirmation-hero">` and added explicit print-only header and footer `<div>` blocks (`.hidden.print:flex`) displaying the StayCo logo SVG, `"Reservation Confirmation"`, `Ref: <bookingReference>`, generation timestamp, and StayCo support footer labeled **"Reservation Confirmation (Not a GST Tax Invoice)"**.

2. **PDF Distinction & Meaningful Filename**
   - The **Download Reservation PDF** action uses `triggerPrintWithTitle(\`StayCo-Reservation-\${bookingRef}\`)` before delegating to [`printOrShareSummary`](file:///c:/Users/lgane/stayco-monrep/src/platform/mediaAdapter.ts) and restores `document.title` afterward.
   - No Tax Invoice number (`invoiceNumber`) is generated or mutated when viewing, printing, or downloading the Reservation PDF.
   - Print layout (`.reservation-print-grid`, `.reservation-avoid-break`) collapses the two-column grid cleanly to full-width single-column sections across multi-page exports without card overlap or clipped pricing tables.

3. **Private Credential Protection**
   - Check-in PIN containers include `.booking-print-hide`, verified by automated test assertions confirming the PIN element is excluded from print/PDF output.
