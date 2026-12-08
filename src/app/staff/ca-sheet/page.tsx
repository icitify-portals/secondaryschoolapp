"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import {
    AlertCircle,
    BookOpen,
    Calculator,
    CheckCircle2,
    Download,
    FileSpreadsheet,
    Loader2,
    Lock,
    Printer,
    RefreshCw,
    Save,
    Search,
    Settings2,
    Upload,
    UserCheck,
    Users,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { viewableAssetUrl } from "@/lib/assets";
import {
    CaSheetMaxConfig,
    CaSheetRowInput,
    DEFAULT_CA_SHEET_MAX,
    clampScore,
    computeAndRankCaSheet,
    getActivityMaxTotal,
} from "@/lib/ca-sheet-types";
import {
    ClassAffectiveRow,
    getCaSheetData,
    getClassAffectiveCaData,
    getTeacherCaSheetContext,
    saveCaSheetEntries,
    saveClassAffectiveCa,
    syncAttendanceToCaSheet,
} from "@/actions/ca-sheet";
import { downloadCaSheetPdf } from "@/lib/ca-sheet-pdf";
import { useBranch } from "@/providers/BranchProvider";
import { BranchActivityBanner } from "@/components/BranchActivityBanner";

type NumericField = Exclude<keyof CaSheetRowInput, "studentId" | "studentName" | "admissionNumber" | "remarks">;

const CLASS_TEACHER_FIELDS = new Set<NumericField>([
    "neatness",
    "attitude",
    "excursion",
    "fieldTrip",
]);

const ACTIVITY_FIELDS: Array<{
    key: NumericField;
    label: string;
    short: string;
    group?: "cw" | "ass";
    owner: "subject" | "class";
}> = [
    { key: "quiz", label: "Quiz / Oral / Debate / Interview", short: "QUIZ", owner: "subject" },
    { key: "practical", label: "Practical", short: "PRAC", owner: "subject" },
    { key: "creativity", label: "Creativity & Project", short: "CREAT", owner: "subject" },
    { key: "attendance", label: "Attendance", short: "ATT", owner: "subject" },
    { key: "cw1", label: "Class-Work 1", short: "CW1", group: "cw", owner: "subject" },
    { key: "cw2", label: "Class-Work 2", short: "CW2", group: "cw", owner: "subject" },
    { key: "cw3", label: "Class-Work 3", short: "CW3", group: "cw", owner: "subject" },
    { key: "cw4", label: "Class-Work 4", short: "CW4", group: "cw", owner: "subject" },
    { key: "ass1", label: "Assignment 1", short: "AS1", group: "ass", owner: "subject" },
    { key: "ass2", label: "Assignment 2", short: "AS2", group: "ass", owner: "subject" },
    { key: "ass3", label: "Assignment 3", short: "AS3", group: "ass", owner: "subject" },
    { key: "ass4", label: "Assignment 4", short: "AS4", group: "ass", owner: "subject" },
    { key: "neatness", label: "Neatness (Class Teacher)", short: "NEAT", owner: "class" },
    { key: "attitude", label: "Attitude (Class Teacher)", short: "ATTI", owner: "class" },
    { key: "excursion", label: "Excursion (Class Teacher)", short: "EXCR", owner: "class" },
    { key: "fieldTrip", label: "Field Trip (Class Teacher)", short: "F.TRP", owner: "class" },
];

type AffectiveField = "neatness" | "attitude" | "excursion" | "fieldTrip";
const AFFECTIVE_COLS: Array<{ key: AffectiveField; label: string; max: number }> = [
    { key: "neatness", label: "Neatness", max: 5 },
    { key: "attitude", label: "Attitude", max: 5 },
    { key: "excursion", label: "Excursion", max: 5 },
    { key: "fieldTrip", label: "Field Trip", max: 5 },
];

