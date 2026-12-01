"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
    AlertCircle,
    AlertTriangle,
    Award,
    BarChart3,
    CheckCircle2,
    Download,
    FileSpreadsheet,
    GraduationCap,
    Loader2,
    Printer,
    Search,
    SlidersHorizontal,
    TrendingUp,
    Trophy,
    Users,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
    BroadsheetMode,
    BroadsheetStudentRow,
    BroadsheetSubjectMeta,
    BroadsheetSubjectSummary,
    generateK12Broadsheet,
    getBroadsheetBootstrap,
    promoteEligibleStudentsFromBroadsheet,
} from "@/actions/k12-broadsheet";
import {
    downloadMasterBroadsheetExcel,
    downloadMasterBroadsheetPdf,
} from "@/lib/k12-broadsheet-export";
import { useBranch } from "@/providers/BranchProvider";
import { levelLabel } from "@/lib/levels";

export default function K12MasterBroadsheetPage() {
    const { branchBranding, activeUnit } = useBranch();

    const [loadingBoot, setLoadingBoot] = useState(true);
    const [bootError, setBootError] = useState<string | null>(null);
    const [isAdmin, setIsAdmin] = useState(false);

    const [units, setUnits] = useState<Array<{ id: number; name: string; code: string }>>([]);
    const [groups, setGroups] = useState<Array<{ id: number; unitId: number | null; name: string; level: number | null }>>([]);
    const [sessions, setSessions] = useState<Array<{ id: number; name: string; isCurrent: boolean | null }>>([]);

    // Filters
    const [selectedUnitId, setSelectedUnitId] = useState<number>(1);
    const [scope, setScope] = useState<"arm" | "level">("arm");
    const [selectedGroupId, setSelectedGroupId] = useState<number>(0);
    const [selectedLevel, setSelectedLevel] = useState<number>(7);
    const [selectedSessionId, setSelectedSessionId] = useState<number>(6);
    const [mode, setMode] = useState<BroadsheetMode>("1");
    const [displayMode, setDisplayMode] = useState<"total_grade" | "ca_exam_total">("total_grade");
    const [sortBy, setSortBy] = useState<"position" | "name" | "admission">("position");
    const [searchQuery, setSearchQuery] = useState("");
    const [showPosition, setShowPosition] = useState(true);

    // Promotion rules
    const [showRules, setShowRules] = useState(false);
    const [passMark, setPassMark] = useState(40);
    const [promoMinAvg, setPromoMinAvg] = useState(45);
    const [requireEngMath, setRequireEngMath] = useState(true);

    // Broadsheet data
    const [loadingSheet, setLoadingSheet] = useState(false);
    const [promoting, setPromoting] = useState(false);
    const [expandedStudentId, setExpandedStudentId] = useState<number | null>(null);
    const [showSubjectAnalytics, setShowSubjectAnalytics] = useState(false);
    const [sheet, setSheet] = useState<{
        meta: any;
        subjects: BroadsheetSubjectMeta[];
        rows: BroadsheetStudentRow[];
        subjectSummaries: BroadsheetSubjectSummary[];
        analytics: any;
    } | null>(null);

    // 1. Bootstrap
    useEffect(() => {
        let mounted = true;
        getBroadsheetBootstrap().then((res: any) => {
            if (!mounted) return;
            if (!res.success) {
                setBootError(res.error || "Unable to load broadsheet module.");
                setLoadingBoot(false);
                return;
            }
            setIsAdmin(Boolean(res.isAdmin));
            setUnits(res.units || []);
            setGroups(res.groups || []);
            setSessions(res.sessions || []);
            setSelectedSessionId(res.activeSessionId || 6);

            const defaultUnitId = activeUnit?.id || res.units?.[0]?.id || 1;
            setSelectedUnitId(defaultUnitId);
            const unitGroups = (res.groups || []).filter((g: any) => g.unitId === defaultUnitId);
            const firstGroup = unitGroups[0] || res.groups?.[0];
            if (firstGroup) {
                setSelectedGroupId(firstGroup.id);
                if (firstGroup.level !== null) setSelectedLevel(firstGroup.level);
            }
            setLoadingBoot(false);
        });
        return () => {
            mounted = false;
        };
    }, [activeUnit?.id]);

    const unitGroups = useMemo(
        () => groups.filter((g) => !selectedUnitId || g.unitId === selectedUnitId),
        [groups, selectedUnitId]
    );

    const availableLevels = useMemo(() => {
        const set = new Set<number>();
        unitGroups.forEach((g) => {
            if (g.level !== null && g.level !== undefined) set.add(g.level);
        });
        return Array.from(set).sort((a, b) => a - b);
    }, [unitGroups]);

    // Ensure selectedGroupId belongs to selectedUnitId
    useEffect(() => {
        if (unitGroups.length > 0 && !unitGroups.some((g) => g.id === selectedGroupId)) {
            setSelectedGroupId(unitGroups[0].id);
        }
        if (availableLevels.length > 0 && !availableLevels.includes(selectedLevel)) {
            setSelectedLevel(availableLevels[0]);
        }
    }, [unitGroups, availableLevels, selectedGroupId, selectedLevel]);

    // 2. Generate Broadsheet whenever selection changes
    useEffect(() => {
        if (loadingBoot || !selectedSessionId) return;
        if (scope === "arm" && !selectedGroupId) return;
        if (scope === "level" && selectedLevel === undefined) return;

        let mounted = true;
        setLoadingSheet(true);
        generateK12Broadsheet({
            unitId: selectedUnitId,
            scope,
            groupId: scope === "arm" ? selectedGroupId : undefined,
            level: scope === "level" ? selectedLevel : undefined,
            sessionId: selectedSessionId,
            mode,
            passMark,
            promoMinAvg,
            requireEngMath,
        }).then((res: any) => {
            if (!mounted) return;
            if (res.success) {
                setSheet(res);
            } else {
                toast.error(res.error || "Failed to generate broadsheet.");
                setSheet(null);
            }
            setLoadingSheet(false);
        });
        return () => {
            mounted = false;
        };
    }, [
        loadingBoot,
        selectedUnitId,
        scope,
        selectedGroupId,
        selectedLevel,
        selectedSessionId,
        mode,
        passMark,
        promoMinAvg,
        requireEngMath,
    ]);

    const sortedFilteredRows = useMemo(() => {
        if (!sheet?.rows) return [];
        const q = searchQuery.trim().toLowerCase();
        const filtered = q
            ? sheet.rows.filter(
                  (r) =>
                      r.name.toLowerCase().includes(q) ||
                      r.admissionNumber.toLowerCase().includes(q) ||
                      r.classArm.toLowerCase().includes(q)
              )
            : [...sheet.rows];

        if (sortBy === "position") {
            filtered.sort((a, b) => a.positionNum - b.positionNum || a.name.localeCompare(b.name));
        } else if (sortBy === "admission") {
            filtered.sort((a, b) => a.admissionNumber.localeCompare(b.admissionNumber));
        } else {
            filtered.sort((a, b) => a.name.localeCompare(b.name));
        }
        return filtered;
    }, [sheet?.rows, searchQuery, sortBy]);

    const summaryBySubject = useMemo(() => {
        const m = new Map<number, BroadsheetSubjectSummary>();
        (sheet?.subjectSummaries || []).forEach((s) => m.set(s.subjectId, s));
        return m;
    }, [sheet?.subjectSummaries]);

    function handleExportPdf() {
        if (!sheet) return;
        downloadMasterBroadsheetPdf({
            schoolName: branchBranding?.name || sheet.meta.unitName || "Minaret School",
            schoolMotto: branchBranding?.motto || "",
            scopeLabel: sheet.meta.scopeLabel,
            sessionName: sheet.meta.sessionName,
            mode,
            subjects: sheet.subjects,
            rows: sortedFilteredRows,
            subjectSummaries: sheet.subjectSummaries,
            displayMode,
            showPosition,
        });
        toast.success("Official Master Broadsheet PDF downloaded.");
    }

    function handleExportExcel() {
        if (!sheet) return;
        downloadMasterBroadsheetExcel({
            schoolName: branchBranding?.name || sheet.meta.unitName || "Minaret School",
            scopeLabel: sheet.meta.scopeLabel,
            sessionName: sheet.meta.sessionName,
            mode,
            subjects: sheet.subjects,
            rows: sortedFilteredRows,
            subjectSummaries: sheet.subjectSummaries,
        });
        toast.success("Multi-sheet Master Broadsheet Excel downloaded.");
    }

    async function handlePromoteEligible() {
        if (!sheet || !isAdmin) return;
        const eligibleIds = sheet.rows
            .filter((r) => r.promotionStatus === "Promoted" || r.promotionStatus === "Promoted on Trial")
            .map((r) => r.studentId);
        if (eligibleIds.length === 0) {
            toast.info("No students currently meet the promotion criteria on this broadsheet.");
            return;
        }
        const ok = window.confirm(
            `Promote ${eligibleIds.length} eligible student(s) (Promoted + Promoted on Trial) from ${sheet.meta.scopeLabel} to the next class level?`
        );
        if (!ok) return;

        setPromoting(true);
        const res = await promoteEligibleStudentsFromBroadsheet({
            studentIds: eligibleIds,
            currentLevel: sheet.meta.level || 7,
        });
        setPromoting(false);
        if (res.success) {
            toast.success(res.message || "Promotion completed!");
        } else {
            toast.error(res.error || "Promotion failed.");
        }
    }

    if (loadingBoot) {
        return (
            <div className="flex items-center justify-center min-h-[60vh] text-blue-700 gap-2 font-semibold">
                <Loader2 className="w-5 h-5 animate-spin" /> Loading Master Broadsheet...
            </div>
        );
    }

    if (bootError) {
        return (
            <div className="max-w-xl mx-auto mt-12 p-6 rounded-2xl bg-red-50 border border-red-200 text-red-800 flex items-center gap-3">
                <AlertCircle className="w-5 h-5 shrink-0" />
                <span className="text-sm font-medium">{bootError}</span>
            </div>
        );
    }

    const stats = sheet?.analytics;

    return (
        <div className="p-3 sm:p-5 lg:p-6 space-y-5 max-w-[100vw] overflow-x-hidden">
            {/* Header Banner */}
            <div className="rounded-3xl bg-gradient-to-r from-blue-950 via-blue-800 to-indigo-800 text-white p-5 sm:p-7 shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-sky-200 text-xs font-bold uppercase tracking-wider mb-1.5">
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        {branchBranding?.name || "Minaret School"} · Master Result Matrix
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                        Master Broadsheet
                    </h1>
                    <p className="text-xs sm:text-sm text-blue-100 mt-1 max-w-2xl">
                        Whole-class and combined-level result matrix with subject averages, grade distributions, promotion recommendations, and official PDF/Excel exports.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Link
                        href="/admin/k12/reports"
                        className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition-all"
                    >
                        Individual Report Cards
                    </Link>
                    <Button
                        type="button"
                        onClick={handleExportPdf}
                        disabled={!sheet || sortedFilteredRows.length === 0}
                        className="bg-white text-blue-950 hover:bg-sky-50 rounded-xl h-9 text-xs font-bold gap-1.5"
                    >
                        <Printer className="w-3.5 h-3.5" />
                        PDF Broadsheet
                    </Button>
                    <Button
                        type="button"
                        onClick={handleExportExcel}
                        disabled={!sheet || sortedFilteredRows.length === 0}
                        className="bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl h-9 text-xs font-bold gap-1.5"
                    >
                        <Download className="w-3.5 h-3.5" />
                        Excel (.xlsx)
                    </Button>
                </div>
            </div>

            {/* Filter Controls */}
            <Card className="rounded-2xl border-slate-200 shadow-sm">
                <CardContent className="p-4 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
                        {isAdmin && (
                            <div className="lg:col-span-2 space-y-1">
                                <Label className="text-xs font-bold text-slate-700">Branch</Label>
                                <select
                                    value={selectedUnitId}
                                    onChange={(e) => setSelectedUnitId(Number(e.target.value))}
                                    className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800"
                                >
                                    {units.map((u) => (
                                        <option key={u.id} value={u.id}>
                                            {u.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}

                        {isAdmin && (
                            <div className="lg:col-span-2 space-y-1">
                                <Label className="text-xs font-bold text-slate-700">Scope</Label>
                                <select
                                    value={scope}
                                    onChange={(e) => setScope(e.target.value as "arm" | "level")}
                                    className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800"
                                >
                                    <option value="arm">Single Class Arm</option>
                                    <option value="level">Whole Class Level</option>
                                </select>
                            </div>
                        )}

                        {scope === "arm" ? (
                            <div className="lg:col-span-2 space-y-1">
                                <Label className="text-xs font-bold text-slate-700">Class Arm</Label>
                                <select
                                    value={selectedGroupId}
                                    onChange={(e) => setSelectedGroupId(Number(e.target.value))}
                                    className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800"
                                >
                                    {unitGroups.length === 0 && <option value={0}>No Assigned Class</option>}
                                    {unitGroups.map((g) => (
                                        <option key={g.id} value={g.id}>
                                            {g.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        ) : (
                            <div className="lg:col-span-2 space-y-1">
                                <Label className="text-xs font-bold text-slate-700">Class Level</Label>
                                <select
                                    value={selectedLevel}
                                    onChange={(e) => setSelectedLevel(Number(e.target.value))}
                                    className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800"
                                >
                                    {availableLevels.map((lvl) => (
                                        <option key={lvl} value={lvl}>
                                            All {levelLabel(lvl, "k12")} Arms
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}

                        <div className="lg:col-span-2 space-y-1">
                            <Label className="text-xs font-bold text-slate-700">Session</Label>
                            <select
                                value={selectedSessionId}
                                onChange={(e) => setSelectedSessionId(Number(e.target.value))}
                                className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800"
                            >
                                {sessions.map((s) => (
                                    <option key={s.id} value={s.id}>
                                        {s.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="lg:col-span-2 space-y-1">
                            <Label className="text-xs font-bold text-slate-700">Broadsheet Mode</Label>
                            <select
                                value={mode}
                                onChange={(e) => setMode(e.target.value as BroadsheetMode)}
                                className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800"
                            >
                                <option value="1">1st Term</option>
                                <option value="2">2nd Term</option>
                                <option value="3">3rd Term</option>
                                <option value="annual">Annual Cumulative</option>
                            </select>
                        </div>

                        <div className="lg:col-span-2 space-y-1">
                            <Label className="text-xs font-bold text-slate-700">Search Student</Label>
                            <div className="relative">
                                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                <Input
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder="Name or Adm No..."
                                    className="h-10 pl-9 rounded-xl text-sm"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Secondary Display & Rules Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                        <div className="flex flex-wrap items-center gap-2">
                            <select
                                value={displayMode}
                                onChange={(e) => setDisplayMode(e.target.value as any)}
                                className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700"
                            >
                                <option value="total_grade">Cell View: Total + Grade</option>
                                <option value="ca_exam_total">Cell View: CA | Exam | Total</option>
                            </select>

                            <select
                                value={sortBy}
                                onChange={(e) => setSortBy(e.target.value as any)}
                                className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700"
                            >
                                <option value="position">Sort: By Position</option>
                                <option value="name">Sort: Alphabetical</option>
                                <option value="admission">Sort: Admission No.</option>
                            </select>

                            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 px-2">
                                <input
                                    type="checkbox"
                                    checked={showPosition}
                                    onChange={(e) => setShowPosition(e.target.checked)}
                                    className="rounded border-slate-300 text-blue-600"
                                />
                                Show Position
                            </label>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setShowSubjectAnalytics((v) => !v)}
                                className="h-8 rounded-lg text-xs font-semibold gap-1.5 border-blue-200 text-blue-700"
                            >
                                <BarChart3 className="w-3.5 h-3.5" />
                                {showSubjectAnalytics ? "Hide Subject Analytics" : "Subject Analytics (A1–F9)"}
                            </Button>

                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setShowRules((v) => !v)}
                                className="h-8 rounded-lg text-xs font-semibold gap-1.5"
                            >
                                <SlidersHorizontal className="w-3.5 h-3.5" />
                                Promotion Rules
                            </Button>

                            {isAdmin && mode === "annual" && sheet && (stats?.promotedCount || 0) + (stats?.trialCount || 0) > 0 && (
                                <Button
                                    type="button"
                                    onClick={handlePromoteEligible}
                                    disabled={promoting}
                                    className="h-8 rounded-lg text-xs font-bold gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                                >
                                    {promoting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <GraduationCap className="w-3.5 h-3.5" />}
                                    Promote Eligible ({(stats?.promotedCount || 0) + (stats?.trialCount || 0)})
                                </Button>
                            )}
                        </div>
                    </div>

                    {showRules && (
                        <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 flex flex-wrap items-center gap-4 text-xs">
                            <div className="flex items-center gap-2">
                                <span className="font-bold text-blue-950">Subject Pass Mark:</span>
                                <Input
                                    type="number"
                                    min={20}
                                    max={70}
                                    value={passMark}
                                    onChange={(e) => setPassMark(Number(e.target.value) || 40)}
                                    className="w-16 h-8 bg-white text-center font-bold"
                                />
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="font-bold text-blue-950">Min Promotion Avg (%):</span>
                                <Input
                                    type="number"
                                    min={30}
                                    max={80}
                                    value={promoMinAvg}
                                    onChange={(e) => setPromoMinAvg(Number(e.target.value) || 45)}
                                    className="w-16 h-8 bg-white text-center font-bold"
                                />
                            </div>
                            <label className="inline-flex items-center gap-2 font-bold text-blue-950 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={requireEngMath}
                                    onChange={(e) => setRequireEngMath(e.target.checked)}
                                    className="rounded border-blue-300 text-blue-700"
                                />
                                Require Pass in English &amp; Mathematics for Full Promotion
                            </label>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Analytics KPI Cards */}
            {stats && (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    <Card className="rounded-2xl border-blue-200/70 bg-gradient-to-br from-white to-blue-50/60">
                        <CardContent className="p-4 space-y-1">
                            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white flex items-center justify-center shadow-sm">
                                <Users className="w-4 h-4" />
                            </div>
                            <div className="text-[11px] font-bold uppercase text-slate-500 pt-1">Students</div>
                            <div className="text-xl font-extrabold text-slate-900">
                                {stats.scoredStudents} <span className="text-xs font-semibold text-slate-400">/ {stats.totalStudents}</span>
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="rounded-2xl border-sky-200/70 bg-gradient-to-br from-white to-sky-50/60">
                        <CardContent className="p-4 space-y-1">
                            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 text-white flex items-center justify-center shadow-sm">
                                <TrendingUp className="w-4 h-4" />
                            </div>
                            <div className="text-[11px] font-bold uppercase text-slate-500 pt-1">Class Average</div>
                            <div className="text-xl font-extrabold text-blue-950">{stats.classAverage}%</div>
                        </CardContent>
                    </Card>

                    <Card className="rounded-2xl border-emerald-200/70 bg-gradient-to-br from-white to-emerald-50/60">
                        <CardContent className="p-4 space-y-1">
                            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-sm">
                                <CheckCircle2 className="w-4 h-4" />
                            </div>
                            <div className="text-[11px] font-bold uppercase text-slate-500 pt-1">Pass Rate</div>
                            <div className="text-xl font-extrabold text-emerald-800">{stats.overallPassRate}%</div>
                        </CardContent>
                    </Card>

                    <Card className="rounded-2xl border-amber-200/70 bg-gradient-to-br from-white to-amber-50/60">
                        <CardContent className="p-4 space-y-1">
                            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center shadow-sm">
                                <Trophy className="w-4 h-4" />
                            </div>
                            <div className="text-[11px] font-bold uppercase text-slate-500 pt-1">Top Student</div>
                            <div className="text-xs font-extrabold text-slate-900 truncate">
                                {stats.topStudent ? `${stats.topStudent.name} (${stats.topStudent.average}%)` : "—"}
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="rounded-2xl border-indigo-200/70 bg-gradient-to-br from-white to-indigo-50/60">
                        <CardContent className="p-4 space-y-1">
                            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white flex items-center justify-center shadow-sm">
                                <Award className="w-4 h-4" />
                            </div>
                            <div className="text-[11px] font-bold uppercase text-slate-500 pt-1">Best Subject</div>
                            <div className="text-xs font-extrabold text-slate-900 truncate">
                                {stats.bestSubject ? `${stats.bestSubject.name} (${stats.bestSubject.average}%)` : "—"}
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="rounded-2xl border-rose-200/70 bg-gradient-to-br from-white to-rose-50/60">
                        <CardContent className="p-4 space-y-1">
                            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-rose-500 to-red-600 text-white flex items-center justify-center shadow-sm">
                                <AlertTriangle className="w-4 h-4" />
                            </div>
                            <div className="text-[11px] font-bold uppercase text-slate-500 pt-1">At-Risk / Repeat</div>
                            <div className="text-xl font-extrabold text-rose-700">{stats.atRiskCount}</div>
                        </CardContent>
                    </Card>
                </div>
            )}

            {/* Subject Analytics (A1–F9 Distribution) */}
            {showSubjectAnalytics && sheet && sheet.subjectSummaries.length > 0 && (
                <Card className="rounded-2xl border-blue-200 shadow-sm overflow-hidden">
                    <CardHeader className="py-3 px-4 bg-blue-50/70 border-b border-blue-100">
                        <CardTitle className="text-sm font-extrabold text-blue-950 flex items-center gap-2">
                            <BarChart3 className="w-4 h-4 text-blue-700" />
                            Subject Performance &amp; Grade Distribution (A1 – F9)
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="p-0 overflow-x-auto">
                        <table className="w-full border-collapse text-xs">
                            <thead>
                                <tr className="bg-slate-900 text-white text-[10px] font-bold uppercase">
                                    <th className="px-3 py-2 text-left">Subject</th>
                                    <th className="px-2 py-2 text-center">Sat</th>
                                    <th className="px-2 py-2 text-center">Avg %</th>
                                    <th className="px-2 py-2 text-center">High</th>
                                    <th className="px-2 py-2 text-center">Low</th>
                                    <th className="px-2 py-2 text-center">Pass %</th>
                                    {["A1", "B2", "B3", "C4", "C5", "C6", "D7", "E8", "F9"].map((g) => (
                                        <th key={g} className="px-2 py-2 text-center">{g}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {sheet.subjectSummaries.map((s) => (
                                    <tr key={s.subjectId} className="hover:bg-blue-50/40">
                                        <td className="px-3 py-2 font-bold text-slate-900 whitespace-nowrap">
                                            {s.name} <span className="text-[10px] text-slate-400 font-mono">({s.code})</span>
                                        </td>
                                        <td className="px-2 py-2 text-center font-semibold">{s.sat}</td>
                                        <td className="px-2 py-2 text-center font-extrabold text-blue-800">{s.average}%</td>
                                        <td className="px-2 py-2 text-center text-emerald-700 font-bold">{s.highest}</td>
                                        <td className="px-2 py-2 text-center text-rose-700 font-bold">{s.lowest}</td>
                                        <td className="px-2 py-2 text-center font-bold">{s.passRate}%</td>
                                        {["A1", "B2", "B3", "C4", "C5", "C6", "D7", "E8", "F9"].map((g) => (
                                            <td key={g} className="px-2 py-2 text-center text-slate-600">
                                                {s.gradeDist[g] || 0}
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </CardContent>
                </Card>
            )}

            {/* Master Broadsheet Content */}
            <Card className="rounded-2xl border-slate-200 shadow-sm overflow-hidden">
                <CardHeader className="py-3 px-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                        <CardTitle className="text-sm font-extrabold text-slate-900">
                            {sheet?.meta?.scopeLabel || "Class Broadsheet"} —{" "}
                            {mode === "annual"
                                ? "Annual Cumulative"
                                : mode === "1"
                                ? "1st Term"
                                : mode === "2"
                                ? "2nd Term"
                                : "3rd Term"}{" "}
                            ({sheet?.meta?.sessionName || ""})
                        </CardTitle>
                        <CardDescription className="text-[11px] text-slate-500">
                            Showing {sortedFilteredRows.length} student(s) × {sheet?.subjects?.length || 0} recorded subject(s)
                        </CardDescription>
                    </div>
                    {stats && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100">
                                Promoted: {stats.promotedCount}
                            </Badge>
                            <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100">
                                Trial: {stats.trialCount}
                            </Badge>
                            <Badge className="bg-rose-100 text-rose-800 hover:bg-rose-100">
                                Repeat: {stats.repeatCount}
                            </Badge>
                        </div>
                    )}
                </CardHeader>

                <CardContent className="p-0">
                    {loadingSheet ? (
                        <div className="flex items-center justify-center py-16 text-blue-700 gap-2 text-sm font-medium">
                            <Loader2 className="w-5 h-5 animate-spin" /> Collating Master Broadsheet...
                        </div>
                    ) : !sheet || sortedFilteredRows.length === 0 ? (
                        <div className="py-16 text-center text-slate-500 text-sm px-4">
                            No students found for this selection.
                        </div>
                    ) : (
                        <>
                            {/* Mobile Phone Card View (< md) */}
                            <div className="md:hidden divide-y divide-slate-200">
                                {sortedFilteredRows.map((row, idx) => {
                                    const isOpen = expandedStudentId === row.studentId;
                                    const statusBadge =
                                        row.promotionStatus === "Promoted"
                                            ? "bg-emerald-100 text-emerald-800"
                                            : row.promotionStatus === "Promoted on Trial"
                                            ? "bg-amber-100 text-amber-800"
                                            : row.promotionStatus === "Repeat"
                                            ? "bg-rose-100 text-rose-800"
                                            : "bg-slate-100 text-slate-600";

                                    return (
                                        <div key={row.studentId} className="p-3.5 bg-white">
                                            <button
                                                type="button"
                                                onClick={() => setExpandedStudentId(isOpen ? null : row.studentId)}
                                                className="w-full flex items-center justify-between gap-2 text-left"
                                            >
                                                <div className="min-w-0">
                                                    <div className="font-bold text-slate-900 text-sm truncate">
                                                        {idx + 1}. {row.name}
                                                    </div>
                                                    <div className="text-[11px] text-slate-500">
                                                        {row.admissionNumber} · {row.classArm} · {row.subjectsOffered} subj
                                                    </div>
                                                </div>
                                                <div className="flex flex-col items-end gap-1 shrink-0">
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="px-2 py-0.5 rounded-md bg-blue-100 text-blue-900 text-xs font-extrabold">
                                                            {row.average}%
                                                        </span>
                                                        {showPosition && row.position !== "—" && (
                                                            <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-bold">
                                                                {row.position}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${statusBadge}`}>
                                                        {row.promotionStatus}
                                                    </span>
                                                </div>
                                            </button>

                                            {isOpen && (
                                                <div className="mt-3 pt-3 border-t border-slate-100 space-y-2">
                                                    {sheet.subjects.length === 0 ? (
                                                        <p className="text-xs text-slate-500">No subject results recorded yet for this term.</p>
                                                    ) : (
                                                        <div className="grid grid-cols-2 gap-2">
                                                            {sheet.subjects.map((sub) => {
                                                                const cell = row.subjects[sub.id];
                                                                return (
                                                                    <div
                                                                        key={sub.id}
                                                                        className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 flex items-center justify-between text-xs"
                                                                    >
                                                                        <span className="font-semibold text-slate-700 truncate pr-1">
                                                                            {sub.shortCode}
                                                                        </span>
                                                                        {cell ? (
                                                                            <span
                                                                                className={`font-extrabold ${
                                                                                    cell.total >= 70
                                                                                        ? "text-emerald-700"
                                                                                        : cell.total >= passMark
                                                                                        ? "text-blue-800"
                                                                                        : "text-rose-700"
                                                                                }`}
                                                                            >
                                                                                {cell.total} ({cell.grade})
                                                                            </span>
                                                                        ) : (
                                                                            <span className="text-slate-400">—</span>
                                                                        )}
                                                                    </div>
                                                                );
                                                            })}
                                                        </div>
                                                    )}
                                                    <div className="flex items-center justify-between text-[11px] bg-blue-50 rounded-xl px-3 py-2 font-bold text-blue-950">
                                                        <span>Total: {row.totalScore} / {row.obtainable}</span>
                                                        <span>Passed: {row.passedCount} · Failed: {row.failedCount}</span>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>

                            {/* Desktop Master Broadsheet Matrix (>= md) */}
                            <div className="hidden md:block overflow-x-auto max-h-[70vh] overflow-y-auto">
                                <table className="w-full border-collapse text-xs">
                                    <thead className="sticky top-0 z-20">
                                        <tr className="bg-blue-950 text-white text-[10px] font-bold uppercase tracking-tight">
                                            <th className="sticky left-0 z-30 bg-blue-950 border border-blue-900 px-2 py-2.5 text-center w-9">
                                                S/N
                                            </th>
                                            <th className="sticky left-9 z-30 bg-blue-950 border border-blue-900 px-3 py-2.5 text-left min-w-[190px]">
                                                STUDENT NAME
                                            </th>
                                            <th className="border border-blue-900 px-1.5 py-2.5 text-center w-9">SEX</th>
                                            {scope === "level" && (
                                                <th className="border border-blue-900 px-2 py-2.5 text-center">ARM</th>
                                            )}
                                            {sheet.subjects.map((sub) => (
                                                <th
                                                    key={sub.id}
                                                    title={`${sub.name} (${sub.code})`}
                                                    className="border border-blue-900 px-2 py-2 text-center min-w-[64px]"
                                                >
                                                    <div>{sub.shortCode}</div>
                                                    <div className="text-[8px] font-normal text-sky-200 truncate max-w-[68px]">
                                                        {sub.name}
                                                    </div>
                                                </th>
                                            ))}
                                            <th className="border border-blue-900 px-2 py-2.5 text-center bg-sky-900">SUBJ</th>
                                            <th className="border border-blue-900 px-2 py-2.5 text-center bg-sky-900">TOTAL</th>
                                            <th className="border border-blue-900 px-2 py-2.5 text-center bg-blue-900">AVG %</th>
                                            {showPosition && (
                                                <th className="border border-blue-900 px-2 py-2.5 text-center bg-blue-900">POS</th>
                                            )}
                                            <th className="border border-blue-900 px-2 py-2.5 text-center bg-slate-900">P / F</th>
                                            <th className="border border-blue-900 px-2.5 py-2.5 text-center bg-slate-900 min-w-[110px]">
                                                STATUS
                                            </th>
                                        </tr>
                                    </thead>

                                    <tbody>
                                        {sortedFilteredRows.map((row, idx) => (
                                            <tr
                                                key={row.studentId}
                                                className={idx % 2 === 0 ? "bg-white hover:bg-blue-50/40" : "bg-slate-50/70 hover:bg-blue-50/40"}
                                            >
                                                <td className="sticky left-0 z-10 bg-inherit border border-slate-200 px-2 py-1.5 text-center font-bold text-slate-500">
                                                    {idx + 1}
                                                </td>
                                                <td className="sticky left-9 z-10 bg-inherit border border-slate-200 px-3 py-1.5 text-left">
                                                    <div className="font-bold text-slate-900 whitespace-nowrap">{row.name}</div>
                                                    <div className="text-[10px] text-slate-400">{row.admissionNumber}</div>
                                                </td>
                                                <td className="border border-slate-200 px-1.5 py-1.5 text-center font-semibold text-slate-600">
                                                    {row.gender}
                                                </td>
                                                {scope === "level" && (
                                                    <td className="border border-slate-200 px-2 py-1.5 text-center text-[11px] font-bold text-blue-800 whitespace-nowrap">
                                                        {row.classArm}
                                                    </td>
                                                )}
                                                {sheet.subjects.map((sub) => {
                                                    const cell = row.subjects[sub.id];
                                                    if (!cell) {
                                                        return (
                                                            <td key={sub.id} className="border border-slate-200 px-1.5 py-1.5 text-center text-slate-300">
                                                                —
                                                            </td>
                                                        );
                                                    }
                                                    const colorCls =
                                                        cell.total >= 75
                                                            ? "bg-emerald-50/70 text-emerald-900"
                                                            : cell.total >= passMark
                                                            ? "text-slate-900"
                                                            : "bg-rose-50/80 text-rose-800";
                                                    return (
                                                        <td key={sub.id} className={`border border-slate-200 px-1.5 py-1 text-center ${colorCls}`}>
                                                            {displayMode === "ca_exam_total" ? (
                                                                <div className="leading-tight">
                                                                    <div className="text-[9px] text-slate-500">
                                                                        {cell.ca} | {cell.exam}
                                                                    </div>
                                                                    <div className="font-extrabold">{cell.total}</div>
                                                                </div>
                                                            ) : (
                                                                <div className="leading-tight">
                                                                    <div className="font-extrabold">{cell.total}</div>
                                                                    <div className="text-[9px] font-bold opacity-75">{cell.grade}</div>
                                                                </div>
                                                            )}
                                                        </td>
                                                    );
                                                })}

                                                <td className="border border-slate-200 px-2 py-1.5 text-center font-bold bg-sky-50/60">
                                                    {row.subjectsOffered}
                                                </td>
                                                <td className="border border-slate-200 px-2 py-1.5 text-center font-extrabold bg-sky-50">
                                                    {row.subjectsOffered > 0 ? row.totalScore : "—"}
                                                </td>
                                                <td className="border border-slate-200 px-2 py-1.5 text-center font-black bg-blue-100/70 text-blue-950">
                                                    {row.subjectsOffered > 0 ? `${row.average}%` : "—"}
                                                </td>
                                                {showPosition && (
                                                    <td className="border border-slate-200 px-2 py-1.5 text-center font-extrabold text-slate-800">
                                                        {row.position}
                                                    </td>
                                                )}
                                                <td className="border border-slate-200 px-2 py-1.5 text-center text-[11px] font-bold">
                                                    <span className="text-emerald-700">{row.passedCount}</span>
                                                    <span className="text-slate-400"> / </span>
                                                    <span className="text-rose-700">{row.failedCount}</span>
                                                </td>
                                                <td className="border border-slate-200 px-2 py-1.5 text-center">
                                                    <span
                                                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${
                                                            row.promotionStatus === "Promoted"
                                                                ? "bg-emerald-100 text-emerald-800"
                                                                : row.promotionStatus === "Promoted on Trial"
                                                                ? "bg-amber-100 text-amber-800"
                                                                : row.promotionStatus === "Repeat"
                                                                ? "bg-rose-100 text-rose-800"
                                                                : "bg-slate-100 text-slate-500"
                                                        }`}
                                                    >
                                                        {row.promotionStatus}
                                                    </span>
                                                </td>
                                            </tr>
                                        ))}

                                        {/* Bottom Subject Summary Rows */}
                                        {sheet.subjects.length > 0 && (
                                            <>
                                                {[
                                                    { label: "SUBJECT AVERAGE (%)", getVal: (s?: BroadsheetSubjectSummary) => (s && s.sat > 0 ? `${s.average}%` : "—") },
                                                    { label: "HIGHEST SCORE", getVal: (s?: BroadsheetSubjectSummary) => (s && s.sat > 0 ? String(s.highest) : "—") },
                                                    { label: "LOWEST SCORE", getVal: (s?: BroadsheetSubjectSummary) => (s && s.sat > 0 ? String(s.lowest) : "—") },
                                                    { label: "PASS RATE (%)", getVal: (s?: BroadsheetSubjectSummary) => (s && s.sat > 0 ? `${s.passRate}%` : "—") },
                                                ].map((sr) => (
                                                    <tr key={sr.label} className="bg-blue-50 font-extrabold text-blue-950">
                                                        <td className="sticky left-0 z-10 bg-blue-100 border border-blue-200 px-2 py-1.5" />
                                                        <td className="sticky left-9 z-10 bg-blue-100 border border-blue-200 px-3 py-1.5 text-[10px] uppercase tracking-wider">
                                                            {sr.label}
                                                        </td>
                                                        <td className="border border-blue-200" />
                                                        {scope === "level" && <td className="border border-blue-200" />}
                                                        {sheet.subjects.map((sub) => (
                                                            <td key={sub.id} className="border border-blue-200 px-1.5 py-1.5 text-center">
                                                                {sr.getVal(summaryBySubject.get(sub.id))}
                                                            </td>
                                                        ))}
                                                        <td colSpan={showPosition ? 6 : 5} className="border border-blue-200" />
                                                    </tr>
                                                ))}
                                            </>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
