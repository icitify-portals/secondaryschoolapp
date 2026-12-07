import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { db } from "@/db/db";
import {
    unifiedExams,
    unifiedExamQuestions,
    unifiedExamAttempts,
} from "@/db/schema";
import { desc } from "drizzle-orm";
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { BrainCircuit, Plus, FileEdit, BarChart3, Clock, HelpCircle } from "lucide-react";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function QuizzesDashboard() {
    const session = await auth();
    const role = ((session?.user as any)?.role || "").toString().toLowerCase();
    const allowedRoles = ["staff", "teacher", "lecturer", "admin", "superadmin", "academic_registrar", "icitify_dev"];

    if (!session?.user?.id || !allowedRoles.includes(role)) {
        redirect("/login");
    }

    const [exams, allQuestions, allAttempts] = await Promise.all([
        db.select().from(unifiedExams).orderBy(desc(unifiedExams.id)),
        db.select({ id: unifiedExamQuestions.id, examId: unifiedExamQuestions.examId }).from(unifiedExamQuestions),
        db.select({
            id: unifiedExamAttempts.id,
            examId: unifiedExamAttempts.examId,
            score: unifiedExamAttempts.score,
            maxScore: unifiedExamAttempts.maxScore,
            status: unifiedExamAttempts.status,
        }).from(unifiedExamAttempts),
    ]);

    const examStats = exams.map((exam) => {
        const questionCount = allQuestions.filter((q) => q.examId === exam.id).length;
        const attempts = allAttempts.filter((a) => a.examId === exam.id);
        const completed = attempts.filter((a) =>
            ["completed", "auto_submitted", "timed_out"].includes(a.status || "")
        );
        const avgPct =
            completed.length > 0
                ? Math.round(
                      completed.reduce((acc, a) => {
                          const s = parseFloat(a.score || "0");
                          const m = parseFloat(a.maxScore || exam.totalMarks || "100") || 100;
                          return acc + (s / m) * 100;
                      }, 0) / completed.length
                  )
                : 0;

        return {
            ...exam,
            questionCount,
            totalAttempts: attempts.length,
            avgPct,
        };
    });

    return (
        <div className="p-8 space-y-8 bg-slate-50 min-h-screen">
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
                <div>
                    <h1 className="text-3xl font-black text-slate-900 tracking-tight">CBT Quiz Management</h1>
                    <p className="text-slate-500 font-medium">
                        Create CBT exams, set questions, and review student results.
                    </p>
                </div>
                <Link href="/staff/quizzes/editor">
                    <Button className="rounded-xl font-bold text-xs uppercase tracking-widest h-11 px-6 bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg">
                        <Plus className="w-4 h-4 mr-2" /> Create CBT / Set Questions
                    </Button>
                </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {examStats.map((exam) => (
                    <Card key={exam.id} className="hover:shadow-lg transition-all border-slate-200 group bg-white rounded-2xl overflow-hidden">
                        <CardHeader className="pb-3 text-left bg-slate-50/50 border-b border-slate-100 p-6">
                            <div className="flex justify-between items-start mb-2">
                                <Badge variant="secondary" className="bg-purple-50 text-purple-700 font-bold border-none capitalize">
                                    {exam.contextType || "standalone"}
                                </Badge>
                                <Badge className="bg-slate-100 text-slate-600 font-bold border-none flex items-center gap-1">
                                    <Clock className="w-3 h-3" /> {exam.durationMinutes || 60} MINS
                                </Badge>
                            </div>
                            <CardTitle className="text-lg font-black line-clamp-1">{exam.title}</CardTitle>
                            <CardDescription className="flex items-center gap-2 mt-1 font-medium text-xs text-slate-400">
                                <HelpCircle className="w-3.5 h-3.5" /> {exam.questionCount} question{exam.questionCount === 1 ? "" : "s"}
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="text-left p-6 space-y-4">
                            <div className="flex justify-between items-center text-sm bg-purple-50/30 border border-purple-100 p-3 rounded-lg">
                                <div className="text-center flex-1">
                                    <p className="text-[10px] text-slate-400 font-black uppercase">Attempts</p>
                                    <p className="font-black text-slate-800 text-lg">{exam.totalAttempts}</p>
                                </div>
                                <div className="w-px h-8 bg-purple-100" />
                                <div className="text-center flex-1">
                                    <p className="text-[10px] text-slate-400 font-black uppercase">Avg Score</p>
                                    <p className="font-black text-purple-600 text-lg">{exam.avgPct}%</p>
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <Link
                                    href={`/staff/quizzes/editor?examId=${exam.id}`}
                                    className="inline-flex items-center justify-center h-10 px-3 rounded-lg text-xs font-bold transition-all bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                                >
                                    <FileEdit className="w-3.5 h-3.5 mr-1.5" /> Questions
                                </Link>
                                <Link
                                    href={`/staff/quizzes/${exam.id}`}
                                    className="inline-flex items-center justify-center h-10 px-3 rounded-lg text-xs font-bold transition-all bg-slate-900 text-white hover:bg-purple-600 shadow-sm"
                                >
                                    <BarChart3 className="w-3.5 h-3.5 mr-1.5" /> Results
                                </Link>
                            </div>
                        </CardContent>
                    </Card>
                ))}
            </div>

            {examStats.length === 0 && (
                <div className="bg-white p-12 rounded-2xl border border-dashed border-slate-200 text-center space-y-4">
                    <BrainCircuit className="w-12 h-12 text-slate-200 mx-auto" />
                    <div>
                        <h3 className="text-slate-700 font-bold text-lg">No CBT quizzes yet</h3>
                        <p className="text-slate-400 text-sm">Create your first CBT exam and add questions for your students.</p>
                    </div>
                    <Link href="/staff/quizzes/editor">
                        <Button className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold">
                            <Plus className="w-4 h-4 mr-2" /> Create First CBT Exam
                        </Button>
                    </Link>
                </div>
            )}
        </div>
    );
}
