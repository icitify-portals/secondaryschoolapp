"use client";

import { useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import { useBranch } from "@/providers/BranchProvider";
import { updateUnitEnvironmentSettings } from "@/actions/institutional_units";
import { AlertTriangle, Calendar, Clock, Pencil, Save, Sparkles, X, Settings } from "lucide-react";

const ADMIN_ROLES = new Set(["admin", "superadmin", "super_admin", "registrar", "dvc", "icitify_dev"]);

function formatShortDate(iso: string): string {
    if (!iso) return "Not set";
    const d = new Date(`${iso}T00:00:00`);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });
}

export function BranchActivityBanner() {
    const { data: session } = useSession();
    const { activeUnit, branchSettings, branchBranding, refreshUnits } = useBranch();
    const cal = branchSettings?.calendar;

    const userRole = String((session?.user as any)?.role || "").toLowerCase();
    const isAdmin = ADMIN_ROLES.has(userRole);

    const [editing, setEditing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [deadlineDate, setDeadlineDate] = useState("");
    const [deadlineNote, setDeadlineNote] = useState("");
    const [lockAfter, setLockAfter] = useState(false);

    if (!cal) return null;

    const hasAnyDate =
        cal.resumptionDate || cal.vacationDate || cal.nextTermBegins || cal.recordingDeadlineDate;
    if (!hasAnyDate && !isAdmin) return null;

    const openEditor = () => {
        setDeadlineDate(cal.recordingDeadlineDate || "");
        setDeadlineNote(cal.recordingDeadlineNote || "");
        setLockAfter(Boolean(cal.lockRecordingAfterDeadline));
        setEditing(true);
    };

    const handleSaveDeadline = async () => {
        if (!activeUnit?.id) {
            toast.error("No active school branch selected.");
            return;
        }
        if (!deadlineDate) {
            toast.error("Please select a recording deadline date.");
            return;
        }
        setSaving(true);
        try {
            const res = await updateUnitEnvironmentSettings(activeUnit.id, {
                calendar: {
                    ...cal,
                    recordingDeadlineDate: deadlineDate,
                    recordingDeadlineNote: deadlineNote.trim(),
                    lockRecordingAfterDeadline: lockAfter,
                },
            });
            if (res.success) {
                toast.success(`Recording deadline updated to ${formatShortDate(deadlineDate)}.`);
                setEditing(false);
                await refreshUnits();
            } else {
                toast.error(res.error || "Failed to update recording deadline.");
            }
        } catch (err: any) {
            toast.error(err?.message || "Failed to update recording deadline.");
        } finally {
            setSaving(false);
        }
    };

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
        <>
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

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {cal.recordingDeadlineDate && (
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
                    )}
                    {cal.recordingDeadlineNote && (
                        <span className="text-[11px] font-medium text-slate-600 hidden xl:inline-flex items-center gap-1">
                            <Sparkles className="w-3 h-3 text-blue-600" />
                            {cal.recordingDeadlineNote}
                        </span>
                    )}
                    {isAdmin && (
                        <button
                            type="button"
                            onClick={openEditor}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold bg-white border border-blue-200 text-blue-800 hover:bg-blue-50 transition-colors shadow-sm"
                            title="Edit Recording Deadline"
                        >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>{cal.recordingDeadlineDate ? "Edit Deadline" : "Set Deadline"}</span>
                        </button>
                    )}
                </div>
            </div>

            {editing && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4">
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden">
                        <div className="px-5 py-4 bg-gradient-to-r from-blue-900 to-blue-800 text-white flex items-center justify-between">
                            <div>
                                <h3 className="text-sm font-black uppercase tracking-wider">Edit Recording Deadline</h3>
                                <p className="text-[11px] text-blue-200">{branchBranding.name}</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setEditing(false)}
                                className="p-1 rounded-lg hover:bg-white/10 text-white/80 hover:text-white"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="p-5 space-y-4">
                            <div className="space-y-1.5">
                                <label className="block text-xs font-bold text-slate-700">
                                    Recording Deadline Date (Teachers)
                                </label>
                                <input
                                    type="date"
                                    value={deadlineDate}
                                    onChange={(e) => setDeadlineDate(e.target.value)}
                                    className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                                />
                            </div>

                            <div className="space-y-1.5">
                                <label className="block text-xs font-bold text-slate-700">
                                    Deadline Notice for Teachers
                                </label>
                                <input
                                    type="text"
                                    value={deadlineNote}
                                    onChange={(e) => setDeadlineNote(e.target.value)}
                                    placeholder="e.g. All C.A. Sheets & Exam scores must be recorded before the deadline."
                                    className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
                                />
                            </div>

                            <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={lockAfter}
                                    onChange={(e) => setLockAfter(e.target.checked)}
                                    className="rounded border-slate-300 text-blue-700"
                                />
                                <span className="text-xs font-bold text-slate-800">
                                    Auto-lock score entry after deadline
                                </span>
                            </label>
                        </div>

                        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
                            <Link
                                href="/admin/settings/units"
                                className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-blue-700"
                                onClick={() => setEditing(false)}
                            >
                                <Settings className="w-3.5 h-3.5" />
                                Full Calendar Settings
                            </Link>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setEditing(false)}
                                    className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-200/70"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    disabled={saving}
                                    onClick={handleSaveDeadline}
                                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold bg-blue-700 hover:bg-blue-800 text-white disabled:opacity-60 shadow-sm"
                                >
                                    <Save className="w-3.5 h-3.5" />
                                    {saving ? "Saving..." : "Save Deadline"}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