function TeacherCaSheetPageContent() {
    const searchParams = useSearchParams();
    const urlGroupId = Number(searchParams.get("groupId") || 0);
    const urlCourseId = Number(searchParams.get("courseId") || 0);
    const { branchBranding } = useBranch();
    const [activeMode, setActiveMode] = useState<"subject" | "class_teacher">("subject");
    const [loadingCtx, setLoadingCtx] = useState(true);
    const [ctxError, setCtxError] = useState<string | null>(null);
    const [isAdmin, setIsAdmin] = useState(false);
    const [sessions, setSessions] = useState<Array<{ id: number; name: string }>>([]);
    const [assignedPairs, setAssignedPairs] = useState<
        Array<{
            courseId: number;
            courseCode: string;
            courseName: string;
            groupId: number;
            groupName: string;
            studentCount?: number;
            recordedCount?: number;
        }>
    >([]);
    const [classTeacherGroups, setClassTeacherGroups] = useState<
        Array<{ id: number; name: string; level: number | null }>
    >([]);
    const [allGroups, setAllGroups] = useState<Array<{ id: number; name: string; level: number | null }>>([]);
    const [allSubjects, setAllSubjects] = useState<Array<{ id: number; code: string; name: string }>>([]);

    // Active selection
    const [selectedGroupId, setSelectedGroupId] = useState<number>(0);
    const [selectedCourseId, setSelectedCourseId] = useState<number>(0);
    const [selectedSessionId, setSelectedSessionId] = useState<number>(6);
    const [selectedTerm, setSelectedTerm] = useState<number>(1);
    const [showAllPicker, setShowAllPicker] = useState(false);

    // Subject Sheet state
    const [loadingSheet, setLoadingSheet] = useState(false);
    const [saving, setSaving] = useState(false);
    const [syncingAtt, setSyncingAtt] = useState(false);
    const [dirty, setDirty] = useState(false);
    const [showConfig, setShowConfig] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const [expandedStudentId, setExpandedStudentId] = useState<number | null>(null);
    const [canEditAffectiveOnSubjectSheet, setCanEditAffectiveOnSubjectSheet] = useState(false);

    const [sheetMeta, setSheetMeta] = useState<{
        teacherName: string;
        classTeacherName: string;
        className: string;
        subjectName: string;
        subjectCode: string;
        term: number;
        sessionName: string;
        savedCount: number;
        affectiveCount: number;
    } | null>(null);
    const [maxConfig, setMaxConfig] = useState<CaSheetMaxConfig>({ ...DEFAULT_CA_SHEET_MAX });
    const [rows, setRows] = useState<CaSheetRowInput[]>([]);

    // Class Teacher Affective Sheet state
    const [ctGroupId, setCtGroupId] = useState<number>(0);
    const [ctLoading, setCtLoading] = useState(false);
    const [ctSaving, setCtSaving] = useState(false);
    const [ctDirty, setCtDirty] = useState(false);
    const [ctCanEdit, setCtCanEdit] = useState(false);
    const [ctMeta, setCtMeta] = useState<{
        className: string;
        classTeacherName: string;
        term: number;
        sessionName: string;
        savedCount: number;
    } | null>(null);
    const [ctRows, setCtRows] = useState<ClassAffectiveRow[]>([]);

    const fileInputRef = useRef<HTMLInputElement | null>(null);

    // 1. Load context
    useEffect(() => {
        let mounted = true;
        getTeacherCaSheetContext().then((res: any) => {
            if (!mounted) return;
            if (!res.success) {
                setCtxError(res.error || "Unable to load C.A. Sheet.");
                setLoadingCtx(false);
                return;
            }
            setIsAdmin(Boolean(res.isAdmin));
            setSessions(res.sessions || []);
            setSelectedSessionId(res.defaultSessionId || 6);
            setAssignedPairs(res.assignedPairs || []);
            setClassTeacherGroups(res.classTeacherGroups || []);
            setAllGroups(res.allGroups || []);
            setAllSubjects(res.allSubjects || []);

            const firstCtGroup =
                res.classTeacherGroups?.[0] ||
                (res.allGroups || []).find((g: any) => (g.level || 0) >= 7) ||
                res.allGroups?.[0];
            if (firstCtGroup) setCtGroupId(firstCtGroup.id);

            if (!res.isAdmin && res.assignedPairs && res.assignedPairs.length > 0) {
                const matchedUrlPair =
                    urlGroupId && urlCourseId
                        ? res.assignedPairs.find(
                              (p: any) => p.groupId === urlGroupId && p.courseId === urlCourseId
                          )
                        : null;
                const initialPair = matchedUrlPair || res.assignedPairs[0];
                setSelectedGroupId(initialPair.groupId);
                setSelectedCourseId(initialPair.courseId);
                setActiveMode("subject");
            } else if (!res.isAdmin && res.classTeacherGroups && res.classTeacherGroups.length > 0) {
                // Class Teacher with no subject assignments defaults to Class Teacher Affective mode only
                setActiveMode("class_teacher");
                setShowAllPicker(false);
                setSelectedGroupId(res.classTeacherGroups[0].id);
            } else if (res.isAdmin) {
                setShowAllPicker(true);
                const firstSecGroup =
                    (urlGroupId ? (res.allGroups || []).find((g: any) => g.id === urlGroupId) : null) ||
                    (res.allGroups || []).find((g: any) => (g.level || 0) >= 7) ||
                    res.allGroups?.[0];
                const firstSubj =
                    (urlCourseId ? (res.allSubjects || []).find((s: any) => s.id === urlCourseId) : null) ||
                    res.allSubjects?.[0];
                if (firstSecGroup) setSelectedGroupId(firstSecGroup.id);
                if (firstSubj) setSelectedCourseId(firstSubj.id);
            }
            setLoadingCtx(false);
        });
        return () => {
            mounted = false;
        };
    }, []);

    // 2. Load Subject C.A. Sheet
    useEffect(() => {
        if (activeMode !== "subject" || !selectedGroupId || !selectedCourseId || !selectedSessionId) return;
        let mounted = true;
        setLoadingSheet(true);
        getCaSheetData({
            courseId: selectedCourseId,
            groupId: selectedGroupId,
            sessionId: selectedSessionId,
            term: selectedTerm,
        }).then((res: any) => {
            if (!mounted) return;
            if (res.success) {
                setSheetMeta(res.meta);
                setCanEditAffectiveOnSubjectSheet(Boolean(res.permissions?.canEditAffective));
                setMaxConfig(res.maxConfig || { ...DEFAULT_CA_SHEET_MAX });
                setRows(res.rows || []);
                setDirty(false);
            } else {
                toast.error(res.error || "Failed to load C.A. Sheet.");
            }
            setLoadingSheet(false);
        });
        return () => {
            mounted = false;
        };
    }, [activeMode, selectedGroupId, selectedCourseId, selectedSessionId, selectedTerm]);

    // 3. Load Class Teacher Affective Sheet
    useEffect(() => {
        if (activeMode !== "class_teacher" || !ctGroupId || !selectedSessionId) return;
        let mounted = true;
        setCtLoading(true);
        getClassAffectiveCaData({
            groupId: ctGroupId,
            sessionId: selectedSessionId,
            term: selectedTerm,
        }).then((res: any) => {
            if (!mounted) return;
            if (res.success) {
                setCtMeta(res.meta);
                setCtCanEdit(Boolean(res.canEditAffective));
                setCtRows(res.rows || []);
                setCtDirty(false);
            } else {
                toast.error(res.error || "Failed to load Class Teacher sheet.");
            }
            setCtLoading(false);
        });
        return () => {
            mounted = false;
        };
    }, [activeMode, ctGroupId, selectedSessionId, selectedTerm]);

    const computedRows = useMemo(
        () => computeAndRankCaSheet(rows, maxConfig),
        [rows, maxConfig]
    );

    const filteredRows = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return computedRows;
        return computedRows.filter(
            (r) =>
                r.studentName.toLowerCase().includes(q) ||
                r.admissionNumber.toLowerCase().includes(q)
        );
    }, [computedRows, searchQuery]);

    const filteredCtRows = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return ctRows;
        return ctRows.filter(
            (r) =>
                r.studentName.toLowerCase().includes(q) ||
                r.admissionNumber.toLowerCase().includes(q)
        );
    }, [ctRows, searchQuery]);

    const maxActivityTotal = useMemo(() => getActivityMaxTotal(maxConfig), [maxConfig]);

    const classStats = useMemo(() => {
        const scored = computedRows.filter((r) => r.total100 > 0);
        if (scored.length === 0) return { scoredCount: 0, avg: 0, highest: 0, passRate: 0 };
        const sum = scored.reduce((acc, r) => acc + r.total100, 0);
        const highest = Math.max(...scored.map((r) => r.total100));
        const passed = scored.filter((r) => r.total100 >= 40).length;
        return {
            scoredCount: scored.length,
            avg: Math.round((sum / scored.length) * 10) / 10,
            highest,
            passRate: Math.round((passed / scored.length) * 100),
        };
    }, [computedRows]);

    function handleCellChange(studentId: number, field: NumericField, rawVal: string) {
        if (CLASS_TEACHER_FIELDS.has(field) && !canEditAffectiveOnSubjectSheet) return;
        const maxVal = maxConfig[field];
        const parsed = rawVal === "" ? 0 : clampScore(rawVal, maxVal);
        setRows((prev) =>
            prev.map((r) => (r.studentId === studentId ? { ...r, [field]: parsed } : r))
        );
        setDirty(true);
    }

    function handleCtCellChange(studentId: number, field: AffectiveField, maxVal: number, rawVal: string) {
        if (!ctCanEdit) return;
        const parsed = rawVal === "" ? 0 : clampScore(rawVal, maxVal);
        setCtRows((prev) =>
            prev.map((r) => (r.studentId === studentId ? { ...r, [field]: parsed } : r))
        );
        setCtDirty(true);
    }

    function handleRemarkChange(studentId: number, val: string) {
        setRows((prev) =>
            prev.map((r) => (r.studentId === studentId ? { ...r, remarks: val } : r))
        );
        setDirty(true);
    }

    function handleCellKeyDown(e: React.KeyboardEvent<HTMLInputElement>, rowIdx: number, field: string) {
        if (e.key === "Enter") {
            e.preventDefault();
            const nextEl = document.querySelector<HTMLInputElement>(
                `input[data-ca-cell="${rowIdx + 1}:${field}"]`
            );
            if (nextEl) {
                nextEl.focus();
                nextEl.select();
            }
        }
    }

    async function handleSaveSubjectSheet() {
        if (!selectedGroupId || !selectedCourseId || !selectedSessionId) return;
        setSaving(true);
        const res = await saveCaSheetEntries({
            courseId: selectedCourseId,
            groupId: selectedGroupId,
            sessionId: selectedSessionId,
            term: selectedTerm,
            maxConfig,
            rows,
        });
        setSaving(false);
        if (res.success) {
            setDirty(false);
            const updatedRecCount = rows.filter(
                (r) =>
                    r.ca1 > 0 ||
                    r.ca2 > 0 ||
                    r.exam60 > 0 ||
                    r.quiz > 0 ||
                    r.practical > 0 ||
                    r.creativity > 0 ||
                    r.cw1 > 0 ||
                    r.cw2 > 0 ||
                    r.cw3 > 0 ||
                    r.cw4 > 0 ||
                    r.ass1 > 0 ||
                    r.ass2 > 0 ||
                    r.ass3 > 0 ||
                    r.ass4 > 0
            ).length;
            setAssignedPairs((prev) =>
                prev.map((p) =>
                    p.groupId === selectedGroupId && p.courseId === selectedCourseId
                        ? { ...p, studentCount: rows.length, recordedCount: updatedRecCount }
                        : p
                )
            );
            toast.success(res.message || "C.A. Sheet saved and synced to report cards!");
        } else {
            toast.error(res.error || "Failed to save C.A. Sheet.");
        }
    }

    async function handleSaveClassAffective() {
        if (!ctGroupId || !selectedSessionId) return;
        setCtSaving(true);
        const res = await saveClassAffectiveCa({
            groupId: ctGroupId,
            sessionId: selectedSessionId,
            term: selectedTerm,
            rows: ctRows,
        });
        setCtSaving(false);
        if (res.success) {
            setCtDirty(false);
            toast.success(res.message || "Saved Attendance & Affective Domain marks!");
        } else {
            toast.error(res.error || "Failed to save Attendance & Affective marks.");
        }
    }

    async function handleSyncAttendance(target: "subject" | "class_teacher") {
        const gId = target === "class_teacher" ? ctGroupId : selectedGroupId;
        if (!gId) return;
        setSyncingAtt(true);
        const res: any = await syncAttendanceToCaSheet({
            groupId: gId,
            maxAttendance: target === "class_teacher" ? 10 : maxConfig.attendance,
        });
        setSyncingAtt(false);
        if (!res.success) {
            toast.error(res.error || "Failed to sync attendance.");
            return;
        }
        if (!res.daysTracked) {
            toast.info(res.message || "No E-Attendance records found yet for this class arm.");
            return;
        }
        const scores = res.scores || {};
        if (target === "class_teacher") {
            setCtRows((prev) =>
                prev.map((r) => ({
                    ...r,
                    attendance: scores[r.studentId] !== undefined ? scores[r.studentId] : r.attendance,
                }))
            );
            setCtDirty(true);
        } else {
            setRows((prev) =>
                prev.map((r) => ({
                    ...r,
                    attendance: scores[r.studentId] !== undefined ? scores[r.studentId] : r.attendance,
                }))
            );
            setDirty(true);
        }
        toast.success(res.message || "Attendance column updated from E-Attendance!");
    }

    function handleDownloadPdf() {
        if (!sheetMeta) return;
        downloadCaSheetPdf(
            {
                schoolName: (branchBranding?.name || "MINARET SCHOOL").toUpperCase(),
                teacherName: sheetMeta.teacherName,
                className: sheetMeta.className,
                subjectName: sheetMeta.subjectName,
                subjectCode: sheetMeta.subjectCode,
                term: selectedTerm,
                sessionName: sheetMeta.sessionName,
            },
            computedRows,
            maxConfig
        );
        toast.success("Official Landscape C.A. Sheet PDF downloaded.");
    }

    function handleExportExcel() {
        if (!sheetMeta) return;
        const data = computedRows.map((r, i) => ({
            "S/N": i + 1,
            "ADMISSION NO": r.admissionNumber,
            NAMES: r.studentName,
            "QUIZ/ORAL": r.quiz,
            PRACTICAL: r.practical,
            "CREATIVITY & PROJECT": r.creativity,
            ATTENDANCE: r.attendance,
            "CW 1": r.cw1,
            "CW 2": r.cw2,
            "CW 3": r.cw3,
            "CW 4": r.cw4,
            "ASS 1": r.ass1,
            "ASS 2": r.ass2,
            "ASS 3": r.ass3,
            "ASS 4": r.ass4,
            NEATNESS: r.neatness,
            ATTITUDE: r.attitude,
            EXCURSION: r.excursion,
            "FIELD TRIP": r.fieldTrip,
            TOTAL: r.activityTotal,
            "20%": r.activity20,
            "1ST C.A.": r.ca1,
            "2ND C.A.": r.ca2,
            "40%": r.totalCa40,
            "EXAM 60%": r.exam60,
            "100%": r.total100,
            POSITION: r.position,
            REMARKS: r.remarks || r.autoRemark,
        }));
        const ws = XLSX.utils.json_to_sheet(data);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "CA_SHEET");
        const safeClass = sheetMeta.className.replace(/[^A-Za-z0-9]+/g, "_");
        const safeSubj = sheetMeta.subjectName.replace(/[^A-Za-z0-9]+/g, "_");
        XLSX.writeFile(wb, `CA_Sheet_${safeClass}_${safeSubj}_Term${selectedTerm}.xlsx`);
        toast.success("C.A. Sheet exported to Excel.");
    }

    function handleImportExcel(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (evt) => {
            try {
                const wb = XLSX.read(evt.target?.result, { type: "array" });
                const ws = wb.Sheets[wb.SheetNames[0]];
                const imported: any[] = XLSX.utils.sheet_to_json(ws, { defval: "" });
                const byAdm = new Map<string, any>();
                const byName = new Map<string, any>();
                for (const item of imported) {
                    const adm = String(item["ADMISSION NO"] || item["ADMISSION NUMBER"] || "").trim().toUpperCase();
                    const nm = String(item["NAMES"] || item["NAME"] || "").trim().toLowerCase();
                    if (adm) byAdm.set(adm, item);
                    if (nm) byName.set(nm, item);
                }

                let matched = 0;
                setRows((prev) =>
                    prev.map((r) => {
                        const hit =
                            byAdm.get(r.admissionNumber.toUpperCase()) ||
                            byName.get(r.studentName.toLowerCase());
                        if (!hit) return r;
                        matched++;
                        return {
                            ...r,
                            quiz: clampScore(hit["QUIZ/ORAL"], maxConfig.quiz),
                            practical: clampScore(hit["PRACTICAL"], maxConfig.practical),
                            creativity: clampScore(hit["CREATIVITY & PROJECT"], maxConfig.creativity),
                            attendance: canEditAffectiveOnSubjectSheet
                                ? clampScore(hit["ATTENDANCE"], maxConfig.attendance)
                                : r.attendance,
                            cw1: clampScore(hit["CW 1"], maxConfig.cw1),
                            cw2: clampScore(hit["CW 2"], maxConfig.cw2),
                            cw3: clampScore(hit["CW 3"], maxConfig.cw3),
                            cw4: clampScore(hit["CW 4"], maxConfig.cw4),
                            ass1: clampScore(hit["ASS 1"], maxConfig.ass1),
                            ass2: clampScore(hit["ASS 2"], maxConfig.ass2),
                            ass3: clampScore(hit["ASS 3"], maxConfig.ass3),
                            ass4: clampScore(hit["ASS 4"], maxConfig.ass4),
                            neatness: canEditAffectiveOnSubjectSheet
                                ? clampScore(hit["NEATNESS"], maxConfig.neatness)
                                : r.neatness,
                            attitude: canEditAffectiveOnSubjectSheet
                                ? clampScore(hit["ATTITUDE"], maxConfig.attitude)
                                : r.attitude,
                            excursion: canEditAffectiveOnSubjectSheet
                                ? clampScore(hit["EXCURSION"], maxConfig.excursion)
                                : r.excursion,
                            fieldTrip: canEditAffectiveOnSubjectSheet
                                ? clampScore(hit["FIELD TRIP"], maxConfig.fieldTrip)
                                : r.fieldTrip,
                            ca1: clampScore(hit["1ST C.A."], maxConfig.ca1),
                            ca2: clampScore(hit["2ND C.A."], maxConfig.ca2),
                            exam60: clampScore(hit["EXAM 60%"], maxConfig.exam60),
                            remarks: String(hit["REMARKS"] || r.remarks || "").trim(),
                        };
                    })
                );
                setDirty(true);
                toast.success(`Imported scores for ${matched} student(s). Click Save to commit.`);
            } catch (err: any) {
                toast.error(err?.message || "Failed to parse Excel file.");
            } finally {
                if (fileInputRef.current) fileInputRef.current.value = "";
            }
        };
        reader.readAsArrayBuffer(file);
    }

    if (loadingCtx) {
        return (
            <div className="flex items-center justify-center min-h-[60vh] text-blue-700 gap-2 font-semibold">
                <Loader2 className="w-5 h-5 animate-spin" /> Loading Digital C.A. Sheet...
            </div>
        );
    }

    if (ctxError) {
        return (
            <div className="max-w-xl mx-auto mt-12 p-6 rounded-2xl bg-red-50 border border-red-200 text-red-800 flex items-center gap-3">
                <AlertCircle className="w-5 h-5 shrink-0" />
                <span className="text-sm font-medium">{ctxError}</span>
            </div>
        );
    }

    const currentPairKey = `${selectedGroupId}:${selectedCourseId}`;
    const selectableCtGroups = classTeacherGroups.length > 0 ? classTeacherGroups : allGroups;
    const canSeeClassTeacherTools = isAdmin || classTeacherGroups.length > 0;
    const visibleActivityFields = canEditAffectiveOnSubjectSheet
        ? ACTIVITY_FIELDS
        : ACTIVITY_FIELDS.filter((f) => f.owner === "subject");

    return (
        <div className="p-3 sm:p-5 lg:p-6 space-y-4 max-w-[100vw] overflow-x-hidden">
            {/* Banner Header */}
            <div className="rounded-2xl bg-gradient-to-r from-blue-950 via-blue-800 to-blue-700 text-white p-5 shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                    <div className="flex items-center gap-2 text-sky-200 text-xs font-bold uppercase tracking-wider mb-1">
                        <Calculator className="w-4 h-4" />
                        {branchBranding?.name || "Minaret School"} · Continuous Assessment Record
                    </div>
                    <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                        {canSeeClassTeacherTools ? "Full Digital C.A. Sheet" : "Subject Teacher C.A. Grading"}
                    </h1>
                    <p className="text-xs sm:text-sm text-blue-100 mt-0.5 max-w-3xl">
                        {canSeeClassTeacherTools ? (
                            <>
                                <strong>Class Teachers</strong> have full access to the complete C.A. Sheet (including <strong>NEAT, ATTI, EXCR, F.TRP</strong>) and can review collated Report Cards to update remarks and domains.
                            </>
                        ) : (
                            <>
                                Enter Quiz, Practical, Project, Attendance, Class-Work, Assignment, 1st/2nd C.A. &amp; Exam scores for your assigned subjects. Saved scores automatically appear on each student’s Report Card for the Class Teacher to finalize.
                            </>
                        )}
                    </p>
                </div>

                {/* Role Mode Switcher (Full C.A. Sheet & Affective Tab visible ONLY to Class Teachers & Admins) */}
                {canSeeClassTeacherTools ? (
                    <div className="flex flex-wrap items-center gap-2 bg-white/10 p-1.5 rounded-2xl self-start lg:self-center shrink-0">
                        <button
                            type="button"
                            onClick={() => setActiveMode("class_teacher")}
                            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                                activeMode === "class_teacher"
                                    ? "bg-amber-400 text-slate-950 shadow"
                                    : "text-blue-100 hover:bg-white/10"
                            }`}
                        >
                            <Users className="w-4 h-4" />
                            Class Teacher (NEAT, ATTI, EXCR, F.TRP)
                        </button>
                        <button
                            type="button"
                            onClick={() => setActiveMode("subject")}
                            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                                activeMode === "subject"
                                    ? "bg-white text-blue-950 shadow"
                                    : "text-blue-100 hover:bg-white/10"
                            }`}
                        >
                            <BookOpen className="w-4 h-4" />
                            My Assigned Subjects
                        </button>
                        {isAdmin && (
                            <Link
                                href="/admin/k12/reports"
                                className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-600 text-white transition-all"
                            >
                                Report Cards
                            </Link>
                        )}
                        <Link
                            href="/staff/class-dossier"
                            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-sky-500/80 hover:bg-sky-500 text-white transition-all"
                        >
                            Class Dossier
                        </Link>
                    </div>
                ) : (
                    <div className="flex items-center gap-2 shrink-0">
                        <span className="px-3 py-1.5 rounded-xl bg-white/15 text-sky-100 text-xs font-bold">
                            Subject Teacher View · Auto-Syncs to Report Cards
                        </span>
                    </div>
                )}
            </div>

            {/* Live School Calendar & Recording Deadline Banner */}
            <BranchActivityBanner />

            {/* Assigned Subjects Quick-Switch Strip + Live Record Statistics (e.g. 10/14, 14/14) */}
            {!isAdmin && assignedPairs.length > 0 && activeMode === "subject" && (() => {
                const liveRecorded = rows.filter(
                    (r) =>
                        r.ca1 > 0 ||
                        r.ca2 > 0 ||
                        r.exam60 > 0 ||
                        r.quiz > 0 ||
                        r.practical > 0 ||
                        r.creativity > 0 ||
                        r.cw1 > 0 ||
                        r.cw2 > 0 ||
                        r.cw3 > 0 ||
                        r.cw4 > 0 ||
                        r.ass1 > 0 ||
                        r.ass2 > 0 ||
                        r.ass3 > 0 ||
                        r.ass4 > 0
                ).length;
                const liveTotal = rows.length;
                const livePct = liveTotal > 0 ? Math.min(100, Math.round((liveRecorded / liveTotal) * 100)) : 0;
                const liveComplete = liveTotal > 0 && liveRecorded >= liveTotal;

                return (
                    <div className="space-y-3">
                        {/* Quick Subject Switcher */}
                        <div className="rounded-2xl border border-blue-200 bg-white p-3.5 shadow-xs space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-extrabold uppercase tracking-wider text-blue-900 flex items-center gap-1.5">
                                    <BookOpen className="w-3.5 h-3.5 text-blue-600" />
                                    My Assigned Subjects ({assignedPairs.length}) — Click any subject to open its students &amp; C.A. sheet
                                </span>
                                {liveTotal > 0 && (
                                    <span
                                        className={`px-3 py-1 rounded-full text-xs font-extrabold ${
                                            liveComplete
                                                ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                                                : liveRecorded > 0
                                                ? "bg-amber-100 text-amber-800 border border-amber-200"
                                                : "bg-slate-100 text-slate-700 border border-slate-200"
                                        }`}
                                    >
                                        Current Sheet: {liveRecorded}/{liveTotal} Recorded ({livePct}%){liveComplete ? " ✓" : ""}
                                    </span>
                                )}
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {assignedPairs.map((pair) => {
                                    const isActive = pair.groupId === selectedGroupId && pair.courseId === selectedCourseId;
                                    const rec = isActive ? liveRecorded : Number(pair.recordedCount || 0);
                                    const tot = isActive ? liveTotal : Number(pair.studentCount || 0);
                                    const done = tot > 0 && rec >= tot;
                                    return (
                                        <button
                                            key={`${pair.groupId}:${pair.courseId}`}
                                            type="button"
                                            onClick={() => {
                                                setSelectedGroupId(pair.groupId);
                                                setSelectedCourseId(pair.courseId);
                                                setActiveMode("subject");
                                            }}
                                            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                                                isActive
                                                    ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                                                    : "bg-slate-50 text-slate-700 border-slate-200 hover:border-blue-300 hover:bg-blue-50/60"
                                            }`}
                                        >
                                            <span>{pair.courseName}</span>
                                            <span className={`text-[10px] px-1.5 py-0.5 rounded font-extrabold ${isActive ? "bg-white/20 text-white" : "bg-blue-100 text-blue-800"}`}>
                                                {pair.groupName}
                                            </span>
                                            <span
                                                className={`text-[10px] px-1.5 py-0.5 rounded-full font-black ${
                                                    done
                                                        ? isActive
                                                            ? "bg-emerald-400 text-slate-950"
                                                            : "bg-emerald-100 text-emerald-800"
                                                        : rec > 0
                                                        ? isActive
                                                            ? "bg-amber-300 text-slate-950"
                                                            : "bg-amber-100 text-amber-800"
                                                        : isActive
                                                        ? "bg-white/20 text-white"
                                                        : "bg-slate-200 text-slate-600"
                                                }`}
                                            >
                                                {rec}/{tot}{done ? " ✓" : ""}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                            {liveTotal > 0 && (
                                <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                                    <div
                                        className={`h-full rounded-full transition-all duration-300 ${
                                            liveComplete ? "bg-emerald-500" : liveRecorded > 0 ? "bg-blue-600" : "bg-slate-300"
                                        }`}
                                        style={{ width: `${livePct}%` }}
                                    />
                                </div>
                            )}
                        </div>
                    </div>
                );
            })()}

            {/* ================================================================
                MODE 1: CLASS TEACHER — ATTENDANCE & AFFECTIVE DOMAIN (30 MARKS)
               ================================================================ */}
            {canSeeClassTeacherTools && activeMode === "class_teacher" && (
                <>
                    <Card className="border-amber-200 rounded-2xl shadow-sm">
                        <CardContent className="p-4 space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
                                <div className="lg:col-span-4 space-y-1">
                                    <Label className="text-xs font-bold text-slate-700">
                                        Class Arm {classTeacherGroups.length > 0 && !isAdmin ? "(My Assigned Class)" : ""}
                                    </Label>
                                    <select
                                        value={ctGroupId}
                                        onChange={(e) => setCtGroupId(Number(e.target.value))}
                                        className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800"
                                    >
                                        {selectableCtGroups.map((g) => (
                                            <option key={g.id} value={g.id}>
                                                {g.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="lg:col-span-3 space-y-1">
                                    <Label className="text-xs font-bold text-slate-700">Term</Label>
                                    <select
                                        value={selectedTerm}
                                        onChange={(e) => setSelectedTerm(Number(e.target.value))}
                                        className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800"
                                    >
                                        <option value={1}>First Term</option>
                                        <option value={2}>Second Term</option>
                                        <option value={3}>Third Term</option>
                                    </select>
                                </div>

                                <div className="lg:col-span-2 space-y-1">
                                    <Label className="text-xs font-bold text-slate-700">Academic Year</Label>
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

                                <div className="lg:col-span-3 space-y-1">
                                    <Label className="text-xs font-bold text-slate-700">Search Student</Label>
                                    <div className="relative">
                                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                        <Input
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                            placeholder="Search name..."
                                            className="h-10 pl-9 rounded-xl text-sm"
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                                <div className="flex flex-wrap items-center gap-2">
                                    <Button
                                        type="button"
                                        onClick={handleSaveClassAffective}
                                        disabled={!ctCanEdit || ctSaving || ctLoading || ctRows.length === 0}
                                        className="bg-blue-700 hover:bg-blue-800 text-white rounded-xl h-9 text-xs font-bold gap-1.5"
                                    >
                                        {ctSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                                        {ctSaving
                                            ? "Saving & Propagating..."
                                            : ctDirty
                                            ? "Save & Propagate to All Subjects*"
                                            : "Save & Propagate to All Subjects"}
                                    </Button>

                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => handleSyncAttendance("class_teacher")}
                                        disabled={!ctCanEdit || syncingAtt || ctRows.length === 0}
                                        className="rounded-xl h-9 text-xs font-semibold gap-1.5 border-blue-200 text-blue-700 hover:bg-blue-50"
                                    >
                                        {syncingAtt ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserCheck className="w-3.5 h-3.5" />}
                                        Sync Attendance from E-Attendance (10)
                                    </Button>
                                </div>

                                {!ctCanEdit && (
                                    <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-xl">
                                        <Lock className="w-3.5 h-3.5" />
                                        View-only: Only the assigned Class Teacher for {ctMeta?.className} (or Admin) can edit these marks.
                                    </div>
                                )}
                            </div>
                        </CardContent>
                    </Card>

                    {ctMeta && (
                        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-amber-950 text-amber-50 text-xs">
                            <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
                                <span>
                                    <strong className="text-amber-300">CLASS:</strong> {ctMeta.className}
                                </span>
                                <span>
                                    <strong className="text-amber-300">CLASS TEACHER:</strong> {ctMeta.classTeacherName}
                                </span>
                                <span>
                                    <strong className="text-amber-300">TERM:</strong>{" "}
                                    {selectedTerm === 1 ? "1st Term" : selectedTerm === 2 ? "2nd Term" : "3rd Term"} · {ctMeta.sessionName}
                                </span>
                            </div>
                            <span className="text-amber-200 font-semibold">
                                Auto-feeds into every Subject Teacher’s C.A. Sheet for {ctMeta.className}
                            </span>
                        </div>
                    )}

                    <Card className="border-slate-200 rounded-2xl shadow-sm overflow-hidden">
                        <CardContent className="p-0">
                            {ctLoading ? (
                                <div className="flex items-center justify-center py-16 text-blue-700 gap-2 text-sm font-medium">
                                    <Loader2 className="w-5 h-5 animate-spin" /> Loading class roster...
                                </div>
                            ) : (
                                <div className="overflow-x-auto max-h-[66vh] overflow-y-auto">
                                    <table className="w-full border-collapse text-xs">
                                        <thead className="sticky top-0 z-20">
                                            <tr className="bg-amber-900 text-white text-[11px] font-bold uppercase">
                                                <th className="border border-amber-800 px-3 py-2.5 text-center w-12">S/N</th>
                                                <th className="border border-amber-800 px-3 py-2.5 text-left min-w-[220px]">STUDENT NAME</th>
                                                {AFFECTIVE_COLS.map((c) => (
                                                    <th key={c.key} className="border border-amber-800 px-3 py-2.5 text-center">
                                                        {c.label} <span className="text-amber-200">({c.max})</span>
                                                    </th>
                                                ))}
                                                <th className="border border-amber-800 px-3 py-2.5 text-center bg-amber-950">
                                                    SUB-TOTAL (30)
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {filteredCtRows.map((row, idx) => {
                                                const subTotal =
                                                    Math.round(
                                                        (row.attendance + row.neatness + row.attitude + row.excursion + row.fieldTrip) * 100
                                                    ) / 100;
                                                return (
                                                    <tr
                                                        key={row.studentId}
                                                        className={idx % 2 === 0 ? "bg-white hover:bg-amber-50/40" : "bg-slate-50/70 hover:bg-amber-50/40"}
                                                    >
                                                        <td className="border border-slate-200 px-3 py-1.5 text-center font-bold text-slate-500">
                                                            {idx + 1}
                                                        </td>
                                                        <td className="border border-slate-200 px-3 py-1.5">
                                                            <div className="font-bold text-slate-900">{row.studentName}</div>
                                                            <div className="text-[10px] text-slate-400">{row.admissionNumber}</div>
                                                        </td>
                                                        {AFFECTIVE_COLS.map((c) => (
                                                            <td key={c.key} className="border border-slate-200 p-1 text-center">
                                                                <input
                                                                    type="number"
                                                                    step="0.5"
                                                                    min={0}
                                                                    max={c.max}
                                                                    disabled={!ctCanEdit}
                                                                    data-ca-cell={`${idx}:ct_${c.key}`}
                                                                    value={row[c.key] === 0 ? "" : row[c.key]}
                                                                    placeholder="0"
                                                                    onChange={(e) =>
                                                                        handleCtCellChange(row.studentId, c.key, c.max, e.target.value)
                                                                    }
                                                                    onKeyDown={(e) => handleCellKeyDown(e, idx, `ct_${c.key}`)}
                                                                    className="w-16 h-8 text-center text-xs font-semibold text-slate-900 bg-amber-50/50 disabled:bg-slate-100 disabled:text-slate-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500 rounded-lg"
                                                                />
                                                            </td>
                                                        ))}
                                                        <td className="border border-slate-200 px-3 py-1.5 text-center font-extrabold text-amber-950 bg-amber-100/70">
                                                            {subTotal > 0 ? `${subTotal} / 30` : "—"}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </>
            )}

            {/* ================================================================
                MODE 2: SUBJECT TEACHER — FULL 24-COLUMN C.A. SHEET
               ================================================================ */}
            {activeMode === "subject" && (
                <>
                    <Card className="border-slate-200 rounded-2xl shadow-sm">
                        <CardContent className="p-4 space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
                                {!isAdmin && assignedPairs.length > 0 ? (
                                    <div className="lg:col-span-5 space-y-1">
                                        <div className="flex items-center justify-between">
                                            <Label className="text-xs font-bold text-slate-700">
                                                My Assigned Class &amp; Subject ({assignedPairs.length})
                                            </Label>
                                        </div>
                                        <select
                                            value={currentPairKey}
                                            onChange={(e) => {
                                                const [gId, cId] = e.target.value.split(":").map(Number);
                                                setSelectedGroupId(gId);
                                                setSelectedCourseId(cId);
                                            }}
                                            className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                                        >
                                            {assignedPairs.map((p) => (
                                                <option key={`${p.groupId}:${p.courseId}`} value={`${p.groupId}:${p.courseId}`}>
                                                    {p.groupName} — {p.courseName} ({p.courseCode})
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                ) : isAdmin ? (
                                    <>
                                        <div className="lg:col-span-3 space-y-1">
                                            <Label className="text-xs font-bold text-slate-700">Class Arm</Label>
                                            <select
                                                value={selectedGroupId}
                                                onChange={(e) => setSelectedGroupId(Number(e.target.value))}
                                                className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800"
                                            >
                                                {allGroups.map((g) => (
                                                    <option key={g.id} value={g.id}>
                                                        {g.name}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                        <div className="lg:col-span-3 space-y-1">
                                            <Label className="text-xs font-bold text-slate-700">Subject</Label>
                                            <select
                                                value={selectedCourseId}
                                                onChange={(e) => setSelectedCourseId(Number(e.target.value))}
                                                className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800"
                                            >
                                                {allSubjects.map((s) => (
                                                    <option key={s.id} value={s.id}>
                                                        {s.name} ({s.code})
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    </>
                                ) : (
                                    <div className="lg:col-span-6 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">
                                        No subjects have been assigned to your account yet. Contact the Admin to assign your subjects in School Setup.
                                    </div>
                                )}

                                <div className="lg:col-span-2 space-y-1">
                                    <Label className="text-xs font-bold text-slate-700">Term</Label>
                                    <select
                                        value={selectedTerm}
                                        onChange={(e) => setSelectedTerm(Number(e.target.value))}
                                        className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800"
                                    >
                                        <option value={1}>First Term</option>
                                        <option value={2}>Second Term</option>
                                        <option value={3}>Third Term</option>
                                    </select>
                                </div>

                                <div className="lg:col-span-2 space-y-1">
                                    <Label className="text-xs font-bold text-slate-700">Academic Year</Label>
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
                                    <Label className="text-xs font-bold text-slate-700">Filter Student</Label>
                                    <div className="relative">
                                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                        <Input
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                            placeholder="Search name..."
                                            className="h-10 pl-9 rounded-xl text-sm"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Toolbar */}
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                                <div className="flex flex-wrap items-center gap-2">
                                    <Button
                                        type="button"
                                        onClick={handleSaveSubjectSheet}
                                        disabled={saving || loadingSheet || rows.length === 0}
                                        className="bg-blue-700 hover:bg-blue-800 text-white rounded-xl h-9 text-xs font-bold gap-1.5"
                                    >
                                        {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                                        {saving ? "Saving & Syncing..." : dirty ? "Save C.A. Sheet*" : "Save & Sync Results"}
                                    </Button>

                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => handleSyncAttendance("subject")}
                                        disabled={syncingAtt || rows.length === 0}
                                        className="rounded-xl h-9 text-xs font-semibold gap-1.5 border-blue-200 text-blue-700 hover:bg-blue-50"
                                    >
                                        {syncingAtt ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserCheck className="w-3.5 h-3.5" />}
                                        Sync Attendance ({maxConfig.attendance})
                                    </Button>

                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => setShowConfig((v) => !v)}
                                        className="rounded-xl h-9 text-xs font-semibold gap-1.5"
                                    >
                                        <Settings2 className="w-3.5 h-3.5" />
                                        Max Scores ({maxActivityTotal} → 20%)
                                    </Button>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={handleDownloadPdf}
                                        disabled={rows.length === 0}
                                        className="rounded-xl h-9 text-xs font-semibold gap-1.5 border-slate-300"
                                    >
                                        <Printer className="w-3.5 h-3.5 text-blue-700" />
                                        Official PDF (Landscape)
                                    </Button>

                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={handleExportExcel}
                                        disabled={rows.length === 0}
                                        className="rounded-xl h-9 text-xs font-semibold gap-1.5 border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                                    >
                                        <Download className="w-3.5 h-3.5" />
                                        Export Excel
                                    </Button>

                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        accept=".xlsx,.xls,.csv"
                                        onChange={handleImportExcel}
                                        className="hidden"
                                    />
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => fileInputRef.current?.click()}
                                        disabled={rows.length === 0}
                                        className="rounded-xl h-9 text-xs font-semibold gap-1.5 border-indigo-200 text-indigo-700 hover:bg-indigo-50"
                                    >
                                        <Upload className="w-3.5 h-3.5" />
                                        Import Excel
                                    </Button>
                                </div>
                            </div>

                            {/* Role legend */}
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                                <div className="flex flex-wrap items-center gap-3">
                                    <span className="inline-flex items-center gap-1.5 font-semibold text-blue-900">
                                        <span className="w-2.5 h-2.5 rounded-sm bg-blue-700 inline-block" />
                                        Subject Teacher Columns: Quiz, Practical, Creativity, Class-Work 1–4, Assignment 1–4, 1st/2nd C.A., Exam 60%
                                    </span>
                                    <span className="inline-flex items-center gap-1.5 font-semibold text-amber-900">
                                        <span className="w-2.5 h-2.5 rounded-sm bg-amber-500 inline-block" />
                                        Class Teacher Columns{!canEditAffectiveOnSubjectSheet ? " (Auto-filled & Locked)" : ""}: Attendance, Neatness, Attitude, Excursion, Field Trip
                                    </span>
                                </div>
                                <span className="text-slate-500 font-medium">
                                    Class Avg: <strong>{classStats.avg}%</strong> · Pass Rate: <strong>{classStats.passRate}%</strong>
                                </span>
                            </div>

                            {showConfig && (
                                <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="text-xs font-bold text-blue-950">
                                            Configure Column Max Scores (Activity Total = {maxActivityTotal}, auto-scaled to 20%)
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                className="h-7 text-[11px] rounded-lg"
                                                onClick={() => {
                                                    setMaxConfig({ ...DEFAULT_CA_SHEET_MAX, cw1: 10, cw2: 10, cw3: 10, cw4: 10 });
                                                    setDirty(true);
                                                }}
                                            >
                                                Preset: Class-Work = 10 each
                                            </Button>
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                className="h-7 text-[11px] rounded-lg gap-1"
                                                onClick={() => {
                                                    setMaxConfig({ ...DEFAULT_CA_SHEET_MAX });
                                                    setDirty(true);
                                                }}
                                            >
                                                <RefreshCw className="w-3 h-3" /> Reset Default (100)
                                            </Button>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-10 gap-2">
                                        {ACTIVITY_FIELDS.map((f) => (
                                            <div key={f.key} className="space-y-0.5">
                                                <label className="text-[10px] font-bold text-slate-600 block">{f.short}</label>
                                                <Input
                                                    type="number"
                                                    min={1}
                                                    max={50}
                                                    value={maxConfig[f.key]}
                                                    onChange={(e) => {
                                                        const v = Math.max(1, Number(e.target.value) || 1);
                                                        setMaxConfig((prev) => ({ ...prev, [f.key]: v }));
                                                        setDirty(true);
                                                    }}
                                                    className="h-8 text-xs text-center bg-white"
                                                />
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    {sheetMeta && (
                        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs">
                            <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
                                <span>
                                    <strong className="text-sky-300">SUBJECT TEACHER:</strong> {sheetMeta.teacherName}
                                </span>
                                <span>
                                    <strong className="text-amber-300">CLASS TEACHER:</strong> {sheetMeta.classTeacherName}
                                </span>
                                <span>
                                    <strong className="text-sky-300">CLASS:</strong> {sheetMeta.className}
                                </span>
                                <span>
                                    <strong className="text-sky-300">SUBJECT:</strong> {sheetMeta.subjectName} ({sheetMeta.subjectCode})
                                </span>
                            </div>
                            <div className="flex items-center gap-1.5 text-emerald-300 font-semibold">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>{dirty ? "Unsaved edits" : `${sheetMeta.savedCount} saved`}</span>
                            </div>
                        </div>
                    )}

                    {/* Full 24-Column Grid */}
                    <Card className="border-slate-200 rounded-2xl shadow-sm overflow-hidden">
                        <CardHeader className="py-2.5 px-4 bg-slate-50 border-b border-slate-200 flex flex-row items-center justify-between">
                            <CardTitle className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-2">
                                <FileSpreadsheet className="w-4 h-4 text-blue-700" />
                                Subject C.A. Sheet — Press <kbd className="px-1.5 py-0.5 bg-white border rounded text-[10px]">Enter</kbd> to move down
                            </CardTitle>
                            <span className="text-[11px] text-slate-500">
                                Showing {filteredRows.length} of {rows.length} students
                            </span>
                        </CardHeader>
                        <CardContent className="p-0">
                            {loadingSheet ? (
                                <div className="flex items-center justify-center py-16 text-blue-700 gap-2 text-sm font-medium">
                                    <Loader2 className="w-5 h-5 animate-spin" /> Loading class roster &amp; C.A. scores...
                                </div>
                            ) : filteredRows.length === 0 ? (
                                <div className="py-16 text-center text-slate-500 text-sm">
                                    No students found in this class arm.
                                </div>
                            ) : (
                                <>
                                    {/* Mobile Phone Card-Entry View (< md) */}
                                    <div className="md:hidden divide-y divide-slate-200">
                                        {filteredRows.map((row, idx) => {
                                            const isOpen = expandedStudentId === row.studentId;
                                            return (
                                                <div key={row.studentId} className="p-3 bg-white">
                                                    <button
                                                        type="button"
                                                        onClick={() => setExpandedStudentId(isOpen ? null : row.studentId)}
                                                        className="w-full flex items-center justify-between gap-2 text-left"
                                                    >
                                                        <div className="min-w-0">
                                                            <div className="font-bold text-slate-900 text-sm truncate">
                                                                {idx + 1}. {row.studentName}
                                                            </div>
                                                            <div className="text-[11px] text-slate-500">{row.admissionNumber}</div>
                                                        </div>
                                                        <div className="flex items-center gap-1.5 shrink-0">
                                                            <span className="px-2 py-0.5 rounded-md bg-sky-100 text-sky-900 text-[11px] font-bold">
                                                                CA: {row.totalCa40}
                                                            </span>
                                                            <span
                                                                className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold ${
                                                                    row.total100 >= 70
                                                                        ? "bg-emerald-100 text-emerald-900"
                                                                        : row.total100 >= 40
                                                                        ? "bg-blue-100 text-blue-900"
                                                                        : row.total100 > 0
                                                                        ? "bg-rose-100 text-rose-800"
                                                                        : "bg-slate-100 text-slate-500"
                                                                }`}
                                                            >
                                                                {row.total100}%
                                                            </span>
                                                            {row.position !== "—" && (
                                                                <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-bold">
                                                                    {row.position}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </button>

                                                    {isOpen && (
                                                        <div className="mt-3 pt-3 border-t border-slate-100 space-y-3">
                                                            <div className="grid grid-cols-3 gap-2">
                                                                {visibleActivityFields.map((f) => (
                                                                    <div key={f.key} className="space-y-0.5">
                                                                        <label className="text-[10px] font-bold text-slate-600 block truncate">
                                                                            {f.short} ({maxConfig[f.key]})
                                                                        </label>
                                                                        <input
                                                                            type="number"
                                                                            inputMode="decimal"
                                                                            step="0.5"
                                                                            min={0}
                                                                            max={maxConfig[f.key]}
                                                                            value={row[f.key] === 0 ? "" : row[f.key]}
                                                                            placeholder="0"
                                                                            onChange={(e) => handleCellChange(row.studentId, f.key, e.target.value)}
                                                                            className="w-full h-10 rounded-xl border border-slate-200 px-2 text-center font-semibold text-slate-900 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-500"
                                                                        />
                                                                    </div>
                                                                ))}
                                                            </div>

                                                            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100">
                                                                <div className="space-y-0.5">
                                                                    <label className="text-[10px] font-bold text-indigo-700 block">1ST C.A. ({maxConfig.ca1})</label>
                                                                    <input
                                                                        type="number"
                                                                        inputMode="decimal"
                                                                        step="0.5"
                                                                        min={0}
                                                                        max={maxConfig.ca1}
                                                                        value={row.ca1 === 0 ? "" : row.ca1}
                                                                        placeholder="0"
                                                                        onChange={(e) => handleCellChange(row.studentId, "ca1", e.target.value)}
                                                                        className="w-full h-10 rounded-xl border border-indigo-200 px-2 text-center font-bold text-indigo-950 bg-indigo-50/40"
                                                                    />
                                                                </div>
                                                                <div className="space-y-0.5">
                                                                    <label className="text-[10px] font-bold text-indigo-700 block">2ND C.A. ({maxConfig.ca2})</label>
                                                                    <input
                                                                        type="number"
                                                                        inputMode="decimal"
                                                                        step="0.5"
                                                                        min={0}
                                                                        max={maxConfig.ca2}
                                                                        value={row.ca2 === 0 ? "" : row.ca2}
                                                                        placeholder="0"
                                                                        onChange={(e) => handleCellChange(row.studentId, "ca2", e.target.value)}
                                                                        className="w-full h-10 rounded-xl border border-indigo-200 px-2 text-center font-bold text-indigo-950 bg-indigo-50/40"
                                                                    />
                                                                </div>
                                                                <div className="space-y-0.5">
                                                                    <label className="text-[10px] font-bold text-blue-900 block">EXAM ({maxConfig.exam60})</label>
                                                                    <input
                                                                        type="number"
                                                                        inputMode="decimal"
                                                                        step="0.5"
                                                                        min={0}
                                                                        max={maxConfig.exam60}
                                                                        value={row.exam60 === 0 ? "" : row.exam60}
                                                                        placeholder="0"
                                                                        onChange={(e) => handleCellChange(row.studentId, "exam60", e.target.value)}
                                                                        className="w-full h-10 rounded-xl border border-blue-300 px-2 text-center font-extrabold text-blue-950 bg-blue-50/60"
                                                                    />
                                                                </div>
                                                            </div>

                                                            <div className="flex items-center justify-between text-xs bg-slate-50 rounded-xl px-3 py-2 font-bold text-slate-700">
                                                                <span>Activity: {row.activityTotal} → {row.activity20}%</span>
                                                                <span>Total C.A.: {row.totalCa40}%</span>
                                                                <span className="text-blue-800">Final: {row.total100}%</span>
                                                            </div>

                                                            <div className="space-y-0.5">
                                                                <label className="text-[10px] font-bold text-slate-600 block">Remarks</label>
                                                                <input
                                                                    type="text"
                                                                    value={row.remarks}
                                                                    placeholder={row.autoRemark || "Auto-generated remark"}
                                                                    onChange={(e) => handleRemarkChange(row.studentId, e.target.value)}
                                                                    className="w-full h-10 rounded-xl border border-slate-200 px-3 text-slate-800 bg-white"
                                                                />
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>

                                    {/* Desktop / Tablet Full Spreadsheet Grid (>= md) */}
                                    <div className="hidden md:block overflow-x-auto max-h-[68vh] overflow-y-auto">
                                    <table className="w-full border-collapse text-xs">
                                        <thead className="sticky top-0 z-20">
                                            <tr className="bg-blue-900 text-white text-[10px] font-bold uppercase tracking-tight">
                                                <th rowSpan={2} className="sticky left-0 z-30 bg-blue-950 border border-blue-800 px-2 py-2 text-center w-9">
                                                    S/N
                                                </th>
                                                <th rowSpan={2} className="sticky left-9 z-30 bg-blue-950 border border-blue-800 px-3 py-2 text-left min-w-[180px]">
                                                    NAMES
                                                </th>
                                                <th className="border border-blue-800 px-1 py-1.5 text-center w-12">QUIZ/ORAL</th>
                                                <th className="border border-blue-800 px-1 py-1.5 text-center w-12">PRAC</th>
                                                <th className="border border-blue-800 px-1 py-1.5 text-center w-12">CREAT</th>
                                                <th className="border border-blue-800 px-1 py-1.5 text-center w-12">ATTEND</th>
                                                <th colSpan={4} className="border border-blue-800 px-1 py-1 text-center bg-blue-800">
                                                    CLASS-WORK
                                                </th>
                                                <th colSpan={4} className="border border-blue-800 px-1 py-1 text-center bg-blue-800/80">
                                                    ASSIGNMENT
                                                </th>
                                                {canEditAffectiveOnSubjectSheet && (
                                                    <>
                                                        <th className="border border-amber-700 bg-amber-800 px-1 py-1.5 text-center w-11" title="Graded by Class Teacher">NEAT</th>
                                                        <th className="border border-amber-700 bg-amber-800 px-1 py-1.5 text-center w-11" title="Graded by Class Teacher">ATTI</th>
                                                        <th className="border border-amber-700 bg-amber-800 px-1 py-1.5 text-center w-11" title="Graded by Class Teacher">EXCR</th>
                                                        <th className="border border-amber-700 bg-amber-800 px-1 py-1.5 text-center w-11" title="Graded by Class Teacher">F.TRP</th>
                                                    </>
                                                )}
                                                <th className="border border-blue-800 px-1.5 py-1.5 text-center bg-sky-900 w-12">TOTAL</th>
                                                <th className="border border-blue-800 px-1.5 py-1.5 text-center bg-sky-800 w-12">20%</th>
                                                <th className="border border-blue-800 px-1 py-1.5 text-center bg-indigo-900 w-12">1ST CA</th>
                                                <th className="border border-blue-800 px-1 py-1.5 text-center bg-indigo-900 w-12">2ND CA</th>
                                                <th className="border border-blue-800 px-1.5 py-1.5 text-center bg-sky-800 w-12">40%</th>
                                                <th className="border border-blue-800 px-1 py-1.5 text-center bg-indigo-950 w-14">EXAM 60%</th>
                                                <th className="border border-blue-800 px-1.5 py-1.5 text-center bg-blue-950 w-12">100%</th>
                                                <th rowSpan={2} className="border border-blue-800 px-2 py-2 text-center bg-blue-950 w-12">
                                                    POS
                                                </th>
                                                <th rowSpan={2} className="border border-blue-800 px-2 py-2 text-left bg-blue-950 min-w-[115px]">
                                                    REMARKS
                                                </th>
                                            </tr>

                                            <tr className="bg-blue-100 text-blue-950 text-[10px] font-extrabold">
                                                {visibleActivityFields.map((f) => (
                                                    <th
                                                        key={f.key}
                                                        className={`border border-slate-300 py-1 text-center ${
                                                            f.owner === "class" ? "bg-amber-100 text-amber-950" : ""
                                                        }`}
                                                    >
                                                        {maxConfig[f.key]}
                                                    </th>
                                                ))}
                                                <th className="border border-slate-300 py-1 text-center bg-sky-200">{maxActivityTotal}</th>
                                                <th className="border border-slate-300 py-1 text-center bg-sky-200">20</th>
                                                <th className="border border-slate-300 py-1 text-center bg-indigo-100">{maxConfig.ca1}</th>
                                                <th className="border border-slate-300 py-1 text-center bg-indigo-100">{maxConfig.ca2}</th>
                                                <th className="border border-slate-300 py-1 text-center bg-sky-200">40</th>
                                                <th className="border border-slate-300 py-1 text-center bg-indigo-200">{maxConfig.exam60}</th>
                                                <th className="border border-slate-300 py-1 text-center bg-blue-200">100</th>
                                            </tr>
                                        </thead>

                                        <tbody>
                                            {filteredRows.map((row, idx) => (
                                                <tr
                                                    key={row.studentId}
                                                    className={idx % 2 === 0 ? "bg-white hover:bg-blue-50/40" : "bg-slate-50/70 hover:bg-blue-50/40"}
                                                >
                                                    <td className="sticky left-0 z-10 bg-inherit border border-slate-200 px-2 py-1 text-center font-bold text-slate-500">
                                                        {idx + 1}
                                                    </td>
                                                    <td className="sticky left-9 z-10 bg-inherit border border-slate-200 px-2.5 py-1 text-left">
                                                        <div className="font-bold text-slate-900 text-xs leading-tight whitespace-nowrap">
                                                            {row.studentName}
                                                        </div>
                                                        <div className="text-[10px] text-slate-400">{row.admissionNumber}</div>
                                                    </td>

                                                    {visibleActivityFields.map((f) => {
                                                        const isClassCol = f.owner === "class";
                                                        const isLocked = isClassCol && !canEditAffectiveOnSubjectSheet;
                                                        return (
                                                            <td
                                                                key={f.key}
                                                                className={`border border-slate-200 p-0.5 text-center ${
                                                                    isClassCol ? "bg-amber-50/70" : ""
                                                                }`}
                                                            >
                                                                {isLocked ? (
                                                                    <span
                                                                        title="Graded by Class Teacher"
                                                                        className="inline-block w-11 leading-7 text-center text-xs font-bold text-amber-900"
                                                                    >
                                                                        {row[f.key] > 0 ? row[f.key] : "—"}
                                                                    </span>
                                                                ) : (
                                                                    <input
                                                                        type="number"
                                                                        step="0.5"
                                                                        min={0}
                                                                        max={maxConfig[f.key]}
                                                                        data-ca-cell={`${idx}:${f.key}`}
                                                                        value={row[f.key] === 0 ? "" : row[f.key]}
                                                                        placeholder="0"
                                                                        onChange={(e) => handleCellChange(row.studentId, f.key, e.target.value)}
                                                                        onKeyDown={(e) => handleCellKeyDown(e, idx, f.key)}
                                                                        className="w-11 h-7 text-center text-xs font-medium text-slate-800 bg-transparent focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 rounded"
                                                                    />
                                                                )}
                                                            </td>
                                                        );
                                                    })}

                                                    <td className="border border-slate-200 px-1.5 py-1 text-center font-bold bg-sky-50 text-slate-800">
                                                        {row.activityTotal > 0 ? row.activityTotal : "—"}
                                                    </td>

                                                    <td className="border border-slate-200 px-1.5 py-1 text-center font-extrabold bg-sky-100/70 text-blue-900">
                                                        {row.activity20 > 0 ? row.activity20 : "—"}
                                                    </td>

                                                    <td className="border border-slate-200 p-0.5 text-center bg-indigo-50/40">
                                                        <input
                                                            type="number"
                                                            step="0.5"
                                                            min={0}
                                                            max={maxConfig.ca1}
                                                            data-ca-cell={`${idx}:ca1`}
                                                            value={row.ca1 === 0 ? "" : row.ca1}
                                                            placeholder="0"
                                                            onChange={(e) => handleCellChange(row.studentId, "ca1", e.target.value)}
                                                            onKeyDown={(e) => handleCellKeyDown(e, idx, "ca1")}
                                                            className="w-11 h-7 text-center text-xs font-semibold text-indigo-950 bg-transparent focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 rounded"
                                                        />
                                                    </td>

                                                    <td className="border border-slate-200 p-0.5 text-center bg-indigo-50/40">
                                                        <input
                                                            type="number"
                                                            step="0.5"
                                                            min={0}
                                                            max={maxConfig.ca2}
                                                            data-ca-cell={`${idx}:ca2`}
                                                            value={row.ca2 === 0 ? "" : row.ca2}
                                                            placeholder="0"
                                                            onChange={(e) => handleCellChange(row.studentId, "ca2", e.target.value)}
                                                            onKeyDown={(e) => handleCellKeyDown(e, idx, "ca2")}
                                                            className="w-11 h-7 text-center text-xs font-semibold text-indigo-950 bg-transparent focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 rounded"
                                                        />
                                                    </td>

                                                    <td className="border border-slate-200 px-1.5 py-1 text-center font-extrabold bg-sky-100 text-blue-950">
                                                        {row.totalCa40 > 0 ? row.totalCa40 : "—"}
                                                    </td>

                                                    <td className="border border-slate-200 p-0.5 text-center bg-indigo-50/70">
                                                        <input
                                                            type="number"
                                                            step="0.5"
                                                            min={0}
                                                            max={maxConfig.exam60}
                                                            data-ca-cell={`${idx}:exam60`}
                                                            value={row.exam60 === 0 ? "" : row.exam60}
                                                            placeholder="0"
                                                            onChange={(e) => handleCellChange(row.studentId, "exam60", e.target.value)}
                                                            onKeyDown={(e) => handleCellKeyDown(e, idx, "exam60")}
                                                            className="w-12 h-7 text-center text-xs font-bold text-indigo-950 bg-transparent focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 rounded"
                                                        />
                                                    </td>

                                                    <td
                                                        className={`border border-slate-200 px-1.5 py-1 text-center font-black ${
                                                            row.total100 >= 70
                                                                ? "bg-emerald-100 text-emerald-900"
                                                                : row.total100 >= 40
                                                                ? "bg-blue-100 text-blue-950"
                                                                : row.total100 > 0
                                                                ? "bg-rose-100 text-rose-800"
                                                                : "bg-slate-100 text-slate-400"
                                                        }`}
                                                    >
                                                        {row.total100 > 0 ? row.total100 : "—"}
                                                    </td>

                                                    <td className="border border-slate-200 px-1.5 py-1 text-center font-bold text-slate-700">
                                                        {row.position}
                                                    </td>

                                                    <td className="border border-slate-200 p-0.5">
                                                        <input
                                                            type="text"
                                                            value={row.remarks}
                                                            placeholder={row.autoRemark || "Auto"}
                                                            onChange={(e) => handleRemarkChange(row.studentId, e.target.value)}
                                                            className="w-full h-7 px-1.5 text-xs text-slate-700 bg-transparent focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 rounded"
                                                        />
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>

                                {sheetMeta && (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 px-5 py-4 bg-slate-50 border-t border-slate-200 text-xs">
                                        <div className="flex items-end justify-between gap-3 rounded-xl bg-white border border-slate-200 p-3">
                                            <div>
                                                <p className="text-[10px] font-black uppercase text-slate-400">Subject Teacher Attestation</p>
                                                <p className="font-bold text-slate-900 mt-0.5">{sheetMeta.teacherName}</p>
                                            </div>
                                            {sheetMeta.teacherSignatureUrl ? (
                                                <img
                                                    src={viewableAssetUrl(sheetMeta.teacherSignatureUrl)}
                                                    alt="Subject Teacher Signature"
                                                    className="h-9 max-w-[120px] object-contain"
                                                />
                                            ) : (
                                                <span className="text-[10px] text-slate-400 font-semibold">__________________</span>
                                            )}
                                        </div>
                                        <div className="flex items-end justify-between gap-3 rounded-xl bg-white border border-slate-200 p-3">
                                            <div>
                                                <p className="text-[10px] font-black uppercase text-slate-400">Class Teacher Attestation</p>
                                                <p className="font-bold text-slate-900 mt-0.5">{sheetMeta.classTeacherName}</p>
                                            </div>
                                            {sheetMeta.classTeacherSignatureUrl ? (
                                                <img
                                                    src={viewableAssetUrl(sheetMeta.classTeacherSignatureUrl)}
                                                    alt="Class Teacher Signature"
                                                    className="h-9 max-w-[120px] object-contain"
                                                />
                                            ) : (
                                                <span className="text-[10px] text-slate-400 font-semibold">__________________</span>
                                            )}
                                        </div>
                                    </div>
                                )}
                                </>
                            )}
                        </CardContent>
                    </Card>
                </>
            )}
        </div>
    );
}

export default function TeacherCaSheetPage() {
    return (
        <Suspense
            fallback={
                <div className="flex items-center justify-center min-h-[60vh] text-blue-700 gap-2 font-semibold">
                    <Loader2 className="w-5 h-5 animate-spin" /> Loading Digital C.A. Sheet...
                </div>
            }
        >
            <TeacherCaSheetPageContent />
        </Suspense>
    );
}
