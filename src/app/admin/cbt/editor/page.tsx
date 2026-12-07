import { db } from "@/db/db";
import { unifiedExams } from "@/db/schema";
import { desc } from "drizzle-orm";
import QuizEditor from "./QuizEditor";

export default async function CBTEditorPage({
    searchParams,
}: {
    searchParams: Promise<{ examId?: string }>;
}) {
    const resolved = await searchParams;
    const initialExamId = resolved?.examId ? parseInt(resolved.examId) : null;
    const exams = await db.select().from(unifiedExams).orderBy(desc(unifiedExams.id));

    return (
        <div className="p-8">
            <div className="mb-8">
                <h1 className="text-3xl font-bold text-slate-900 tracking-tight">CBT Quiz Editor</h1>
                <p className="text-slate-500 mt-1">Build assessments, set questions, and manage student access</p>
            </div>

            <QuizEditor existingQuizzes={exams} initialExamId={initialExamId && !isNaN(initialExamId) ? initialExamId : null} />
        </div>
    );
}
