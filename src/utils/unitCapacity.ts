export type CapacityUnit = {
  maxGuests: number;
  quantity?: number;
};

function quantityOf(unit: CapacityUnit) {
  const quantity = Number(unit.quantity ?? 1);
  return Number.isInteger(quantity) && quantity > 0 ? Math.min(quantity, 1000) : 1;
}

function capacityOf(unit: CapacityUnit) {
  const capacity = Number(unit.maxGuests);
  return Number.isFinite(capacity) && capacity > 0 ? capacity : 0;
}

export function totalUnitCapacity(units: CapacityUnit[]) {
  return units.reduce((total, unit) => total + capacityOf(unit) * quantityOf(unit), 0);
}

export function canUnitsAccommodate(units: CapacityUnit[], guests: number) {
  if (!Number.isFinite(guests) || guests < 1) return false;
  if (totalUnitCapacity(units) < guests) return false;
  const reachable = new Uint8Array(guests + 1);
  reachable[0] = 1;
  for (const unit of units) {
    const capacity = capacityOf(unit);
    for (let copy = 0; copy < quantityOf(unit); copy += 1) {
      for (let current = guests; current >= 0; current -= 1) {
        if (!reachable[current]) continue;
        reachable[Math.min(guests, current + capacity)] = 1;
      }
    }
  }
  return Boolean(reachable[guests]);
}

export function unitsForGuests<T extends CapacityUnit>(units: T[], guests: number) {
  if (!canUnitsAccommodate(units, guests)) return [];
  return units.filter((unit, index) => {
    const remaining = units.map((candidate, candidateIndex) =>
      candidateIndex === index ? { ...candidate, quantity: quantityOf(candidate) - 1 } : candidate,
    );
    return (
      canUnitsAccommodate(remaining, Math.max(1, guests - capacityOf(unit))) ||
      capacityOf(unit) >= guests
    );
  });
}
