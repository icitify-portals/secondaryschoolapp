"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import LatexRenderer from "@/components/cbt/LatexRenderer";
import {
    createExam,
    addExamQuestion,
    deleteExamQuestion,
    getExamWithQuestions,
    updateExam,
    assignToExam,
    removeFromExam,
    getExamAssignments,
} from "@/actions/unified-exam";
import { searchUsersForAssignment } from "@/actions/cbt";
import { Loader2, Search, Trash2, Plus, CheckCircle2, FileText } from "lucide-react";

interface QuizEditorProps {
    existingQuizzes: any[];
    initialExamId?: number | null;
}

export default function QuizEditor({ existingQuizzes, initialExamId = null }: QuizEditorProps) {
    const [quizzes, setQuizzes] = useState<any[]>(existingQuizzes || []);
    const [quizId, setQuizId] = useState<number | null>(initialExamId);
    const [quizTitle, setQuizTitle] = useState("");
    const [quizDesc, setQuizDesc] = useState("");
    const [durationMinutes, setDurationMinutes] = useState(60);
    const [passingScore, setPassingScore] = useState(50);
    const [maxAttempts, setMaxAttempts] = useState(1);

    // Existing questions in current quiz
    const [questions, setQuestions] = useState<any[]>([]);
    const [loadingQuiz, setLoadingQuiz] = useState(false);

    // Question Form State
    const [qType, setQType] = useState<"multiple_choice" | "true_false" | "short_answer" | "numerical" | "essay">("multiple_choice");
    const [qText, setQText] = useState("");
    const [qPoints, setQPoints] = useState(1);
    const [qExplanation, setQExplanation] = useState("");
    const [containsLatex, setContainsLatex] = useState(false);
    const [optionA, setOptionA] = useState("");
    const [optionB, setOptionB] = useState("");
    const [optionC, setOptionC] = useState("");
    const [optionD, setOptionD] = useState("");
    const [correctAnswer, setCorrectAnswer] = useState("A");
    const [directCorrectAnswer, setDirectCorrectAnswer] = useState("");
    const [savingQuestion, setSavingQuestion] = useState(false);
    const [creatingQuiz, setCreatingQuiz] = useState(false);

    // Assignment State
    const [requireAssignment, setRequireAssignment] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const [searchResults, setSearchResults] = useState<any[]>([]);
    const [assignedStudents, setAssignedStudents] = useState<any[]>([]);
    const [isSearching, setIsSearching] = useState(false);
    const [bulkStudyMode, setBulkStudyMode] = useState("elearning");
    const [bulkLevel, setBulkLevel] = useState("");

    async function loadExamDetails(id: number) {
        setLoadingQuiz(true);
        try {
            const [examData, assignments] = await Promise.all([
                getExamWithQuestions(id),
                getExamAssignments(id),
            ]);
            if (examData) {
                setQuizId(examData.id);
                setQuizTitle(examData.title || "");
                setQuizDesc(examData.description || "");
                setDurationMinutes(examData.durationMinutes || 60);
                setPassingScore(parseFloat(examData.passingScore || "50"));
                setMaxAttempts(examData.maxAttempts || 1);
                setRequireAssignment(!!examData.requireAssignment);
                setQuestions(
                    (examData.questions || []).sort(
                        (a: any, b: any) => (a.displayOrder || 0) - (b.displayOrder || 0)
                    )
                );
            }
            if (assignments) setAssignedStudents(assignments);
        } catch {
            toast.error("Failed to load exam details");
        } finally {
            setLoadingQuiz(false);
        }
    }

    useEffect(() => {
        if (initialExamId) {
            loadExamDetails(initialExamId);
        }
    }, [initialExamId]);

    async function loadAssigned() {
        if (!quizId) return;
        const res = await getExamAssignments(quizId);
        if (res) setAssignedStudents(res);
    }

    async function handleToggleRequire(checked: boolean) {
        if (!quizId) return;
        setRequireAssignment(checked);
        const res = await updateExam(quizId, { requireAssignment: checked });
        if (res.success) toast.success("Access control updated");
        else toast.error(res.error || "Failed to update access control");
    }

    async function handleSearch(q: string) {
        setSearchQuery(q);
        if (q.length < 3) {
            setSearchResults([]);
            return;
        }
        setIsSearching(true);
        const res = await searchUsersForAssignment(q);
        if (res.success) setSearchResults(res.data || []);
        setIsSearching(false);
    }

    async function handleBulkAssign() {
        if (!quizId) return;
        const { assignStudentsByFilter } = await import("@/actions/unified-exam");
        const res = await assignStudentsByFilter(quizId, { studyMode: bulkStudyMode, level: bulkLevel });
        if (res.success) {
            toast.success(`Successfully assigned ${res.count} students`);
            loadAssigned();
        } else {
            toast.error(res.error || "Failed to assign students");
        }
    }

    async function handleAssign(userId: number) {
        if (!quizId) return;
        const res = await assignToExam(quizId, { userId });
        if (res.success) {
            toast.success("Student assigned");
            setSearchQuery("");
            setSearchResults([]);
            loadAssigned();
        } else {
            toast.error(res.error || "Failed to assign student");
        }
    }

    async function handleRemoveAssignment(userId: number) {
        if (!quizId) return;
        const res = await removeFromExam(quizId, { userId });
        if (res.success) {
            toast.success("Student removed");
            loadAssigned();
        }
    }

    async function handleCreateQuiz() {
        if (!quizTitle.trim()) {
            toast.error("Please enter an exam title");
            return;
        }
        setCreatingQuiz(true);
        try {
            const res = await createExam({
                title: quizTitle.trim(),
                description: quizDesc.trim(),
                durationMinutes: Number(durationMinutes) || 60,
                passingScore: Number(passingScore) || 50,
                maxAttempts: Number(maxAttempts) || 1,
                randomizeQuestions: true,
                totalMarks: 0,
                contextType: "standalone",
                showResultsInstantly: true,
            });
            if (res.success && res.examId) {
                toast.success("CBT exam created! Now add your questions.");
                setQuizId(res.examId);
                setQuestions([]);
                setAssignedStudents([]);
                setQuizzes(prev => [
                    { id: res.examId, title: quizTitle.trim(), durationMinutes: Number(durationMinutes) || 60 },
                    ...prev,
                ]);
            } else {
                toast.error(res.error || "Failed to create exam");
            }
        } finally {
            setCreatingQuiz(false);
        }
    }

    async function handleAddQuestion() {
        if (!quizId) return;
        if (!qText.trim()) {
            toast.error("Please enter the question text");
            return;
        }

        let optionsJson: string | undefined;
        let finalCorrectAnswer = "";

        if (qType === "multiple_choice") {
            const opts = [optionA, optionB, optionC, optionD].map(o => o.trim()).filter(Boolean);
            if (opts.length < 2) {
                toast.error("Please provide at least two options");
                return;
            }
            const letterMap: Record<string, string> = {
                A: optionA.trim(),
                B: optionB.trim(),
                C: optionC.trim(),
                D: optionD.trim(),
            };
            finalCorrectAnswer = letterMap[correctAnswer] || "";
            if (!finalCorrectAnswer) {
                toast.error(`Option ${correctAnswer} is empty. Please fill it or choose another correct answer.`);
                return;
            }
            optionsJson = JSON.stringify(opts);
        } else if (qType === "true_false") {
            optionsJson = JSON.stringify(["True", "False"]);
            finalCorrectAnswer = directCorrectAnswer || "True";
        } else if (qType === "short_answer" || qType === "numerical") {
            if (!directCorrectAnswer.trim()) {
                toast.error("Please enter the correct answer");
                return;
            }
            finalCorrectAnswer = directCorrectAnswer.trim();
        } else {
            finalCorrectAnswer = directCorrectAnswer.trim();
        }

        setSavingQuestion(true);
        try {
            const res = await addExamQuestion(quizId, {
                questionText: qText.trim(),
                containsLatex,
                questionType: qType,
                options: optionsJson,
                correctAnswer: finalCorrectAnswer,
                points: Number(qPoints) || 1,
                explanation: qExplanation.trim() || undefined,
            });
            if (res.success) {
                toast.success("Question added!");
                setQText("");
                setOptionA("");
                setOptionB("");
                setOptionC("");
                setOptionD("");
                setDirectCorrectAnswer("");
                setQExplanation("");
                await loadExamDetails(quizId);
            } else {
                toast.error(res.error || "Failed to add question");
            }
        } finally {
            setSavingQuestion(false);
        }
    }

    async function handleDeleteQuestion(questionId: number) {
        if (!quizId) return;
        const res = await deleteExamQuestion(questionId);
        if (res.success) {
            toast.success("Question removed");
            setQuestions(prev => prev.filter(q => q.id !== questionId));
        } else {
            toast.error(res.error || "Failed to delete question");
        }
    }

    return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-6">
                <Card className="border-none shadow-xl rounded-[2rem] bg-white overflow-hidden">
                    <CardHeader className="bg-slate-50 border-b flex flex-row items-center justify-between">
                        <CardTitle className="text-sm font-black uppercase tracking-widest text-slate-500">
                            1. Select or Create CBT Exam
                        </CardTitle>
                        {quizId && (
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                    setQuizId(null);
                                    setQuizTitle("");
                                    setQuizDesc("");
                                    setQuestions([]);
                                    setAssignedStudents([]);
                                    setRequireAssignment(false);
                                }}
                                className="rounded-lg text-xs font-bold"
                            >
                                <Plus className="w-3.5 h-3.5 mr-1" /> New Exam
                            </Button>
                        )}
                    </CardHeader>
                    <CardContent className="pt-6 space-y-4 p-6">
                        {quizzes.length > 0 && (
                            <div>
                                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 block">
                                    Load Existing Exam
                                </label>
                                <select
                                    value={quizId || ""}
                                    onChange={(e) => {
                                        const val = parseInt(e.target.value);
                                        if (!isNaN(val)) loadExamDetails(val);
                                    }}
                                    className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm bg-white"
                                >
                                    <option value="">-- Create a new exam below or pick existing --</option>
                                    {quizzes.map((ex: any) => (
                                        <option key={ex.id} value={ex.id}>
                                            #{ex.id} — {ex.title} ({ex.durationMinutes || 60} mins)
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}

                        {loadingQuiz ? (
                            <div className="py-8 flex items-center justify-center text-slate-400">
                                <Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading exam...
                            </div>
                        ) : !quizId ? (
                            <>
                                <div>
                                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 block">
                                        Exam Title
                                    </label>
                                    <Input
                                        value={quizTitle}
                                        onChange={(e) => setQuizTitle(e.target.value)}
                                        placeholder="e.g. Mathematics Mid-Term CBT"
                                        className="h-12 rounded-xl"
                                    />
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 block">
                                        Description / Instructions
                                    </label>
                                    <Textarea
                                        value={quizDesc}
                                        onChange={(e) => setQuizDesc(e.target.value)}
                                        placeholder="Optional instructions for students..."
                                        className="rounded-xl min-h-[80px]"
                                    />
                                </div>
                                <div className="grid grid-cols-3 gap-3">
                                    <div>
                                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1 block">
                                            Duration (mins)
                                        </label>
                                        <Input
                                            type="number"
                                            min={1}
                                            value={durationMinutes}
                                            onChange={(e) => setDurationMinutes(parseInt(e.target.value) || 30)}
                                            className="h-11 rounded-xl"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1 block">
                                            Pass Mark (%)
                                        </label>
                                        <Input
                                            type="number"
                                            min={1}
                                            max={100}
                                            value={passingScore}
                                            onChange={(e) => setPassingScore(parseInt(e.target.value) || 50)}
                                            className="h-11 rounded-xl"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1 block">
                                            Max Attempts
                                        </label>
                                        <Input
                                            type="number"
                                            min={1}
                                            value={maxAttempts}
                                            onChange={(e) => setMaxAttempts(parseInt(e.target.value) || 1)}
                                            className="h-11 rounded-xl"
                                        />
                                    </div>
                                </div>
                                <Button
                                    onClick={handleCreateQuiz}
                                    disabled={creatingQuiz}
                                    className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-black h-12 rounded-xl uppercase tracking-widest text-[10px]"
                                >
                                    {creatingQuiz ? "Creating..." : "Create New CBT Exam"}
                                </Button>
                            </>
                        ) : (
                            <div className="bg-emerald-50 text-emerald-800 p-4 rounded-xl flex items-center justify-between border border-emerald-100">
                                <div>
                                    <h3 className="font-black">{quizTitle}</h3>
                                    <p className="text-xs font-medium">
                                        Exam #{quizId} • {durationMinutes} mins • Pass: {passingScore}% • {questions.length} question(s)
                                    </p>
                                </div>
                                <Badge className="bg-emerald-600 text-white font-bold">Active</Badge>
                            </div>
                        )}
                    </CardContent>
                </Card>

                <Card className={`border-none shadow-xl rounded-[2rem] bg-white overflow-hidden ${!quizId ? "opacity-50 pointer-events-none" : ""}`}>
                    <CardHeader className="bg-slate-50 border-b flex flex-row justify-between items-center">
                        <CardTitle className="text-sm font-black uppercase tracking-widest text-slate-500">
                            2. Add Question
                        </CardTitle>
                        <div className="flex items-center gap-2">
                            <input
                                type="checkbox"
                                id="latex"
                                checked={containsLatex}
                                onChange={(e) => setContainsLatex(e.target.checked)}
                                className="w-4 h-4 text-indigo-600"
                            />
                            <label htmlFor="latex" className="text-xs font-bold uppercase text-slate-500">
                                Enable LaTeX
                            </label>
                        </div>
                    </CardHeader>
                    <CardContent className="pt-6 space-y-4 p-6">
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1 block">
                                    Question Type
                                </label>
                                <select
                                    value={qType}
                                    onChange={(e) => {
                                        const next = e.target.value as any;
                                        setQType(next);
                                        if (next === "true_false") setDirectCorrectAnswer("True");
                                        else setDirectCorrectAnswer("");
                                    }}
                                    className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm bg-white"
                                >
                                    <option value="multiple_choice">Multiple Choice</option>
                                    <option value="true_false">True / False</option>
                                    <option value="short_answer">Short Answer</option>
                                    <option value="numerical">Numerical</option>
                                    <option value="essay">Essay (Manual/AI Graded)</option>
                                </select>
                            </div>
                            <div>
                                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1 block">
                                    Marks / Points
                                </label>
                                <Input
                                    type="number"
                                    min={1}
                                    value={qPoints}
                                    onChange={(e) => setQPoints(parseFloat(e.target.value) || 1)}
                                    className="h-11 rounded-xl"
                                />
                            </div>
                        </div>

                        <div>
                            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 block">
                                Question Text
                            </label>
                            <Textarea
                                value={qText}
                                onChange={(e) => setQText(e.target.value)}
                                placeholder="Type question here. Use $$ for block math or $ for inline math when LaTeX is enabled."
                                className="rounded-xl min-h-[100px] text-sm"
                            />
                        </div>

                        {qType === "multiple_choice" && (
                            <>
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1 block">
                                            Option A
                                        </label>
                                        <Input value={optionA} onChange={(e) => setOptionA(e.target.value)} className="rounded-xl" />
                                    </div>
                                    <div>
                                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1 block">
                                            Option B
                                        </label>
                                        <Input value={optionB} onChange={(e) => setOptionB(e.target.value)} className="rounded-xl" />
                                    </div>
                                    <div>
                                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1 block">
                                            Option C
                                        </label>
                                        <Input value={optionC} onChange={(e) => setOptionC(e.target.value)} className="rounded-xl" />
                                    </div>
                                    <div>
                                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1 block">
                                            Option D
                                        </label>
                                        <Input value={optionD} onChange={(e) => setOptionD(e.target.value)} className="rounded-xl" />
                                    </div>
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 block">
                                        Correct Answer
                                    </label>
                                    <select
                                        value={correctAnswer}
                                        onChange={(e) => setCorrectAnswer(e.target.value)}
                                        className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm bg-white"
                                    >
                                        <option value="A">Option A</option>
                                        <option value="B">Option B</option>
                                        <option value="C">Option C</option>
                                        <option value="D">Option D</option>
                                    </select>
                                </div>
                            </>
                        )}

                        {qType === "true_false" && (
                            <div>
                                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 block">
                                    Correct Answer
                                </label>
                                <select
                                    value={directCorrectAnswer || "True"}
                                    onChange={(e) => setDirectCorrectAnswer(e.target.value)}
                                    className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm bg-white"
                                >
                                    <option value="True">True</option>
                                    <option value="False">False</option>
                                </select>
                            </div>
                        )}

                        {(qType === "short_answer" || qType === "numerical") && (
                            <div>
                                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 block">
                                    Correct Answer
                                </label>
                                <Input
                                    type={qType === "numerical" ? "number" : "text"}
                                    value={directCorrectAnswer}
                                    onChange={(e) => setDirectCorrectAnswer(e.target.value)}
                                    placeholder={qType === "numerical" ? "e.g. 42" : "Expected short answer"}
                                    className="h-11 rounded-xl"
                                />
                            </div>
                        )}

                        <div>
                            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 block">
                                Explanation (Shown on Result Review — Optional)
                            </label>
                            <Input
                                value={qExplanation}
                                onChange={(e) => setQExplanation(e.target.value)}
                                placeholder="Why is this the correct answer?"
                                className="h-11 rounded-xl"
                            />
                        </div>

                        <Button
                            onClick={handleAddQuestion}
                            disabled={savingQuestion}
                            className="w-full bg-slate-900 hover:bg-slate-800 text-white font-black h-12 rounded-xl uppercase tracking-widest text-[10px]"
                        >
                            {savingQuestion ? "Saving..." : "Save Question to Exam"}
                        </Button>
                    </CardContent>
                </Card>

                {/* Assignment Setup */}
                <Card className={`border-none shadow-xl rounded-[2rem] bg-white overflow-hidden ${!quizId ? "opacity-50 pointer-events-none" : ""}`}>
                    <CardHeader className="bg-slate-50 border-b">
                        <CardTitle className="text-sm font-black uppercase tracking-widest text-slate-500">
                            3. Access &amp; Student Assignment (Optional)
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="pt-6 space-y-4 p-6">
                        <div className="flex items-center gap-3 p-4 bg-slate-50 rounded-xl border border-slate-100">
                            <input
                                type="checkbox"
                                id="requireAssign"
                                checked={requireAssignment}
                                onChange={(e) => handleToggleRequire(e.target.checked)}
                                className="w-5 h-5 text-indigo-600 rounded border-slate-300"
                            />
                            <div>
                                <label htmlFor="requireAssign" className="text-sm font-bold text-slate-700 block cursor-pointer">
                                    Restrict to Assigned Students Only
                                </label>
                                <p className="text-xs text-slate-500">
                                    Leave unchecked for all students to see and take this exam in their CBT Center.
                                </p>
                            </div>
                        </div>

                        {requireAssignment && (
                            <div className="space-y-4">
                                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-4">
                                    <h4 className="text-sm font-bold text-slate-700">Bulk Assign Students</h4>
                                    <div className="flex flex-col sm:flex-row gap-3">
                                        <select
                                            value={bulkStudyMode}
                                            onChange={e => setBulkStudyMode(e.target.value)}
                                            className="flex-1 h-11 px-3 border border-slate-200 rounded-xl text-sm bg-white"
                                        >
                                            <option value="">Any Study Mode</option>
                                            <option value="elearning">E-Learning</option>
                                            <option value="full-time">Full-Time</option>
                                            <option value="part-time">Part-Time</option>
                                        </select>
                                        <select
                                            value={bulkLevel}
                                            onChange={e => setBulkLevel(e.target.value)}
                                            className="flex-1 h-11 px-3 border border-slate-200 rounded-xl text-sm bg-white"
                                        >
                                            <option value="">Any Level</option>
                                            <option value="ND1">ND 1</option>
                                            <option value="ND2">ND 2</option>
                                            <option value="HND1">HND 1</option>
                                            <option value="HND2">HND 2</option>
                                        </select>
                                        <Button
                                            variant="outline"
                                            className="h-11 rounded-xl bg-cyan-50 text-cyan-700 border-cyan-200 hover:bg-cyan-100 shrink-0 font-bold"
                                            onClick={handleBulkAssign}
                                        >
                                            Assign
                                        </Button>
                                    </div>
                                </div>
                                <div className="relative">
                                    <Search className="absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
                                    <Input
                                        placeholder="Search email, name, or matric..."
                                        value={searchQuery}
                                        onChange={(e) => handleSearch(e.target.value)}
                                        className="pl-9 h-11 bg-slate-50 border-slate-200 rounded-xl"
                                    />
                                    {isSearching && <Loader2 className="absolute right-3 top-3.5 h-4 w-4 text-slate-400 animate-spin" />}
                                </div>

                                {searchResults.length > 0 && (
                                    <div className="border border-slate-100 rounded-xl max-h-48 overflow-y-auto divide-y">
                                        {searchResults.map(user => (
                                            <div key={user.id} className="flex items-center justify-between p-3 hover:bg-slate-50">
                                                <div>
                                                    <p className="text-sm font-semibold">{user.name}</p>
                                                    <p className="text-xs text-slate-500">{user.email}</p>
                                                </div>
                                                <Button size="sm" variant="outline" className="text-xs h-7 rounded-lg" onClick={() => handleAssign(user.id)}>
                                                    Add
                                                </Button>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {assignedStudents.length > 0 && (
                                    <div className="mt-4">
                                        <h4 className="text-xs font-bold uppercase text-slate-500 mb-3">
                                            Assigned Roster ({assignedStudents.length})
                                        </h4>
                                        <div className="space-y-2">
                                            {assignedStudents.map(student => (
                                                <div key={student.id || student.userId} className="flex items-center justify-between p-3 bg-emerald-50 border border-emerald-100 rounded-xl">
                                                    <div>
                                                        <p className="text-sm font-bold text-emerald-800">
                                                            {student.userName || student.name || `User #${student.userId}`}
                                                        </p>
                                                        <p className="text-xs text-emerald-600/70">
                                                            {student.userEmail || student.email || student.userMatricNumber || ""}
                                                        </p>
                                                    </div>
                                                    <button
                                                        onClick={() => handleRemoveAssignment(student.userId)}
                                                        className="p-2 hover:bg-emerald-100 rounded-lg text-emerald-600 transition-colors"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>

            <div className="space-y-6">
                <div className="sticky top-8 space-y-6">
                    <div>
                        <h2 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-4 flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                            Live Preview (Student View)
                        </h2>
                        <Card className="overflow-hidden border-none shadow-xl rounded-[2rem] bg-white">
                            <div className="h-2 bg-indigo-600 w-full"></div>
                            <CardContent className="p-8">
                                <div className="prose prose-slate max-w-none">
                                    {qText ? (
                                        <LatexRenderer content={qText} containsLatex={containsLatex} />
                                    ) : (
                                        <p className="text-slate-300 italic">Question preview will appear here...</p>
                                    )}
                                </div>

                                {qType === "multiple_choice" && (
                                    <div className="mt-6 space-y-3">
                                        {(["A", "B", "C", "D"] as const).map((opt) => {
                                            const optText = opt === "A" ? optionA : opt === "B" ? optionB : opt === "C" ? optionC : optionD;
                                            if (!optText) return null;
                                            return (
                                                <div
                                                    key={opt}
                                                    className={`p-4 rounded-xl border-2 flex items-center gap-4 transition-all ${
                                                        correctAnswer === opt ? "border-emerald-500 bg-emerald-50" : "border-slate-100"
                                                    }`}
                                                >
                                                    <div
                                                        className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black ${
                                                            correctAnswer === opt ? "bg-emerald-500 text-white" : "bg-slate-100 text-slate-500"
                                                        }`}
                                                    >
                                                        {opt}
                                                    </div>
                                                    <div className="flex-1">
                                                        <LatexRenderer content={optText} containsLatex={containsLatex} />
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    </div>

                    {quizId && (
                        <Card className="border-none shadow-xl rounded-[2rem] bg-white overflow-hidden">
                            <CardHeader className="bg-slate-50 border-b flex flex-row items-center justify-between">
                                <CardTitle className="text-sm font-black uppercase tracking-widest text-slate-500 flex items-center gap-2">
                                    <FileText className="w-4 h-4 text-indigo-600" />
                                    Questions in Exam ({questions.length})
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="p-4 max-h-[420px] overflow-y-auto divide-y divide-slate-100">
                                {questions.length === 0 ? (
                                    <p className="text-sm text-slate-400 text-center py-8">
                                        No questions added yet. Add your first question on the left.
                                    </p>
                                ) : (
                                    questions.map((q: any, idx: number) => (
                                        <div key={q.id} className="py-3 px-2 flex items-start justify-between gap-3">
                                            <div className="space-y-1 min-w-0">
                                                <div className="flex items-center gap-2">
                                                    <Badge variant="secondary" className="text-[10px] font-black">
                                                        Q{idx + 1}
                                                    </Badge>
                                                    <Badge className="text-[10px] bg-indigo-50 text-indigo-700 border-none">
                                                        {q.points || 1} pt
                                                    </Badge>
                                                    <span className="text-[10px] uppercase font-bold text-slate-400">
                                                        {q.questionType}
                                                    </span>
                                                </div>
                                                <p className="text-sm font-semibold text-slate-800 line-clamp-2">
                                                    {q.questionText}
                                                </p>
                                                {q.correctAnswer && (
                                                    <p className="text-xs text-emerald-700 font-medium flex items-center gap-1">
                                                        <CheckCircle2 className="w-3.5 h-3.5" /> Answer: {q.correctAnswer}
                                                    </p>
                                                )}
                                            </div>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                onClick={() => handleDeleteQuestion(q.id)}
                                                className="text-slate-400 hover:text-red-600 hover:bg-red-50 shrink-0"
                                                title="Delete Question"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </Button>
                                        </div>
                                    ))
                                )}
                            </CardContent>
                        </Card>
                    )}
                </div>
            </div>
        </div>
    );
}
