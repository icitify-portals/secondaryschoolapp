"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
    getCurriculumGradebookData,
    saveCurriculumScores,
} from "@/actions/branch-templates";
import {
    type BranchCurriculumConfig,
    computeGradeFromBands,
    formatOrdinal,
} from "@/lib/report-templates-config";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Loader2, Save, Search, BookOpen, Calculator, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";

interface GradebookRow {
    studentId: number;
    enrollmentId: number;
    name: string;
    matricNumber: string;
    breakdown: Record<string, number>;
    remark: string;
}

interface Props {
    courseId: number;
    sessionId: number;
    term: "1" | "2" | "3";
    groupId?: number;
}

export default function CurriculumGradebook({ courseId, sessionId, term, groupId }: Props) {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [search, setSearch] = useState("");
    const [unit, setUnit] = useState<any>(null);
    const [course, setCourse] = useState<any>(null);
    const [parentGroup, setParentGroup] = useState<{ id: number; name: string; code: string } | null>(null);
    const [group, setGroup] = useState<any>(null);
    const [curriculum, setCurriculum] = useState<BranchCurriculumConfig | null>(null);
    const [rows, setRows] = useState<GradebookRow[]>([]);
    const [classPositions, setClassPositions] = useState<
        Record<number, { rank: number; outOf: number; average: number; total: number; label: string }>
    >({});

    useEffect(() => {
        if (courseId && sessionId) {
            load();
        }
    }, [courseId, sessionId, term, groupId]);

    const load = async () => {
        setLoading(true);
        const res = await getCurriculumGradebookData(courseId, sessionId, term, groupId);
        if (res.success && res.curriculum) {
            setUnit(res.unit);
            setCourse(res.course);
            setParentGroup((res as any).parentGroup || null);
            setGroup(res.group);
            setCurriculum(res.curriculum);
            setClassPositions((res as any).classPositions || {});
            setRows(
                (res.students || []).map((s: any) => ({
                    studentId: s.studentId,
                    enrollmentId: s.enrollmentId || 0,
                    name: s.name,
                    matricNumber: s.matricNumber || "",
                    breakdown: s.breakdown || {},
                    remark: s.remark || "",
                }))
            );
        } else {
            toast.error(res.error || "Failed to load curriculum gradebook");
        }
        setLoading(false);
    };

    const updateComponentScore = (
        studentId: number,
        key: string,
        maxScore: number,
        rawValue: string
    ) => {
        const parsed = rawValue === "" ? 0 : parseFloat(rawValue);
        const safe = Number.isFinite(parsed) ? Math.max(0, Math.min(maxScore, parsed)) : 0;
        setRows((prev) =>
            prev.map((r) =>
                r.studentId === studentId
                    ? { ...r, breakdown: { ...r.breakdown, [key]: safe } }
                    : r
            )
        );
    };

    const updateRemark = (studentId: number, remark: string) => {
        setRows((prev) =>
            prev.map((r) => (r.studentId === studentId ? { ...r, remark } : r))
        );
    };

    const computedRows = useMemo(() => {
        if (!curriculum) return [];
        const withTotals = rows.map((r) => {
            const total = curriculum.assessments.reduce(
                (sum, a) => sum + Number(r.breakdown[a.key] || 0),
                0
            );
            const rounded = Math.round(total * 100) / 100;
            const graded = computeGradeFromBands(rounded, curriculum.gradeBands);
            return { ...r, total: rounded, grade: graded.grade, autoRemark: graded.remark };
        });

        const sorted = [...withTotals].map((x) => x.total).sort((a, b) => b - a);
        return withTotals.map((x) => {
            const rank = sorted.indexOf(x.total) + 1;
            return {
                ...x,
                position: x.total > 0 ? `${formatOrdinal(rank)} / ${withTotals.length}` : "—",
                classPosition: classPositions[x.studentId]?.label || "—",
                classAverageAll: classPositions[x.studentId]?.average ?? null,
            };
        });
    }, [rows, curriculum, classPositions]);

    const classAverage = useMemo(() => {
        if (computedRows.length === 0) return "0.0";
        const sum = computedRows.reduce((s, r) => s + r.total, 0);
        return (sum / computedRows.length).toFixed(1);
    }, [computedRows]);

    const filteredRows = computedRows.filter(
        (r) =>
            r.name.toLowerCase().includes(search.toLowerCase()) ||
            r.matricNumber.toLowerCase().includes(search.toLowerCase())
    );

    const handleSaveAll = async () => {
        if (!unit?.id) return toast.error("No branch context resolved");
        setSaving(true);
        const res = await saveCurriculumScores({
            unitId: unit.id,
            courseId,
            sessionId,
            term,
            entries: rows.map((r) => ({
                studentId: r.studentId,
                enrollmentId: r.enrollmentId || undefined,
                breakdown: r.breakdown,
                remark: r.remark,
            })),
        });
        if (res.success) {
            const pgNote = (res as any).parentGroupName
                ? ` & auto-cumulated into ${(res as any).parentGroupName} (100%)`
                : "";
            toast.success(`Saved scores for ${res.savedCount} student(s)${pgNote}`);
            await load();
        } else {
            toast.error(res.error || "Failed to save scores");
        }
        setSaving(false);
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center py-20">
                <Loader2 className="w-8 h-8 animate-spin text-indigo-600 mb-3" />
                <p className="text-sm text-slate-500 font-medium">Loading curriculum gradebook...</p>
            </div>
        );
    }

    if (!curriculum) {
        return (
            <div className="p-8 text-center text-slate-500">
                Curriculum configuration not available for this branch.
            </div>
        );
    }

    const showSubjectPosition = curriculum.showSubjectPosition !== false;
    const showClassPosition = curriculum.showClassPosition !== false;

    return (
        <Card className="border-slate-200 shadow-sm rounded-2xl overflow-hidden">
            <CardHeader className="bg-slate-50 border-b border-slate-200 p-6">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div>
                        <div className="flex items-center gap-2 mb-1">
                            <Badge className="bg-indigo-600 text-white uppercase text-[10px]">
                                {unit?.name || "Branch"}
                            </Badge>
                            {group?.name && (
                                <Badge variant="outline" className="text-[10px] font-bold">
                                    {group.name}
                                </Badge>
                            )}
                            <Badge variant="outline" className="text-[10px] font-bold">
                                Term {term}
                            </Badge>
                            {parentGroup && (
                                <Badge className="bg-emerald-100 text-emerald-800 border-none text-[10px] font-bold">
                                    Cumulates into: {parentGroup.name} ({parentGroup.code})
                                </Badge>
                            )}
                        </div>
                        <CardTitle className="text-xl font-black text-slate-900 flex items-center gap-2">
                            <BookOpen className="w-5 h-5 text-indigo-600" />
                            {course?.name || "Subject"} ({course?.code || ""})
                        </CardTitle>
                        <CardDescription className="mt-1">
                            Grading aligned to branch curriculum:{" "}
                            {curriculum.assessments
                                .map((a) => `${a.shortLabel} (${a.maxScore}%)`)
                                .join(" + ")}{" "}
                            = 100% • Class Avg: <strong>{classAverage}%</strong>
                        </CardDescription>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                        <div className="relative">
                            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <Input
                                placeholder="Filter students..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                className="pl-9 w-56 bg-white rounded-xl"
                            />
                        </div>
                        <Button
                            onClick={handleSaveAll}
                            disabled={saving || rows.length === 0}
                            className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl gap-2 px-5"
                        >
                            {saving ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                                <Save className="w-4 h-4" />
                            )}
                            Save Curriculum Scores
                        </Button>
                    </div>
                </div>
            </CardHeader>

            <CardContent className="p-0 overflow-x-auto">
                {filteredRows.length === 0 ? (
                    <div className="p-12 text-center text-slate-400">
                        <Calculator className="w-10 h-10 mx-auto mb-2 opacity-40" />
                        <p className="font-semibold">No students found in this class/subject.</p>
                    </div>
                ) : (
                    <table className="w-full text-left border-collapse text-sm">
                        <thead>
                            <tr className="bg-slate-100 border-b border-slate-200 text-[11px] font-black uppercase text-slate-600">
                                <th className="px-4 py-3 min-w-[200px]">Student</th>
                                {curriculum.assessments.map((a) => (
                                    <th key={a.key} className="px-3 py-3 text-center min-w-[95px]">
                                        <div>{a.shortLabel}</div>
                                        <div className="text-[10px] font-semibold text-indigo-600">
                                            Max {a.maxScore}
                                        </div>
                                    </th>
                                ))}
                                <th className="px-3 py-3 text-center">Total (100)</th>
                                <th className="px-3 py-3 text-center">Grade</th>
                                {showSubjectPosition && (
                                    <th className="px-3 py-3 text-center">Subj. Pos</th>
                                )}
                                {showClassPosition && (
                                    <th className="px-3 py-3 text-center">Class Pos</th>
                                )}
                                <th className="px-3 py-3 min-w-[150px]">Teacher Remark</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {filteredRows.map((row) => (
                                <tr key={row.studentId} className="hover:bg-slate-50/70">
                                    <td className="px-4 py-3">
                                        <div className="font-bold text-slate-900">{row.name}</div>
                                        <div className="text-[11px] font-mono text-slate-400">
                                            {row.matricNumber || `ID #${row.studentId}`}
                                        </div>
                                    </td>
                                    {curriculum.assessments.map((a) => (
                                        <td key={a.key} className="px-2 py-2 text-center">
                                            <Input
                                                type="number"
                                                min={0}
                                                max={a.maxScore}
                                                step="0.5"
                                                value={row.breakdown[a.key] ?? ""}
                                                onChange={(e) =>
                                                    updateComponentScore(
                                                        row.studentId,
                                                        a.key,
                                                        a.maxScore,
                                                        e.target.value
                                                    )
                                                }
                                                className="w-20 mx-auto text-center font-bold h-9 rounded-lg"
                                            />
                                        </td>
                                    ))}
                                    <td className="px-3 py-2 text-center font-black text-slate-900">
                                        {row.total}
                                    </td>
                                    <td className="px-3 py-2 text-center">
                                        <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 font-black text-xs">
                                            {row.grade}
                                        </span>
                                    </td>
                                    {showSubjectPosition && (
                                        <td className="px-3 py-2 text-center text-xs font-black text-slate-700">
                                            {row.position}
                                        </td>
                                    )}
                                    {showClassPosition && (
                                        <td className="px-3 py-2 text-center">
                                            <div className="text-xs font-black text-emerald-700">
                                                {row.classPosition}
                                            </div>
                                            {row.classAverageAll !== null && row.classAverageAll > 0 && (
                                                <div className="text-[10px] text-slate-400">
                                                    Avg {row.classAverageAll}%
                                                </div>
                                            )}
                                        </td>
                                    )}
                                    <td className="px-3 py-2">
                                        <Input
                                            placeholder={row.autoRemark}
                                            value={row.remark}
                                            onChange={(e) => updateRemark(row.studentId, e.target.value)}
                                            className="h-9 text-xs rounded-lg"
                                        />
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </CardContent>
        </Card>
    );
}
