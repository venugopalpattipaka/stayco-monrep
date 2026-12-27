"use strict";
/**
 * India-specific geospatial boundary validation for StayCo property locations.
 *
 * Boundary dataset:
 * Simplified sovereign territory polygons derived from Natural Earth 1:10m / Survey of India
 * coastline and border reference coordinates covering:
 *   1. Indian Mainland (including Jammu & Kashmir, Ladakh, Northeast states, Gujarat/Kutch,
 *      western & eastern coastlines down to Kanyakumari — excluding Pakistan, China/Tibet,
 *      Nepal, Bhutan, Bangladesh, Myanmar, Sri Lanka, Arabian Sea, Bay of Bengal, Indian Ocean)
 *   2. Andaman & Nicobar Islands (North/Middle/South Andaman, Little Andaman, Nicobar group)
 *   3. Lakshadweep Islands (Amindivi, Laccadive, Minicoy group)
 *
 * Update strategy:
 * Polygons are pure TypeScript [longitude, latitude] rings with zero external/paid API runtime
 * dependencies. Keep vertices ordered consistently and validate every change against the
 * indiaLocation regression test suite (major Indian cities, islands, neighbors, oceans).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.INDIA_OUTSIDE_BOUNDS_ERROR = exports.INDIA_INVALID_FORMAT_ERROR = exports.INDIA_EMPTY_COORDS_ERROR = void 0;
exports.isValidWorldCoordinatePair = isValidWorldCoordinatePair;
exports.isWithinIndia = isWithinIndia;
exports.validateIndiaCoordinates = validateIndiaCoordinates;
exports.INDIA_EMPTY_COORDS_ERROR = "Please select a property location in India before setting the map pin.";
exports.INDIA_INVALID_FORMAT_ERROR = "Enter valid numeric latitude and longitude coordinates within India.";
exports.INDIA_OUTSIDE_BOUNDS_ERROR = "Selected location is outside India. Please choose a valid property location within India.";
// Detailed Indian mainland boundary polygon ([lng, lat])
// Carefully traces borders so neighboring capitals (Lahore, Islamabad, Karachi, Kathmandu,
// Thimphu, Dhaka, Colombo, Jaffna, Lhasa, Yangon) and surrounding oceans are excluded.
const INDIA_MAINLAND_POLYGON = [
    // Kanyakumari -> West Coast northward
    [77.55, 8.07],
    [76.95, 8.38],
    [76.25, 9.55],
    [75.75, 11.25],
    [74.82, 12.85],
    [74.05, 14.8],
    [73.65, 15.65],
    [73.15, 17.25],
    [72.72, 18.92],
    [72.65, 19.85],
    [72.78, 20.85],
    [72.55, 21.65],
    [72.18, 21.45],
    [70.95, 20.7],
    [69.6, 21.65],
    [68.92, 22.25],
    [69.75, 22.85],
    [68.65, 23.25],
    [68.18, 23.72],
    // Gujarat / Rajasthan / Punjab border with Pakistan
    [68.85, 24.15],
    [70.95, 24.65],
    [70.2, 25.85],
    [69.52, 26.95],
    [70.55, 27.95],
    [72.2, 28.95],
    [73.65, 29.95],
    [73.92, 30.25],
    [74.55, 31.05],
    [74.58, 31.65],
    [74.72, 32.15],
    [74.45, 32.72],
    [73.92, 33.42],
    [73.75, 34.15],
    // Jammu & Kashmir + Ladakh northern perimeter
    [73.65, 34.75],
    [74.35, 35.85],
    [74.95, 36.85],
    [76.1, 36.95],
    [77.8, 35.65],
    [79.1, 34.75],
    [79.55, 33.75],
    [78.95, 32.55],
    // Himachal Pradesh & Uttarakhand border with China/Tibet
    [78.85, 31.75],
    [79.45, 31.25],
    [80.2, 30.85],
    [80.95, 30.22],
    // Nepal western & southern border (carves Nepal OUT of India!)
    [80.15, 29.75],
    [80.05, 28.9],
    [80.75, 28.45],
    [81.65, 27.92],
    [83.1, 27.45],
    [84.95, 26.92],
    [86.95, 26.52],
    [88.15, 26.42],
    // Sikkim (carves Sikkim IN between Nepal and Bhutan)
    [88.02, 27.2],
    [88.15, 27.95],
    [88.88, 28.12],
    [88.92, 27.32],
    [88.78, 26.95],
    // Bhutan southern border (carves Bhutan OUT!)
    [89.45, 26.82],
    [90.45, 26.82],
    [91.62, 26.82],
    [92.08, 26.9],
    // Arunachal Pradesh northern/eastern border
    [91.68, 27.78],
    [92.75, 28.15],
    [94.45, 28.95],
    [95.95, 29.35],
    [97.35, 28.25],
    [97.15, 27.15],
    // Nagaland, Manipur, Mizoram border with Myanmar
    [95.35, 26.75],
    [94.85, 25.65],
    [94.45, 24.35],
    [93.35, 23.75],
    [93.12, 22.15],
    [92.65, 22.02],
    // Bangladesh eastern, northern & western border (carves Bangladesh OUT!)
    [92.25, 23.25],
    [91.45, 23.02],
    [91.22, 23.85],
    [91.92, 24.35],
    [92.35, 24.92],
    [91.75, 25.18],
    [90.22, 25.2],
    [89.82, 25.88],
    [89.0, 26.3],
    [88.22, 26.1],
    [88.75, 25.25],
    [88.15, 24.75],
    [88.62, 24.2],
    [88.88, 23.2],
    [89.02, 22.15],
    [88.85, 21.55],
    // West Bengal -> Odisha -> Andhra Pradesh -> Tamil Nadu East Coast southward
    [87.65, 21.58],
    [86.95, 20.65],
    [85.85, 19.75],
    [84.95, 19.12],
    [83.35, 17.65],
    [82.25, 16.95],
    [81.12, 15.85],
    [80.18, 15.05],
    [80.32, 13.45],
    [80.32, 12.65],
    [79.88, 11.45],
    [79.88, 10.28],
    [79.35, 9.25],
    [78.22, 8.75],
    [77.55, 8.07],
];
// Andaman Islands (North, Middle, South, Havelock, Neil, Little Andaman)
const ANDAMAN_ISLANDS_POLYGON = [
    [92.15, 10.4],
    [93.25, 10.4],
    [93.25, 13.75],
    [92.15, 13.75],
    [92.15, 10.4],
];
// Nicobar Islands (Car Nicobar down to Indira Point / Great Nicobar)
const NICOBAR_ISLANDS_POLYGON = [
    [92.65, 6.7],
    [94.0, 6.7],
    [94.0, 9.35],
    [92.65, 9.35],
    [92.65, 6.7],
];
// Lakshadweep Islands (Amindivi, Laccadive, Minicoy)
const LAKSHADWEEP_ISLANDS_POLYGON = [
    [71.6, 8.15],
    [74.05, 8.15],
    [74.05, 12.55],
    [71.6, 12.55],
    [71.6, 8.15],
];
const INDIA_POLYGONS = [
    INDIA_MAINLAND_POLYGON,
    ANDAMAN_ISLANDS_POLYGON,
    NICOBAR_ISLANDS_POLYGON,
    LAKSHADWEEP_ISLANDS_POLYGON,
];
function pointInRing(lon, lat, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i];
        const [xj, yj] = ring[j];
        const intersects = yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
        if (intersects)
            inside = !inside;
    }
    return inside;
}
function isValidWorldCoordinatePair(latitude, longitude) {
    return (typeof latitude === "number" &&
        Number.isFinite(latitude) &&
        Math.abs(latitude) <= 90 &&
        typeof longitude === "number" &&
        Number.isFinite(longitude) &&
        Math.abs(longitude) <= 180);
}
/**
 * Returns true if (latitude, longitude) falls inside Indian territory
 * (mainland India, Andaman & Nicobar Islands, or Lakshadweep Islands).
 */
