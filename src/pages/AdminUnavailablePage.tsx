import { AlertCircle, Clock } from "lucide-react";

export function AdminUnavailablePage({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center rounded-md bg-amber-50 px-2 py-0.5 text-xs font-semibold uppercase tracking-wider text-amber-800 border border-amber-200/80">
            Roadmap Milestone
          </span>
          <span className="text-xs text-slate-400">·</span>
          <span className="text-xs font-medium text-slate-500">Upcoming Module</span>
        </div>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          {title}
        </h1>
      </div>

      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center shadow-xs">
        <Clock className="mx-auto h-8 w-8 text-slate-400" />
        <h2 className="mt-3 text-sm font-bold text-slate-900">
          Secured workflow not configured yet
        </h2>
        <p className="mt-1.5 max-w-md mx-auto text-xs leading-relaxed text-slate-500">
          {detail}
        </p>
      </div>
    </div>
  );
}

export default AdminUnavailablePage;
