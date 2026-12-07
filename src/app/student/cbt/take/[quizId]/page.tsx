"use client";

import { useState, useEffect, useRef, use } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
    Clock,
    ChevronLeft,
    ChevronRight,
    Flag,
    Send,
    AlertCircle,
    CheckCircle2,
    Monitor,
    Maximize,
    BrainCircuit,
    Sparkles,
    FileCheck2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { RichTextEditor } from "@/components/RichTextEditor";
import { ActivityMonitor } from "@/components/cbt/ActivityMonitor";
import { ResultSlip } from "@/components/cbt/ResultSlip";
import LatexRenderer from "@/components/cbt/LatexRenderer";
import {
    getExamWithQuestions,
    submitExamResponse,
    finalizeExamAttempt,
    startExamAttempt,
    getAttemptWithRemainingTime,
} from "@/actions/unified-exam";
import { getExamSecuritySettingsForStudents } from "@/actions/exam-security";
import { toast } from "sonner";
import { useSession } from "next-auth/react";
import Link from "next/link";

interface Props {
    params: Promise<{ quizId: string }>;
}

function parseOptions(raw: any): any[] {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw;
    try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
        if (parsed && typeof parsed === "object") return Object.values(parsed);
        return [];
    } catch {
        return [];
    }
}

export default function StudentExamPage({ params }: Props) {
    const { quizId } = use(params);
    const [quiz, setQuiz] = useState<any>(null);
    const [attemptId, setAttemptId] = useState<number | null>(null);
    const [currentIdx, setCurrentIdx] = useState(0);
    const [timeLeft, setTimeLeft] = useState(0);
    const [answers, setAnswers] = useState<Record<number, any>>({});
    const [flagged, setFlagged] = useState<number[]>([]);
    const [isSubmitted, setIsSubmitted] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [hasEnteredFullscreen, setHasEnteredFullscreen] = useState(false);
    const [accessDenied, setAccessDenied] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string>("");
    const [latestAttemptId, setLatestAttemptId] = useState<number | null>(null);
    const [securitySettings, setSecuritySettings] = useState<any>(null);
    const [finalScore, setFinalScore] = useState(0);
    const [finalMaxScore, setFinalMaxScore] = useState(100);
    const [finalPassed, setFinalPassed] = useState<boolean | undefined>(undefined);

    const [mode] = useState<"exam" | "practice">("exam");
    const { data: session } = useSession();
    const userId = session?.user?.id ? parseInt(session.user.id as string) : null;
    const initializedRef = useRef(false);
    const submittingRef = useRef(false);

    useEffect(() => {
        getExamSecuritySettingsForStudents().then((s) => setSecuritySettings(s));
    }, []);

    useEffect(() => {
        if (!userId || initializedRef.current) return;
        initializedRef.current = true;

        async function initExam() {
            try {
                const examIdNum = parseInt(quizId);
                if (isNaN(examIdNum)) {
                    setErrorMessage("Invalid exam ID.");
                    setAccessDenied(true);
                    setIsLoading(false);
                    return;
                }

                // 1. Start or resume Attempt
                const attempt: any = await startExamAttempt(examIdNum, { userId: userId! }, mode);

                if (!attempt.success) {
                    setErrorMessage(attempt.error || "Unable to start this exam.");
                    if (attempt.latestAttemptId) {
                        setLatestAttemptId(attempt.latestAttemptId);
                    }
                    toast.error(attempt.error || "Unable to start this exam.");
                    setAccessDenied(true);
                    setIsLoading(false);
                    return;
                }

                setAttemptId(attempt.attemptId);
                if (attempt.resumed && attempt.savedAnswers) {
                    setAnswers(attempt.savedAnswers);
                    toast.info("Resumed your previous in-progress attempt.");
                }

                // 2. Fetch quiz data
                const quizData = await getExamWithQuestions(examIdNum);
                if (quizData) {
                    setQuiz(quizData);

                    if (mode === "practice") {
                        setTimeLeft(3600 * 24);
                    } else {
                        const attemptData = await getAttemptWithRemainingTime(attempt.attemptId);
                        if (attemptData?.remainingMs !== undefined) {
                            setTimeLeft(Math.max(1, Math.floor(attemptData.remainingMs / 1000)));
                        } else {
                            setTimeLeft((quizData.durationMinutes || 60) * 60);
                        }
                    }
                }
            } catch (error) {
                console.error(error);
                setErrorMessage("An error occurred while initializing the exam.");
                setAccessDenied(true);
            } finally {
                setIsLoading(false);
            }
        }
        initExam();
    }, [quizId, mode, userId]);

    const submitNow = async (submissionType: "manual" | "auto_timer" | "auto_global" = "manual") => {
        if (!attemptId || isSubmitted || submittingRef.current) return;
        submittingRef.current = true;

        try {
            const res: any = await finalizeExamAttempt(attemptId, submissionType);
            if (res.success) {
                setFinalScore(parseFloat(res.score || "0"));
                setFinalMaxScore(parseFloat(res.maxScore || quiz?.totalMarks || "100"));
                setFinalPassed(res.passed);
                setIsSubmitted(true);
                toast.success(
                    submissionType === "manual"
                        ? "Examination submitted successfully!"
                        : "Time expired! Examination auto-submitted."
                );
                if (typeof document !== "undefined" && document.fullscreenElement) {
                    document.exitFullscreen().catch(() => {});
                }
            } else {
                submittingRef.current = false;
                toast.error(res.error || "Failed to submit examination.");
            }
        } catch {
            submittingRef.current = false;
            toast.error("Failed to submit examination.");
        }
    };

    const handleManualSubmit = async () => {
        if (!attemptId || isSubmitted) return;
        const ok = confirm("Are you sure you want to submit your examination?");
        if (!ok) return;
        await submitNow("manual");
    };

    // Timer logic
    useEffect(() => {
        if (!quiz || isSubmitted || timeLeft <= 0 || mode === "practice") return;
        const timer = setInterval(() => {
            setTimeLeft((prev) => {
                if (prev <= 1) {
                    clearInterval(timer);
                    submitNow("auto_timer");
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);
        return () => clearInterval(timer);
    }, [quiz, isSubmitted, timeLeft, mode]);

    const handleAnswer = async (questionId: number, answer: any) => {
        if (!attemptId) return;
        setAnswers((prev) => ({ ...prev, [questionId]: answer }));
        await submitExamResponse(
            attemptId,
            questionId,
            typeof answer === "string" ? answer : JSON.stringify(answer)
        );
    };

    const enterFullscreen = () => {
        const elem = document.documentElement;
        if (elem.requestFullscreen) {
            elem.requestFullscreen().catch(() => {});
            setHasEnteredFullscreen(true);
        } else {
            setHasEnteredFullscreen(true);
        }
    };

    const formatTime = (seconds: number) => {
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        const s = seconds % 60;
        return `${h > 0 ? h + ":" : ""}${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
    };

    if (isLoading) {
        return (
            <div className="min-h-screen flex items-center justify-center font-black uppercase text-slate-400 animate-pulse">
                Initializing Secure Environment...
            </div>
        );
    }

    if (accessDenied) {
        return (
            <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-center">
                <Card className="max-w-md w-full rounded-[2.5rem] border-none shadow-xl p-8 space-y-6">
                    <div className="w-20 h-20 bg-red-100 rounded-full flex items-center justify-center mx-auto">
                        <AlertCircle className="w-10 h-10 text-red-600" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-black text-slate-900 uppercase tracking-tight">
                            {latestAttemptId ? "Exam Already Completed" : "Access Denied"}
                        </h1>
                        <p className="text-slate-500 font-medium mt-2">
                            {errorMessage || "You are not assigned to this exam. Please contact the administrator."}
                        </p>
                    </div>
                    <div className="space-y-3">
                        {latestAttemptId && (
                            <Link href={`/student/cbt/results/${latestAttemptId}`} className="block">
                                <Button className="w-full h-12 rounded-xl font-black uppercase tracking-widest text-xs bg-emerald-600 hover:bg-emerald-700 text-white">
                                    <FileCheck2 className="w-4 h-4 mr-2" /> View Your Result
                                </Button>
                            </Link>
                        )}
                        <Link href="/student/cbt" className="block">
                            <Button
                                variant={latestAttemptId ? "outline" : "default"}
                                className={cn(
                                    "w-full h-12 rounded-xl font-black uppercase tracking-widest text-xs",
                                    !latestAttemptId && "bg-slate-900 text-white"
                                )}
                            >
                                Return to CBT Center
                            </Button>
                        </Link>
                    </div>
                </Card>
            </div>
        );
    }

    if (quiz && securitySettings?.fullScreenRequired && !hasEnteredFullscreen && !isSubmitted && mode === "exam") {
        return (
            <div className="min-h-screen bg-slate-900 flex items-center justify-center p-6 text-center">
                <Card className="max-w-md w-full rounded-[2.5rem] border-none shadow-2xl p-8 space-y-6">
                    <div className="w-20 h-20 bg-indigo-600/10 rounded-full flex items-center justify-center mx-auto">
                        <Monitor className="w-10 h-10 text-indigo-600" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-black text-slate-900 uppercase tracking-tight">Security Check</h1>
                        <p className="text-slate-500 font-medium mt-2">
                            This exam requires Full Screen Mode to prevent cheating. The session will be monitored.
                        </p>
                    </div>
                    <Button
                        onClick={enterFullscreen}
                        className="w-full py-8 rounded-2xl bg-slate-900 hover:bg-black font-black uppercase tracking-widest text-xs text-white"
                    >
                        <Maximize className="w-4 h-4 mr-2" /> Enter Secure Mode
                    </Button>
                </Card>
            </div>
        );
    }

    if (isSubmitted) {
        const totalMarks = finalMaxScore > 0 ? finalMaxScore : parseFloat(quiz?.totalMarks || "100");
        const percentage = totalMarks > 0 ? (finalScore / totalMarks) * 100 : 0;

        return (
            <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6 pb-20">
                <ResultSlip
                    studentName={session?.user?.name || "Student"}
                    regNumber={(session?.user as any)?.matricNumber || "N/A"}
                    examTitle={quiz?.title || "Examination"}
                    score={finalScore}
                    totalMarks={totalMarks}
                    percentage={percentage}
                    passed={finalPassed}
                    attemptId={attemptId}
                    showBackButton={true}
                    showReviewLink={true}
                />
            </div>
        );
    }

    if (quiz && (!quiz.questions || quiz.questions.length === 0)) {
        return (
            <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-center">
                <Card className="max-w-md w-full rounded-[2.5rem] border-none shadow-xl p-8 space-y-6">
                    <AlertCircle className="w-12 h-12 text-amber-500 mx-auto" />
                    <div>
                        <h1 className="text-xl font-black text-slate-900">No Questions Found</h1>
                        <p className="text-slate-500 text-sm mt-2">
                            Your teacher has not added any questions to &quot;{quiz.title}&quot; yet.
                        </p>
                    </div>
                    <Link href="/student/cbt">
                        <Button className="w-full h-12 rounded-xl bg-slate-900 text-white font-bold">
                            Back to CBT Center
                        </Button>
                    </Link>
                </Card>
            </div>
        );
    }

    const currentQ = quiz?.questions?.[currentIdx];
    if (!quiz || !currentQ) {
        return (
            <div className="min-h-screen flex items-center justify-center font-black uppercase text-slate-400 animate-pulse">
                Loading Question...
            </div>
        );
    }

    const mcqOptions = parseOptions(currentQ.options);

    return (
        <div className="fixed inset-0 bg-slate-50 z-[999] flex flex-col font-sans">
            {attemptId && (
                <ActivityMonitor
                    attemptId={attemptId}
                    enabled={mode === "exam"}
                    onLock={() => submitNow("auto_global")}
                />
            )}

            {mode === "exam" && securitySettings?.disableCopyPaste && (
                <style>{`
                    * { user-select: none !important; -webkit-user-select: none !important; }
                    input, textarea { user-select: text !important; -webkit-user-select: text !important; }
                `}</style>
            )}

            <header className={cn("text-white p-4 md:px-8 flex justify-between items-center shadow-xl transition-colors", mode === "practice" ? "bg-indigo-600" : "bg-slate-900")}>
                <div className="flex items-center gap-4">
                    <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center backdrop-blur-md">
                        {mode === "practice" ? <BrainCircuit className="w-6 h-6" /> : <Monitor className="w-6 h-6" />}
                    </div>
                    <div>
                        <h2 className="text-sm font-black uppercase tracking-tight">{quiz?.title} {mode === "practice" && "(Practice Mode)"}</h2>
                        <p className="text-[10px] font-bold text-white/60 uppercase tracking-widest">
                            {mode === "practice" ? "Interactive Learning Session" : "Ongoing Examination Session"}
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-4">
                    {mode === "practice" ? (
                        <Badge className="bg-white/20 text-white border-none px-4 py-2 rounded-xl backdrop-blur-md flex gap-2">
                            <Sparkles className="w-4 h-4 text-amber-300" />
                            <span className="text-[10px] font-black uppercase tracking-widest hidden md:inline">Immediate Feedback Enabled</span>
                        </Badge>
                    ) : (
                        <div className={cn(
                            "flex items-center gap-3 px-4 md:px-6 py-2 rounded-2xl border-2 transition-colors",
                            timeLeft < 300 ? "bg-red-500/20 border-red-500 text-red-500 animate-pulse" : "bg-white/10 border-white/20"
                        )}>
                            <Clock className="w-5 h-5" />
                            <span className="text-xl font-black tabular-nums">{formatTime(timeLeft)}</span>
                        </div>
                    )}

                    <Button
                        onClick={handleManualSubmit}
                        variant="ghost"
                        className="bg-red-600 hover:bg-red-700 text-white border-none h-10 px-4 rounded-xl lg:hidden font-black uppercase text-[10px] tracking-widest"
                    >
                        Submit
                    </Button>
                </div>
            </header>

            <main className="flex-1 flex overflow-hidden">
                <aside className="w-80 bg-white border-r border-slate-200 hidden lg:flex flex-col">
                    <div className="p-6 border-b border-slate-50 flex-1 overflow-y-auto">
                        <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-4">Question Map</h3>
                        <div className="grid grid-cols-5 gap-2">
                            {quiz?.questions?.map((q: any, i: number) => (
                                <button
                                    key={q.id || i}
                                    onClick={() => setCurrentIdx(i)}
                                    className={cn(
                                        "w-full aspect-square rounded-lg text-xs font-black flex items-center justify-center transition-all border-2",
                                        currentIdx === i
                                            ? "bg-indigo-600 border-indigo-600 text-white scale-110 shadow-lg"
                                            : answers[q.id]
                                            ? "bg-emerald-50 border-emerald-100 text-emerald-600"
                                            : flagged.includes(i)
                                            ? "bg-amber-50 border-amber-100 text-amber-600"
                                            : "bg-slate-50 border-slate-100 text-slate-400 hover:border-slate-300"
                                    )}
                                >
                                    {i + 1}
                                </button>
                            ))}
                        </div>
                    </div>
                    <div className="p-6 border-t border-slate-100 bg-slate-50 mt-auto">
                        <Button
                            onClick={handleManualSubmit}
                            className="w-full h-14 bg-red-600 hover:bg-red-700 text-white font-black uppercase tracking-widest text-xs rounded-2xl shadow-lg shadow-red-600/20"
                        >
                            <CheckCircle2 className="w-5 h-5 mr-2" />
                            Submit Exam
                        </Button>
                    </div>
                </aside>

                <div className="flex-1 overflow-y-auto p-6 md:p-12">
                    <div className="max-w-3xl mx-auto space-y-8">
                        <div className="flex justify-between items-start gap-4">
                            <div className="flex-1">
                                <span className="text-[10px] font-black uppercase tracking-widest text-indigo-600 bg-indigo-50 px-3 py-1 rounded-full">
                                    Question {currentIdx + 1} of {quiz?.questions?.length || 0}
                                </span>
                                {currentQ.containsLatex ? (
                                    <div className="mt-4 text-xl font-semibold text-slate-900">
                                        <LatexRenderer content={currentQ.questionText || ""} containsLatex={true} />
                                    </div>
                                ) : (
                                    <div
                                        className="prose prose-slate max-w-none mt-4 q-rich-content text-2xl"
                                        dangerouslySetInnerHTML={{ __html: currentQ.questionText || "" }}
                                    />
                                )}
                            </div>
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={() =>
                                    setFlagged((prev) =>
                                        prev.includes(currentIdx)
                                            ? prev.filter((x) => x !== currentIdx)
                                            : [...prev, currentIdx]
                                    )
                                }
                                className={cn(
                                    "rounded-xl transition-colors",
                                    flagged.includes(currentIdx)
                                        ? "text-amber-600 bg-amber-50"
                                        : "text-slate-300 hover:text-amber-500"
                                )}
                            >
                                <Flag className="w-6 h-6" />
                            </Button>
                        </div>

                        <div className="space-y-4">
                            {currentQ.questionType === "multiple_choice" && (
                                <div className="grid grid-cols-1 gap-3">
                                    {mcqOptions.map((opt: string, i: number) => (
                                        <button
                                            key={i}
                                            onClick={() => handleAnswer(currentQ.id, opt)}
                                            className={cn(
                                                "flex items-center gap-4 p-5 rounded-2xl border-2 text-left transition-all",
                                                answers[currentQ.id] === opt
                                                    ? "bg-white border-indigo-600 shadow-md ring-4 ring-indigo-50"
                                                    : "bg-white border-slate-100 hover:border-slate-300"
                                            )}
                                        >
                                            <div
                                                className={cn(
                                                    "w-8 h-8 rounded-lg flex items-center justify-center font-black text-xs shrink-0",
                                                    answers[currentQ.id] === opt
                                                        ? "bg-indigo-600 text-white"
                                                        : "bg-slate-100 text-slate-500"
                                                )}
                                            >
                                                {String.fromCharCode(65 + i)}
                                            </div>
                                            {currentQ.containsLatex ? (
                                                <div className="text-slate-700 font-semibold">
                                                    <LatexRenderer content={opt} containsLatex={true} />
                                                </div>
                                            ) : (
                                                <div
                                                    className="text-slate-700 font-semibold prose prose-sm max-w-none"
                                                    dangerouslySetInnerHTML={{ __html: opt }}
                                                />
                                            )}
                                            {mode === "practice" && answers[currentQ.id] === opt && (
                                                <div className="ml-auto">
                                                    {opt === currentQ.correctAnswer ? (
                                                        <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                                                    ) : (
                                                        <AlertCircle className="w-5 h-5 text-rose-500" />
                                                    )}
                                                </div>
                                            )}
                                        </button>
                                    ))}
                                </div>
                            )}

                            {currentQ.questionType === "true_false" && (
                                <div className="grid grid-cols-2 gap-4">
                                    {["True", "False"].map((opt) => (
                                        <button
                                            key={opt}
                                            onClick={() => handleAnswer(currentQ.id, opt)}
                                            className={cn(
                                                "p-8 rounded-2xl border-2 font-black uppercase tracking-widest transition-all",
                                                answers[currentQ.id] === opt
                                                    ? "bg-white border-indigo-600 shadow-lg ring-4 ring-indigo-50 text-indigo-600"
                                                    : "bg-white border-slate-100 text-slate-400 hover:border-slate-300"
                                            )}
                                        >
                                            {opt}
                                        </button>
                                    ))}
                                </div>
                            )}

                            {(currentQ.questionType === "short_answer" || currentQ.questionType === "numerical") && (
                                <div className="space-y-2">
                                    <label className="text-xs font-black uppercase tracking-widest text-slate-400">
                                        {currentQ.questionType === "numerical" ? "Enter Numerical Answer" : "Enter Your Answer"}
                                    </label>
                                    <Input
                                        type={currentQ.questionType === "numerical" ? "number" : "text"}
                                        value={answers[currentQ.id] || ""}
                                        onChange={(e) => handleAnswer(currentQ.id, e.target.value)}
                                        placeholder="Type your answer here..."
                                        className="h-14 rounded-2xl bg-white border-2 border-slate-200 text-lg font-semibold px-5"
                                    />
                                </div>
                            )}

                            {currentQ.questionType === "ordering" && (
                                <div className="space-y-3">
                                    <p className="text-[10px] font-black uppercase text-slate-400">Reorder these items correctly:</p>
                                    <div className="space-y-2">
                                        {(answers[currentQ.id] || mcqOptions).map((item: string, i: number, arr: string[]) => (
                                            <div key={i} className="flex items-center gap-3 p-4 bg-white border-2 border-slate-100 rounded-2xl shadow-sm">
                                                <div className="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center font-black text-xs text-indigo-600">
                                                    {i + 1}
                                                </div>
                                                <div className="flex-1 font-bold text-slate-700">{item}</div>
                                                <div className="flex gap-1">
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        disabled={i === 0}
                                                        onClick={() => {
                                                            const nextArr = [...arr];
                                                            [nextArr[i - 1], nextArr[i]] = [nextArr[i], nextArr[i - 1]];
                                                            handleAnswer(currentQ.id, nextArr);
                                                        }}
                                                        className="h-8 w-8 rounded-lg text-slate-400 hover:bg-slate-50"
                                                    >
                                                        <ChevronRight className="w-4 h-4 -rotate-90" />
                                                    </Button>
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        disabled={i === arr.length - 1}
                                                        onClick={() => {
                                                            const nextArr = [...arr];
                                                            [nextArr[i + 1], nextArr[i]] = [nextArr[i], nextArr[i + 1]];
                                                            handleAnswer(currentQ.id, nextArr);
                                                        }}
                                                        className="h-8 w-8 rounded-lg text-slate-400 hover:bg-slate-50"
                                                    >
                                                        <ChevronRight className="w-4 h-4 rotate-90" />
                                                    </Button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {currentQ.questionType === "hotspot" && (
                                <div className="space-y-4">
                                    <p className="text-[10px] font-black uppercase text-slate-400">Click on the correct area in the image below:</p>
                                    <div className="relative inline-block border-4 border-white shadow-2xl rounded-[2.5rem] overflow-hidden group cursor-crosshair">
                                        <img
                                            src={(() => {
                                                try {
                                                    return JSON.parse(currentQ.options || "{}").image || "";
                                                } catch {
                                                    return "";
                                                }
                                            })()}
                                            alt="Hotspot Assessment"
                                            className="max-h-[600px] w-auto block"
                                            onClick={(e) => {
                                                const rect = e.currentTarget.getBoundingClientRect();
                                                const x = ((e.clientX - rect.left) / rect.width) * 100;
                                                const y = ((e.clientY - rect.top) / rect.height) * 100;
                                                handleAnswer(currentQ.id, { x, y });
                                            }}
                                        />
                                        {answers[currentQ.id] && (
                                            <div
                                                className="absolute w-10 h-10 -ml-5 -mt-5 rounded-full border-4 border-white bg-indigo-600 shadow-2xl flex items-center justify-center animate-in zoom-in duration-300"
                                                style={{ left: `${answers[currentQ.id].x}%`, top: `${answers[currentQ.id].y}%` }}
                                            >
                                                <div className="w-2 h-2 bg-white rounded-full animate-ping" />
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}

                            {currentQ.questionType === "essay" && (
                                <div className="space-y-3">
                                    <label className="text-xs font-black uppercase tracking-widest text-slate-400">Your Detailed Response</label>
                                    <RichTextEditor
                                        content={answers[currentQ.id] || ""}
                                        onChange={(val) => handleAnswer(currentQ.id, val)}
                                        placeholder="Type your comprehensive answer here..."
                                    />
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </main>

            <footer className="bg-white border-t border-slate-200 p-6 flex justify-between items-center shadow-2xl">
                <Button
                    variant="outline"
                    disabled={currentIdx === 0}
                    onClick={() => setCurrentIdx((prev) => prev - 1)}
                    className="rounded-xl h-12 px-6 font-black uppercase tracking-widest text-[10px] border-slate-200"
                >
                    <ChevronLeft className="w-4 h-4 mr-2" /> Previous
                </Button>

                <div className="flex gap-3">
                    {currentIdx < quiz.questions.length - 1 ? (
                        <Button
                            onClick={() => setCurrentIdx((prev) => prev + 1)}
                            className="rounded-xl h-12 px-8 font-black uppercase tracking-widest text-[10px] bg-slate-900 hover:bg-black text-white"
                        >
                            Next Question <ChevronRight className="w-4 h-4 ml-2" />
                        </Button>
                    ) : (
                        <Button
                            onClick={handleManualSubmit}
                            className="rounded-xl h-12 px-8 font-black uppercase tracking-widest text-[10px] bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg shadow-emerald-200"
                        >
                            <Send className="w-4 h-4 mr-2" /> Submit Exam
                        </Button>
                    )}
                </div>
            </footer>
        </div>
    );
}
