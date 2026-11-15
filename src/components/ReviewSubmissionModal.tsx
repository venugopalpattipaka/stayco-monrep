import { useState } from "react";
import { Modal } from "./Modal";
import { submitGuestReview } from "@/services/reviewService";
import { Loader2, Star, Sparkles, Check } from "lucide-react";
import { toast } from "sonner";

interface ReviewSubmissionModalProps {
  bookingId: string;
  propertyId: string;
  propertyName: string;
  userId: string;
  userName?: string;
  onClose: () => void;
  onSuccess: () => void;
}

const categoryNames = [
  "Cleanliness",
  "Comfort",
  "Location",
  "Facilities",
  "Staff",
  "Value for money",
] as const;

const availableTopics = ["Cleanliness", "Room", "Breakfast", "Location", "Comfort"];

export function ReviewSubmissionModal({
  bookingId,
  propertyId,
  propertyName,
  userId,
  userName = "Guest",
  onClose,
  onSuccess,
}: ReviewSubmissionModalProps) {
  const [overallScore, setOverallScore] = useState<number>(10);
  const [categories, setCategories] = useState<Record<string, number>>({
    Cleanliness: 10,
    Comfort: 10,
    Location: 10,
    Facilities: 9,
    Staff: 10,
    "Value for money": 9,
  });
  const [selectedTopics, setSelectedTopics] = useState<string[]>([
    "Cleanliness",
    "Location",
    "Comfort",
  ]);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleTopic = (topic: string) => {
    setSelectedTopics((prev) =>
      prev.includes(topic) ? prev.filter((t) => t !== topic) : [...prev, topic],
    );
  };

  const handleCategoryChange = (cat: string, value: number) => {
    setCategories((prev) => ({ ...prev, [cat]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!comment.trim() || comment.trim().length < 10) {
      setError("Please write at least 10 characters describing your experience.");
      return;
    }

    try {
      setSubmitting(true);
      setError(null);
      await submitGuestReview(userId, {
        bookingId,
        propertyId,
        score: overallScore,
        text: comment.trim(),
        categories,
        topics: selectedTopics,
        authorName: userName,
      });

      toast.success("Thank you! Your review has been submitted successfully.");
      onSuccess();
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to submit review.";
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal title={`Rate your stay at ${propertyName}`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-6 pt-1 text-slate-800">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-medium text-rose-800">
            {error}
          </div>
        )}

        {/* Overall Score */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
            Overall Experience (Score out of 10)
          </label>
          <div className="mt-2.5 flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#1b2e4b] text-base font-bold text-white shadow-xs">
              {overallScore}
            </span>
            <input
              type="range"
              min="1"
              max="10"
              step="1"
              value={overallScore}
              onChange={(e) => setOverallScore(Number(e.target.value))}
              className="h-2 w-full cursor-pointer rounded-lg bg-slate-200 accent-[#1b2e4b]"
            />
            <span className="shrink-0 text-xs font-semibold text-slate-600">
              {overallScore >= 9
                ? "Exceptional"
                : overallScore >= 8
                  ? "Very Good"
                  : overallScore >= 7
                    ? "Good"
                    : "Satisfactory"}
            </span>
          </div>
        </div>

        {/* Category Breakdown */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
            Category Ratings
          </label>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {categoryNames.map((cat) => (
              <div
                key={cat}
                className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/60 p-2.5"
              >
                <span className="text-xs font-medium text-slate-700">{cat}</span>
                <select
                  value={categories[cat] || 10}
                  onChange={(e) => handleCategoryChange(cat, Number(e.target.value))}
                  className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-bold text-slate-800 outline-none focus:border-[#1b2e4b]"
                >
                  {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((val) => (
                    <option key={val} value={val}>
                      {val} / 10
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>

        {/* Topics Highlights */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
            What stood out about your stay?
          </label>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {availableTopics.map((topic) => {
              const selected = selectedTopics.includes(topic);
              return (
                <button
                  key={topic}
                  type="button"
                  onClick={() => toggleTopic(topic)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    selected
                      ? "bg-[#1b2e4b] text-white shadow-2xs"
                      : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {selected && <Check className="h-3 w-3" />}
                  <span>{topic}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Comments Box */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
            Review Description
          </label>
          <textarea
            rows={4}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Share details of your stay, room comfort, hospitality, food, or tips for future guests..."
            className="mt-2 w-full rounded-2xl border border-slate-300 p-3.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#1b2e4b] focus:ring-2 focus:ring-[#1b2e4b]/10"
          />
          <p className="mt-1 text-right text-[11px] text-slate-400">
            {comment.length} / 1000 characters (minimum 10)
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || comment.trim().length < 10}
            className="inline-flex items-center gap-2 rounded-xl bg-[#1b2e4b] px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#243d64] disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Submitting...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4 text-amber-300" />
                <span>Submit Guest Review</span>
              </>
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
}

