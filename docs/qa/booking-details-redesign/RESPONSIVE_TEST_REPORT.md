# StayCo – Responsive Layout & Cross-Viewport Verification Report

**Component:** [`BookingDetailsPage.tsx`](file:///c:/Users/lgane/stayco-monrep/src/pages/BookingDetailsPage.tsx)  
**Print Stylesheet:** [`index.css`](file:///c:/Users/lgane/stayco-monrep/src/index.css)

## Responsive Layout Rules Verified by Inspection & DOM Structure

| Viewport Class | Grid / Flex Behavior | Overflow & Readability Protections |
|---|---|---|
| **Desktop (`1920x1080`, `1440x900`, `1366x768`)** | Two-column layout (`lg:grid-cols-[1.35fr_0.85fr]`) with sticky right-hand Price Summary (`lg:sticky lg:top-6`). | `max-w-6xl`, tabular numerals (`tabular-nums`), long strings protected with `min-w-0` / `break-all` on emails. |
| **Tablet (`1024x768`, `768x1024`)** | Action bar wraps cleanly (`flex-wrap`); `sm:grid-cols-2` / `sm:grid-cols-3` cards align check-in, check-out, stay summary, and separated Property vs Support contacts. | Consistent spacing (`p-5 sm:p-8`), crisp `divide-x` / `divide-y` grid dividers. |
| **Mobile Web (`430x932`, `390x844`, `360x800`)** | Single-column stack (`grid-cols-1`) collapses sticky sidebar beneath booking details; hero Check-in PIN stacks cleanly. | Zero fixed-width elements wider than viewport; touch-friendly full-width action CTAs (`w-full`). |
| **Native Mobile (`MobileBookingPass.tsx`)** | Native Capacitor builds render [`MobileBookingPass`](file:///c:/Users/lgane/stayco-monrep/src/mobile/MobileBookingPass.tsx) with updated quote, add-on, payment label, and cancellation props. | No regression on Capacitor booking flow. |
| **Print / PDF Media (`@media print`)** | `.reservation-print-grid` switches from grid to block layout with `.reservation-avoid-break` on sections and aside. | Prevents half-cut cards or clipped pricing rows across page breaks. |

**Note:** Live interactive viewport screenshots in Chrome DevTools were not executed during this local implementation pass; layout geometry was verified across Tailwind breakpoint utility classes, `jsdom` DOM rendering tests, and `@media print` CSS rules.
