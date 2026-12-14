"use server";

import { db } from "@/db/db";
import {
    students,
    users,
    studentGroups,
    institutionalUnits,
    academicSessions,
    enrollments,
    results,
    courses,
    reportRemarks,
    behavioralScores,
    affectiveTraits,
} from "@/db/schema";
import { eq, and, inArray, asc } from "drizzle-orm";
import { getBranchCurriculumConfig, getCustomReportTemplates } from "./branch-templates";
import {
    computeGradeFromBands,
    formatOrdinal,
    getDefaultCurriculumForSection,
    resolveTemplateForStudent,
} from "@/lib/report-templates-config";
import { resolveReportComments } from "@/lib/report-comments";
import { getReportCardSignatories } from "@/services/SignatureService";

function parseJsonSafe<T = any>(raw: string | null | undefined, fallback: T): T {
    if (!raw) return fallback;
    try {
        return JSON.parse(raw) as T;
    } catch {
        return fallback;
    }
}

export async function collateClassTermResults(
    groupId: number,
    sessionId: number,
    term: "1" | "2" | "3" = "1"
) {
    try {
        const termInt = parseInt(term, 10) || 1;
        const isThirdTermCumulative = termInt === 3;

        const [group] = await db
            .select()
            .from(studentGroups)
            .where(eq(studentGroups.id, groupId))
            .limit(1);
        if (!group) return { success: false, error: "Class arm not found" };

        const [sessionRow] = await db
            .select()
            .from(academicSessions)
            .where(eq(academicSessions.id, sessionId))
            .limit(1);

        const unitId = group.unitId || 1;
        const [currRes, customRes, signatories] = await Promise.all([
            getBranchCurriculumConfig(unitId),
            getCustomReportTemplates(),
            getReportCardSignatories({ unitId, groupId }),
        ]);

        const unit = currRes.unit;
        const curriculum = currRes.config || getDefaultCurriculumForSection("secondary");
        const customTemplates = customRes.success ? customRes.templates : [];
        const gradeBands = curriculum.gradeBands;

        // 1. All students in this class arm
        const classStudents = await db
            .select({
                id: students.id,
                userId: students.userId,
                name: users.name,
                firstName: students.firstName,
                lastName: students.lastName,
                admissionNumber: students.admissionNumber,
                matricNumber: students.matricNumber,
                gender: students.gender,
                currentLevel: students.currentLevel,
                imageUrl: students.imageUrl,
            })
            .from(students)
            .innerJoin(users, eq(students.userId, users.id))
            .where(eq(students.groupId, groupId))
            .orderBy(asc(users.name));

        if (classStudents.length === 0) {
            return {
                success: true,
                group,
                unit,
                sessionName: sessionRow?.name || "2026/2027",
                term,
                isThirdTermCumulative,
                curriculum,
                customTemplates,
                templateCode: resolveTemplateForStudent(curriculum, group.level, false, false),
                subjects: [],
                students: [],
            };
        }

        const studentIds = classStudents.map((s) => s.id);

        // 2. Fetch ALL subject results for these students for this session
        // (For Term 1/2: only that term; for Term 3: ALL 3 terms to build cumulative results!)
        const rawResults = await db
            .select({
                studentId: enrollments.studentId,
                courseId: courses.id,
                courseName: courses.name,
                courseCode: courses.code,
                isGroupSubject: courses.isGroupSubject,
                parentCourseId: courses.parentCourseId,
                semester: enrollments.semester,
                caScore: results.caScore,
                examScore: results.examScore,
                totalScore: results.totalScore,
                grade: results.grade,
                teacherRemark: results.teacherRemark,
            })
            .from(enrollments)
            .innerJoin(results, eq(results.enrollmentId, enrollments.id))
            .innerJoin(courses, eq(enrollments.courseId, courses.id))
            .where(
                and(
                    inArray(enrollments.studentId, studentIds),
                    eq(enrollments.sessionId, sessionId),
                    ...(isThirdTermCumulative
                        ? [inArray(enrollments.semester, [1, 2, 3])]
                        : [eq(enrollments.semester, termInt)])
                )
            );

        // Keep only records where the student actually has a CA and/or Exam score.
        // Subjects assigned to a teacher where no student did the test nor the examination
        // (0 CA and 0 Exam) must not appear on the class report cards or distort averages.
        const scoredResults = rawResults.filter(
            (r) =>
                Number(r.caScore || 0) > 0 ||
                Number(r.examScore || 0) > 0 ||
                Number(r.totalScore || 0) > 0
        );

        // Hide raw child subjects whose parent grouped subject has cumulated results
        const parentIdsPresent = new Set(
            scoredResults.filter((r) => r.isGroupSubject).map((r) => r.courseId)
        );
        const filteredResults = scoredResults.filter(
            (r) => !(r.parentCourseId && parentIdsPresent.has(r.parentCourseId))
        );

        // Build unique subject list across the class
        const subjectMap = new Map<number, { id: number; name: string; code: string }>();
        for (const r of filteredResults) {
            subjectMap.set(r.courseId, { id: r.courseId, name: r.courseName, code: r.courseCode });
        }
        const subjects = Array.from(subjectMap.values()).sort((a, b) => a.name.localeCompare(b.name));

        // 3. Load Class Teacher Dossiers (remarks & behavioral/psychomotor/sports ratings)
        const [remarksRows, behaviorRows] = await Promise.all([
            db
                .select()
                .from(reportRemarks)
                .where(
                    and(
                        inArray(reportRemarks.studentId, studentIds),
                        eq(reportRemarks.sessionId, sessionId),
                        eq(reportRemarks.term, term)
                    )
                ),
            db
                .select({
                    studentId: behavioralScores.studentId,
                    score: behavioralScores.score,
                    name: affectiveTraits.name,
                    category: affectiveTraits.category,
                })
                .from(behavioralScores)
                .innerJoin(affectiveTraits, eq(behavioralScores.traitId, affectiveTraits.id))
                .where(
                    and(
                        inArray(behavioralScores.studentId, studentIds),
                        eq(behavioralScores.sessionId, sessionId),
                        eq(behavioralScores.term, term)
                    )
                ),
        ]);

        const remarkByStudent = new Map<number, any>();
        for (const r of remarksRows) remarkByStudent.set(r.studentId, r);

        const behaviorsByStudent = new Map<number, any[]>();
        for (const b of behaviorRows) {
            if (!behaviorsByStudent.has(b.studentId)) behaviorsByStudent.set(b.studentId, []);
            behaviorsByStudent.get(b.studentId)!.push({
                name: b.name,
                category: b.category,
                score: b.score,
            });
        }

        // 4. Collate per-student, per-subject scores (and 3rd Term cumulative averages!)
        // Key: `${studentId}:${courseId}`
        const perStudentSubject = new Map<
            string,
            {
                t1?: number;
                t2?: number;
                t3?: number;
                currentRow?: any;
            }
        >();

        for (const r of filteredResults) {
            const k = `${r.studentId}:${r.courseId}`;
            if (!perStudentSubject.has(k)) perStudentSubject.set(k, {});
            const slot = perStudentSubject.get(k)!;
            const total = Number(r.totalScore || 0);
            if (r.semester === 1) slot.t1 = total;
            else if (r.semester === 2) slot.t2 = total;
            else if (r.semester === 3) slot.t3 = total;

            if (r.semester === termInt) {
                slot.currentRow = r;
            }
        }

        // Compute per-subject class averages & rankings
        const subjectStats = new Map<
            number,
            { scores: number[]; avg: number }
        >();
        for (const sub of subjects) {
            const scores: number[] = [];
            for (const st of classStudents) {
                const slot = perStudentSubject.get(`${st.id}:${sub.id}`);
                if (!slot) continue;
                if (isThirdTermCumulative) {
                    const vals = [slot.t1, slot.t2, slot.t3].filter(
                        (v): v is number => typeof v === "number"
                    );
                    if (vals.length > 0) {
                        scores.push(
                            Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10
                        );
                    }
                } else if (slot.currentRow) {
                    scores.push(Number(slot.currentRow.totalScore || 0));
                }
            }
            scores.sort((a, b) => b - a);
            const avg =
                scores.length > 0
                    ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10
                    : 0;
            subjectStats.set(sub.id, { scores, avg });
        }

        // 5. Build collated student objects
        const collatedStudents = classStudents.map((st) => {
            const subjectResults: any[] = [];
            let termTotal = 0;
            let termCount = 0;
            let t1Sum = 0,
                t1Cnt = 0;
            let t2Sum = 0,
                t2Cnt = 0;
            let t3Sum = 0,
                t3Cnt = 0;
            let cumSum = 0,
                cumCnt = 0;

            for (const sub of subjects) {
                const slot = perStudentSubject.get(`${st.id}:${sub.id}`);
                if (!slot) continue;

                const cur = slot.currentRow;
                const curTotal = cur ? Number(cur.totalScore || 0) : 0;
                const curCa = cur ? Number(cur.caScore || 0) : 0;
                const curExam = cur ? Number(cur.examScore || 0) : 0;
                const meta = parseJsonSafe<Record<string, any>>(cur?.teacherRemark, {});

                if (typeof slot.t1 === "number") {
                    t1Sum += slot.t1;
                    t1Cnt++;
                }
                if (typeof slot.t2 === "number") {
                    t2Sum += slot.t2;
                    t2Cnt++;
                }
                if (typeof slot.t3 === "number") {
                    t3Sum += slot.t3;
                    t3Cnt++;
                }

                const termVals = [slot.t1, slot.t2, slot.t3].filter(
                    (v): v is number => typeof v === "number"
                );
                const cumulativeScore =
                    termVals.length > 0
                        ? Math.round((termVals.reduce((a, b) => a + b, 0) / termVals.length) * 10) / 10
                        : curTotal;

                const effectiveScore = isThirdTermCumulative ? cumulativeScore : curTotal;
                const graded = computeGradeFromBands(effectiveScore, gradeBands);
                const stats = subjectStats.get(sub.id);
                const rankIdx = stats ? stats.scores.indexOf(effectiveScore) + 1 : 0;
                const rankClass =
                    rankIdx > 0 && stats ? `${formatOrdinal(rankIdx)} / ${stats.scores.length}` : "—";

                if (cur) {
                    termTotal += curTotal;
                    termCount++;
                }
                if (termVals.length > 0) {
                    cumSum += cumulativeScore;
                    cumCnt++;
                }

                subjectResults.push({
                    courseId: sub.id,
                    title: sub.name,
                    code: sub.code,
                    semester: termInt,
                    caScore: curCa,
                    examScore: curExam,
                    totalScore: curTotal,
                    term1Score: slot.t1 ?? null,
                    term2Score: slot.t2 ?? null,
                    term3Score: slot.t3 ?? null,
                    cumulativeScore,
                    grade: graded.grade,
                    remark: typeof meta.remark === "string" && meta.remark ? meta.remark : graded.remark,
                    breakdown: meta.__breakdown || {},
                    classAverage: stats?.avg ?? null,
                    rankClass,
                });
            }

            const termAverage = termCount > 0 ? Math.round((termTotal / termCount) * 10) / 10 : 0;
            const term1Average = t1Cnt > 0 ? Math.round((t1Sum / t1Cnt) * 10) / 10 : null;
            const term2Average = t2Cnt > 0 ? Math.round((t2Sum / t2Cnt) * 10) / 10 : null;
            const term3Average = t3Cnt > 0 ? Math.round((t3Sum / t3Cnt) * 10) / 10 : null;
            const cumulativeAverage = cumCnt > 0 ? Math.round((cumSum / cumCnt) * 10) / 10 : termAverage;

            const rawRemark = remarkByStudent.get(st.id) || {};
            const rankingMetric = isThirdTermCumulative ? cumulativeAverage : termAverage;
            const resolvedComments = resolveReportComments({
                averageScore: rankingMetric,
                classTeacherComment: rawRemark.classTeacherComment,
                headTeacherComment: rawRemark.headTeacherComment,
                isThirdTerm: isThirdTermCumulative,
            });
            const enrichedRemark = {
                ...rawRemark,
                classTeacherComment: rawRemark.classTeacherComment || resolvedComments.classTeacherComment,
                headTeacherComment: resolvedComments.principalComment,
                isPrincipalCommentAuto: resolvedComments.isPrincipalAuto,
            };

            return {
                student: {
                    ...st,
                    groupName: group.name,
                    unitName: unit?.name || "Minaret School",
                    schoolSection: currRes.schoolSection || "secondary",
                },
                results: subjectResults,
                behaviors: behaviorsByStudent.get(st.id) || [],
                remarks: enrichedRemark,
                termTotal: Math.round(termTotal * 10) / 10,
                termAverage,
                term1Average,
                term2Average,
                term3Average,
                cumulativeAverage,
                rankingMetric,
            };
        });

        // 6. Compute Overall Class Position & Class Highest/Lowest %
        const rankingPool = collatedStudents.map((s) => s.rankingMetric).sort((a, b) => b - a);
        const classHighestPct = rankingPool.length > 0 ? `${rankingPool[0]}%` : "—";
        const classLowestPct = rankingPool.length > 0 ? `${rankingPool[rankingPool.length - 1]}%` : "—";

        const finalStudents = collatedStudents.map((s) => {
            const rank = rankingPool.indexOf(s.rankingMetric) + 1;
            const classPosition =
                s.rankingMetric > 0 ? `${formatOrdinal(rank)} / ${collatedStudents.length}` : "—";

            return {
                ...s,
                classPosition,
                reportCardData: {
                    schoolName: unit?.name || "Minaret School",
                    session: sessionRow?.name || "2026/2027",
                    term,
                    isThirdTermCumulative,
                    curriculum,
                    student: s.student,
                    results: s.results,
                    behaviors: s.behaviors,
                    remarks: s.remarks,
                    signatories,
                    classPosition,
                    classHighestPct,
                    classLowestPct,
                    term1Average: s.term1Average,
                    term2Average: s.term2Average,
                    term3Average: s.term3Average,
                    cumulativeAverage: s.cumulativeAverage,
                },
            };
        });

        return {
            success: true,
            group,
            unit,
            sessionName: sessionRow?.name || "2026/2027",
            term,
            isThirdTermCumulative,
            curriculum,
            customTemplates,
            signatories,
            templateCode: resolveTemplateForStudent(curriculum, group.level, false, false),
            subjects,
            students: finalStudents,
        };
    } catch (error: any) {
        console.error("collateClassTermResults failed:", error);
        return { success: false, error: error?.message || "Failed to collate class results" };
    }
}