function isWithinIndia(latitude, longitude) {
    if (!isValidWorldCoordinatePair(latitude, longitude))
        return false;
    // Fast bounding-box pre-check covering mainland + islands
    if (latitude < 6.6 || latitude > 37.2 || longitude < 68.0 || longitude > 97.5) {
        return false;
    }
    return INDIA_POLYGONS.some((ring) => pointInRing(longitude, latitude, ring));
}
/**
 * Validates raw or numeric latitude/longitude inputs for a StayCo property in India.
 * 1. Empty check -> INDIA_EMPTY_COORDS_ERROR
 * 2. Numeric / finite / world range check -> INDIA_INVALID_FORMAT_ERROR
 * 3. India geographic polygon check -> INDIA_OUTSIDE_BOUNDS_ERROR
 */
function validateIndiaCoordinates(rawLatitude, rawLongitude) {
    const latEmpty = rawLatitude === null ||
        rawLatitude === undefined ||
        (typeof rawLatitude === "string" && rawLatitude.trim() === "");
    const lngEmpty = rawLongitude === null ||
        rawLongitude === undefined ||
        (typeof rawLongitude === "string" && rawLongitude.trim() === "");
    if (latEmpty || lngEmpty) {
        return {
            valid: false,
            reason: "empty",
            message: exports.INDIA_EMPTY_COORDS_ERROR,
        };
    }
    const lat = typeof rawLatitude === "number" ? rawLatitude : Number(String(rawLatitude).trim());
    const lng = typeof rawLongitude === "number" ? rawLongitude : Number(String(rawLongitude).trim());
    if (!isValidWorldCoordinatePair(lat, lng)) {
        return {
            valid: false,
            reason: "format",
            message: exports.INDIA_INVALID_FORMAT_ERROR,
        };
    }
    if (!isWithinIndia(lat, lng)) {
        return {
            valid: false,
            reason: "outside_india",
            message: exports.INDIA_OUTSIDE_BOUNDS_ERROR,
        };
    }
    return { valid: true, latitude: lat, longitude: lng };
}
