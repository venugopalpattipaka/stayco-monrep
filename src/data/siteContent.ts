import type { FeatureCallout, NavItem, Step } from "@/types/content";

export const navItems: NavItem[] = [
  { label: "Search", to: "/search" },
  { label: "Pricing", to: "/pricing" },
  { label: "Become a Host", to: "/host" },
];

export const trustCallouts: FeatureCallout[] = [
  {
    title: "Clear and considered",
    description:
      "StayCo focuses on browsing thoughtfully selected stays, checking fit, and planning with practical information.",
  },
  {
    title: "India-first curation",
    description:
      "We are shaping a collection around memorable Indian destinations, practical amenities, and strong host communication.",
  },
  {
    title: "Built for iteration",
    description:
      "The product foundation is now organized for reusable components, routing, and future service integrations without backend changes in this phase.",
  },
];

export const processSteps: Step[] = [
  {
    id: "01",
    title: "Explore stays",
    description:
      "Start with destination, guest count, or stay style to narrow the current curated collection.",
  },
  {
    id: "02",
    title: "Review fit and details",
    description:
      "Open a stay to check amenities, group size, and whether it works for your pace of travel.",
  },
  {
    id: "03",
    title: "Prepare an inquiry",
    description:
      "Use the inquiry flow to capture dates and notes while bookings and payments are still out of scope for this phase.",
  },
];
