"use client";

import React, { useEffect, useState } from "react";
import {
    getClassTeacherWorkspace,
    listK12Students,
    getStudentDossierEntry,
    saveStudentDossierEntry,
} from "@/actions/k12-school-ops";
import {
    CLASS_TEACHER_COMMENT_BANK,
    PRINCIPAL_COMMENT_BANK,
    getPerformancePrincipalComment,
} from "@/lib/report-comments";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
    ClipboardCheck,
    Save,
    Loader2,
    ChevronLeft,
    ChevronRight,
    HeartPulse,
    ShieldCheck,
    Activity,
    MessageSquare,
    CalendarCheck,
    Users,
    Sparkles,
    RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const RATING_LABELS: Record<number, string> = {
    5: "Excellent",
    4: "Good",
    3: "Fair",
    2: "Poor",
    1: "Very Poor",
};

export default function ClassTeacherDossierPage() {
    const [loading, setLoading] = useState(true);
    const [loadingStudent, setLoadingStudent] = useState(false);
    const [saving, setSaving] = useState(false);

    const [sessions, setSessions] = useState<any[]>([]);
    const [groups, setGroups] = useState<any[]>([]);
    const [traits, setTraits] = useState<any[]>([]);
    const [students, setStudents] = useState<any[]>([]);

    const [selectedGroupId, setSelectedGroupId] = useState<number>(0);
    const [selectedSessionId, setSelectedSessionId] = useState<number>(0);
    const [selectedTerm, setSelectedTerm] = useState<"1" | "2" | "3">("1");
    const [currentIdx, setCurrentIdx] = useState<number>(0);

    // Dossier form state
    const [daysOpen, setDaysOpen] = useState<number>(65);
    const [daysPresent, setDaysPresent] = useState<number>(60);
    const [daysAbsent, setDaysAbsent] = useState<number>(5);
    const [nextTermStarts, setNextTermStarts] = useState<string>("");
    const [classTeacherComment, setClassTeacherComment] = useState<string>("");
    const [headTeacherComment, setHeadTeacherComment] = useState<string>("");
    const [anecdote, setAnecdote] = useState<string>("");
    const [traitScores, setTraitScores] = useState<Record<number, number>>({});
    const [studentPerf, setStudentPerf] = useState<{
        averageScore: number;
        totalScore: number;
        subjectsCount: number;
    }>({ averageScore: 0, totalScore: 0, subjectsCount: 0 });
    const [teacherBankCategory, setTeacherBankCategory] = useState<string>(
        CLASS_TEACHER_COMMENT_BANK[0].category
    );
    const [principalBankCategory, setPrincipalBankCategory] = useState<string>(
        PRINCIPAL_COMMENT_BANK[0].category
    );

    // Conduct
    const [greenCount, setGreenCount] = useState<number>(0);
    const [greenDeed, setGreenDeed] = useState<string>("");
    const [redCount, setRedCount] = useState<number>(0);
    const [redComment, setRedComment] = useState<string>("");

    // Physical & Health
    const [height, setHeight] = useState<string>("");
    const [weight, setWeight] = useState<string>("");
    const [illnessDays, setIllnessDays] = useState<number>(0);
    const [natureOfIllness, setNatureOfIllness] = useState<string>("");
    const [cleanlinessRating, setCleanlinessRating] = useState<string>("Good");
    const [healthRemarks, setHealthRemarks] = useState<string>("");

    // Next Term Needs
    const [schoolFees, setSchoolFees] = useState<string>("");
    const [transport, setTransport] = useState<string>("");
    const [textbooks, setTextbooks] = useState<string>("");
    const [ebooks, setEbooks] = useState<string>("");
    const [others, setOthers] = useState<string>("");
    const [totalNeeds, setTotalNeeds] = useState<string>("");

    useEffect(() => {
        init();
    }, []);

    useEffect(() => {
        if (selectedGroupId) {
            loadStudents(selectedGroupId);
        }
    }, [selectedGroupId]);

    useEffect(() => {
        const student = students[currentIdx];
        if (student && selectedSessionId) {
            loadDossier(student.id, selectedSessionId, selectedTerm);
        }
    }, [students, currentIdx, selectedSessionId, selectedTerm]);

    const init = async () => {
        setLoading(true);
        const res = await getClassTeacherWorkspace();
        if (res.success) {
            setSessions(res.sessions || []);
            setGroups(res.assignedGroups || []);
            setTraits(res.traits || []);
            if (res.activeSession) setSelectedSessionId(res.activeSession.id);
            if (res.assignedGroups && res.assignedGroups.length > 0) {
                setSelectedGroupId(res.assignedGroups[0].id);
            }
        } else {
            toast.error(res.error || "Unable to load Class Teacher workspace");
        }
        setLoading(false);
    };

    const loadStudents = async (groupId: number) => {
        const res = await listK12Students(undefined, groupId);
        if (res.success) {
            setStudents(res.students);
            setCurrentIdx(0);
        }
    };

    const loadDossier = async (studentId: number, sessionId: number, term: "1" | "2" | "3") => {
        setLoadingStudent(true);
        const res = await getStudentDossierEntry(studentId, sessionId, term);
        if (res.success && res.dossier) {
            const d = res.dossier;
            const perf = (res as any).performance || { averageScore: 0, totalScore: 0, subjectsCount: 0 };
            setStudentPerf(perf);
            setDaysOpen(d.daysOpen ?? 65);
            setDaysPresent(d.daysPresent ?? 0);
            setDaysAbsent(d.daysAbsent ?? 0);
            setNextTermStarts(d.nextTermStarts || "");
            setClassTeacherComment(d.classTeacherComment || "");
            setHeadTeacherComment(d.headTeacherComment || "");
            setAnecdote(d.anecdote || "");
            setTraitScores(d.traitScores || {});
            setGreenCount(d.conduct?.greenCount ?? 0);
            setGreenDeed(d.conduct?.greenDeed || "");
            setRedCount(d.conduct?.redCount ?? 0);
            setRedComment(d.conduct?.redComment || "");
            setHeight(d.vitals?.height || "");
            setWeight(d.vitals?.weight || "");
            setIllnessDays(d.vitals?.illnessDays ?? 0);
            setNatureOfIllness(d.vitals?.natureOfIllness || "");
            setCleanlinessRating(d.vitals?.cleanlinessRating || "Good");
            setHealthRemarks(d.vitals?.healthRemarks || "");
            setSchoolFees(d.nextTermNeeds?.schoolFees || "");
            setTransport(d.nextTermNeeds?.transport || "");
            setTextbooks(d.nextTermNeeds?.textbooks || "");
            setEbooks(d.nextTermNeeds?.ebooks || "");
            setOthers(d.nextTermNeeds?.others || "");
            setTotalNeeds(d.nextTermNeeds?.total || "");
        }
        setLoadingStudent(false);
    };

    const currentStudent = students[currentIdx] || null;
    const psychomotorTraits = traits.filter((t) => t.category === "psychomotor");
    const affectiveTraits = traits.filter((t) => t.category === "affective");

    const handleSave = async () => {
        if (!currentStudent || !selectedSessionId) return;
        setSaving(true);
        const res = await saveStudentDossierEntry({
            studentId: currentStudent.id,
            sessionId: selectedSessionId,
            term: selectedTerm,
            daysOpen,
            daysPresent,
            daysAbsent,
            nextTermStarts,
            classTeacherComment,
            headTeacherComment,
            traitScores,
            anecdote,
            conduct: { greenCount, greenDeed, redCount, redComment },
            vitals: { height, weight, illnessDays, natureOfIllness, cleanlinessRating, healthRemarks },
            nextTermNeeds: { schoolFees, transport, textbooks, ebooks, others, total: totalNeeds },
        });
        if (res.success) {
            toast.success(`Report card dossier saved for ${currentStudent.name}`);
        } else {
            toast.error(res.error || "Failed to save dossier");
        }
        setSaving(false);
    };

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-50">
                <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
            </div>
        );
    }

    return (
        <div className="p-6 md:p-8 max-w-[1600px] w-full mx-auto space-y-6 bg-slate-50 min-h-screen">
            {/* Header & Selectors */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-lg shadow-emerald-200">
                        <ClipboardCheck className="w-6 h-6" />
                    </div>
                    <div>
                        <h1 className="text-2xl md:text-3xl font-black text-slate-900 tracking-tight">
                            Class Teacher Report Card Dossier
                        </h1>
                        <p className="text-sm text-slate-500 font-medium">
                            Record Class Teacher comments, Psychomotor &amp; Sports skills, Affective behaviours, Attendance, Conduct, Health &amp; Next Term Needs.
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <select
                        value={selectedGroupId}
                        onChange={(e) => setSelectedGroupId(Number(e.target.value))}
                        className="h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold bg-white"
                    >
                        {groups.length === 0 && <option value={0}>No Assigned Classes</option>}
                        {groups.map((g) => (
                            <option key={g.id} value={g.id}>
                                {g.name} {g.unitName ? `(${g.unitName})` : ""}
                            </option>
                        ))}
                    </select>

                    <select
                        value={selectedSessionId}
                        onChange={(e) => setSelectedSessionId(Number(e.target.value))}
                        className="h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold bg-white"
                    >
                        {sessions.map((s) => (
                            <option key={s.id} value={s.id}>
                                {s.name}
                            </option>
                        ))}
                    </select>

                    <select
                        value={selectedTerm}
                        onChange={(e) => setSelectedTerm(e.target.value as "1" | "2" | "3")}
                        className="h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold bg-white"
                    >
                        <option value="1">1st Term</option>
                        <option value="2">2nd Term</option>
                        <option value="3">3rd Term</option>
                    </select>

                    <Button
                        onClick={handleSave}
                        disabled={saving || !currentStudent}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl gap-2 px-5"
                    >
                        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                        Save Dossier
                    </Button>
                </div>
            </div>

            {groups.length === 0 ? (
                <Card className="rounded-2xl border-dashed border-slate-300">
                    <CardContent className="py-16 text-center text-slate-500">
                        <Users className="w-10 h-10 mx-auto mb-3 opacity-40" />
                        <p className="font-bold">You are not assigned as a Class Teacher for any class yet.</p>
                        <p className="text-xs mt-1">Ask a school admin to assign your class under School Operations Hub.</p>
                    </CardContent>
                </Card>
            ) : students.length === 0 ? (
                <Card className="rounded-2xl border-dashed border-slate-300">
                    <CardContent className="py-16 text-center text-slate-500">
                        <Users className="w-10 h-10 mx-auto mb-3 opacity-40" />
                        <p className="font-bold">No students enrolled in this class arm yet.</p>
                    </CardContent>
                </Card>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* Left: Student Picker */}
                    <Card className="lg:col-span-3 rounded-2xl border-slate-200 h-fit">
                        <CardHeader className="pb-3">
                            <CardTitle className="text-sm font-black uppercase text-slate-500">
                                Class List ({students.length})
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-2 space-y-1 max-h-[650px] overflow-y-auto">
                            {students.map((s, idx) => (
                                <button
                                    key={s.id}
                                    type="button"
                                    onClick={() => setCurrentIdx(idx)}
                                    className={cn(
                                        "w-full text-left px-3 py-2.5 rounded-xl text-xs transition-all",
                                        idx === currentIdx
                                            ? "bg-emerald-600 text-white font-bold shadow"
                                            : "hover:bg-slate-100 text-slate-700 font-semibold"
                                    )}
                                >
                                    <div className="truncate">{s.name}</div>
                                    <div
                                        className={cn(
                                            "text-[10px] font-mono",
                                            idx === currentIdx ? "text-emerald-100" : "text-slate-400"
                                        )}
                                    >
                                        {s.admissionNumber || s.matricNumber || `Student #${s.id}`}
                                    </div>
                                </button>
                            ))}
                        </CardContent>
                    </Card>

                    {/* Right: Dossier Editor */}
                    <div className="lg:col-span-9 space-y-6">
                        {/* Active Student Banner */}
                        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between">
                            <div>
                                <Badge className="bg-emerald-100 text-emerald-700 border-none text-[10px] uppercase mb-1">
                                    Student {currentIdx + 1} of {students.length}
                                </Badge>
                                <h2 className="text-xl font-black text-slate-900">{currentStudent?.name}</h2>
                                <p className="text-xs font-mono text-slate-500">
                                    {currentStudent?.admissionNumber || currentStudent?.matricNumber}
                                </p>
                            </div>
                            <div className="flex items-center gap-2">
                                <Button
                                    variant="outline"
                                    size="icon"
                                    disabled={currentIdx === 0}
                                    onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                                    className="rounded-xl"
                                >
                                    <ChevronLeft className="w-4 h-4" />
                                </Button>
                                <Button
                                    variant="outline"
                                    size="icon"
                                    disabled={currentIdx >= students.length - 1}
                                    onClick={() => setCurrentIdx((i) => Math.min(students.length - 1, i + 1))}
                                    className="rounded-xl"
                                >
                                    <ChevronRight className="w-4 h-4" />
                                </Button>
                            </div>
                        </div>

                        {loadingStudent ? (
                            <div className="py-16 flex justify-center">
                                <Loader2 className="w-7 h-7 animate-spin text-emerald-600" />
                            </div>
                        ) : (
                            <>
                                {/* 1. Attendance */}
                                <Card className="rounded-2xl border-slate-200">
                                    <CardHeader className="pb-3">
                                        <CardTitle className="text-base font-black flex items-center gap-2">
                                            <CalendarCheck className="w-4 h-4 text-indigo-600" />
                                            Attendance &amp; Resumption
                                        </CardTitle>
                                    </CardHeader>
                                    <CardContent className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                        <div>
                                            <label className="text-[11px] font-bold uppercase text-slate-500">Days Opened</label>
                                            <Input
                                                type="number"
                                                value={daysOpen}
                                                onChange={(e) => {
                                                    const v = parseInt(e.target.value, 10) || 0;
                                                    setDaysOpen(v);
                                                    setDaysAbsent(Math.max(0, v - daysPresent));
                                                }}
                                                className="mt-1 rounded-xl font-bold"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-[11px] font-bold uppercase text-slate-500">Days Present</label>
                                            <Input
                                                type="number"
                                                value={daysPresent}
                                                onChange={(e) => {
                                                    const v = parseInt(e.target.value, 10) || 0;
                                                    setDaysPresent(v);
                                                    setDaysAbsent(Math.max(0, daysOpen - v));
                                                }}
                                                className="mt-1 rounded-xl font-bold"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-[11px] font-bold uppercase text-slate-500">Days Absent</label>
                                            <Input
                                                type="number"
                                                value={daysAbsent}
                                                onChange={(e) => setDaysAbsent(parseInt(e.target.value, 10) || 0)}
                                                className="mt-1 rounded-xl font-bold"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-[11px] font-bold uppercase text-slate-500">Next Term Begins</label>
                                            <Input
                                                type="date"
                                                value={nextTermStarts}
                                                onChange={(e) => setNextTermStarts(e.target.value)}
                                                className="mt-1 rounded-xl"
                                            />
                                        </div>
                                    </CardContent>
                                </Card>

                                {/* 2. Psychomotor & Sports + Affective Ratings */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <Card className="rounded-2xl border-slate-200">
                                        <CardHeader className="pb-3">
                                            <CardTitle className="text-base font-black flex items-center gap-2">
                                                <Activity className="w-4 h-4 text-emerald-600" />
                                                Psychomotor &amp; Sports Skills (1–5)
                                            </CardTitle>
                                            <CardDescription>5 = Excellent, 4 = Good, 3 = Fair, 2 = Poor, 1 = Very Poor</CardDescription>
                                        </CardHeader>
                                        <CardContent className="space-y-3">
                                            {psychomotorTraits.map((t) => {
                                                const val = traitScores[t.id] || 0;
                                                return (
                                                    <div key={t.id} className="flex items-center justify-between gap-2">
                                                        <span className="text-xs font-bold text-slate-800">{t.name}</span>
                                                        <div className="flex gap-1">
                                                            {[1, 2, 3, 4, 5].map((n) => (
                                                                <button
                                                                    key={n}
                                                                    type="button"
                                                                    title={RATING_LABELS[n]}
                                                                    onClick={() =>
                                                                        setTraitScores({ ...traitScores, [t.id]: n })
                                                                    }
                                                                    className={cn(
                                                                        "w-8 h-8 rounded-lg text-xs font-black border transition-all",
                                                                        val === n
                                                                            ? "bg-emerald-600 text-white border-emerald-600 shadow"
                                                                            : "bg-slate-50 text-slate-600 border-slate-200 hover:border-emerald-400"
                                                                    )}
                                                                >
                                                                    {n}
                                                                </button>
                                                            ))}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </CardContent>
                                    </Card>

                                    <Card className="rounded-2xl border-slate-200">
                                        <CardHeader className="pb-3">
                                            <CardTitle className="text-base font-black flex items-center gap-2">
                                                <ShieldCheck className="w-4 h-4 text-indigo-600" />
                                                Affective &amp; Behaviours (1–5)
                                            </CardTitle>
                                            <CardDescription>Character, punctuality, hygiene &amp; conduct ratings</CardDescription>
                                        </CardHeader>
                                        <CardContent className="space-y-3">
                                            {affectiveTraits.map((t) => {
                                                const val = traitScores[t.id] || 0;
                                                return (
                                                    <div key={t.id} className="flex items-center justify-between gap-2">
                                                        <span className="text-xs font-bold text-slate-800">{t.name}</span>
                                                        <div className="flex gap-1">
                                                            {[1, 2, 3, 4, 5].map((n) => (
                                                                <button
                                                                    key={n}
                                                                    type="button"
                                                                    title={RATING_LABELS[n]}
                                                                    onClick={() =>
                                                                        setTraitScores({ ...traitScores, [t.id]: n })
                                                                    }
                                                                    className={cn(
                                                                        "w-8 h-8 rounded-lg text-xs font-black border transition-all",
                                                                        val === n
                                                                            ? "bg-indigo-600 text-white border-indigo-600 shadow"
                                                                            : "bg-slate-50 text-slate-600 border-slate-200 hover:border-indigo-400"
                                                                    )}
                                                                >
                                                                    {n}
                                                                </button>
                                                            ))}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </CardContent>
                                    </Card>
                                </div>

                                {/* 3. Conduct & Physical Health */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <Card className="rounded-2xl border-slate-200">
                                        <CardHeader className="pb-3">
                                            <CardTitle className="text-base font-black">
                                                Conduct (Green Exemplary / Red Reports)
                                            </CardTitle>
                                        </CardHeader>
                                        <CardContent className="space-y-3">
                                            <div className="grid grid-cols-3 gap-2">
                                                <div>
                                                    <label className="text-[10px] font-bold uppercase text-emerald-700">Green Count</label>
                                                    <Input type="number" min={0} value={greenCount} onChange={(e) => setGreenCount(parseInt(e.target.value, 10) || 0)} className="mt-1 rounded-xl" />
                                                </div>
                                                <div className="col-span-2">
                                                    <label className="text-[10px] font-bold uppercase text-emerald-700">Exemplary Deed</label>
                                                    <Input placeholder="e.g. Assisted classmates" value={greenDeed} onChange={(e) => setGreenDeed(e.target.value)} className="mt-1 rounded-xl" />
                                                </div>
                                            </div>
                                            <div className="grid grid-cols-3 gap-2">
                                                <div>
                                                    <label className="text-[10px] font-bold uppercase text-rose-700">Red Count</label>
                                                    <Input type="number" min={0} value={redCount} onChange={(e) => setRedCount(parseInt(e.target.value, 10) || 0)} className="mt-1 rounded-xl" />
                                                </div>
                                                <div className="col-span-2">
                                                    <label className="text-[10px] font-bold uppercase text-rose-700">Bad Conduct Comments</label>
                                                    <Input placeholder="None" value={redComment} onChange={(e) => setRedComment(e.target.value)} className="mt-1 rounded-xl" />
                                                </div>
                                            </div>
                                        </CardContent>
                                    </Card>

                                    <Card className="rounded-2xl border-slate-200">
                                        <CardHeader className="pb-3">
                                            <CardTitle className="text-base font-black flex items-center gap-2">
                                                <HeartPulse className="w-4 h-4 text-rose-500" />
                                                Physical Development &amp; Health
                                            </CardTitle>
                                        </CardHeader>
                                        <CardContent className="grid grid-cols-2 gap-3">
                                            <div>
                                                <label className="text-[10px] font-bold uppercase text-slate-500">Height (m)</label>
                                                <Input placeholder="e.g. 1.35m" value={height} onChange={(e) => setHeight(e.target.value)} className="mt-1 rounded-xl" />
                                            </div>
                                            <div>
                                                <label className="text-[10px] font-bold uppercase text-slate-500">Weight (kg)</label>
                                                <Input placeholder="e.g. 32kg" value={weight} onChange={(e) => setWeight(e.target.value)} className="mt-1 rounded-xl" />
                                            </div>
                                            <div>
                                                <label className="text-[10px] font-bold uppercase text-slate-500">Days Absent (Illness)</label>
                                                <Input type="number" min={0} value={illnessDays} onChange={(e) => setIllnessDays(parseInt(e.target.value, 10) || 0)} className="mt-1 rounded-xl" />
                                            </div>
                                            <div>
                                                <label className="text-[10px] font-bold uppercase text-slate-500">Nature of Illness</label>
                                                <Input placeholder="Nil" value={natureOfIllness} onChange={(e) => setNatureOfIllness(e.target.value)} className="mt-1 rounded-xl" />
                                            </div>
                                            <div>
                                                <label className="text-[10px] font-bold uppercase text-slate-500">Cleanliness Rating</label>
                                                <Input value={cleanlinessRating} onChange={(e) => setCleanlinessRating(e.target.value)} className="mt-1 rounded-xl" />
                                            </div>
                                            <div>
                                                <label className="text-[10px] font-bold uppercase text-slate-500">Health Remarks</label>
                                                <Input placeholder="Fit / Healthy" value={healthRemarks} onChange={(e) => setHealthRemarks(e.target.value)} className="mt-1 rounded-xl" />
                                            </div>
                                        </CardContent>
                                    </Card>
                                </div>

                                {/* 4. Comments, Anecdote & Next Term Needs */}
                                <Card className="rounded-2xl border-slate-200">
                                    <CardHeader className="pb-3">
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                            <div>
                                                <CardTitle className="text-base font-black flex items-center gap-2">
                                                    <MessageSquare className="w-4 h-4 text-indigo-600" />
                                                    Class Teacher &amp; Principal Comments, Anecdote &amp; Next Term Needs
                                                </CardTitle>
                                                <CardDescription className="mt-0.5">
                                                    Pick any pre-loaded comment and edit freely to personalize, or leave Principal&apos;s comment blank to auto-generate from academic performance.
                                                </CardDescription>
                                            </div>
                                            <Badge className="bg-indigo-50 text-indigo-800 border border-indigo-200 text-xs font-extrabold w-fit">
                                                Term Avg: {studentPerf.subjectsCount > 0 ? `${studentPerf.averageScore.toFixed(1)}% (${studentPerf.subjectsCount} subj.)` : "No scores yet"}
                                            </Badge>
                                        </div>
                                    </CardHeader>
                                    <CardContent className="space-y-5">
                                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                                            {/* Class Teacher Comment (Classroom Activities & Behaviour) */}
                                            <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/30 p-4 space-y-3">
                                                <div className="flex items-center justify-between gap-2">
                                                    <div>
                                                        <label className="text-xs font-black uppercase text-emerald-900">
                                                            Class Teacher&apos;s Comment
                                                        </label>
                                                        <p className="text-[11px] text-slate-500">
                                                            Focused on classroom activities, participation &amp; general behaviour
                                                        </p>
                                                    </div>
                                                    {classTeacherComment && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setClassTeacherComment("")}
                                                            className="text-[11px] font-bold text-slate-500 hover:text-rose-600 inline-flex items-center gap-1"
                                                        >
                                                            <RotateCcw className="w-3 h-3" /> Clear
                                                        </button>
                                                    )}
                                                </div>

                                                <div className="space-y-2">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800">
                                                            Pre-loaded Behaviour &amp; Activity Bank
                                                        </span>
                                                        <select
                                                            value={teacherBankCategory}
                                                            onChange={(e) => setTeacherBankCategory(e.target.value)}
                                                            className="h-7 rounded-lg border border-emerald-200 bg-white px-2 text-[11px] font-bold text-slate-700"
                                                        >
                                                            {CLASS_TEACHER_COMMENT_BANK.map((grp) => (
                                                                <option key={grp.category} value={grp.category}>
                                                                    {grp.category}
                                                                </option>
                                                            ))}
                                                        </select>
                                                    </div>
                                                    <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                                                        {(
                                                            CLASS_TEACHER_COMMENT_BANK.find(
                                                                (g) => g.category === teacherBankCategory
                                                            )?.comments || []
                                                        ).map((preset, i) => (
                                                            <button
                                                                key={i}
                                                                type="button"
                                                                onClick={() => setClassTeacherComment(preset)}
                                                                className={cn(
                                                                    "w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] leading-snug border transition-all",
                                                                    classTeacherComment === preset
                                                                        ? "bg-emerald-600 text-white border-emerald-600 font-semibold"
                                                                        : "bg-white text-slate-700 border-slate-200 hover:border-emerald-400 hover:bg-emerald-50"
                                                                )}
                                                            >
                                                                {preset}
                                                            </button>
                                                        ))}
                                                    </div>
                                                </div>

                                                <Textarea
                                                    rows={3}
                                                    placeholder="Select a pre-loaded classroom/behaviour comment above or type your own custom comment..."
                                                    value={classTeacherComment}
                                                    onChange={(e) => setClassTeacherComment(e.target.value)}
                                                    className="rounded-xl bg-white text-xs"
                                                />
                                            </div>

                                            {/* Principal / Head Teacher Comment (Performance-Based) */}
                                            <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/30 p-4 space-y-3">
                                                <div className="flex items-center justify-between gap-2">
                                                    <div>
                                                        <label className="text-xs font-black uppercase text-indigo-900">
                                                            Principal / Head Teacher&apos;s Comment
                                                        </label>
                                                        <p className="text-[11px] text-slate-500">
                                                            Auto-matched to academic performance; click to apply or overwrite
                                                        </p>
                                                    </div>
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() =>
                                                            setHeadTeacherComment(
                                                                getPerformancePrincipalComment(
                                                                    studentPerf.averageScore,
                                                                    selectedTerm === "3"
                                                                )
                                                            )
                                                        }
                                                        className="h-7 px-2.5 text-[11px] font-bold border-indigo-300 text-indigo-700 bg-white hover:bg-indigo-50 rounded-lg gap-1"
                                                    >
                                                        <Sparkles className="w-3 h-3" />
                                                        Auto-Fill ({studentPerf.averageScore.toFixed(0)}%)
                                                    </Button>
                                                </div>

                                                {/* Performance auto-preview banner */}
                                                <div className="rounded-xl bg-white border border-indigo-100 px-3 py-2 text-[11px] text-slate-600">
                                                    <span className="font-black text-indigo-700 uppercase text-[10px] mr-1.5">
                                                        Auto Performance Comment:
                                                    </span>
                                                    <span className="italic">
                                                        {getPerformancePrincipalComment(
                                                            studentPerf.averageScore,
                                                            selectedTerm === "3"
                                                        )}
                                                    </span>
                                                </div>

                                                <div className="space-y-2">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="text-[10px] font-black uppercase tracking-wider text-indigo-800">
                                                            Pre-loaded Principal Comment Bank
                                                        </span>
                                                        <select
                                                            value={principalBankCategory}
                                                            onChange={(e) => setPrincipalBankCategory(e.target.value)}
                                                            className="h-7 rounded-lg border border-indigo-200 bg-white px-2 text-[11px] font-bold text-slate-700"
                                                        >
                                                            {PRINCIPAL_COMMENT_BANK.map((grp) => (
                                                                <option key={grp.category} value={grp.category}>
                                                                    {grp.category}
                                                                </option>
                                                            ))}
                                                        </select>
                                                    </div>
                                                    <div className="space-y-1.5 max-h-28 overflow-y-auto pr-1">
                                                        {(
                                                            PRINCIPAL_COMMENT_BANK.find(
                                                                (g) => g.category === principalBankCategory
                                                            )?.comments || []
                                                        ).map((preset, i) => (
                                                            <button
                                                                key={i}
                                                                type="button"
                                                                onClick={() => setHeadTeacherComment(preset)}
                                                                className={cn(
                                                                    "w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] leading-snug border transition-all",
                                                                    headTeacherComment === preset
                                                                        ? "bg-indigo-600 text-white border-indigo-600 font-semibold"
                                                                        : "bg-white text-slate-700 border-slate-200 hover:border-indigo-400 hover:bg-indigo-50"
                                                                )}
                                                            >
                                                                {preset}
                                                            </button>
                                                        ))}
                                                    </div>
                                                </div>

                                                <Textarea
                                                    rows={3}
                                                    placeholder="Leave blank to automatically use the performance-based Principal comment above, or overwrite here..."
                                                    value={headTeacherComment}
                                                    onChange={(e) => setHeadTeacherComment(e.target.value)}
                                                    className="rounded-xl bg-white text-xs"
                                                />
                                            </div>
                                        </div>

                                        <div>
                                            <label className="text-[11px] font-bold uppercase text-slate-500">Anecdote</label>
                                            <Input
                                                placeholder="Notable positive observation during the term..."
                                                value={anecdote}
                                                onChange={(e) => setAnecdote(e.target.value)}
                                                className="mt-1 rounded-xl"
                                            />
                                        </div>

                                        <div className="border-t border-slate-200 pt-4">
                                            <p className="text-[11px] font-black uppercase text-slate-500 mb-2">
                                                Next Term Needs (Optional — appears on Ministry Report Sheet)
                                            </p>
                                            <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
                                                <Input placeholder="School Fees" value={schoolFees} onChange={(e) => setSchoolFees(e.target.value)} className="rounded-xl text-xs" />
                                                <Input placeholder="Transport" value={transport} onChange={(e) => setTransport(e.target.value)} className="rounded-xl text-xs" />
                                                <Input placeholder="Textbooks" value={textbooks} onChange={(e) => setTextbooks(e.target.value)} className="rounded-xl text-xs" />
                                                <Input placeholder="E-Books" value={ebooks} onChange={(e) => setEbooks(e.target.value)} className="rounded-xl text-xs" />
                                                <Input placeholder="Others" value={others} onChange={(e) => setOthers(e.target.value)} className="rounded-xl text-xs" />
                                                <Input placeholder="Total (₦)" value={totalNeeds} onChange={(e) => setTotalNeeds(e.target.value)} className="rounded-xl text-xs font-bold" />
                                            </div>
                                        </div>

                                        <div className="flex justify-end pt-2">
                                            <Button
                                                onClick={handleSave}
                                                disabled={saving}
                                                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl gap-2 px-8"
                                            >
                                                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                                                Save Student Report Card Dossier
                                            </Button>
                                        </div>
                                    </CardContent>
                                </Card>
                            </>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
