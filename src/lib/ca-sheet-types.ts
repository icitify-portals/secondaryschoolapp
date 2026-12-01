export interface CaSheetMaxConfig {
    quiz: number;
    practical: number;
    creativity: number;
    attendance: number;
    cw1: number;
    cw2: number;
    cw3: number;
    cw4: number;
    ass1: number;
    ass2: number;
    ass3: number;
    ass4: number;
    neatness: number;
    attitude: number;
    excursion: number;
    fieldTrip: number;
    ca1: number;
    ca2: number;
    exam60: number;
}

export const DEFAULT_CA_SHEET_MAX: CaSheetMaxConfig = {
    quiz: 10,
    practical: 10,
    creativity: 10,
    attendance: 10,
    cw1: 5,
    cw2: 5,
    cw3: 5,
    cw4: 5,
    ass1: 5,
    ass2: 5,
    ass3: 5,
    ass4: 5,
    neatness: 5,
    attitude: 5,
    excursion: 5,
    fieldTrip: 5,
    ca1: 10,
    ca2: 10,
    exam60: 60,
};

export interface CaSheetRowInput {
    studentId: number;
    studentName: string;
    admissionNumber: string;
    quiz: number;
    practical: number;
    creativity: number;
    attendance: number;
    cw1: number;
    cw2: number;
    cw3: number;
    cw4: number;
    ass1: number;
    ass2: number;
    ass3: number;
    ass4: number;
    neatness: number;
    attitude: number;
    excursion: number;
    fieldTrip: number;
    ca1: number;
    ca2: number;
    exam60: number;
    remarks: string;
}

export interface CaSheetRowComputed extends CaSheetRowInput {
    activityTotal: number;
    activity20: number;
    totalCa40: number;
    total100: number;
    position: string;
    grade: string;
    gradePoint: number;
    autoRemark: string;
}

export function getActivityMaxTotal(cfg: CaSheetMaxConfig): number {
    return (
        cfg.quiz +
        cfg.practical +
        cfg.creativity +
        cfg.attendance +
        cfg.cw1 +
        cfg.cw2 +
        cfg.cw3 +
        cfg.cw4 +
        cfg.ass1 +
        cfg.ass2 +
        cfg.ass3 +
        cfg.ass4 +
        cfg.neatness +
        cfg.attitude +
        cfg.excursion +
        cfg.fieldTrip
    );
}

export function round2(n: number): number {
    return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

export function clampScore(val: any, max: number): number {
    const num = Number(val);
    if (!Number.isFinite(num) || num < 0) return 0;
    if (num > max) return max;
    return round2(num);
}

export function formatOrdinalPos(rank: number): string {
    if (!rank || rank <= 0) return "—";
    const mod100 = rank % 100;
    if (mod100 >= 11 && mod100 <= 13) return `${rank}th`;
    switch (rank % 10) {
        case 1:
            return `${rank}st`;
        case 2:
            return `${rank}nd`;
        case 3:
            return `${rank}rd`;
        default:
            return `${rank}th`;
    }
}

export function computeGradeMeta(total100: number): { grade: string; gradePoint: number; remark: string } {
    if (total100 >= 75) return { grade: "A1", gradePoint: 5.0, remark: "Excellent" };
    if (total100 >= 70) return { grade: "B2", gradePoint: 4.5, remark: "Very Good" };
    if (total100 >= 65) return { grade: "B3", gradePoint: 4.0, remark: "Good" };
    if (total100 >= 60) return { grade: "C4", gradePoint: 3.5, remark: "Credit" };
    if (total100 >= 55) return { grade: "C5", gradePoint: 3.0, remark: "Credit" };
    if (total100 >= 50) return { grade: "C6", gradePoint: 2.5, remark: "Credit" };
    if (total100 >= 45) return { grade: "D7", gradePoint: 2.0, remark: "Pass" };
    if (total100 >= 40) return { grade: "E8", gradePoint: 1.0, remark: "Pass" };
    return { grade: "F9", gradePoint: 0.0, remark: "Fail" };
}

export function computeAndRankCaSheet(
    rows: CaSheetRowInput[],
    maxConfig: CaSheetMaxConfig = DEFAULT_CA_SHEET_MAX
): CaSheetRowComputed[] {
    const maxAct = getActivityMaxTotal(maxConfig) || 100;

    const computed: CaSheetRowComputed[] = rows.map((r) => {
        const quiz = clampScore(r.quiz, maxConfig.quiz);
        const practical = clampScore(r.practical, maxConfig.practical);
        const creativity = clampScore(r.creativity, maxConfig.creativity);
        const attendance = clampScore(r.attendance, maxConfig.attendance);
        const cw1 = clampScore(r.cw1, maxConfig.cw1);
        const cw2 = clampScore(r.cw2, maxConfig.cw2);
        const cw3 = clampScore(r.cw3, maxConfig.cw3);
        const cw4 = clampScore(r.cw4, maxConfig.cw4);
        const ass1 = clampScore(r.ass1, maxConfig.ass1);
        const ass2 = clampScore(r.ass2, maxConfig.ass2);
        const ass3 = clampScore(r.ass3, maxConfig.ass3);
        const ass4 = clampScore(r.ass4, maxConfig.ass4);
        const neatness = clampScore(r.neatness, maxConfig.neatness);
        const attitude = clampScore(r.attitude, maxConfig.attitude);
        const excursion = clampScore(r.excursion, maxConfig.excursion);
        const fieldTrip = clampScore(r.fieldTrip, maxConfig.fieldTrip);

        const activityTotal = round2(
            quiz +
                practical +
                creativity +
                attendance +
                cw1 +
                cw2 +
                cw3 +
                cw4 +
                ass1 +
                ass2 +
                ass3 +
                ass4 +
                neatness +
                attitude +
                excursion +
                fieldTrip
        );
        const activity20 = round2((activityTotal / maxAct) * 20);
        const ca1 = clampScore(r.ca1, maxConfig.ca1);
        const ca2 = clampScore(r.ca2, maxConfig.ca2);
        const totalCa40 = round2(Math.min(40, activity20 + ca1 + ca2));
        const exam60 = clampScore(r.exam60, maxConfig.exam60);
        const total100 = round2(Math.min(100, totalCa40 + exam60));
        const meta = computeGradeMeta(total100);

        return {
            ...r,
            quiz,
            practical,
            creativity,
            attendance,
            cw1,
            cw2,
            cw3,
            cw4,
            ass1,
            ass2,
            ass3,
            ass4,
            neatness,
            attitude,
            excursion,
            fieldTrip,
            ca1,
            ca2,
            exam60,
            activityTotal,
            activity20,
            totalCa40,
            total100,
            position: "—",
            grade: meta.grade,
            gradePoint: meta.gradePoint,
            autoRemark: total100 > 0 ? meta.remark : "",
        };
    });

    // Rank students with total100 > 0 (standard competition ranking: 1st, 2nd, 2nd, 4th)
    const scored = computed
        .filter((r) => r.total100 > 0)
        .sort((a, b) => b.total100 - a.total100);

    const posByStudent = new Map<number, string>();
    let prevScore = -1;
    let currentRank = 0;
    scored.forEach((row, idx) => {
        if (row.total100 !== prevScore) {
            currentRank = idx + 1;
            prevScore = row.total100;
        }
        posByStudent.set(row.studentId, formatOrdinalPos(currentRank));
    });

    return computed.map((r) => ({
        ...r,
        position: posByStudent.get(r.studentId) || "—",
    }));
}
