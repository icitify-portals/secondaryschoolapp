/**
 * Shared Report Card Comment Bank & Performance-Based Resolvers
 *
 * - Principal Comments: Performance-driven (tiered by student average %) with
 *   pre-loaded options that can be freely overwritten by the Principal / Admin.
 * - Class Teacher Comments: Classroom activities, participation, homework,
 *   teamwork, neatness, punctuality, and general behaviour — with categorized
 *   pre-loaded options that can be freely overwritten by the Class Teacher.
 */

export interface CommentPresetGroup {
    category: string;
    comments: string[];
}

export const PRINCIPAL_PERFORMANCE_BANDS: Array<{
    min: number;
    label: string;
    comment: string;
}> = [
    {
        min: 90,
        label: "90% – 100% (Distinction)",
        comment:
            "An exceptional and outstanding academic performance! You are a shining example of excellence—keep up this remarkable standard.",
    },
    {
        min: 80,
        label: "80% – 89% (Excellent)",
        comment:
            "An excellent academic result. Your consistent hard work and mastery of your subjects are truly commendable. Keep soaring higher!",
    },
    {
        min: 75,
        label: "75% – 79% (Very Good)",
        comment:
            "A very good performance across subjects. With sustained focus and a little extra push, you can easily reach the top distinction bracket.",
    },
    {
        min: 70,
        label: "70% – 74% (Good / Upper Credit)",
        comment:
            "A commendable result showing solid academic understanding. Stay disciplined and aim even higher next term.",
    },
    {
        min: 60,
        label: "60% – 69% (Credit)",
        comment:
            "A good performance with clear potential for greater achievement. Dedicate more study time to your weaker subjects to excel further.",
    },
    {
        min: 50,
        label: "50% – 59% (Average / Pass)",
        comment:
            "A fair performance. You are capable of much better results—increase your daily revision, ask questions in class, and stay focused.",
    },
    {
        min: 40,
        label: "40% – 49% (Below Average)",
        comment:
            "A weak academic performance that requires urgent attention. Please work closely with your teachers and parents to strengthen your foundations.",
    },
    {
        min: 0,
        label: "Below 40% (Needs Intensive Support)",
        comment:
            "Performance is below the expected standard. Intensive academic support, regular study supervision, and closer collaboration between school and home are strongly advised.",
    },
];

export const PRINCIPAL_COMMENT_BANK: CommentPresetGroup[] = [
    {
        category: "Distinction & Excellence (80%+)",
        comments: [
            "An exceptional and outstanding academic performance! You are a shining example of excellence—keep up this remarkable standard.",
            "An excellent academic result. Your consistent hard work and mastery of your subjects are truly commendable. Keep soaring higher!",
            "Brilliant performance this term! Continue to demonstrate academic curiosity, discipline, and leadership.",
            "A stellar result that reflects dedication and thorough preparation. Well done—maintain this momentum.",
        ],
    },
    {
        category: "Very Good & Credit (60% – 79%)",
        comments: [
            "A very good performance across subjects. With sustained focus and a little extra push, you can easily reach the top distinction bracket.",
            "A commendable result showing solid academic understanding. Stay disciplined and aim even higher next term.",
            "A good performance with clear potential for greater achievement. Dedicate more study time to your weaker subjects to excel further.",
            "Steady academic progress this term. Greater consistency in exam preparation will yield distinction-level results.",
        ],
    },
    {
        category: "Fair / Average (50% – 59%)",
        comments: [
            "A fair performance. You are capable of much better results—increase your daily revision, ask questions in class, and stay focused.",
            "An average result. Stronger study habits and consistent completion of assignments will significantly improve your grades.",
            "Satisfactory effort, though there is considerable room for improvement in core subjects next term.",
        ],
    },
    {
        category: "Needs Improvement (Below 50%)",
        comments: [
            "A weak academic performance that requires urgent attention. Please work closely with your teachers and parents to strengthen your foundations.",
            "Performance is below the expected standard. Intensive academic support, regular study supervision, and closer collaboration between school and home are strongly advised.",
            "Needs much stronger commitment to studies. Extra coaching and structured home revision are recommended before next term.",
        ],
    },
    {
        category: "Promotion & 3rd Term Remarks",
        comments: [
            "Promoted to the next class on merit. Congratulations on a successful academic session!",
            "Promoted to the next class. Maintain strong study habits to thrive at the next level.",
            "Promoted on trial. Must show significant academic improvement in the new session.",
            "Advised to repeat the class to build stronger academic foundations.",
        ],
    },
];

