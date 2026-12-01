"use client";

import { useBranch } from "@/providers/BranchProvider";
import { AlertTriangle, Calendar, Clock, Sparkles } from "lucide-react";

function formatShortDate(iso: string): string {
    if (!iso) return "Not set";
    const d = new Date(`${iso}T00:00:00`);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });
}

export function BranchActivityBanner() {
    const { branchSettings, branchBranding } = useBranch();
    const cal = branchSettings?.calendar;
    if (!cal) return null;

    const hasAnyDate =
        cal.resumptionDate || cal.vacationDate || cal.nextTermBegins || cal.recordingDeadlineDate;
    if (!hasAnyDate) return null;

    let daysLeft: number | null = null;
    if (cal.recordingDeadlineDate) {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const deadline = new Date(`${cal.recordingDeadlineDate}T00:00:00`);
        if (!Number.isNaN(deadline.getTime())) {
            daysLeft = Math.ceil((deadline.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        }
    }

    const isPast = daysLeft !== null && daysLeft < 0;
    const isUrgent = daysLeft !== null && daysLeft >= 0 && daysLeft <= 3;

    const deadlineChipClass = isPast
        ? "bg-rose-600 text-white"
        : isUrgent
        ? "bg-amber-500 text-slate-950"
        : "bg-blue-700 text-white";

    return (
        <div
            className={`rounded-2xl border p-3.5 sm:p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                isPast
                    ? "bg-rose-50/90 border-rose-200"
                    : isUrgent
                    ? "bg-amber-50/90 border-amber-200"
                    : "bg-gradient-to-r from-blue-50 via-sky-50/70 to-white border-blue-200"
            }`}
        >
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
                <div className="flex items-center gap-1.5 font-extrabold text-blue-950">
                    <Calendar className="w-4 h-4 text-blue-700 shrink-0" />
                    <span>{branchBranding.name} Calendar</span>
                </div>

                {cal.resumptionDate && (
                    <span className="text-slate-700">
                        <strong className="text-slate-900">Resumption:</strong> {formatShortDate(cal.resumptionDate)}
                    </span>
                )}
                {cal.vacationDate && (
                    <span className="text-slate-700">
                        <strong className="text-slate-900">Vacation:</strong> {formatShortDate(cal.vacationDate)}
                    </span>
                )}
                {cal.nextTermBegins && (
                    <span className="text-slate-700">
                        <strong className="text-slate-900">Next Term:</strong> {formatShortDate(cal.nextTermBegins)}
                    </span>
                )}
            </div>

            {cal.recordingDeadlineDate && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold shadow-sm ${deadlineChipClass}`}
                    >
                        {isPast || isUrgent ? (
                            <AlertTriangle className="w-3.5 h-3.5" />
                        ) : (
                            <Clock className="w-3.5 h-3.5" />
                        )}
                        Recording Deadline: {formatShortDate(cal.recordingDeadlineDate)}
                        {daysLeft !== null && (
                            <span className="opacity-90">
                                {isPast
                                    ? ` (${Math.abs(daysLeft)}d overdue)`
                                    : daysLeft === 0
                                    ? " (Today!)"
                                    : ` (${daysLeft}d left)`}
                            </span>
                        )}
                    </span>
                    {cal.recordingDeadlineNote && (
                        <span className="text-[11px] font-medium text-slate-600 hidden xl:inline-flex items-center gap-1">
                            <Sparkles className="w-3 h-3 text-blue-600" />
                            {cal.recordingDeadlineNote}
                        </span>
                    )}
                </div>
            )}
        </div>
    );
}
