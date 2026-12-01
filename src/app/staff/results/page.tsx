"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { getTeacherResultEntryBootstrap } from "@/actions/branch-templates";
import CurriculumGradebook from "@/components/lms/CurriculumGradebook";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2, BookOpen, ClipboardCheck, GraduationCap } from "lucide-react";
import { toast } from "sonner";
import { BranchActivityBanner } from "@/components/BranchActivityBanner";

export default function TeacherResultRecordingPage() {
    const [loading, setLoading] = useState(true);
    const [sessions, setSessions] = useState<any[]>([]);
    const [groups, setGroups] = useState<any[]>([]);
    const [courses, setCourses] = useState<any[]>([]);
    const [isAdmin, setIsAdmin] = useState(false);
    const [assignedPairs, setAssignedPairs] = useState<Array<{ groupId: number; courseId: number; courseName: string; courseCode: string }>>([]);

    const [selectedGroupId, setSelectedGroupId] = useState<number>(0);
    const [selectedCourseId, setSelectedCourseId] = useState<number>(0);
    const [selectedSessionId, setSelectedSessionId] = useState<number>(0);
    const [selectedTerm, setSelectedTerm] = useState<"1" | "2" | "3">("1");

    useEffect(() => {
        init();
    }, []);

    const init = async () => {
        setLoading(true);
        const res = await getTeacherResultEntryBootstrap();
        if (res.success) {
            const sList = res.sessions || [];
            const gList = res.groups || [];
            const cList = res.courses || [];
            const pairs = (res as any).assignedPairs || [];
            const adminFlag = Boolean(res.isAdmin);
            setSessions(sList);
            setGroups(gList);
            setCourses(cList);
            setAssignedPairs(pairs);
            setIsAdmin(adminFlag);
            if (res.activeSession) setSelectedSessionId(res.activeSession.id);
            if (gList.length > 0) {
                const firstGid = gList[0].id;
                setSelectedGroupId(firstGid);
                if (!adminFlag && pairs.length > 0) {
                    const validForGroup = pairs.filter((p: any) => p.groupId === firstGid);
                    setSelectedCourseId(validForGroup[0]?.courseId || 0);
                } else if (cList.length > 0) {
                    setSelectedCourseId(cList[0].id);
                }
            }
        } else {
            toast.error(res.error || "Failed to load result recording workspace");
        }
        setLoading(false);
    };

    const visibleCourses = isAdmin
        ? courses
        : assignedPairs
              .filter((p) => p.groupId === selectedGroupId)
              .map((p) => ({ id: p.courseId, name: p.courseName, code: p.courseCode }))
              .sort((a, b) => a.name.localeCompare(b.name));

    const handleGroupChange = (newGroupId: number) => {
        setSelectedGroupId(newGroupId);
        if (!isAdmin) {
            const validForGroup = assignedPairs.filter((p) => p.groupId === newGroupId);
            if (!validForGroup.some((p) => p.courseId === selectedCourseId)) {
                setSelectedCourseId(validForGroup[0]?.courseId || 0);
            }
        }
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
            {/* Header */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-lg shadow-indigo-200">
                        <GraduationCap className="w-6 h-6" />
                    </div>
                    <div>
                        <h1 className="text-2xl md:text-3xl font-black text-slate-900 tracking-tight">
                            Teacher Result Recording
                        </h1>
                        <p className="text-sm text-slate-500 font-medium">
                            Select a class arm and subject — student names are pre-populated with live Total, Grade, Subject Position &amp; Class Position calculation.
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap gap-2">
                    <Link href="/admin/k12/reports">
                        <Button variant="outline" className="bg-white border-blue-200 text-blue-800 hover:bg-blue-50 font-bold rounded-xl gap-2">
                            Collated Report Cards
                        </Button>
                    </Link>
                    <Link href="/staff/class-dossier">
                        <Button className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl gap-2">
                            <ClipboardCheck className="w-4 h-4" />
                            Class Teacher Dossier (Comments, Psychomotor &amp; Sports)
                        </Button>
                    </Link>
                </div>
            </div>

            {/* Selector Bar */}
            <BranchActivityBanner />
            <Card className="rounded-2xl border-slate-200 shadow-sm">
                <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div>
                        <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                            Class Arm
                        </label>
                        <select
                            value={selectedGroupId}
                            onChange={(e) => handleGroupChange(Number(e.target.value))}
                            className="mt-1 w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold bg-white"
                        >
                            {groups.length === 0 && <option value={0}>No Assigned Classes</option>}
                            {groups.map((g) => (
                                <option key={g.id} value={g.id}>
                                    {g.name} {g.unitName ? `(${g.unitName})` : ""}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                            Assigned Subject
                        </label>
                        <select
                            value={selectedCourseId}
                            onChange={(e) => setSelectedCourseId(Number(e.target.value))}
                            className="mt-1 w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold bg-white"
                        >
                            {visibleCourses.length === 0 && <option value={0}>No Assigned Subjects</option>}
                            {visibleCourses.map((c) => (
                                <option key={c.id} value={c.id}>
                                    {c.name} ({c.code})
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                            Academic Session
                        </label>
                        <select
                            value={selectedSessionId}
                            onChange={(e) => setSelectedSessionId(Number(e.target.value))}
                            className="mt-1 w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold bg-white"
                        >
                            {sessions.map((s) => (
                                <option key={s.id} value={s.id}>
                                    {s.name} {s.isCurrent ? "(Active)" : ""}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                            Term
                        </label>
                        <select
                            value={selectedTerm}
                            onChange={(e) => setSelectedTerm(e.target.value as "1" | "2" | "3")}
                            className="mt-1 w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold bg-white"
                        >
                            <option value="1">1st Term</option>
                            <option value="2">2nd Term</option>
                            <option value="3">3rd Term</option>
                        </select>
                    </div>
                </CardContent>
            </Card>

            {/* Pre-Populated Score Entry Grid */}
            {selectedCourseId && selectedSessionId && selectedGroupId ? (
                <CurriculumGradebook
                    courseId={selectedCourseId}
                    sessionId={selectedSessionId}
                    term={selectedTerm}
                    groupId={selectedGroupId}
                />
            ) : (
                <Card className="rounded-2xl border-dashed border-slate-300">
                    <CardContent className="py-16 text-center text-slate-500">
                        <BookOpen className="w-10 h-10 mx-auto mb-3 opacity-40" />
                        <p className="font-bold">Select a Class Arm and Subject to begin recording results.</p>
                        <p className="text-xs mt-1">
                            If no classes or subjects appear, ask an admin to assign them under School Operations Hub.
                        </p>
                    </CardContent>
                </Card>
            )}
        </div>
    );
}