export const CLASS_TEACHER_COMMENT_BANK: CommentPresetGroup[] = [
    {
        category: "Active Class Participation & Leadership",
        comments: [
            "Actively participates in class discussions, asks insightful questions, and sets a positive example for classmates.",
            "Shows strong leadership qualities during group activities and willingly assists peers who need help.",
            "Enthusiastic learner who contributes thoughtfully in class and completes all classwork promptly and neatly.",
            "Demonstrates commendable initiative in classroom tasks, presentations, and co-curricular activities.",
        ],
    },
    {
        category: "Exemplary Behaviour & Conduct",
        comments: [
            "Polite, respectful, and well-behaved both inside and outside the classroom. Always obeys school rules.",
            "Displays admirable discipline, honesty, and emotional maturity. A pleasure to have in the class.",
            "Always neat, punctual, and well-organized with learning materials. Maintains cordial relationships with teachers and peers.",
            "Respectful and cooperative student who handles responsibilities reliably and relates harmoniously with everyone.",
        ],
    },
    {
        category: "Consistent Effort & Teamwork",
        comments: [
            "Works well in teams, listens attentively during lessons, and shows steady improvement in classroom engagement.",
            "Quiet, diligent, and conscientious in daily classwork. Encouraged to speak up more frequently during class discussions.",
            "Dependable and cooperative during group projects; shows good effort in classwork and homework submissions.",
            "Friendly and attentive in class. Maintaining regular review of daily notes will further boost confidence.",
        ],
    },
    {
        category: "Needs More Classroom Focus & Consistency",
        comments: [
            "Has good potential but gets easily distracted during lessons. Needs to stay attentive and minimize side conversations.",
            "Participation in class activities is inconsistent. Needs to submit homework on time and take classwork more seriously.",
            "Can be restless during lessons; needs closer supervision to stay focused and complete assigned class tasks neatly.",
            "Friendly with peers but should channel more energy into active lesson participation and organized note-taking.",
        ],
    },
    {
        category: "Attendance, Punctuality & Conduct Guidance",
        comments: [
            "Frequent lateness/absences affected continuity in class activities. Improved punctuality and regular attendance are advised.",
            "Needs to improve personal organization, neatness of notebooks, and adherence to classroom instructions.",
            "Should work on self-control and conflict resolution with classmates while staying focused during lessons.",
        ],
    },
];

/**
 * Generates an automatic performance-based Principal comment from the student's average score.
 */
export function getPerformancePrincipalComment(
    averageScore: number | null | undefined,
    isThirdTerm = false
): string {
    const avg = Number(averageScore ?? 0);
    if (!Number.isFinite(avg) || avg <= 0) {
        return "Term result collated. Keep striving for academic excellence.";
    }
    const band =
        PRINCIPAL_PERFORMANCE_BANDS.find((b) => avg >= b.min) ||
        PRINCIPAL_PERFORMANCE_BANDS[PRINCIPAL_PERFORMANCE_BANDS.length - 1];

    if (isThirdTerm) {
        if (avg >= 50) {
            return `${band.comment} Promoted to the next class.`;
        }
        if (avg >= 40) {
            return `${band.comment} Promoted on trial; closer supervision is advised.`;
        }
    }
    return band.comment;
}

/**
 * Safely extracts the plain Class Teacher comment text whether stored as plain text
 * or JSON-packed `{ comment, __dossier }` inside `report_remarks.class_teacher_comment`.
 */
export function unpackClassTeacherComment(raw: string | null | undefined): string {
    if (!raw) return "";
    const trimmed = String(raw).trim();
    if (trimmed.startsWith("{")) {
        try {
            const parsed = JSON.parse(trimmed);
            if (typeof parsed.comment === "string") {
                return parsed.comment.trim();
            }
        } catch {
            // fall through to plain text
        }
    }
    return trimmed;
}

/**
 * Resolves both Class Teacher and Principal comments for report card rendering & PDF export.
 * - Class Teacher comment: uses saved custom/pre-loaded text (empty string if not yet entered).
 * - Principal comment: uses saved override if present; otherwise auto-generates from student's average score.
 */
export function resolveReportComments(opts: {
    averageScore: number | null | undefined;
    classTeacherComment?: string | null;
    headTeacherComment?: string | null;
    isThirdTerm?: boolean;
}): {
    classTeacherComment: string;
    principalComment: string;
    isPrincipalAuto: boolean;
} {
    const cleanTeacher = unpackClassTeacherComment(opts.classTeacherComment);
    const cleanPrincipal = String(opts.headTeacherComment || "").trim();

    if (cleanPrincipal) {
        return {
            classTeacherComment: cleanTeacher,
            principalComment: cleanPrincipal,
            isPrincipalAuto: false,
        };
    }

    return {
        classTeacherComment: cleanTeacher,
        principalComment: getPerformancePrincipalComment(opts.averageScore, opts.isThirdTerm),
        isPrincipalAuto: true,
    };
}
