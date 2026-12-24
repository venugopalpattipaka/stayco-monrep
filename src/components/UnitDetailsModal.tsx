import { useState } from "react";
import { Modal } from "./Modal";
import { SmartImage } from "./SmartImage";
import type { UnitDetails } from "../../functions/src/domain/unitDetails";
import { ChevronLeft, ChevronRight, Check } from "lucide-react";

export default function UnitDetailsModal({
  details,
  onClose,
}: {
  details: UnitDetails;
  onClose: () => void;
}) {
  const [photo, setPhoto] = useState(0);

  return (
    <Modal title={details.name} onClose={onClose} size="xl">
      <div className="grid gap-4 sm:gap-6 md:grid-cols-2">
        <div>
          {details.images.length ? (
            <>
              <div className="relative overflow-hidden rounded-2xl bg-slate-100 shadow-inner">
                <SmartImage
                  src={details.images[photo]}
                  alt={`${details.name}, image ${photo + 1}`}
                  widthHint={960}
                  priority
                  wrapperClassName="relative block aspect-[4/3] w-full overflow-hidden rounded-2xl bg-slate-100"
                  className="h-full w-full object-cover transition-opacity duration-300"
                />
                {details.images.length > 1 && (
                  <div className="absolute inset-x-2.5 top-1/2 flex -translate-y-1/2 justify-between">
                    <button
                      aria-label="Previous image"
                      onClick={() =>
                        setPhoto((photo + details.images.length - 1) % details.images.length)
                      }
                      className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full bg-white/90 text-slate-800 shadow-md backdrop-blur-xs transition hover:bg-white outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] active:scale-95"
                    >
                      <ChevronLeft className="h-4 w-4 sm:h-5 sm:w-5" />
                      <span className="sr-only">Previous</span>
                    </button>
                    <button
                      aria-label="Next image"
                      onClick={() => setPhoto((photo + 1) % details.images.length)}
                      className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full bg-white/90 text-slate-800 shadow-md backdrop-blur-xs transition hover:bg-white outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] active:scale-95"
                    >
                      <ChevronRight className="h-4 w-4 sm:h-5 sm:w-5" />
                      <span className="sr-only">Next</span>
                    </button>
                  </div>
                )}
              </div>
              <div className="mt-2.5 flex gap-2 overflow-x-auto pb-1 sm:flex-wrap max-w-full">
                {details.images.map((url, index) => (
                  <button
                    key={`${url}:${index}`}
                    aria-label={`View image ${index + 1}`}
                    aria-pressed={photo === index}
                    onClick={() => setPhoto(index)}
                    className={`shrink-0 overflow-hidden rounded-xl border-2 p-0.5 transition outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] ${
                      photo === index
                        ? "border-[#1b2e4b] ring-2 ring-[#1b2e4b]/20"
                        : "border-transparent hover:border-slate-300"
                    }`}
                  >
                    <img
                      src={url}
                      alt=""
                      className="h-12 w-14 sm:h-14 sm:w-16 rounded-lg object-cover"
                    />
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="flex aspect-[4/3] items-center justify-center rounded-2xl bg-slate-100 text-sm text-slate-400">
              No unit photos added yet.
            </div>
          )}
        </div>
        <div className="space-y-4 sm:space-y-5 text-xs sm:text-sm leading-relaxed text-slate-700">
          <div className="flex flex-wrap gap-1.5" aria-label="Unit highlights">
            {details.roomSize && (
              <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700">
                {details.roomSize} m²
              </span>
            )}
            {details.amenities.slice(0, 6).map((item) => (
              <span
                key={item}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700"
              >
                {item}
              </span>
            ))}
          </div>
          {details.roomSize && (
            <p>
              <strong className="text-slate-900">Room size:</strong> {details.roomSize} m²
            </p>
          )}
          <p className="font-semibold text-slate-900">
            {details.bedrooms} bedrooms · {details.bathrooms} bathrooms
          </p>
          {details.bedDescription && (
            <p>
              <strong className="text-slate-900">Beds:</strong> {details.bedDescription}
            </p>
          )}
          <p className="whitespace-pre-wrap leading-relaxed text-slate-600">
            {details.description || "The host has not added a unit description yet."}
          </p>
          {[
            { title: "In your bathroom:", items: details.bathroomAmenities },
            { title: "Facilities:", items: details.amenities },
          ].map(
            (group) =>
              group.items.length > 0 && (
                <section key={group.title} className="border-t border-slate-100 pt-3">
                  <h3 className="font-bold text-slate-900">{group.title}</h3>
                  <ul className="mt-2.5 grid gap-x-5 gap-y-1.5 sm:grid-cols-2">
                    {group.items.map((item) => (
                      <li
                        key={item}
                        className="flex items-start gap-2 text-xs sm:text-sm text-slate-600"
                      >
                        <Check className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ),
          )}
          <p className="border-t border-slate-100 pt-3 text-xs text-slate-500">
            <strong className="text-slate-700">Smoking:</strong>{" "}
            {details.smoking === "allowed"
              ? "Allowed"
              : details.smoking === "not_allowed"
                ? "Not allowed"
                : "Not specified"}
          </p>
        </div>
      </div>
    </Modal>
  );
}
