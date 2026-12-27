// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  let snapshotCallback: ((snap: { docs: Array<{ data: () => Record<string, unknown> }> }) => void) | null =
    null;
  const addWishlistItem = vi.fn().mockResolvedValue(undefined);
  const removeWishlistItem = vi.fn().mockResolvedValue(undefined);
  const getWishlistItems = vi.fn().mockResolvedValue([]);
  const onSnapshot = vi.fn((_query, onNext) => {
    snapshotCallback = onNext;
    return vi.fn();
  });
  return {
    addWishlistItem,
    removeWishlistItem,
    getWishlistItems,
    onSnapshot,
    emitSnapshot(items: Array<{ propertyId: string; propertySlug: string }>) {
      snapshotCallback?.({
        docs: items.map((item) => ({ data: () => item })),
      });
    },
  };
});

vi.mock("@/lib/firebase", () => ({
  firestore: {},
  isFirebaseConfigured: true,
}));

vi.mock("firebase/firestore", () => ({
  collection: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
  onSnapshot: mocks.onSnapshot,
}));

vi.mock("@/features/auth/AuthProvider", () => ({
  useAuth: () => ({
    user: { uid: "guest-1" },
    isConfigured: true,
  }),
}));

vi.mock("@/services/wishlistService", () => ({
  addWishlistItem: mocks.addWishlistItem,
  removeWishlistItem: mocks.removeWishlistItem,
  getWishlistItems: mocks.getWishlistItems,
}));

import { WishlistButton } from "./WishlistButton";
import { resetWishlistStoreForTests } from "./useWishlist";

beforeEach(() => {
  resetWishlistStoreForTests();
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

describe("WishlistButton", () => {
  it("hydrates active filled heart state from Firestore wishlist and syncs across cards and detail button", async () => {
    const { container } = render(
      <MemoryRouter>
        <WishlistButton propertyId="prop-1" propertySlug="mango-villa" iconOnly />
        <WishlistButton propertyId="prop-1" propertySlug="mango-villa" />
      </MemoryRouter>,
    );

    // Initially empty outline
    const buttonsBefore = screen.getAllByRole("button");
    expect(buttonsBefore[0].getAttribute("aria-pressed")).toBe("false");
    expect(container.querySelectorAll("svg")[0].getAttribute("fill")).toBe("none");

    // Firestore emits saved item
    mocks.emitSnapshot([{ propertyId: "prop-1", propertySlug: "mango-villa" }]);

    await waitFor(() => {
      const buttons = screen.getAllByRole("button");
      expect(buttons[0].getAttribute("aria-pressed")).toBe("true");
      expect(buttons[1].getAttribute("aria-pressed")).toBe("true");
    });

    const svgs = container.querySelectorAll("svg");
    expect(svgs[0].getAttribute("fill")).toBe("currentColor");
    expect(svgs[1].getAttribute("fill")).toBe("currentColor");
    expect(screen.getByText("Saved")).toBeTruthy();
  });

  it("toggles filled heart on add and unfills on remove", async () => {
    const { container } = render(
      <MemoryRouter>
        <WishlistButton propertyId="prop-2" propertySlug="lake-house" iconOnly />
      </MemoryRouter>,
    );

    const btn = screen.getByRole("button", { name: "Save property to wishlist" });
    fireEvent.click(btn);

    await waitFor(() => {
      expect(mocks.addWishlistItem).toHaveBeenCalledWith("guest-1", "prop-2", "lake-house");
      expect(btn.getAttribute("aria-pressed")).toBe("true");
      expect(container.querySelector("svg")?.getAttribute("fill")).toBe("currentColor");
    });

    fireEvent.click(btn);

    await waitFor(() => {
      expect(mocks.removeWishlistItem).toHaveBeenCalledWith("guest-1", "prop-2");
      expect(btn.getAttribute("aria-pressed")).toBe("false");
      expect(container.querySelector("svg")?.getAttribute("fill")).toBe("none");
    });
  });
});
