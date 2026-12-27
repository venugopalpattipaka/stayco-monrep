import { z } from "zod";
import {
  MAX_PROPERTY_DESCRIPTION_LENGTH,
  MIN_PROPERTY_DESCRIPTION_LENGTH,
  PROPERTY_DESCRIPTION_MAX_ERROR,
  PROPERTY_DESCRIPTION_MIN_ERROR,
  countTrimmedDescriptionChars,
} from "../../functions/src/domain/propertyValidation";

export const signUpSchema = z.object({
  displayName: z.string().trim().min(2, "Enter your name."),
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(8, "Use at least 8 characters."),
});
export const signInSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});
export const resetPasswordSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
});
export const profileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, "Enter your name.")
    .max(80, "Keep your name under 80 characters."),
  dateOfBirth: z.string().regex(/^$|^\d{4}-\d{2}-\d{2}$/, "Enter a valid date of birth."),
  mobileNumber: z
    .string()
    .trim()
    .regex(/^\+?[1-9]\d{7,14}$/, "Enter a valid mobile number, including country code."),
  alternateMobileNumber: z
    .string()
    .trim()
    .regex(
      /^$|^\+?[1-9]\d{7,14}$/,
      "Use a valid alternative mobile number, including country code.",
    ),
  preferredContactMethod: z.enum(["email", "mobile", "alternative_mobile"]),
  interests: z.array(z.string().trim().min(1)).max(12, "Choose up to 12 interests."),
});
export const wishlistSchema = z.object({
  propertyId: z.string().min(1),
  propertySlug: z.string().min(1),
});
export const ownerApplicationSchema = z.object({
  message: z.string().trim().min(20, "Share at least a few details about your stay.").max(1200),
});
export const ownerPropertySchema = z.object({
  category: z.string().min(1, "Choose a property category."),
  name: z.string().trim().min(3, "Enter a property name."),
  description: z
    .string()
    .trim()
    .refine(
      (value) => countTrimmedDescriptionChars(value) >= MIN_PROPERTY_DESCRIPTION_LENGTH,
      PROPERTY_DESCRIPTION_MIN_ERROR,
    )
    .refine(
      (value) => countTrimmedDescriptionChars(value) <= MAX_PROPERTY_DESCRIPTION_LENGTH,
      PROPERTY_DESCRIPTION_MAX_ERROR,
    ),
  address: z.string().trim().min(5, "Enter an address."),
  city: z.string().trim().min(2, "Enter a city."),
  state: z.string().trim().min(2, "Enter a state."),
  postcode: z.string().trim().min(4, "Enter a postcode."),
  guests: z.number().int().min(1, "Enter at least 1 guest."),
  bedrooms: z.number().int().min(0, "Bedrooms cannot be negative."),
  beds: z.number().int().min(1, "Enter at least 1 bed."),
  bathrooms: z.number().min(1, "Enter at least 1 bathroom."),
  basePrice: z.number().positive("Enter a base price/night greater than ₹0."),
  cleaningFee: z.number().min(0, "Cleaning fee cannot be negative."),
  serviceFee: z.number().min(0, "Additional fee cannot be negative."),
  serviceFeePercent: z.number().min(0).max(100).optional(),
  taxPercent: z.number().min(0).max(100).optional(),
  minimumStay: z.number().int().min(1, "Minimum stay must be at least 1 night."),
  bookingMode: z.enum(["request", "instant"]),
});
