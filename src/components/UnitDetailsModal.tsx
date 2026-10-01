import { useState } from "react";
import { Modal } from "./Modal";
import type { UnitDetails } from "../../functions/src/domain/unitDetails";

export default function UnitDetailsModal({
  details,
  onClose,
}: {
  details: UnitDetails;
  onClose: () => void;
}) {
  const [photo, setPhoto] = useState(0);
  return (
    <Modal title={details.name} onClose={onClose} wide>
      <div className="grid gap-6 md:grid-cols-2">
        <div>
          {details.images.length ? (
            <>
              <div className="relative">
                <img
                  src={details.images[photo]}
                  alt={`${details.name}, image ${photo + 1}`}
                  className="aspect-[4/3] w-full rounded-xl object-cover"
                />
                {details.images.length > 1 && (
                  <div className="absolute inset-x-3 top-1/2 flex justify-between">
                    <button
                      aria-label="Previous image"
                      onClick={() =>
                        setPhoto((photo + details.images.length - 1) % details.images.length)
                      }
                      className="rounded-full bg-white p-3 shadow"
                    >
                      Previous
                    </button>
                    <button
                      aria-label="Next image"
                      onClick={() => setPhoto((photo + 1) % details.images.length)}
                      className="rounded-full bg-white p-3 shadow"
                    >
                      Next
                    </button>
                  </div>
                )}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {details.images.map((url, index) => (
                  <button
                    key={`${url}:${index}`}
                    aria-label={`View image ${index + 1}`}
                    aria-pressed={photo === index}
                    onClick={() => setPhoto(index)}
                    className={`rounded-lg border-2 p-0.5 ${photo === index ? "border-[var(--color-navy)]" : "border-transparent"}`}
                  >
                    <img src={url} alt="" className="h-14 w-16 rounded object-cover" />
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="flex aspect-[4/3] items-center justify-center rounded-xl bg-[var(--color-surface)] text-sm">
              No unit photos added yet.
            </div>
          )}
        </div>
        <div className="space-y-5 text-sm leading-6">
          <div className="flex flex-wrap gap-1.5" aria-label="Unit highlights">
            {details.roomSize && (
              <span className="rounded border border-[var(--color-border-strong)] px-2 py-0.5 text-xs">
                {details.roomSize} m²
              </span>
            )}
            {details.amenities.slice(0, 6).map((item) => (
              <span
                key={item}
                className="rounded border border-[var(--color-border-strong)] px-2 py-0.5 text-xs"
              >
                {item}
              </span>
            ))}
          </div>
          {details.roomSize && (
            <p>
              <strong>Room size:</strong> {details.roomSize} m²
            </p>
          )}
          <p>
            {details.bedrooms} bedrooms · {details.bathrooms} bathrooms
          </p>
          {details.bedDescription && (
            <p>
              <strong>Beds:</strong> {details.bedDescription}
            </p>
          )}
          <p className="whitespace-pre-wrap">
            {details.description || "The host has not added a unit description yet."}
          </p>
          {[
            { title: "In your bathroom:", items: details.bathroomAmenities },
            { title: "Facilities:", items: details.amenities },
          ].map(
            (group) =>
              group.items.length > 0 && (
                <section key={group.title}>
                  <h3 className="font-semibold">{group.title}</h3>
                  <ul className="mt-3 grid gap-x-5 gap-y-1 sm:grid-cols-2">
                    {group.items.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <span aria-hidden="true">✓</span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ),
          )}
          <p>
            <strong>Smoking:</strong>{" "}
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
