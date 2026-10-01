// Portable shared contracts live inside the Functions build boundary so deployment
// does not require a second package build or bundle Firebase Admin into the web app.
export type * from "../../functions/src/domain/contracts";
export {
  mapLegacyPropertyToPropertyModel,
  mapLegacyBookingToBookingModel,
  mapPropertyUnitToUnitModel,
  mapLegacyPricingToPricingModel,
} from "../../functions/src/domain/adapters";
