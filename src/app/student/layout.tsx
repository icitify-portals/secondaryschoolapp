import { auth } from "@/auth";
import { db } from "@/db";
import { students, conductLogs } from "@/db/schema";
import { eq, and, inArray, isNull, desc } from "drizzle-orm";
import { Lock, ShieldAlert } from "lucide-react";

export default async function StudentLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const session = await auth();
    const role = String((session?.user as any)?.role || "").toLowerCase();
    const userId = Number((session?.user as any)?.id || 0);

    if (!session?.user || role !== "student" || !userId) {
        return <>{children}</>;
    }

    // Single lightweight projection query for student status & disciplinary hold
    let studentRecord: { id: number; status: string | null; matricNumber: string | null } | undefined;
    let activeSanctionInfraction: string | null = null;

    try {
        const [rec] = await db
            .select({
                id: students.id,
                status: students.status,
                matricNumber: students.matricNumber,
            })
            .from(students)
            .where(and(eq(students.userId, userId), isNull(students.deletedAt)))
            .orderBy(desc(students.id))
            .limit(1);

        studentRecord = rec;

        if (rec?.id) {
            const [sanction] = await db
                .select({ infraction: conductLogs.infraction })
                .from(conductLogs)
                .where(
                    and(
                        eq(conductLogs.studentId, rec.id),
                        eq(conductLogs.status, "active"),
                        inArray(conductLogs.senateSanction, ["suspension", "expulsion", "rustication"])
                    )
                )
                .limit(1);
            if (sanction) activeSanctionInfraction = sanction.infraction || "Disciplinary Hold";
        }
    } catch {
        // Non-blocking: never prevent the student portal from rendering on a secondary check failure
    }

    if (studentRecord?.status === "pending_review") {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-900 p-4">
                <div className="bg-white max-w-md w-full rounded-2xl shadow-2xl overflow-hidden border border-amber-100">
                    <div className="bg-amber-500 p-6 flex flex-col items-center text-center">
                        <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center mb-4">
                            <ShieldAlert className="w-8 h-8 text-white" />
                        </div>
                        <h2 className="text-xl font-black text-white uppercase tracking-widest">Account Under Review</h2>
                    </div>
                    <div className="p-6 text-center space-y-4">
                        <p className="text-slate-600 font-medium leading-relaxed">
                            Your student record is currently being verified by School Administration. Please contact the school office for assistance.
                        </p>
                        <div className="pt-4 mt-4 border-t border-slate-100 space-y-1">
                            <p className="text-xs text-slate-400 font-medium uppercase tracking-wider">Record Reference</p>
                            <p className="text-sm font-black text-slate-700">{studentRecord.matricNumber || `USER-${userId}`}</p>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <>
            {activeSanctionInfraction && (
                <div className="fixed inset-0 z-[9999] bg-slate-900/95 backdrop-blur-md flex items-center justify-center p-4">
                    <div className="bg-white max-w-md w-full rounded-2xl shadow-2xl overflow-hidden border border-rose-100">
                        <div className="bg-rose-600 p-6 flex flex-col items-center text-center">
                            <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center mb-4">
                                <Lock className="w-8 h-8 text-white" />
                            </div>
                            <h2 className="text-xl font-black text-white uppercase tracking-widest">Access Suspended</h2>
                        </div>
                        <div className="p-6 text-center space-y-4">
                            <p className="text-slate-600 font-medium leading-relaxed">
                                Your portal access has been temporarily suspended ({activeSanctionInfraction}). Please contact School Administration.
                            </p>
                        </div>
                    </div>
                </div>
            )}
            {children}
        </>
    );
}
