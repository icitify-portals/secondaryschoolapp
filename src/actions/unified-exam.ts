"use server";

import { db } from "@/db/db";
import {
  unifiedExams, unifiedExamQuestions, unifiedExamAttempts, unifiedExamResponses,
  unifiedExamIncidents, unifiedExamAssignments,
  globalQuestionBanks, bankQuestions,
  users, examSlots
} from "@/db/schema";
import { eq, and, sql, desc, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { hasPermission, hasRole } from "@/lib/rbac";
import { auth } from "@/auth";

async function canManageCbt() {
  return (
    (await hasPermission("cbt.manage")) ||
    (await hasPermission("lms.quizzes.manage")) ||
    (await hasRole(["admin", "superadmin", "academic_registrar", "staff", "teacher", "lecturer"]))
  );
}

async function computeExamMaxMarks(examId: number, fallbackTotalMarks?: string | null): Promise<number> {
  const questions = await db
    .select({ points: unifiedExamQuestions.points })
    .from(unifiedExamQuestions)
    .where(eq(unifiedExamQuestions.examId, examId));

  if (questions.length > 0) {
    const sum = questions.reduce((acc, q) => acc + parseFloat(q.points || "1"), 0);
    if (sum > 0) return sum;
  }
  const fallback = parseFloat(fallbackTotalMarks || "100");
  return fallback > 0 ? fallback : 100;
}

// ═══════════════════════════════════════════════════════════════════
// EXAM MANAGEMENT (Admin/Staff)
// ═══════════════════════════════════════════════════════════════════

export async function createExam(data: {
  title: string;
  description?: string;
  durationMinutes?: number;
  totalMarks?: number;
  passingScore?: number;
  contextType: 'course' | 'admission' | 'external' | 'standalone';
  courseId?: number;
  moduleId?: number;
  lessonId?: number;
  admissionTemplateId?: number;
  programmeId?: number;
  examSlotId?: number;
  randomizeQuestions?: boolean;
  randomizeOptions?: boolean;
  requireAssignment?: boolean;
  proctoringEnabled?: boolean;
  maxAttempts?: number;
  includeInCa?: boolean;
  caWeight?: number;
  isPooled?: boolean;
  drawCount?: number;
  showResultsInstantly?: boolean;
  externalAccessCode?: string;
}) {
  try {
    const allowed = await canManageCbt();
    if (!allowed) return { success: false, error: "Unauthorized" };

    const session = await auth();
    const createdById = session?.user?.id ? parseInt(session.user.id) : undefined;

    const [result] = await db.insert(unifiedExams).values({
      title: data.title,
      description: data.description,
      durationMinutes: data.durationMinutes || 60,
      totalMarks: String(data.totalMarks || 100),
      passingScore: String(data.passingScore || 50),
      contextType: data.contextType,
      courseId: data.courseId,
      moduleId: data.moduleId,
      lessonId: data.lessonId,
      admissionTemplateId: data.admissionTemplateId,
      programmeId: data.programmeId,
      examSlotId: data.examSlotId,
      randomizeQuestions: data.randomizeQuestions ?? true,
      randomizeOptions: data.randomizeOptions ?? false,
      requireAssignment: data.requireAssignment ?? false,
      proctoringEnabled: data.proctoringEnabled ?? false,
      maxAttempts: data.maxAttempts ?? 1,
      includeInCa: data.includeInCa ?? false,
      caWeight: data.caWeight ? String(data.caWeight) : null,
      isPooled: data.isPooled ?? false,
      drawCount: data.drawCount,
      showResultsInstantly: data.showResultsInstantly ?? true,
      externalAccessCode: data.externalAccessCode,
      createdById: createdById && !isNaN(createdById) ? createdById : undefined,
    });

    const examId = (result as any).insertId;
    revalidatePath("/admin/cbt");
    revalidatePath("/staff/quizzes");
    return { success: true, examId };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function updateExam(examId: number, data: Partial<{
  title: string;
  description: string;
  durationMinutes: number;
  totalMarks: number;
  passingScore: number;
  randomizeQuestions: boolean;
  randomizeOptions: boolean;
  isActive: boolean;
  requireAssignment: boolean;
  proctoringEnabled: boolean;
  maxAttempts: number;
  examSlotId: number;
  availableFrom: Date;
  availableUntil: Date;
  includeInCa: boolean;
  caWeight: number;
  showResultsInstantly: boolean;
  resultsReleased: boolean;
}>) {
  try {
    const allowed = await canManageCbt();
    if (!allowed) return { success: false, error: "Unauthorized" };

    const updateData: any = { ...data };
    if (data.totalMarks !== undefined) updateData.totalMarks = String(data.totalMarks);
    if (data.passingScore !== undefined) updateData.passingScore = String(data.passingScore);
    if (data.caWeight !== undefined) updateData.caWeight = String(data.caWeight);

    await db.update(unifiedExams).set(updateData).where(eq(unifiedExams.id, examId));
    revalidatePath("/admin/cbt");
    revalidatePath("/staff/quizzes");
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function getExamWithQuestions(examId: number) {
  try {
    const exams = await db.select().from(unifiedExams).where(eq(unifiedExams.id, examId)).limit(1);
    if (exams.length === 0) return null;

    const exam = exams[0];
    let questions = await db.select().from(unifiedExamQuestions)
      .where(eq(unifiedExamQuestions.examId, examId));

    // Resolve bank questions (copy inline data from bank if not overridden)
    questions = questions.map(q => {
      if (q.bankQuestionId && !q.questionText) {
        // Will be resolved in a real app via join; for now return as-is
        return q;
      }
      return q;
    });

    // Randomize if configured
    if (exam.randomizeQuestions) {
      questions = questions.sort(() => Math.random() - 0.5);
    }

    return { ...exam, questions };
  } catch (error) {
    return null;
  }
}

// ═══════════════════════════════════════════════════════════════════
// QUESTION MANAGEMENT
// ═══════════════════════════════════════════════════════════════════

export async function addExamQuestion(examId: number, data: {
  questionText: string;
  questionType?: string;
  options?: string;
  correctAnswer: string;
  points?: number;
  explanation?: string;
  containsLatex?: boolean;
  imagePath?: string;
  subjectName?: string;
  subjectOrder?: number;
  bankQuestionId?: number;
}) {
  try {
    const allowed = await canManageCbt();
    if (!allowed) return { success: false, error: "Unauthorized" };

    // Get current max order
    const existing = await db.select().from(unifiedExamQuestions)
      .where(eq(unifiedExamQuestions.examId, examId));
    const maxOrder = existing.reduce((max, q) => Math.max(max, q.displayOrder || 0), 0);

    const [result] = await db.insert(unifiedExamQuestions).values({
      examId,
      bankQuestionId: data.bankQuestionId,
      questionText: data.questionText,
      questionType: (data.questionType as any) || 'multiple_choice',
      options: data.options,
      correctAnswer: data.correctAnswer,
      points: String(data.points || 1),
      explanation: data.explanation,
      containsLatex: data.containsLatex ?? false,
      imagePath: data.imagePath,
      subjectName: data.subjectName,
      subjectOrder: data.subjectOrder ?? 0,
      displayOrder: maxOrder + 1,
    });

    // Sync totalMarks to sum of all question points
    const updatedTotal = existing.reduce((sum, q) => sum + parseFloat(q.points || "1"), 0) + (data.points || 1);
    await db.update(unifiedExams)
      .set({ totalMarks: updatedTotal.toFixed(2) })
      .where(eq(unifiedExams.id, examId));

    revalidatePath("/admin/cbt");
    revalidatePath("/staff/quizzes");
    return { success: true, questionId: (result as any).insertId };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function deleteExamQuestion(questionId: number) {
  try {
    const allowed = await canManageCbt();
    if (!allowed) return { success: false, error: "Unauthorized" };

    const [target] = await db.select().from(unifiedExamQuestions)
      .where(eq(unifiedExamQuestions.id, questionId)).limit(1);

    await db.delete(unifiedExamQuestions).where(eq(unifiedExamQuestions.id, questionId));

    if (target) {
      const remaining = await db.select({ points: unifiedExamQuestions.points })
        .from(unifiedExamQuestions)
        .where(eq(unifiedExamQuestions.examId, target.examId));
      const newTotal = remaining.reduce((sum, q) => sum + parseFloat(q.points || "1"), 0);
      await db.update(unifiedExams)
        .set({ totalMarks: newTotal.toFixed(2) })
        .where(eq(unifiedExams.id, target.examId));
    }

    revalidatePath("/admin/cbt");
    revalidatePath("/staff/quizzes");
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// ═══════════════════════════════════════════════════════════════════
// QUESTION BANK MANAGEMENT
// ═══════════════════════════════════════════════════════════════════

export async function createGlobalQuestionBank(data: { name: string; description?: string; tags?: string[] }) {
  try {
    const allowed = await canManageCbt();
    if (!allowed) return { success: false, error: "Unauthorized" };

    const [result] = await db.insert(globalQuestionBanks).values({
      name: data.name,
      description: data.description,
      tags: data.tags ? JSON.stringify(data.tags) : null,
    });

    return { success: true, bankId: (result as any).insertId };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function getGlobalQuestionBanks() {
  try {
    return await db.select().from(globalQuestionBanks).orderBy(globalQuestionBanks.name);
  } catch {
    return [];
  }
}

export async function addBankQuestion(bankId: number, data: {
  questionText: string;
  questionType?: string;
  options?: string;
  correctAnswer: string;
  points?: number;
  explanation?: string;
  containsLatex?: boolean;
  difficultyLevel?: string;
  tags?: string[];
  imagePath?: string;
}) {
  try {
    const allowed = await canManageCbt();
    if (!allowed) return { success: false, error: "Unauthorized" };

    const [result] = await db.insert(bankQuestions).values({
      bankId,
      questionText: data.questionText,
      questionType: (data.questionType as any) || 'multiple_choice',
      options: data.options,
      correctAnswer: data.correctAnswer,
      points: String(data.points || 1),
      explanation: data.explanation,
      containsLatex: data.containsLatex ?? false,
      difficultyLevel: (data.difficultyLevel as any) || 'medium',
      tags: data.tags ? JSON.stringify(data.tags) : null,
      imagePath: data.imagePath,
    });

    return { success: true, questionId: (result as any).insertId };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function getBankQuestions(bankId: number) {
  try {
    return await db.select().from(bankQuestions).where(eq(bankQuestions.bankId, bankId));
  } catch {
    return [];
  }
}

export async function bulkAddBankQuestions(bankId: number, questions: Array<{
  questionText: string;
  questionType?: string;
  options?: string;
  correctAnswer: string;
  points?: number;
  explanation?: string;
  difficultyLevel?: string;
  tags?: string[];
}>) {
  try {
    const allowed = await canManageCbt();
    if (!allowed) return { success: false, error: "Unauthorized" };

    const values = questions.map(q => ({
      bankId,
      questionText: q.questionText,
      questionType: (q.questionType as any) || 'multiple_choice',
      options: q.options,
      correctAnswer: q.correctAnswer,
      points: String(q.points || 1),
      explanation: q.explanation,
      difficultyLevel: (q.difficultyLevel as any) || 'medium',
      tags: q.tags ? JSON.stringify(q.tags) : null,
    }));

    await db.insert(bankQuestions).values(values);
    return { success: true, count: questions.length };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function drawFromBank(bankId: number, count: number, filters?: { difficulty?: string; tags?: string[] }) {
  try {
    let questions = await db.select().from(bankQuestions).where(eq(bankQuestions.bankId, bankId));

    if (filters?.tags && filters.tags.length > 0) {
      questions = questions.filter(q => {
        if (!q.tags) return false;
        const tags = Array.isArray(q.tags) ? q.tags : JSON.parse(q.tags);
        return filters.tags!.some(t => tags.includes(t));
      });
    }

    const shuffle = (arr: typeof questions) => arr.sort(() => Math.random() - 0.5);
    let selected: typeof questions = [];

    if (filters?.difficulty) {
      selected = shuffle(questions.filter(q => q.difficultyLevel === filters.difficulty)).slice(0, count);
    } else {
      // CBT-4: default distribution easy 30%, medium 50%, hard 20%
      const targetEasy = Math.max(0, Math.round(count * 0.30));
      const targetMedium = Math.max(0, Math.round(count * 0.50));
      const targetHard = count - targetEasy - targetMedium;

      const byDifficulty = {
        easy: shuffle(questions.filter(q => q.difficultyLevel === 'easy')),
        medium: shuffle(questions.filter(q => q.difficultyLevel === 'medium')),
        hard: shuffle(questions.filter(q => q.difficultyLevel === 'hard'))
      };

      const take = (diff: 'easy' | 'medium' | 'hard', n: number) => {
        const picked = byDifficulty[diff].splice(0, n);
        selected.push(...picked);
      };

      take('easy', targetEasy);
      take('medium', targetMedium);
      take('hard', targetHard);

      // Fill any shortfall from remaining questions (least-used first to balance bank)
      const remaining = [...byDifficulty.easy, ...byDifficulty.medium, ...byDifficulty.hard]
        .sort((a, b) => Number(a.usageCount || 0) - Number(b.usageCount || 0));
      while (selected.length < count && remaining.length > 0) {
        selected.push(remaining.shift()!);
      }

      selected = shuffle(selected);
    }

    // Increment usage count for drawn questions
    if (selected.length > 0) {
      const ids = selected.map(q => q.id);
      await db.update(bankQuestions)
        .set({ usageCount: sql`${bankQuestions.usageCount} + 1` })
        .where(sql`${bankQuestions.id} IN (${sql.join(ids, sql`, `)})`);
    }

    return selected;
  } catch {
    return [];
  }
}

// ═══════════════════════════════════════════════════════════════════
// ATTEMPT LIFECYCLE
// ═══════════════════════════════════════════════════════════════════

export async function startExamAttempt(examId: number, taker: {
  userId?: number;
  applicantId?: number;
  externalCandidateId?: string;
}, mode: 'exam' | 'practice' = 'exam') {
  try {
    const exams = await db.select().from(unifiedExams).where(eq(unifiedExams.id, examId)).limit(1);
    if (exams.length === 0) return { success: false, error: "Exam not found" };

    const exam = exams[0];
    if (!exam.isActive) return { success: false, error: "Exam is not active" };

    // Check assignment requirement
    if (exam.requireAssignment) {
      const assignments = await db.select().from(unifiedExamAssignments)
        .where(eq(unifiedExamAssignments.examId, examId));
      
      const isAssigned = assignments.some(a => {
        if (taker.userId && a.userId === taker.userId) return true;
        if (taker.applicantId && a.applicantId === taker.applicantId) return true;
        if (taker.externalCandidateId && a.externalCandidateId === taker.externalCandidateId) return true;
        return false;
      });

      if (!isAssigned) return { success: false, error: "Access Denied: You are not assigned to this exam." };
    }

    // Check existing attempts for this taker
    const existingAttempts = await db.select().from(unifiedExamAttempts)
      .where(eq(unifiedExamAttempts.examId, examId));

    const takerAttempts = existingAttempts.filter(a => {
      if (taker.userId && a.userId === taker.userId) return true;
      if (taker.applicantId && a.applicantId === taker.applicantId) return true;
      if (taker.externalCandidateId && a.externalCandidateId === taker.externalCandidateId) return true;
      return false;
    });

    // Resume an in-progress attempt if one exists
    const inProgress = takerAttempts.find(a => a.status === 'in_progress');
    if (inProgress) {
      const existingResponses = await db.select().from(unifiedExamResponses)
        .where(eq(unifiedExamResponses.attemptId, inProgress.id));
      const savedAnswers: Record<number, string> = {};
      existingResponses.forEach(r => {
        if (r.selectedAnswer !== null && r.selectedAnswer !== undefined) {
          savedAnswers[r.questionId] = r.selectedAnswer;
        }
      });
      return { success: true, attemptId: inProgress.id, resumed: true, savedAnswers };
    }

    const completedAttempts = takerAttempts
      .filter(a => ['completed', 'auto_submitted', 'timed_out'].includes(a.status || ''))
      .sort((a, b) => (b.id || 0) - (a.id || 0));

    if (completedAttempts.length >= (exam.maxAttempts || 1)) {
      return {
        success: false,
        error: `Maximum attempts (${exam.maxAttempts || 1}) reached for this exam.`,
        maxAttemptsReached: true,
        latestAttemptId: completedAttempts[0]?.id,
      };
    }

    const actualMaxMarks = await computeExamMaxMarks(examId, exam.totalMarks);

    // Create attempt
    const [result] = await db.insert(unifiedExamAttempts).values({
      examId,
      userId: taker.userId,
      applicantId: taker.applicantId,
      externalCandidateId: taker.externalCandidateId,
      startTime: new Date(),
      mode,
      status: 'in_progress',
      score: '0.00',
      maxScore: actualMaxMarks.toFixed(2),
      tabSwitches: 0,
    });

    const attemptId = (result as any).insertId;

    // Auto-mark attendance for admission exams
    if (exam.contextType === 'admission' && exam.attendanceAutoMark && taker.applicantId) {
      try {
        const { admissionApplicationsV2 } = await import("@/db/schema");
        await db.update(admissionApplicationsV2)
          .set({ examAttendanceStatus: 'present' })
          .where(eq(admissionApplicationsV2.id, taker.applicantId));
      } catch (e) {
        console.warn("Failed to auto-mark attendance:", e);
      }
    }

    return { success: true, attemptId };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function submitExamResponse(attemptId: number, questionId: number, selectedAnswer: string) {
  try {
    const questions = await db.select().from(unifiedExamQuestions)
      .where(eq(unifiedExamQuestions.id, questionId)).limit(1);
    if (questions.length === 0) return { success: false, error: "Question not found" };

    const q = questions[0];
    let isCorrect = false;
    if (q.questionType === 'short_answer') {
      isCorrect = (q.correctAnswer || '').trim().toLowerCase() === (selectedAnswer || '').trim().toLowerCase();
    } else if (q.questionType === 'numerical') {
      const expected = parseFloat(q.correctAnswer || '');
      const given = parseFloat(selectedAnswer || '');
      isCorrect = !isNaN(expected) && !isNaN(given) && Math.abs(expected - given) < 1e-6;
    } else if (q.questionType === 'essay') {
      isCorrect = false; // Graded manually or via AI
    } else {
      isCorrect = (q.correctAnswer || '').trim() === (selectedAnswer || '').trim();
    }
    const marksAwarded = isCorrect ? (q.points || '1.00') : '0.00';

    // Upsert
    const existing = await db.select().from(unifiedExamResponses)
      .where(eq(unifiedExamResponses.attemptId, attemptId));
    const res = existing.find(e => e.questionId === questionId);

    if (res) {
      await db.update(unifiedExamResponses).set({
        selectedAnswer,
        isCorrect,
        marksAwarded,
      }).where(eq(unifiedExamResponses.id, res.id));
    } else {
      await db.insert(unifiedExamResponses).values({
        attemptId,
        questionId,
        selectedAnswer,
        isCorrect,
        marksAwarded,
      });
    }

    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function recordExamIncident(attemptId: number, type: string, metadata?: string) {
  try {
    await db.insert(unifiedExamIncidents).values({
      attemptId,
      type: type as any,
      metadata,
    });

    // Increment tab switches
    const attempts = await db.select().from(unifiedExamAttempts)
      .where(eq(unifiedExamAttempts.id, attemptId)).limit(1);
    if (attempts.length === 0) return { success: false, error: "Attempt not found" };

    const attempt = attempts[0];
    const newSwitches = (attempt.tabSwitches || 0) + 1;

    // Get security settings
    const { examSecuritySettings } = await import("@/db/schema");
    const [secSettings] = await db.select().from(examSecuritySettings).limit(1);

    if (secSettings?.autoSubmitOnTabSwitch && newSwitches < 3) {
      // Auto-submit
      const responses = await db.select().from(unifiedExamResponses)
        .where(eq(unifiedExamResponses.attemptId, attemptId));
      let totalScore = 0;
      responses.forEach(r => { totalScore += parseFloat(r.marksAwarded as string); });

      await db.update(unifiedExamAttempts).set({
        tabSwitches: newSwitches,
        status: 'auto_submitted',
        endTime: new Date(),
        score: totalScore.toFixed(2),
      }).where(eq(unifiedExamAttempts.id, attemptId));

      return { success: true, tabSwitches: newSwitches, flagged: true, autoSubmitted: true };
    }

    let newStatus = attempt.status;
    if (newSwitches >= 3) newStatus = 'flagged';

    await db.update(unifiedExamAttempts).set({
      tabSwitches: newSwitches,
      status: newStatus,
    }).where(eq(unifiedExamAttempts.id, attemptId));

    return { success: true, tabSwitches: newSwitches, flagged: newStatus === 'flagged' };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function finalizeExamAttempt(attemptId: number, submissionType: 'manual' | 'auto_timer' | 'auto_global' = 'manual') {
  try {
    const attempts = await db.select().from(unifiedExamAttempts)
      .where(eq(unifiedExamAttempts.id, attemptId)).limit(1);
    if (attempts.length === 0) return { success: false, error: "Attempt not found" };

    const attempt = attempts[0];
    const exams = await db.select().from(unifiedExams)
      .where(eq(unifiedExams.id, attempt.examId)).limit(1);
    const exam = exams[0];
    const actualMaxMarks = await computeExamMaxMarks(attempt.examId, exam?.totalMarks);

    if (attempt.status === 'completed' || attempt.status === 'auto_submitted') {
      const existingScore = parseFloat(attempt.score || '0');
      const existingMax = parseFloat(attempt.maxScore || '') || actualMaxMarks;
      const pct = existingMax > 0 ? (existingScore / existingMax) * 100 : 0;
      return {
        success: true,
        score: existingScore.toFixed(2),
        maxScore: existingMax.toFixed(2),
        percentage: Math.round(pct * 10) / 10,
        passed: !!attempt.passed,
      };
    }

    const responses = await db.select().from(unifiedExamResponses)
      .where(eq(unifiedExamResponses.attemptId, attemptId));

    let totalScore = 0;
    responses.forEach(r => { totalScore += parseFloat(r.marksAwarded as string || '0'); });

    const passingScore = parseFloat(exam?.passingScore || '50');
    const percentage = actualMaxMarks > 0 ? (totalScore / actualMaxMarks) * 100 : 0;
    const passed = percentage >= passingScore;

    await db.update(unifiedExamAttempts).set({
      endTime: new Date(),
      status: submissionType === 'manual' ? 'completed' : 'auto_submitted',
      submissionType,
      score: totalScore.toFixed(2),
      maxScore: actualMaxMarks.toFixed(2),
      passed,
    }).where(eq(unifiedExamAttempts.id, attemptId));

    revalidatePath("/student/cbt");
    return {
      success: true,
      score: totalScore.toFixed(2),
      maxScore: actualMaxMarks.toFixed(2),
      percentage: Math.round(percentage * 10) / 10,
      passed,
    };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function getAttemptWithRemainingTime(attemptId: number) {
  try {
    const attempts = await db.select().from(unifiedExamAttempts)
      .where(eq(unifiedExamAttempts.id, attemptId)).limit(1);
    if (attempts.length === 0) return null;

    const attempt = attempts[0];
    const exams = await db.select().from(unifiedExams)
      .where(eq(unifiedExams.id, attempt.examId)).limit(1);
    if (exams.length === 0) return null;

    const exam = exams[0];
    const durationMs = (exam.durationMinutes || 60) * 60 * 1000;
    const extraMs = (attempt.extraTimeMinutes || 0) * 60 * 1000;
    const maxTotalMs = durationMs + extraMs;
    const rawElapsed = attempt.startTime ? Date.now() - new Date(attempt.startTime).getTime() : 0;
    const elapsed = Math.max(0, rawElapsed);
    const remainingMs = Math.min(maxTotalMs, Math.max(0, maxTotalMs - elapsed));

    return { ...attempt, durationMinutes: exam.durationMinutes, remainingMs, exam };
  } catch {
    return null;
  }
}

// ═══════════════════════════════════════════════════════════════════
// RESULTS & ANALYTICS
// ═══════════════════════════════════════════════════════════════════

export async function getExamResults(examId: number) {
  try {
    return await db.select({
      attemptId: unifiedExamAttempts.id,
      userId: unifiedExamAttempts.userId,
      applicantId: unifiedExamAttempts.applicantId,
      externalCandidateId: unifiedExamAttempts.externalCandidateId,
      userName: users.name,
      userEmail: users.email,
      score: unifiedExamAttempts.score,
      maxScore: unifiedExamAttempts.maxScore,
      passed: unifiedExamAttempts.passed,
      startTime: unifiedExamAttempts.startTime,
      endTime: unifiedExamAttempts.endTime,
      status: unifiedExamAttempts.status,
      tabSwitches: unifiedExamAttempts.tabSwitches,
      mode: unifiedExamAttempts.mode,
    }).from(unifiedExamAttempts)
      .leftJoin(users, eq(unifiedExamAttempts.userId, users.id))
      .where(eq(unifiedExamAttempts.examId, examId))
      .orderBy(unifiedExamAttempts.endTime);
  } catch {
    return [];
  }
}

export async function getExamAnalytics(examId: number) {
  try {
    const exam = await db.select().from(unifiedExams).where(eq(unifiedExams.id, examId)).limit(1);
    if (exam.length === 0) return null;

    const questions = await db.select().from(unifiedExamQuestions)
      .where(eq(unifiedExamQuestions.examId, examId));
    const attempts = await db.select().from(unifiedExamAttempts)
      .where(eq(unifiedExamAttempts.examId, examId));
    const allResponses = await db.select().from(unifiedExamResponses);

    const completedAttempts = attempts.filter(a => ['completed', 'auto_submitted'].includes(a.status || ''));
    const totalScore = completedAttempts.reduce((sum, a) => sum + parseFloat(a.score || '0'), 0);
    const avgScore = completedAttempts.length > 0 ? totalScore / completedAttempts.length : 0;

    const questionStats = questions.map(q => {
      const qResponses = allResponses.filter(r => r.questionId === q.id);
      const correctCount = qResponses.filter(r => r.isCorrect).length;
      const totalCount = qResponses.length;
      const pValue = totalCount > 0 ? correctCount / totalCount : 0;

      return {
        questionId: q.id,
        questionText: q.questionText,
        subjectName: q.subjectName,
        pValue: Math.round(pValue * 100) / 100,
        responseCount: totalCount,
        correctCount,
      };
    });

    const avgPValue = questionStats.length > 0 ? questionStats.reduce((s, q) => s + q.pValue, 0) / questionStats.length : 0;

    return {
      totalAttempts: attempts.length,
      completedAttempts: completedAttempts.length,
      avgScore: Math.round(avgScore * 100) / 100,
      passRate: completedAttempts.length > 0
        ? Math.round((completedAttempts.filter(a => a.passed).length / completedAttempts.length) * 100)
        : 0,
      avgPValue: Math.round(avgPValue * 100) / 100,
      easyQuestions: questionStats.filter(q => q.pValue >= 0.7).length,
      moderateQuestions: questionStats.filter(q => q.pValue >= 0.3 && q.pValue < 0.7).length,
      difficultQuestions: questionStats.filter(q => q.pValue < 0.3).length,
      questionStats,
    };
  } catch {
    return null;
  }
}

export async function getCBTStats() {
  try {
    const exams = await db.select().from(unifiedExams);
    const attempts = await db.select().from(unifiedExamAttempts);

    const activeExams = exams.filter(e => e.isActive).length;
    const pendingGrading = attempts.filter(a => a.status === 'flagged' || a.status === 'auto_submitted').length;
    const completedAttempts = attempts.filter(a => ['completed', 'auto_submitted'].includes(a.status || ''));
    const passRate = completedAttempts.length > 0
      ? Math.round((completedAttempts.filter(a => a.passed).length / completedAttempts.length) * 100)
      : 0;

    const recentExams = exams.slice(-5).reverse().map(e => ({
      id: e.id,
      title: e.title,
      contextType: e.contextType,
      durationMinutes: e.durationMinutes,
    }));

    return {
      activeExams,
      totalExams: exams.length,
      pendingGrading,
      passRate,
      recentExams,
      totalAttempts: attempts.length,
    };
  } catch {
    return { activeExams: 0, totalExams: 0, pendingGrading: 0, passRate: 0, recentExams: [], totalAttempts: 0 };
  }
}

// ═══════════════════════════════════════════════════════════════════
// ASSIGNMENT MANAGEMENT
// ═══════════════════════════════════════════════════════════════════

export async function assignToExam(examId: number, taker: {
  userId?: number;
  applicantId?: number;
  externalCandidateId?: string;
}) {
  try {
    const allowed = await canManageCbt();
    if (!allowed) return { success: false, error: "Unauthorized" };

    // Check if already assigned
    const existing = await db.select().from(unifiedExamAssignments)
      .where(eq(unifiedExamAssignments.examId, examId));
    
    const alreadyAssigned = existing.some(a => {
      if (taker.userId && a.userId === taker.userId) return true;
      if (taker.applicantId && a.applicantId === taker.applicantId) return true;
      if (taker.externalCandidateId && a.externalCandidateId === taker.externalCandidateId) return true;
      return false;
    });

    if (alreadyAssigned) return { success: true };

    await db.insert(unifiedExamAssignments).values({
      examId,
      userId: taker.userId,
      applicantId: taker.applicantId,
      externalCandidateId: taker.externalCandidateId,
    });

    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function assignStudentsByFilter(examId: number, filters: { studyMode?: string; level?: string }) {
  try {
    const allowed = await canManageCbt();
    if (!allowed) return { success: false, error: "Unauthorized" };

    const { students } = await import("@/db/schema");
    
    const conditions = [];
    if (filters.studyMode) conditions.push(eq(students.studyMode, filters.studyMode));
    
    if (filters.level) {
      const isND = filters.level.startsWith('ND');
      const isHND = filters.level.startsWith('HND');
      const lvl = filters.level.endsWith('1') ? 1 : filters.level.endsWith('2') ? 2 : null;
      
      if (isND) conditions.push(eq(students.programmeType, 'ND'));
      if (isHND) conditions.push(eq(students.programmeType, 'HND'));
      if (lvl) conditions.push(eq(students.currentLevel, lvl));
    }
    
    if (conditions.length === 0) return { success: false, error: "Must provide at least one filter" };

    const filteredStudents = await db.select({
      userId: users.id
    }).from(users)
    .innerJoin(students, eq(users.id, students.userId))
    .where(and(...conditions));

    if (filteredStudents.length === 0) return { success: false, error: "No students match these criteria" };

    // Fetch existing assignments
    const existing = await db.select().from(unifiedExamAssignments)
      .where(eq(unifiedExamAssignments.examId, examId));
    
    const assignedIds = new Set(existing.map(a => a.userId));
    const toInsert = filteredStudents
      .filter(s => s.userId && !assignedIds.has(s.userId))
      .map(s => ({
        examId,
        userId: s.userId
      }));

    if (toInsert.length > 0) {
      await db.insert(unifiedExamAssignments).values(toInsert);
    }

    return { success: true, count: toInsert.length };
  } catch (error: any) {
    console.error(error);
    return { success: false, error: error.message };
  }
}

export async function getExamAssignments(examId: number) {
  try {
    return await db.select({
      id: unifiedExamAssignments.id,
      userId: unifiedExamAssignments.userId,
      applicantId: unifiedExamAssignments.applicantId,
      externalCandidateId: unifiedExamAssignments.externalCandidateId,
      userName: users.name,
      userEmail: users.email,
    }).from(unifiedExamAssignments)
      .leftJoin(users, eq(unifiedExamAssignments.userId, users.id))
      .where(eq(unifiedExamAssignments.examId, examId));
  } catch {
    return [];
  }
}

export async function getStudentExams(userId: number) {
  try {
    // Get exams specifically assigned to the user
    const assigned = await db.select({
      id: unifiedExams.id,
      title: unifiedExams.title,
      description: unifiedExams.description,
      durationMinutes: unifiedExams.durationMinutes,
      totalMarks: unifiedExams.totalMarks,
      passingScore: unifiedExams.passingScore,
      maxAttempts: unifiedExams.maxAttempts,
      contextType: unifiedExams.contextType,
      isActive: unifiedExams.isActive,
      showResultsInstantly: unifiedExams.showResultsInstantly,
    })
    .from(unifiedExamAssignments)
    .innerJoin(unifiedExams, eq(unifiedExamAssignments.examId, unifiedExams.id))
    .where(and(eq(unifiedExamAssignments.userId, userId), eq(unifiedExams.isActive, true)));

    // Get open standalone or course exams that don't require explicit assignment
    const openExams = await db.select({
      id: unifiedExams.id,
      title: unifiedExams.title,
      description: unifiedExams.description,
      durationMinutes: unifiedExams.durationMinutes,
      totalMarks: unifiedExams.totalMarks,
      passingScore: unifiedExams.passingScore,
      maxAttempts: unifiedExams.maxAttempts,
      contextType: unifiedExams.contextType,
      isActive: unifiedExams.isActive,
      showResultsInstantly: unifiedExams.showResultsInstantly,
    })
    .from(unifiedExams)
    .where(and(
      inArray(unifiedExams.contextType, ['standalone', 'course']),
      eq(unifiedExams.requireAssignment, false),
      eq(unifiedExams.isActive, true)
    ));

    // Combine and deduplicate
    const all = [...assigned, ...openExams];
    const unique = Array.from(new Map(all.map(item => [item.id, item])).values());
    if (unique.length === 0) return [];

    const examIds = unique.map(e => e.id);
    const [allQuestions, userAttempts] = await Promise.all([
      db.select({
        examId: unifiedExamQuestions.examId,
        points: unifiedExamQuestions.points,
      }).from(unifiedExamQuestions).where(inArray(unifiedExamQuestions.examId, examIds)),
      db.select().from(unifiedExamAttempts)
        .where(and(eq(unifiedExamAttempts.userId, userId), inArray(unifiedExamAttempts.examId, examIds)))
        .orderBy(desc(unifiedExamAttempts.id)),
    ]);

    return unique.map(exam => {
      const qList = allQuestions.filter(q => q.examId === exam.id);
      const computedMarks = qList.length > 0
        ? qList.reduce((sum, q) => sum + parseFloat(q.points || "1"), 0)
        : parseFloat(exam.totalMarks || "100");

      const attemptsForExam = userAttempts.filter(a => a.examId === exam.id);
      const inProgressAttempt = attemptsForExam.find(a => a.status === 'in_progress') || null;
      const completedAttempts = attemptsForExam.filter(a =>
        ['completed', 'auto_submitted', 'timed_out'].includes(a.status || '')
      );
      const latestCompleted = completedAttempts[0] || null;

      return {
        ...exam,
        questionCount: qList.length,
        totalMarks: computedMarks.toFixed(2),
        maxAttempts: exam.maxAttempts || 1,
        attemptsUsed: completedAttempts.length,
        inProgressAttemptId: inProgressAttempt?.id || null,
        latestAttempt: latestCompleted ? {
          id: latestCompleted.id,
          score: parseFloat(latestCompleted.score || '0'),
          maxScore: parseFloat(latestCompleted.maxScore || '') || computedMarks,
          passed: !!latestCompleted.passed,
          status: latestCompleted.status,
          endTime: latestCompleted.endTime,
        } : null,
      };
    });
  } catch (error) {
    console.error("Error fetching student exams:", error);
    return [];
  }
}

export async function getStudentAttemptResult(attemptId: number) {
  try {
    const session = await auth();
    if (!session?.user?.id) return { success: false, error: "Unauthorized" };
    const sessionUserId = parseInt(session.user.id);

    const attempts = await db.select().from(unifiedExamAttempts)
      .where(eq(unifiedExamAttempts.id, attemptId)).limit(1);
    if (attempts.length === 0) return { success: false, error: "Attempt not found" };

    const attempt = attempts[0];
    const isStaffOrAdmin = await canManageCbt();
    if (attempt.userId !== sessionUserId && !isStaffOrAdmin) {
      return { success: false, error: "Unauthorized to view this result" };
    }

    const [exam] = await db.select().from(unifiedExams)
      .where(eq(unifiedExams.id, attempt.examId)).limit(1);
    if (!exam) return { success: false, error: "Exam not found" };

    const [studentUser] = attempt.userId
      ? await db.select({
          name: users.name,
          email: users.email,
        }).from(users).where(eq(users.id, attempt.userId)).limit(1)
      : [null];

    let studentMatric = (session.user as any)?.matricNumber || "N/A";
    if (attempt.userId) {
      try {
        const { students } = await import("@/db/schema");
        const [studentRec] = await db.select({
          matricNumber: students.matricNumber,
        }).from(students).where(eq(students.userId, attempt.userId)).limit(1);
        if (studentRec?.matricNumber) studentMatric = studentRec.matricNumber;
      } catch {
        // Fallback to session matricNumber
      }
    }

    const questions = await db.select().from(unifiedExamQuestions)
      .where(eq(unifiedExamQuestions.examId, exam.id));
    const responses = await db.select().from(unifiedExamResponses)
      .where(eq(unifiedExamResponses.attemptId, attempt.id));

    const responseMap = new Map(responses.map(r => [r.questionId, r]));
    const maxMarks = await computeExamMaxMarks(exam.id, exam.totalMarks);
    const score = parseFloat(attempt.score || '0');
    const finalMax = parseFloat(attempt.maxScore || '') || maxMarks;
    const percentage = finalMax > 0 ? (score / finalMax) * 100 : 0;

    const breakdown = questions
      .sort((a, b) => (a.displayOrder || 0) - (b.displayOrder || 0))
      .map(q => {
        const resp = responseMap.get(q.id);
        return {
          questionId: q.id,
          questionText: q.questionText,
          questionType: q.questionType,
          containsLatex: q.containsLatex,
          points: parseFloat(q.points || '1'),
          selectedAnswer: resp?.selectedAnswer ?? null,
          correctAnswer: q.correctAnswer,
          isCorrect: !!resp?.isCorrect,
          marksAwarded: parseFloat(resp?.marksAwarded || '0'),
          explanation: q.explanation,
        };
      });

    return {
      success: true,
      data: {
        attempt: {
          id: attempt.id,
          status: attempt.status,
          score,
          maxScore: finalMax,
          percentage: Math.round(percentage * 10) / 10,
          passed: !!attempt.passed,
          startTime: attempt.startTime,
          endTime: attempt.endTime,
          tabSwitches: attempt.tabSwitches || 0,
        },
        exam: {
          id: exam.id,
          title: exam.title,
          description: exam.description,
          durationMinutes: exam.durationMinutes,
          passingScore: parseFloat(exam.passingScore || '50'),
        },
        student: {
          name: studentUser?.name || session.user.name || "Student",
          email: studentUser?.email || session.user.email || "",
          matricNumber: studentMatric,
        },
        breakdown,
      },
    };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function getExamsByContext(contextType: string, filters?: { courseId?: number; programmeId?: number; isActive?: boolean }) {
  try {
    const conditions = [eq(unifiedExams.contextType, contextType as any)];
    if (filters?.courseId) conditions.push(eq(unifiedExams.courseId, filters.courseId));
    if (filters?.programmeId) conditions.push(eq(unifiedExams.programmeId, filters.programmeId));
    if (filters?.isActive !== undefined) conditions.push(eq(unifiedExams.isActive, filters.isActive));

    return await db.select().from(unifiedExams).where(and(...conditions));
  } catch {
    return [];
  }
}

// ═══════════════════════════════════════════════════════════════════
// GRANT EXTRA TIME
// ═══════════════════════════════════════════════════════════════════

export async function grantExamExtraTime(attemptId: number, mins: number) {
  try {
    const allowed = await canManageCbt();
    if (!allowed) return { success: false, error: "Unauthorized" };

    const attempts = await db.select().from(unifiedExamAttempts)
      .where(eq(unifiedExamAttempts.id, attemptId)).limit(1);
    if (attempts.length === 0) return { success: false, error: "Attempt not found" };

    await db.update(unifiedExamAttempts)
      .set({ extraTimeMinutes: (attempts[0].extraTimeMinutes || 0) + mins })
      .where(eq(unifiedExamAttempts.id, attemptId));

    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function removeFromExam(examId: number, taker: {
  userId?: number;
  applicantId?: number;
  externalCandidateId?: string;
}) {
  try {
    const allowed = await canManageCbt();
    if (!allowed) return { success: false, error: "Unauthorized" };

    const conditions = [eq(unifiedExamAssignments.examId, examId)];
    if (taker.userId) conditions.push(eq(unifiedExamAssignments.userId, taker.userId));
    if (taker.applicantId) conditions.push(eq(unifiedExamAssignments.applicantId, taker.applicantId));
    if (taker.externalCandidateId) conditions.push(eq(unifiedExamAssignments.externalCandidateId, taker.externalCandidateId));

    await db.delete(unifiedExamAssignments).where(and(...conditions));
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
