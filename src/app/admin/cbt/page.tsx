"use client";

import { useState, useEffect } from "react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
    Brain,
    Plus,
    Database,
    Clock,
    CheckCircle2,
    AlertCircle,
    BarChart3,
    Settings2,
    FileEdit,
    Loader2
} from "lucide-react";
import Link from "next/link";
import { getCBTStats } from "@/actions/unified-exam";
import { cn } from "@/lib/utils";

export default function CBTDashboard() {
    const [stats, setStats] = useState<any>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        getCBTStats().then(s => { setStats(s); setLoading(false); });
    }, []);

    if (loading) {
        return (
            <div className="p-8 max-w-[1600px] w-full mx-auto flex items-center justify-center min-h-[60vh]">
                <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
            </div>
        );
    }

    return (
        <div className="p-8 max-w-[1600px] w-full mx-auto space-y-8">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-black text-slate-900 tracking-tight flex items-center gap-3">
                        <Brain className="w-8 h-8 text-indigo-600" />
                        CBT Assessment Center
                    </h1>
                    <p className="text-slate-500 font-medium">Create, manage and grade advanced examinations</p>
                </div>
                <div className="flex gap-3">
                    <Link href="/admin/cbt/banks">
                        <Button variant="outline" className="rounded-xl font-bold text-xs uppercase tracking-widest h-11 border-slate-200">
                            <Database className="w-4 h-4 mr-2" /> Question Banks
                        </Button>
                    </Link>
                    <Link href="/admin/cbt/editor">
                        <Button className="rounded-xl font-bold text-xs uppercase tracking-widest h-11 px-6 bg-slate-900 hover:bg-black shadow-lg">
                            <Plus className="w-4 h-4 mr-2" /> New Assessment
                        </Button>
                    </Link>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 auto-rows-[160px]">
                <Card className="text-white transition-all duration-300 relative overflow-hidden group col-span-1 md:col-span-2 border-none shadow-xl rounded-[2rem] bg-gradient-to-br from-indigo-600 to-indigo-800 hover:shadow-2xl">
                    <div className="absolute inset-0 bg-gradient-to-br from-white/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity z-0" />
                    <CardContent className="p-8 h-full flex flex-col justify-center relative z-10">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-sm font-bold uppercase tracking-widest text-indigo-100">Active Exams</p>
                                <h3 className="text-5xl font-black mt-2 tracking-tight">{stats?.activeExams || 0}</h3>
                                <p className="text-[10px] text-indigo-200 mt-1 uppercase tracking-wider">{stats?.totalExams || 0} total assessments</p>
                            </div>
                            <Clock className="w-16 h-16 text-indigo-400 opacity-50 group-hover:scale-110 transition-transform group-hover:opacity-80" />
                        </div>
                    </CardContent>
                </Card>
                <Card className="text-white transition-all duration-300 relative overflow-hidden group border-none shadow-xl rounded-[2rem] bg-gradient-to-br from-amber-500 to-orange-600 hover:shadow-2xl">
                    <div className="absolute inset-0 bg-gradient-to-br from-white/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity z-0" />
                    <CardContent className="p-6 h-full flex flex-col justify-center relative z-10">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs font-bold uppercase tracking-widest text-amber-100">Manual Grading</p>
                                <h3 className="text-4xl font-black mt-2 tracking-tight">{stats?.pendingGrading || 0}</h3>
                                <p className="text-[10px] text-amber-200 mt-1 uppercase tracking-wider">Flagged / auto-submitted</p>
                            </div>
                            <FileEdit className="w-12 h-12 text-amber-300 opacity-50 group-hover:scale-110 transition-transform group-hover:opacity-80" />
                        </div>
                    </CardContent>
                </Card>
                <Card className="text-white transition-all duration-300 relative overflow-hidden group md:col-span-3 border-none shadow-xl rounded-[2rem] bg-gradient-to-br from-emerald-600 to-teal-700 hover:shadow-2xl">
                    <div className="absolute inset-0 bg-gradient-to-br from-white/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity z-0" />
                    <CardContent className="p-6 h-full flex flex-col justify-center relative z-10">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-sm font-bold uppercase tracking-widest text-emerald-100">Avg. Pass Rate</p>
                                <h3 className="text-4xl font-black mt-2 tracking-tight">{stats?.passRate || 0}%</h3>
                                <p className="text-[10px] text-emerald-200 mt-1 uppercase tracking-wider">{stats?.totalAttempts || 0} total attempts</p>
                            </div>
                            <BarChart3 className="w-12 h-12 text-emerald-400 opacity-50 group-hover:scale-110 transition-transform group-hover:opacity-80" />
                        </div>
                    </CardContent>
                </Card>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-4">
                <Card className=" border-none shadow-xl rounded-[2rem] bg-white group overflow-hidden hover:shadow-2xl transition-all duration-300">
                    <CardHeader className="border-b border-slate-50 flex flex-row items-center justify-between">
                        <CardTitle className="text-sm font-black uppercase tracking-widest text-slate-400">Recent Assessments</CardTitle>
                        <Link href="/admin/cbt/editor">
                            <Button size="sm" variant="ghost" className="text-[10px] font-black uppercase text-indigo-600">View All</Button>
                        </Link>
                    </CardHeader>
                    <CardContent className="p-0">
                        <div className="divide-y divide-slate-50">
                            {stats?.recentExams?.length > 0 ? stats.recentExams.map((quiz: any) => (
                                <Link key={quiz.id} href={`/admin/cbt/results/${quiz.id}`}>
                                    <div className="p-4 hover:bg-slate-50 transition-colors flex items-center justify-between cursor-pointer">
                                        <div className="flex items-center gap-4">
                                            <div className="w-10 h-10 rounded-xl bg-indigo-100 flex items-center justify-center text-indigo-600 font-bold text-xs uppercase">
                                                Q
                                            </div>
                                            <div>
                                                <p className="text-sm font-bold text-slate-900">{quiz.title}</p>
                                                <p className="text-[10px] text-slate-500 uppercase font-black">{quiz.contextType} • {quiz.durationMinutes} Minutes</p>
                                            </div>
                                        </div>
                                        <Button size="sm" variant="ghost" className="text-[10px] font-black uppercase text-indigo-600">Results</Button>
                                    </div>
                                </Link>
                            )) : (
                                <div className="p-8 text-center text-slate-400 text-sm">No assessments yet. Create one to get started.</div>
                            )}
                        </div>
                    </CardContent>
                </Card>

                <Card className=" border-none shadow-xl rounded-[2rem] bg-white group overflow-hidden hover:shadow-2xl transition-all duration-300">
                    <CardHeader className="border-b border-slate-50">
                        <CardTitle className="text-sm font-black uppercase tracking-widest text-slate-400">Question Types Overview</CardTitle>
                    </CardHeader>
                    <CardContent className="p-6">
                        <div className="grid grid-cols-2 gap-4">
                            {[
                                { name: "Multiple Choice", type: "Objective", color: "bg-blue-100 text-blue-700" },
                                { name: "Essay", type: "Subjective", color: "bg-rose-100 text-rose-700" },
                                { name: "Short Answer", type: "Mixed", color: "bg-amber-100 text-amber-700" },
                                { name: "Matching", type: "Objective", color: "bg-emerald-100 text-emerald-700" },
                            ].map(t => (
                                <div key={t.name} className="p-4 rounded-2xl bg-slate-50 border border-slate-100">
                                    <p className="text-xs font-bold text-slate-800">{t.name}</p>
                                    <span className={cn("mt-2 inline-block px-2 py-0.5 rounded text-[8px] font-black uppercase", t.color)}>
                                        {t.type}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
