"use server";

import { db } from "@/db/db";
import { notifyStudentsAndParents, notifyUsers } from "@/lib/notify";
import {
    assignments,
    assignmentSubmissions,
    courses,
    courseLecturers,
    staffProfiles,
    staffSubjectAssignments,
    students,
    users,
    enrollments,
    institutionalUnits,
} from "@/db/schema";
import { eq, and, inArray, desc, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { hasRole } from "@/lib/rbac";

function parseJsonSafe<T = any>(raw: string | null | undefined, fallback: T): T {
    if (!raw) return fallback;
    try {
        return JSON.parse(raw) as T;
    } catch {
        return fallback;
    }
}

/* ============================================================================
 * 1. TEACHER: LIST SUBJECTS & ASSIGNMENTS
 * ============================================================================ */
export async function getTeacherAssignmentsWorkspace() {
    try {
        const session = await auth();
        if (!session?.user?.id) return { success: false, error: "Authentication required" };

        const userId = parseInt(session.user.id, 10);
        const isAdmin = await hasRole(["admin", "superadmin", "registrar", "ict_manager"]);

        let courseList: Array<{ id: number; name: string; code: string }> = [];

        if (isAdmin) {
            courseList = await db
                .select({ id: courses.id, name: courses.name, code: courses.code })
                .from(courses)
                .orderBy(courses.name);
        } else {
            const [staff] = await db
                .select({ id: staffProfiles.id })
                .from(staffProfiles)
                .where(eq(staffProfiles.userId, userId))
                .limit(1);

            if (!staff) {
                return { success: false, error: "Staff profile not found." };
            }

            // STRICT: Only subjects explicitly assigned to this teacher in staff_subject_assignments
            const subCourses = await db
                .select({ id: courses.id, name: courses.name, code: courses.code })
                .from(staffSubjectAssignments)
                .innerJoin(courses, eq(staffSubjectAssignments.courseId, courses.id))
                .where(eq(staffSubjectAssignments.staffProfileId, staff.id));

            const map = new Map<number, { id: number; name: string; code: string }>();
            for (const c of subCourses) {
                map.set(c.id, c);
            }
            courseList = Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
        }

        const courseIds = courseList.map((c) => c.id);
        let assignmentRows: any[] = [];

        if (courseIds.length > 0) {
            assignmentRows = await db
                .select({
                    id: assignments.id,
                    courseId: assignments.courseId,
                    courseName: courses.name,
                    courseCode: courses.code,
                    title: assignments.title,
                    description: assignments.description,
                    dueDate: assignments.dueDate,
                    cutOffDate: assignments.cutOffDate,
                    maxScore: assignments.maxScore,
                    attachmentUrl: assignments.attachmentUrl,
                    submissionTypes: assignments.submissionTypes,
                    includeInCa: assignments.includeInCa,
                    allowResubmission: assignments.allowResubmission,
                    createdAt: assignments.createdAt,
                    totalSubmissions: sql<number>`count(${assignmentSubmissions.id})`,
                    gradedCount: sql<number>`count(CASE WHEN ${assignmentSubmissions.score} IS NOT NULL THEN 1 END)`,
                    pendingCount: sql<number>`count(CASE WHEN ${assignmentSubmissions.id} IS NOT NULL AND ${assignmentSubmissions.score} IS NULL THEN 1 END)`,
                })
                .from(assignments)
                .innerJoin(courses, eq(assignments.courseId, courses.id))
                .leftJoin(assignmentSubmissions, eq(assignments.id, assignmentSubmissions.assignmentId))
                .where(inArray(assignments.courseId, courseIds))
                .groupBy(assignments.id, courses.name, courses.code)
                .orderBy(desc(assignments.createdAt));
        }

        return {
            success: true,
            courses: courseList,
            assignments: assignmentRows.map((a) => ({
                ...a,
                totalSubmissions: Number(a.totalSubmissions || 0),
                gradedCount: Number(a.gradedCount || 0),
                pendingCount: Number(a.pendingCount || 0),
                submissionTypes: parseJsonSafe<string[]>(a.submissionTypes, ["text", "file"]),
            })),
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to load assignments" };
    }
}

/* ============================================================================
 * 2. TEACHER: CREATE / GIVE ASSIGNMENT
 * ============================================================================ */
export async function createTeacherAssignment(data: {
    courseId: number;
    title: string;
    description: string;
    dueDate?: string;
    cutOffDate?: string;
    maxScore?: number;
    attachmentUrl?: string;
    submissionTypes?: string[];
    includeInCa?: boolean;
    allowResubmission?: boolean;
}) {
    try {
        const session = await auth();
        if (!session?.user?.id) return { success: false, error: "Authentication required" };
        const allowed = await hasRole(["staff", "admin", "superadmin", "registrar", "ict_manager"]);
        if (!allowed) return { success: false, error: "Unauthorized: Teacher or Admin access required" };

        const isAdmin = await hasRole(["admin", "superadmin", "registrar", "ict_manager"]);
        if (!isAdmin) {
            const [staff] = await db
                .select({ id: staffProfiles.id })
                .from(staffProfiles)
                .where(eq(staffProfiles.userId, parseInt(session.user.id, 10)))
                .limit(1);
            if (!staff) return { success: false, error: "Staff profile not found." };
            const [assigned] = await db
                .select({ id: staffSubjectAssignments.id })
                .from(staffSubjectAssignments)
                .where(
                    and(
                        eq(staffSubjectAssignments.staffProfileId, staff.id),
                        eq(staffSubjectAssignments.courseId, data.courseId)
                    )
                )
                .limit(1);
            if (!assigned) {
                return { success: false, error: "You can only create assignments for subjects assigned to you." };
            }
        }

        if (!data.courseId || !data.title.trim() || !data.description.trim()) {
            return { success: false, error: "Subject, Title, and Instructions are required." };
        }

        const [res]: any = await db.insert(assignments).values({
            courseId: data.courseId,
            title: data.title.trim(),
            description: data.description.trim(),
            dueDate: data.dueDate ? new Date(data.dueDate) : null,
            cutOffDate: data.cutOffDate ? new Date(data.cutOffDate) : null,
            maxScore: Math.max(1, Number(data.maxScore || 20)),
            attachmentUrl: data.attachmentUrl?.trim() || null,
            submissionTypes: JSON.stringify(
                data.submissionTypes && data.submissionTypes.length > 0
                    ? data.submissionTypes
                    : ["text", "file", "link"]
            ),
            includeInCa: Boolean(data.includeInCa),
            allowResubmission: data.allowResubmission !== false,
        });

        // Notify students in class arms assigned to this subject
        const assignedGroups = await db
            .select({ groupId: staffSubjectAssignments.groupId })
            .from(staffSubjectAssignments)
            .where(eq(staffSubjectAssignments.courseId, data.courseId));
        const gIds = Array.from(new Set(assignedGroups.map((g) => g.groupId).filter(Boolean)));
        if (gIds.length > 0) {
            const targetStudents = await db
                .select({ id: students.id })
                .from(students)
                .where(inArray(students.studentGroupId, gIds));
            if (targetStudents.length > 0) {
                await notifyStudentsAndParents({
                    studentIds: targetStudents.map((s) => s.id),
                    title: `New Assignment: ${data.title.trim()}`,
                    message: `A new assignment has been posted${data.dueDate ? ` (Due: ${new Date(data.dueDate).toLocaleDateString()})` : ""}. Open Assignments to view instructions and submit.`,
                    type: "info",
                    studentLink: "/student/assignments",
                    parentLink: "/parent/dashboard",
                });
            }
        }

        revalidatePath("/staff/assignments");
        revalidatePath("/student/assignments");
        return { success: true, assignmentId: res.insertId };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to create assignment" };
    }
}

export async function deleteTeacherAssignment(assignmentId: number) {
    try {
        const allowed = await hasRole(["staff", "admin", "superadmin", "registrar", "ict_manager"]);
        if (!allowed) return { success: false, error: "Unauthorized" };

        await db.delete(assignmentSubmissions).where(eq(assignmentSubmissions.assignmentId, assignmentId));
        await db.delete(assignments).where(eq(assignments.id, assignmentId));

        revalidatePath("/staff/assignments");
        revalidatePath("/student/assignments");
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to delete assignment" };
    }
}

/* ============================================================================
 * 3. TEACHER: VIEW SUBMISSIONS & GRADE ASSIGNMENT
 * ============================================================================ */
export async function getAssignmentSubmissionsForGrading(assignmentId: number) {
    try {
        const session = await auth();
        if (!session?.user?.id) return { success: false, error: "Authentication required" };
        const allowed = await hasRole(["staff", "admin", "superadmin", "registrar", "ict_manager"]);
        if (!allowed) return { success: false, error: "Unauthorized" };

        const [row] = await db
            .select({
                assignment: assignments,
                courseName: courses.name,
                courseCode: courses.code,
            })
            .from(assignments)
            .innerJoin(courses, eq(assignments.courseId, courses.id))
            .where(eq(assignments.id, assignmentId))
            .limit(1);

        if (!row) return { success: false, error: "Assignment not found" };

        // 1. All actual submissions
        const subs = await db
            .select({
                submissionId: assignmentSubmissions.id,
                studentId: students.id,
                studentName: users.name,
                admissionNumber: students.admissionNumber,
                matricNumber: students.matricNumber,
                onlineText: assignmentSubmissions.onlineText,
                fileUrl: assignmentSubmissions.fileUrl,
                externalLinks: assignmentSubmissions.externalLinks,
                submittedAt: assignmentSubmissions.submittedAt,
                status: assignmentSubmissions.status,
                score: assignmentSubmissions.score,
                feedback: assignmentSubmissions.feedback,
                gradedAt: assignmentSubmissions.gradedAt,
            })
            .from(assignmentSubmissions)
            .innerJoin(students, eq(assignmentSubmissions.studentId, students.id))
            .innerJoin(users, eq(students.userId, users.id))
            .where(eq(assignmentSubmissions.assignmentId, assignmentId))
            .orderBy(desc(assignmentSubmissions.submittedAt));

        // 2. Discover expected students from class assignments + course enrollments
        const classAsgs = await db
            .select({ groupId: staffSubjectAssignments.groupId })
            .from(staffSubjectAssignments)
            .where(eq(staffSubjectAssignments.courseId, row.assignment.courseId));

        const groupIds = Array.from(new Set(classAsgs.map((c) => c.groupId)));

        const [groupStudents, enrolledStudents] = await Promise.all([
            groupIds.length > 0
                ? db
                      .select({
                          studentId: students.id,
                          studentName: users.name,
                          admissionNumber: students.admissionNumber,
                          matricNumber: students.matricNumber,
                      })
                      .from(students)
                      .innerJoin(users, eq(students.userId, users.id))
                      .where(inArray(students.groupId, groupIds))
                : Promise.resolve([]),
            db
                .select({
                    studentId: students.id,
                    studentName: users.name,
                    admissionNumber: students.admissionNumber,
                    matricNumber: students.matricNumber,
                })
                .from(enrollments)
                .innerJoin(students, eq(enrollments.studentId, students.id))
                .innerJoin(users, eq(students.userId, users.id))
                .where(eq(enrollments.courseId, row.assignment.courseId)),
        ]);

        const submittedStudentIds = new Set(subs.map((s) => s.studentId));
        const notSubmittedMap = new Map<number, any>();
        for (const s of [...groupStudents, ...enrolledStudents]) {
            if (!submittedStudentIds.has(s.studentId)) {
                notSubmittedMap.set(s.studentId, s);
            }
        }

        return {
            success: true,
            assignment: {
                ...row.assignment,
                courseName: row.courseName,
                courseCode: row.courseCode,
                submissionTypes: parseJsonSafe<string[]>(row.assignment.submissionTypes, ["text", "file"]),
            },
            submissions: subs.map((s) => ({
                ...s,
                externalLinks: parseJsonSafe<Array<{ title: string; url: string }>>(s.externalLinks, []),
            })),
            notSubmitted: Array.from(notSubmittedMap.values()),
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to load submissions" };
    }
}

export async function gradeAssignmentSubmission(data: {
    submissionId: number;
    score: number;
    feedback?: string;
}) {
    try {
        const session = await auth();
        if (!session?.user?.id) return { success: false, error: "Authentication required" };
        const allowed = await hasRole(["staff", "admin", "superadmin", "registrar", "ict_manager"]);
        if (!allowed) return { success: false, error: "Unauthorized" };

        const [sub] = await db
            .select({
                id: assignmentSubmissions.id,
                assignmentId: assignmentSubmissions.assignmentId,
                maxScore: assignments.maxScore,
            })
            .from(assignmentSubmissions)
            .innerJoin(assignments, eq(assignmentSubmissions.assignmentId, assignments.id))
            .where(eq(assignmentSubmissions.id, data.submissionId))
            .limit(1);

        if (!sub) return { success: false, error: "Submission not found" };

        const maxScore = sub.maxScore || 100;
        if (data.score < 0 || data.score > maxScore) {
            return { success: false, error: `Score must be between 0 and ${maxScore}.` };
        }

        await db
            .update(assignmentSubmissions)
            .set({
                score: Math.round(data.score),
                feedback: data.feedback?.trim() || null,
                gradedBy: parseInt(session.user.id, 10),
                gradedAt: new Date(),
            })
            .where(eq(assignmentSubmissions.id, data.submissionId));

        const [subStudent] = await db
            .select({ studentId: assignmentSubmissions.studentId, title: assignments.title })
            .from(assignmentSubmissions)
            .innerJoin(assignments, eq(assignmentSubmissions.assignmentId, assignments.id))
            .where(eq(assignmentSubmissions.id, data.submissionId))
            .limit(1);

        if (subStudent?.studentId) {
            await notifyStudentsAndParents({
                studentIds: [subStudent.studentId],
                title: `Assignment Graded: ${subStudent.title}`,
                message: `Your submission was graded: ${Math.round(data.score)}/${maxScore}.${data.feedback?.trim() ? ` Feedback: ${data.feedback.trim()}` : ""}`,
                type: "success",
                studentLink: "/student/assignments",
                parentLink: "/parent/dashboard",
            });
        }

        revalidatePath(`/staff/assignments/${sub.assignmentId}`);
        revalidatePath("/staff/assignments");
        revalidatePath("/student/assignments");
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to grade submission" };
    }
}

/* ============================================================================
 * 4. STUDENT: VIEW ASSIGNMENTS & SUBMIT WORK
 * ============================================================================ */
export async function getStudentAssignments() {
    try {
        const session = await auth();
        if (!session?.user?.id) return { success: false, error: "Authentication required" };

        const userId = parseInt(session.user.id, 10);
        const [student] = await db
            .select()
            .from(students)
            .where(eq(students.userId, userId))
            .limit(1);

        if (!student) {
            return { success: false, error: "Student profile not found." };
        }

        // Gather all courseIds relevant to this student (class subject assignments + enrollments + branch curriculum)
        const courseIdSet = new Set<number>();

        if (student.groupId) {
            const classSubjects = await db
                .select({ courseId: staffSubjectAssignments.courseId })
                .from(staffSubjectAssignments)
                .where(eq(staffSubjectAssignments.groupId, student.groupId));
            for (const c of classSubjects) courseIdSet.add(c.courseId);
        }

        const studentEnrollments = await db
            .select({ courseId: enrollments.courseId })
            .from(enrollments)
            .where(eq(enrollments.studentId, student.id));
        for (const e of studentEnrollments) courseIdSet.add(e.courseId);

        if (student.unitId) {
            const [unit] = await db
                .select({ settings: institutionalUnits.settings })
                .from(institutionalUnits)
                .where(eq(institutionalUnits.id, student.unitId))
                .limit(1);
            const settings = parseJsonSafe<Record<string, any>>(unit?.settings, {});
            const currIds: number[] = Array.isArray(settings?.curriculum?.subjectIds)
                ? settings.curriculum.subjectIds
                : [];
            for (const id of currIds) courseIdSet.add(id);
        }

        const courseIds = Array.from(courseIdSet);
        if (courseIds.length === 0) {
            return { success: true, assignments: [] };
        }

        const allAssignments = await db
            .select({
                id: assignments.id,
                courseId: assignments.courseId,
                courseName: courses.name,
                courseCode: courses.code,
                title: assignments.title,
                description: assignments.description,
                dueDate: assignments.dueDate,
                cutOffDate: assignments.cutOffDate,
                maxScore: assignments.maxScore,
                attachmentUrl: assignments.attachmentUrl,
                submissionTypes: assignments.submissionTypes,
                allowResubmission: assignments.allowResubmission,
                createdAt: assignments.createdAt,
            })
            .from(assignments)
            .innerJoin(courses, eq(assignments.courseId, courses.id))
            .where(inArray(assignments.courseId, courseIds))
            .orderBy(desc(assignments.createdAt));

        const mySubs = await db
            .select()
            .from(assignmentSubmissions)
            .where(eq(assignmentSubmissions.studentId, student.id));

        const subByAssignment = new Map<number, any>();
        for (const s of mySubs) subByAssignment.set(s.assignmentId, s);

        const merged = allAssignments.map((a) => {
            const sub = subByAssignment.get(a.id) || null;
            return {
                ...a,
                submissionTypes: parseJsonSafe<string[]>(a.submissionTypes, ["text", "file"]),
                submission: sub
                    ? {
                          id: sub.id,
                          onlineText: sub.onlineText || "",
                          fileUrl: sub.fileUrl || "",
                          externalLinks: parseJsonSafe<Array<{ title: string; url: string }>>(
                              sub.externalLinks,
                              []
                          ),
                          submittedAt: sub.submittedAt,
                          status: sub.status,
                          score: sub.score,
                          feedback: sub.feedback || "",
                          gradedAt: sub.gradedAt,
                      }
                    : null,
            };
        });

        return { success: true, assignments: merged };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to load assignments" };
    }
}

export async function submitStudentAssignment(data: {
    assignmentId: number;
    onlineText?: string;
    fileUrl?: string;
    linkUrl?: string;
}) {
    try {
        const session = await auth();
        if (!session?.user?.id) return { success: false, error: "Authentication required" };

        const userId = parseInt(session.user.id, 10);
        const [student] = await db
            .select({ id: students.id })
            .from(students)
            .where(eq(students.userId, userId))
            .limit(1);

        if (!student) return { success: false, error: "Student profile not found." };

        const [asg] = await db
            .select()
            .from(assignments)
            .where(eq(assignments.id, data.assignmentId))
            .limit(1);

        if (!asg) return { success: false, error: "Assignment not found." };

        const now = new Date();
        if (asg.cutOffDate && now > new Date(asg.cutOffDate)) {
            return { success: false, error: "The cut-off deadline for this assignment has passed." };
        }

        const hasContent = Boolean(
            data.onlineText?.trim() || data.fileUrl?.trim() || data.linkUrl?.trim()
        );
        if (!hasContent) {
            return {
                success: false,
                error: "Please enter your answer, upload a file, or attach a link before submitting.",
            };
        }

        const isLate = Boolean(asg.dueDate && now > new Date(asg.dueDate));
        const status: "submitted" | "late" = isLate ? "late" : "submitted";
        const externalLinks = data.linkUrl?.trim()
            ? JSON.stringify([{ title: "Submission Link", url: data.linkUrl.trim() }])
            : null;

        const [existing] = await db
            .select()
            .from(assignmentSubmissions)
            .where(
                and(
                    eq(assignmentSubmissions.assignmentId, data.assignmentId),
                    eq(assignmentSubmissions.studentId, student.id)
                )
            )
            .limit(1);

        if (existing) {
            if (!asg.allowResubmission) {
                return { success: false, error: "Resubmission is not allowed for this assignment." };
            }
            if (existing.score !== null) {
                return { success: false, error: "This assignment has already been graded and cannot be modified." };
            }
            await db
                .update(assignmentSubmissions)
                .set({
                    onlineText: data.onlineText?.trim() || null,
                    fileUrl: data.fileUrl?.trim() || existing.fileUrl,
                    externalLinks: externalLinks || existing.externalLinks,
                    status,
                    submittedAt: now,
                })
                .where(eq(assignmentSubmissions.id, existing.id));
        } else {
            await db.insert(assignmentSubmissions).values({
                assignmentId: data.assignmentId,
                studentId: student.id,
                onlineText: data.onlineText?.trim() || null,
                fileUrl: data.fileUrl?.trim() || null,
                externalLinks,
                status,
                submittedAt: now,
            });
        }

        // Notify subject teachers assigned to this course
        const teacherRows = await db
            .select({ userId: staffProfiles.userId })
            .from(staffSubjectAssignments)
            .innerJoin(staffProfiles, eq(staffSubjectAssignments.staffProfileId, staffProfiles.id))
            .where(eq(staffSubjectAssignments.courseId, asg.courseId));
        if (teacherRows.length > 0) {
            await notifyUsers({
                userIds: teacherRows.map((t) => t.userId),
                title: `Assignment Submitted: ${asg.title}`,
                message: `${session?.user?.name || "A student"} submitted work for "${asg.title}" (${status}).`,
                type: "info",
                link: `/staff/assignments/${data.assignmentId}`,
                excludeUserId: userId,
            });
        }

        revalidatePath("/student/assignments");
        revalidatePath("/staff/assignments");
        revalidatePath(`/staff/assignments/${data.assignmentId}`);
        return { success: true, status };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to submit assignment" };
    }
}
