import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { db } from "@/db/db";
import { unifiedExams } from "@/db/schema";
import { desc } from "drizzle-orm";
import QuizEditor from "@/app/admin/cbt/editor/QuizEditor";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ChevronLeft } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function StaffQuizEditorPage({
    searchParams,
}: {
    searchParams: Promise<{ examId?: string }>;
}) {
    const session = await auth();
    const role = ((session?.user as any)?.role || "").toString().toLowerCase();
    const allowedRoles = ["staff", "teacher", "lecturer", "admin", "superadmin", "academic_registrar", "icitify_dev"];

    if (!session?.user?.id || !allowedRoles.includes(role)) {
        redirect("/login");
    }

    const resolved = await searchParams;
    const initialExamId = resolved?.examId ? parseInt(resolved.examId) : null;
    const exams = await db.select().from(unifiedExams).orderBy(desc(unifiedExams.id));

    return (
        <div className="p-8 space-y-6">
            <div className="flex items-center gap-4">
                <Link href="/staff/quizzes">
                    <Button variant="ghost" size="icon" className="rounded-full">
                        <ChevronLeft className="w-5 h-5" />
                    </Button>
                </Link>
                <div>
                    <h1 className="text-3xl font-black text-slate-900 tracking-tight">CBT Question Editor</h1>
                    <p className="text-slate-500 mt-1">Create CBT exams, set questions, and assign students</p>
                </div>
            </div>

            <QuizEditor existingQuizzes={exams} initialExamId={initialExamId && !isNaN(initialExamId) ? initialExamId : null} />
        </div>
    );
}
