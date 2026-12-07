"use client";

import { useEffect, useState, use } from "react";
import { getStudentAttemptResult } from "@/actions/unified-exam";
import { ResultSlip } from "@/components/cbt/ResultSlip";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import LatexRenderer from "@/components/cbt/LatexRenderer";
import { CheckCircle2, XCircle, Loader2, AlertCircle, ArrowLeft } from "lucide-react";
import Link from "next/link";

interface Props {
    params: Promise<{ attemptId: string }>;
}

export default function StudentCbtResultPage({ params }: Props) {
    const { attemptId } = use(params);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [resultData, setResultData] = useState<any>(null);

    useEffect(() => {
        async function load() {
            setLoading(true);
            try {
                const idNum = parseInt(attemptId);
                if (isNaN(idNum)) {
                    setError("Invalid attempt ID.");
                    return;
                }
                const res = await getStudentAttemptResult(idNum);
                if (res.success && res.data) {
                    setResultData(res.data);
                } else {
                    setError(res.error || "Unable to load exam result.");
                }
            } catch {
                setError("An error occurred while loading your result.");
            } finally {
                setLoading(false);
            }
        }
        load();
    }, [attemptId]);

    if (loading) {
        return (
            <div className="min-h-[60vh] flex items-center justify-center">
                <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
            </div>
        );
    }

    if (error || !resultData) {
        return (
            <div className="min-h-[60vh] flex items-center justify-center p-6">
                <Card className="max-w-md w-full rounded-3xl border-none shadow-xl p-8 text-center space-y-4">
                    <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
                    <h2 className="text-xl font-black text-slate-900">Result Unavailable</h2>
                    <p className="text-slate-500 text-sm">{error || "We could not find this exam result."}</p>
                    <Link href="/student/cbt">
                        <Button className="w-full rounded-xl bg-slate-900 text-white font-bold">
                            <ArrowLeft className="w-4 h-4 mr-2" /> Back to CBT Center
                        </Button>
                    </Link>
                </Card>
            </div>
        );
    }

    const { attempt, exam, student, breakdown } = resultData;

    return (
        <div className="min-h-screen bg-slate-50 py-8 px-4 space-y-8">
            <ResultSlip
                studentName={student.name}
                regNumber={student.matricNumber}
                examTitle={exam.title}
                score={attempt.score}
                totalMarks={attempt.maxScore}
                percentage={attempt.percentage}
                passed={attempt.passed}
                examDate={attempt.endTime || attempt.startTime}
                showBackButton={true}
            />

            {breakdown && breakdown.length > 0 && (
                <div className="max-w-3xl w-full mx-auto px-4 space-y-4 no-print">
                    <Card className="rounded-3xl border-none shadow-lg bg-white overflow-hidden">
                        <CardHeader className="bg-slate-50 border-b border-slate-100">
                            <CardTitle className="text-sm font-black uppercase tracking-widest text-slate-500">
                                Question-by-Question Review ({breakdown.length})
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-6 divide-y divide-slate-100">
                            {breakdown.map((item: any, idx: number) => (
                                <div key={item.questionId} className="py-5 first:pt-0 last:pb-0 space-y-3">
                                    <div className="flex items-start justify-between gap-4">
                                        <div className="space-y-1 flex-1">
                                            <div className="flex items-center gap-2">
                                                <Badge variant="secondary" className="text-[10px] font-black">
                                                    Q{idx + 1}
                                                </Badge>
                                                <Badge
                                                    className={
                                                        item.isCorrect
                                                            ? "bg-emerald-100 text-emerald-700 border-none text-[10px] font-black"
                                                            : "bg-rose-100 text-rose-700 border-none text-[10px] font-black"
                                                    }
                                                >
                                                    {item.marksAwarded} / {item.points} pts
                                                </Badge>
                                            </div>
                                            <div className="text-sm font-semibold text-slate-900 pt-1">
                                                <LatexRenderer content={item.questionText || ""} containsLatex={!!item.containsLatex} />
                                            </div>
                                        </div>
                                        {item.isCorrect ? (
                                            <CheckCircle2 className="w-6 h-6 text-emerald-500 shrink-0" />
                                        ) : (
                                            <XCircle className="w-6 h-6 text-rose-500 shrink-0" />
                                        )}
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                                        <div className={`p-3 rounded-xl border ${item.isCorrect ? "bg-emerald-50 border-emerald-200" : "bg-rose-50 border-rose-200"}`}>
                                            <p className="font-black uppercase text-[10px] text-slate-400 mb-1">Your Answer</p>
                                            <p className="font-bold text-slate-800">{item.selectedAnswer || "Not answered"}</p>
                                        </div>
                                        <div className="p-3 rounded-xl border bg-slate-50 border-slate-200">
                                            <p className="font-black uppercase text-[10px] text-slate-400 mb-1">Correct Answer</p>
                                            <p className="font-bold text-emerald-800">{item.correctAnswer || "Pending grading"}</p>
                                        </div>
                                    </div>

                                    {item.explanation && (
                                        <div className="p-3 rounded-xl bg-indigo-50/60 border border-indigo-100 text-xs text-indigo-900">
                                            <span className="font-black uppercase text-[10px] block mb-0.5 text-indigo-600">Explanation</span>
                                            {item.explanation}
                                        </div>
                                    )}
                                </div>
                            ))}
                        </CardContent>
                    </Card>
                </div>
            )}
        </div>
    );
}
