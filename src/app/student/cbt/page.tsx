"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { getStudentExams } from "@/actions/unified-exam";
import { Card, CardContent } from "@/components/ui/card";
import { Brain, Clock, ChevronRight, Loader2, Target, Calendar, CheckCircle2, FileCheck2, HelpCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";

export default function StudentCBTDashboard() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [exams, setExams] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/login");
      return;
    }
    if (status === "authenticated" && session?.user?.id) {
      loadExams(parseInt(session.user.id));
    }
  }, [status, session?.user?.id, router]);

  async function loadExams(userId: number) {
    try {
      const data = await getStudentExams(userId);
      setExams(data);
    } catch (e) {
      console.error(e);
    }
    setLoading(false);
  }

  if (loading || status === "loading") {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 text-indigo-500 animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-8">
      <div>
        <h1 className="text-3xl font-black italic uppercase tracking-tight text-slate-800">CBT Center</h1>
        <p className="text-slate-500 font-medium">Access your assigned exams, take tests, and view your results.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {exams.length === 0 ? (
          <div className="col-span-full p-12 text-center border-2 border-dashed border-slate-200 rounded-3xl bg-slate-50">
            <Brain className="w-12 h-12 text-slate-300 mx-auto mb-4" />
            <h3 className="text-lg font-bold text-slate-700">No Exams Available</h3>
            <p className="text-slate-500 mt-2">You currently have no active exams assigned to you.</p>
          </div>
        ) : (
          exams.map((exam) => {
            const hasCompleted = !!exam.latestAttempt;
            const canAttempt =
              !!exam.inProgressAttemptId || (exam.attemptsUsed || 0) < (exam.maxAttempts || 1);
            const pct =
              exam.latestAttempt && exam.latestAttempt.maxScore > 0
                ? Math.round((exam.latestAttempt.score / exam.latestAttempt.maxScore) * 100)
                : 0;

            return (
              <Card
                key={exam.id}
                className="group hover:border-indigo-200 hover:shadow-xl transition-all duration-300 rounded-[2rem] overflow-hidden flex flex-col"
              >
                <CardContent className="p-6 flex-1 flex flex-col">
                  <div className="flex items-start justify-between mb-6">
                    <div className="w-12 h-12 bg-indigo-50 rounded-2xl flex items-center justify-center group-hover:scale-110 transition-transform">
                      <Brain className="w-6 h-6 text-indigo-600" />
                    </div>
                    {exam.inProgressAttemptId ? (
                      <Badge className="bg-amber-100 text-amber-800 border-none font-bold">In Progress</Badge>
                    ) : hasCompleted ? (
                      <Badge
                        className={
                          exam.latestAttempt.passed
                            ? "bg-emerald-100 text-emerald-800 border-none font-bold"
                            : "bg-rose-100 text-rose-800 border-none font-bold"
                        }
                      >
                        <CheckCircle2 className="w-3 h-3 mr-1" /> {pct}% ({exam.latestAttempt.passed ? "Passed" : "Failed"})
                      </Badge>
                    ) : (
                      <Badge className="bg-slate-100 text-slate-600 border-none font-bold">Available</Badge>
                    )}
                  </div>

                  <h3 className="text-xl font-bold text-slate-800 mb-2 line-clamp-2">{exam.title}</h3>
                  {exam.description && (
                    <p className="text-slate-500 text-sm mb-4 line-clamp-2">{exam.description}</p>
                  )}

                  <div className="space-y-2.5 mb-6 mt-auto pt-2">
                    <div className="flex items-center text-sm font-medium text-slate-600">
                      <Clock className="w-4 h-4 mr-3 text-slate-400" />
                      {exam.durationMinutes || 60} Minutes
                    </div>
                    <div className="flex items-center text-sm font-medium text-slate-600">
                      <HelpCircle className="w-4 h-4 mr-3 text-slate-400" />
                      {exam.questionCount || 0} Questions
                    </div>
                    <div className="flex items-center text-sm font-medium text-slate-600">
                      <Target className="w-4 h-4 mr-3 text-slate-400" />
                      {parseFloat(exam.totalMarks || "0").toFixed(0)} Marks
                    </div>
                    <div className="flex items-center text-sm font-medium text-slate-600 capitalize">
                      <Calendar className="w-4 h-4 mr-3 text-slate-400" />
                      {exam.contextType || "standalone"} Assessment
                    </div>
                  </div>

                  <div className="space-y-2">
                    {hasCompleted && (
                      <Link
                        href={`/student/cbt/results/${exam.latestAttempt.id}`}
                        className="w-full flex items-center justify-center px-4 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold transition-colors"
                      >
                        <FileCheck2 className="w-4 h-4 mr-2" />
                        View Result ({exam.latestAttempt.score}/{exam.latestAttempt.maxScore})
                      </Link>
                    )}

                    {canAttempt && (
                      <Link
                        href={`/student/cbt/take/${exam.id}`}
                        className="w-full flex items-center justify-center px-4 py-3 bg-slate-900 hover:bg-indigo-600 text-white rounded-xl font-bold transition-colors group/btn"
                      >
                        {exam.inProgressAttemptId
                          ? "Resume Exam"
                          : hasCompleted
                          ? "Retake Exam"
                          : "Start Exam"}
                        <ChevronRight className="w-4 h-4 ml-2 group-hover/btn:translate-x-1 transition-transform" />
                      </Link>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}
