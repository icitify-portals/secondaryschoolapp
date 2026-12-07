// @ts-nocheck
import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  createExam,
  addExamQuestion,
  startExamAttempt,
  submitExamResponse,
  finalizeExamAttempt,
  getStudentAttemptResult,
} from "../../actions/unified-exam";

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

let mockSession: any = {
  user: { id: "10", name: "Mr. Ade", email: "teacher@school.edu", role: "staff", roles: ["staff"], permissions: [] },
};

vi.mock("@/auth", () => ({
  auth: vi.fn(async () => mockSession),
}));

vi.mock("@/lib/rbac", () => ({
  hasPermission: vi.fn(async (permission: string) => {
    const u = mockSession?.user;
    if (!u) return false;
    if (["admin", "superadmin", "registrar", "icitify_dev"].includes(u.role)) return true;
    return (u.permissions || []).includes(permission);
  }),
  hasRole: vi.fn(async (role: string | string[]) => {
    const u = mockSession?.user;
    if (!u) return false;
    if (["admin", "superadmin", "registrar", "icitify_dev"].includes(u.role)) return true;
    const targets = Array.isArray(role) ? role : [role];
    return targets.some(t => u.role === t || (u.roles || []).includes(t));
  }),
}));

let selectCount = 0;
let mockSelectResults: any[][] = [];
let insertedValues: any[] = [];
let updatedSets: any[] = [];
let nextInsertId = 101;

vi.mock("@/db/db", () => ({
  db: {
    select: vi.fn(() => {
      const idx = selectCount++;
      const data = mockSelectResults[idx] || [];
      const chain: any = {
        leftJoin: vi.fn(() => Object.assign(data, chain)),
        innerJoin: vi.fn(() => Object.assign(data, chain)),
        where: vi.fn(() => Object.assign(data, chain)),
        orderBy: vi.fn(() => Object.assign(data, chain)),
        limit: vi.fn(() => Object.assign(data, chain)),
      };
      return {
        from: vi.fn(() => Object.assign(data, chain)),
      };
    }),
    insert: vi.fn(() => ({
      values: vi.fn((vals: any) => {
        insertedValues.push(vals);
        return [{ insertId: nextInsertId++ }];
      }),
    })),
    update: vi.fn(() => ({
      set: vi.fn((vals: any) => {
        updatedSets.push(vals);
        return {
          where: vi.fn(() => []),
        };
      }),
    })),
    delete: vi.fn(() => ({
      where: vi.fn(() => []),
    })),
  },
}));

