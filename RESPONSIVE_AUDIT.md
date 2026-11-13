# StayCo – Responsive Design & Multi-Device Experience Audit

**Date:** 2026-11-12  
**Target Viewports:**  
- **320px – 374px:** Compact mobile (iPhone SE, smaller Android devices)  
- **375px – 430px:** Standard modern mobile (iPhone 14/15, Pixel 7, Galaxy S23)  
- **431px – 767px:** Large mobile & Phablets  
- **768px – 1023px:** Tablets (iPad Mini, iPad Air portrait)  
- **1024px – 1439px:** Laptops & small desktops  
- **1440px+:** Large desktop & ultra-wide displays  

---

## 1. Viewport Audit Matrix

| Viewport Range | Key Challenges Identified | Remediation Strategy |
| :--- | :--- | :--- |
| **320px – 374px** | - SearchBar grid inputs wrap awkwardly and cause horizontal clipping.<br>- Booking invoice table overflows screen width.<br>- Modal dialogs have excessive horizontal margins causing text cramping. | - Implement full-width stacked input layout with minimum 44px height.<br>- Wrap invoice and admin tables in `overflow-x-auto` with touch momentum scrolling (`-webkit-overflow-scrolling: touch`).<br>- Reduce modal padding on `<375px` to `px-3 py-4`. |
| **375px – 430px** | - Property detail page: Sticky reservation widget floats over content awkwardly.<br>- Header logo and menu buttons crowd on narrower mobile widths.<br>- Search result cards have fixed heights causing text overlap on multiple lines. | - Convert desktop sticky reservation box into a mobile bottom bar (`fixed bottom-0 inset-x-0 bg-white border-t p-3 z-30`).<br>- Limit logo width on mobile (`max-w-[140px]`) and ensure clean spacing with menu icon.<br>- Make property card content area flexible (`flex-1 min-w-0`). |
| **431px – 767px** | - Host onboarding wizard steps clip text.<br>- Search filter chips need horizontal scrolling.<br>- Photo gallery becomes 1 column and pushes content down. | - Provide horizontal scroll snap container for filter chips.<br>- Feature primary hero image with 2-photo preview grid for phablets. |
| **768px – 1023px** | - Search page: Map vs List split ratio (50/50 is too cramped for tablet).<br>- Admin sidebar occupies too much horizontal space. | - For tablets, provide map toggle or 60/40 list-to-map ratio.<br>- Collapsible admin navigation drawer for tablets. |
| **1024px – 1439px** | - Property details: Sidebar alignment with photo grid.<br>- Search filter drawer vs sticky header interaction. | - Ensure `max-w-7xl` centered container with balanced 2/3 content and 1/3 sidebar grid (`grid-cols-1 lg:grid-cols-[1fr_380px]`). |
| **1440px+** | - Content over-expansion on ultra-wide screens causing loose typography.<br>- Hero image quality on 4K displays. | - Enforce `max-w-7xl` or `max-w-[1600px]` constraints on all content containers. |

---

## 2. Component-Specific Responsive Requirements

### 2.1 SearchBar
- **Desktop (≥ 1024px):** Single-row bar with `Destination`, `Check-in`, `Check-out`, `Guests`, and `Search Button`.
- **Tablet (768px – 1023px):** Two-row grid (Row 1: Destination; Row 2: Dates + Guests + Button).
- **Mobile (< 768px):** Clean stacked vertical cards with easy touch targets and popover pickers.

### 2.2 Property Gallery
- **Desktop (≥ 1024px):** 5-photo bento grid (1 large feature left, 4 smaller right) with rounded corners and hover zoom.
- **Mobile (< 768px):** Single high-resolution hero with swipeable carousel indicators and a prominent "1 / 12 photos" floating pill.

### 2.3 Individual Unit Picker Table
- **Desktop:** Full tabular layout (`Unit Type`, `Details & Capacity`, `Price`, `Quantity Select`, `Action`).
- **Mobile:** Converts to card-based units (`block` cards with image header, badges, and bottom quantity selector).

### 2.4 Sticky Reservation Action Bar (Mobile Only)
- On mobile devices, as the guest scrolls through property details, an elegant bottom bar sticks to the screen:
  - Left: Price per night + calculated total.
  - Right: "Reserve stay" button triggering smooth scroll to dates/unit selector or direct checkout.

---

## 3. Responsive Quality Assurance Criteria

- **No Horizontal Scroll:** `document.documentElement.scrollWidth === window.innerWidth` across all viewports.
- **Touch Target Sizing:** Minimum 44px x 44px for all clickable elements (buttons, links, inputs, selects).
- **Font Scaling:** Base font size 16px to prevent iOS auto-zoom on input focus.
- **Dynamic Viewport Height:** Use `100dvh` for mobile overlays and drawers rather than fixed `100vh` to avoid mobile browser navigation bar clipping.