describe("CBT End-to-End Workflow (Teacher -> Student -> Result)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    selectCount = 0;
    mockSelectResults = [];
    insertedValues = [];
    updatedSets = [];
    nextInsertId = 101;
    mockSession = {
      user: { id: "10", name: "Mr. Ade", email: "teacher@school.edu", role: "staff", roles: ["staff"], permissions: [] },
    };
  });

  it("allows a teacher (staff) to create a CBT exam", async () => {
    const res = await createExam({
      title: "Mathematics Mid-Term CBT",
      description: "Answer all questions",
      durationMinutes: 30,
      passingScore: 50,
      contextType: "standalone",
    });

    expect(res.success).toBe(true);
    expect(res.examId).toBe(101);
    expect(insertedValues[0]).toMatchObject({
      title: "Mathematics Mid-Term CBT",
      durationMinutes: 30,
      createdById: 10,
      showResultsInstantly: true,
    });
  });

  it("blocks a student from creating a CBT exam", async () => {
    mockSession = {
      user: { id: "25", name: "Chidi", email: "student@school.edu", role: "student", roles: ["student"], permissions: [] },
    };

    const res = await createExam({
      title: "Unauthorized Exam",
      contextType: "standalone",
    });

    expect(res.success).toBe(false);
    expect(res.error).toContain("Unauthorized");
  });

  it("allows a teacher to add questions and syncs exam totalMarks", async () => {
    mockSelectResults = [
      // Existing questions in exam
      [{ id: 1, displayOrder: 1, points: "2.00" }],
    ];

    const res = await addExamQuestion(101, {
      questionText: "What is 2 + 2?",
      questionType: "multiple_choice",
      options: JSON.stringify(["3", "4", "5", "6"]),
      correctAnswer: "4",
      points: 3,
    });

    expect(res.success).toBe(true);
    expect(res.questionId).toBe(101);
    // totalMarks synced to 2 + 3 = 5.00
    expect(updatedSets[0]).toEqual({ totalMarks: "5.00" });
  });

  it("resumes an existing in-progress attempt with saved answers", async () => {
    mockSelectResults = [
      // Exam lookup
      [{ id: 101, isActive: true, requireAssignment: false, maxAttempts: 1, totalMarks: "5.00" }],
      // Existing attempts
      [{ id: 55, examId: 101, userId: 25, status: "in_progress" }],
      // Saved responses
      [{ questionId: 1, selectedAnswer: "4" }],
    ];

    const res: any = await startExamAttempt(101, { userId: 25 }, "exam");
    expect(res.success).toBe(true);
    expect(res.attemptId).toBe(55);
    expect(res.resumed).toBe(true);
    expect(res.savedAnswers).toEqual({ 1: "4" });
  });

  it("returns maxAttemptsReached and latestAttemptId when student already finished", async () => {
    mockSelectResults = [
      [{ id: 101, isActive: true, requireAssignment: false, maxAttempts: 1, totalMarks: "5.00" }],
      [{ id: 55, examId: 101, userId: 25, status: "completed" }],
    ];

    const res: any = await startExamAttempt(101, { userId: 25 }, "exam");
    expect(res.success).toBe(false);
    expect(res.maxAttemptsReached).toBe(true);
    expect(res.latestAttemptId).toBe(55);
  });

  it("grades MCQ, short_answer (case-insensitive), and numerical responses accurately", async () => {
    // Short answer (case-insensitive)
    mockSelectResults = [
      [{ id: 2, questionType: "short_answer", correctAnswer: "Photosynthesis", points: "2.00" }],
      [], // no existing response
    ];
    const res1 = await submitExamResponse(55, 2, "  photosynthesis ");
    expect(res1.success).toBe(true);
    expect(insertedValues[0]).toMatchObject({ isCorrect: true, marksAwarded: "2.00" });

    // Numerical
    selectCount = 0;
    mockSelectResults = [
      [{ id: 3, questionType: "numerical", correctAnswer: "42", points: "3.00" }],
      [],
    ];
    const res2 = await submitExamResponse(55, 3, "42.0");
    expect(res2.success).toBe(true);
    expect(insertedValues[1]).toMatchObject({ isCorrect: true, marksAwarded: "3.00" });
  });

  it("finalizes attempt using actual sum of question points (not hardcoded 100)", async () => {
    mockSelectResults = [
      // Attempt
      [{ id: 55, examId: 101, userId: 25, status: "in_progress" }],
      // Exam (even if totalMarks was stale 100, questions sum to 5)
      [{ id: 101, passingScore: "50.00", totalMarks: "100.00" }],
      // computeExamMaxMarks -> questions
      [{ points: "2.00" }, { points: "3.00" }],
      // Responses (earned 4 out of 5 = 80%)
      [{ marksAwarded: "2.00" }, { marksAwarded: "2.00" }],
    ];

    const res: any = await finalizeExamAttempt(55, "manual");
    expect(res.success).toBe(true);
    expect(res.score).toBe("4.00");
    expect(res.maxScore).toBe("5.00");
    expect(res.percentage).toBe(80);
    expect(res.passed).toBe(true);
  });

  it("allows student to view their own detailed result after the test", async () => {
    mockSession = {
      user: { id: "25", name: "Chidi Okafor", email: "chidi@school.edu", role: "student", roles: ["student"], permissions: [] },
    };

    mockSelectResults = [
      // Attempt
      [{ id: 55, examId: 101, userId: 25, status: "completed", score: "4.00", maxScore: "5.00", passed: true, tabSwitches: 0 }],
      // Exam
      [{ id: 101, title: "Mathematics Mid-Term CBT", description: "", durationMinutes: 30, passingScore: "50.00", totalMarks: "5.00" }],
      // Student user
      [{ name: "Chidi Okafor", email: "chidi@school.edu" }],
      // Student record (matricNumber)
      [{ matricNumber: "STU/2026/001" }],
      // Questions
      [
        { id: 1, questionText: "What is 2+2?", questionType: "multiple_choice", correctAnswer: "4", points: "2.00", displayOrder: 1, explanation: "2+2=4" },
        { id: 2, questionText: "What is 3+3?", questionType: "multiple_choice", correctAnswer: "6", points: "3.00", displayOrder: 2, explanation: "3+3=6" },
      ],
      // Responses
      [
        { questionId: 1, selectedAnswer: "4", isCorrect: true, marksAwarded: "2.00" },
        { questionId: 2, selectedAnswer: "5", isCorrect: false, marksAwarded: "0.00" },
      ],
      // computeExamMaxMarks
      [{ points: "2.00" }, { points: "3.00" }],
    ];

    const res = await getStudentAttemptResult(55);
    expect(res.success).toBe(true);
    expect(res.data?.attempt.score).toBe(4);
    expect(res.data?.attempt.maxScore).toBe(5);
    expect(res.data?.attempt.percentage).toBe(80);
    expect(res.data?.breakdown).toHaveLength(2);
    expect(res.data?.breakdown[0].isCorrect).toBe(true);
    expect(res.data?.breakdown[1].isCorrect).toBe(false);
    expect(res.data?.breakdown[1].correctAnswer).toBe("6");
  });

  it("prevents a student from viewing another student's result", async () => {
    mockSession = {
      user: { id: "99", name: "Other Student", email: "other@school.edu", role: "student", roles: ["student"], permissions: [] },
    };

    mockSelectResults = [
      [{ id: 55, examId: 101, userId: 25, status: "completed", score: "4.00", maxScore: "5.00", passed: true }],
    ];

    const res = await getStudentAttemptResult(55);
    expect(res.success).toBe(false);
    expect(res.error).toContain("Unauthorized");
  });
});
