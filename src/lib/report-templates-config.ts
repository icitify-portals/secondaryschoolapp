import type { SchoolSection } from "./levels";

export type BuiltInTemplateCode =
    | "weekly_progress"
    | "midterm_report"
    | "annual_progress"
    | "ministry_comprehensive"
    | "secondary_standard"
    | "rowel_schools"
    | "002"
    | "003"
    | "004"
    | "005"
    | "006"
    | "default";

export type ReportTemplateCode = BuiltInTemplateCode | (string & {});

export interface CustomReportTemplateDefinition {
    code: string;
    name: string;
    shortName: string;
    badge: string;
    description: string;
    baseLayout: "weekly_progress" | "ministry_comprehensive" | "secondary_standard" | "midterm_report" | "annual_progress";
    accentColor: "indigo" | "emerald" | "blue" | "rose" | "amber" | "teal" | "slate";
    headerTitle?: string;
    headerSubtitle?: string;
    showAttendance: boolean;
    showConduct: boolean;
    showPhysicalHealth: boolean;
    showSkillsBehaviours: boolean;
    showNextTermNeeds: boolean;
    showPosition: boolean;
    showGradingKey: boolean;
    signatories: string[];
    recommendedFor: ("nursery" | "primary" | "secondary" | "annual")[];
    isCustom: true;
}

export interface AssessmentComponentConfig {
    key: string;
    label: string;
    shortLabel: string;
    weekLabel?: string;
    maxScore: number;
    isExam?: boolean;
}

export interface GradeBandConfig {
    grade: string;
    min: number;
    max: number;
    remark: string;
    point?: number;
}

export interface BranchCurriculumConfig {
    templateCode: ReportTemplateCode;
    midtermTemplateCode?: ReportTemplateCode;
    annualTemplateCode: ReportTemplateCode;
    sectionTemplates?: Partial<
        Record<"nursery" | "primary" | "junior_secondary" | "senior_secondary", ReportTemplateCode>
    >;
    levelOverrides?: Record<string, ReportTemplateCode>; // level number string -> templateCode
    assessments: AssessmentComponentConfig[];
    midtermAssessmentKeys?: string[]; // optional subset of assessment keys included in mid-term report
    gradeBands: GradeBandConfig[];
    subjectIds?: number[]; // assigned curriculum subject/course IDs for this branch
    levelSubjectIds?: Record<string, number[]>; // optional level-specific subject IDs
    skillsList: string[];
    behavioursList: string[];
    showSubjectPosition?: boolean;
    showClassPosition?: boolean;
    showConduct?: boolean;
    showPhysicalHealth?: boolean;
    showNextTermNeeds?: boolean;
}

export interface ReportTemplateMeta {
    code: ReportTemplateCode;
    name: string;
    shortName: string;
    recommendedFor: ("nursery" | "primary" | "secondary" | "annual")[];
    description: string;
    badge: string;
    accentColor: string;
}

export const REPORT_TEMPLATE_CATALOG: ReportTemplateMeta[] = [
    {
        code: "midterm_report",
        name: "Mid-Term Progress & Diagnostic Report Card",
        shortName: "Mid-Term Report",
        recommendedFor: ["nursery", "primary", "secondary"],
        description:
            "Flexible mid-term assessment sheet that adapts to any CA weighting (20%, 30%, 40%, 60%), auto-normalizes percentages & grades, highlights Strengths vs. Focus Areas, and includes mid-term attendance, skills, and teacher remarks.",
        badge: "Mid-Term / All Branches",
        accentColor: "violet",
    },
    {
        code: "weekly_progress",
        name: "Term Progress Report (3rd / 6th / 9th / 12th Week)",
        shortName: "Weekly Progress",
        recommendedFor: ["nursery", "primary"],
        description:
            "Multi-summary continuous assessment sheet (1st/2nd/3rd Summary 20% each + End of Term Exam 40%), 5-1 Skills & Behaviours tick matrix, and Class/Head Teacher comments.",
        badge: "Nursery & Primary",
        accentColor: "emerald",
    },
    {
        code: "ministry_comprehensive",
        name: "Ministry Comprehensive Dossier Report",
        shortName: "Ministry Dossier",
        recommendedFor: ["primary", "secondary"],
        description:
            "Full Ministry of Education format with Attendance (School/Sports/Activities), Conduct (Green/Red deeds), Physical Health (Height/Weight/Illness), Subject Performance, 22-trait Skills & Behaviours grid, Anecdote & Next Term Needs.",
        badge: "Primary & Secondary",
        accentColor: "indigo",
    },
    {
        code: "secondary_standard",
        name: "Secondary School Terminal Report Sheet",
        shortName: "Secondary Terminal",
        recommendedFor: ["secondary"],
        description:
            "Structured JSS 1–3 & SSS 1–3 report sheet aligned to curriculum CA & Exam weights, WAEC-style grades, Class Average, Highest/Lowest, Subject Position, Affective/Psychomotor ratings, and Principal's remarks.",
        badge: "Secondary (JSS/SSS)",
        accentColor: "blue",
    },
    {
        code: "annual_progress",
        name: "Annual Cumulative Progress Report",
        shortName: "Annual Progress",
        recommendedFor: ["nursery", "primary", "secondary", "annual"],
        description:
            "End-of-year cumulative report combining 1st, 2nd & 3rd Term summaries, Annual Mark Obtainable/Obtained, Weighting, Remarks, and 3-term Skills & Behaviours average ratings.",
        badge: "Annual / All Branches",
        accentColor: "amber",
    },
    {
        code: "rowel_schools",
        name: "Modern K-12 Classic Card",
        shortName: "Classic K-12",
        recommendedFor: ["nursery", "primary", "secondary"],
        description: "Modern branded K-12 report card with student passport, summary KPIs, and affective ratings.",
        badge: "All Branches",
        accentColor: "teal",
    },
    {
        code: "006",
        name: "Minimalist Clean Report Sheet",
        shortName: "Minimalist",
        recommendedFor: ["primary", "secondary"],
        description: "Clean, ink-friendly monochrome layout optimized for bulk black-and-white printing.",
        badge: "Print-Friendly",
        accentColor: "slate",
    },
];

export const DEFAULT_WEEKLY_ASSESSMENTS: AssessmentComponentConfig[] = [
    { key: "ca1", label: "1st Summary", shortLabel: "1st Sum", weekLabel: "3rd Week", maxScore: 20 },
    { key: "ca2", label: "2nd Summary", shortLabel: "2nd Sum", weekLabel: "6th Week", maxScore: 20 },
    { key: "ca3", label: "3rd Summary", shortLabel: "3rd Sum", weekLabel: "9th Week", maxScore: 20 },
    { key: "exam", label: "End of Term's Exam", shortLabel: "Exam", weekLabel: "12th Week", maxScore: 40, isExam: true },
];

export const DEFAULT_SECONDARY_ASSESSMENTS: AssessmentComponentConfig[] = [
    { key: "ca1", label: "1st C.A. Test", shortLabel: "CA 1", weekLabel: "4th Week", maxScore: 10 },
    { key: "ca2", label: "2nd C.A. / Assignment", shortLabel: "CA 2", weekLabel: "7th Week", maxScore: 10 },
    { key: "ca3", label: "Mid-Term Test", shortLabel: "Mid-Term", weekLabel: "9th Week", maxScore: 20 },
    { key: "exam", label: "Terminal Examination", shortLabel: "Exam", weekLabel: "12th Week", maxScore: 60, isExam: true },
];

export const DEFAULT_PRIMARY_GRADE_BANDS: GradeBandConfig[] = [
    { grade: "A", min: 75, max: 100, remark: "Excellent", point: 5 },
    { grade: "B", min: 65, max: 74, remark: "Good", point: 4 },
    { grade: "C", min: 50, max: 64, remark: "Average", point: 3 },
    { grade: "D", min: 40, max: 49, remark: "Below Average", point: 2 },
    { grade: "E", min: 0, max: 39, remark: "Poor", point: 1 },
];

export const DEFAULT_SECONDARY_GRADE_BANDS: GradeBandConfig[] = [
    { grade: "A1", min: 75, max: 100, remark: "Excellent", point: 4.0 },
    { grade: "B2", min: 70, max: 74, remark: "Very Good", point: 3.5 },
    { grade: "B3", min: 65, max: 69, remark: "Good", point: 3.25 },
    { grade: "C4", min: 60, max: 64, remark: "Credit", point: 3.0 },
    { grade: "C5", min: 55, max: 59, remark: "Credit", point: 2.75 },
    { grade: "C6", min: 50, max: 54, remark: "Credit", point: 2.5 },
    { grade: "D7", min: 45, max: 49, remark: "Pass", point: 2.25 },
    { grade: "E8", min: 40, max: 44, remark: "Pass", point: 2.0 },
    { grade: "F9", min: 0, max: 39, remark: "Fail", point: 0.0 },
];

export const DEFAULT_SKILLS_LIST = [
    "Hand Writing",
    "Drawing / Painting",
    "Games and Sports",
    "Reading Fluency",
];

export const DEFAULT_BEHAVIOURS_LIST = [
    "Punctuality",
    "Class Attendance",
    "Personal Hygiene",
    "Attentiveness",
    "Honesty",
    "Neatness",
    "Participation at Work",
];

export const MINISTRY_SKILLS_BEHAVIOURS_COLUMNS: string[][] = [
    [
        "Perseverance",
        "Hand writing",
        "Fluency",
        "Games, Sports & Gymnastics",
        "Drawing, Painting & Craft Works",
        "Musical Skill",
        "Behaviour",
        "Initiative",
    ],
    [
        "Industry",
        "Punctuality",
        "Attendance at Class",
        "Reliability",
        "Neatness",
        "Politeness",
        "Honesty",
        "Organizational Ability",
    ],
    [
        "Relationship with others",
        "Self Control",
        "Sense of Responsibility",
        "Attentiveness in Class",
        "Spirit of Co-ordination",
        "Promptness in completing work",
    ],
];

export function formatOrdinal(n: number): string {
    if (!Number.isFinite(n) || n <= 0) return "—";
    const mod100 = n % 100;
    if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
    switch (n % 10) {
        case 1:
            return `${n}st`;
        case 2:
            return `${n}nd`;
        case 3:
            return `${n}rd`;
        default:
            return `${n}th`;
    }
}

export function getDefaultCurriculumForSection(section: SchoolSection): BranchCurriculumConfig {
    if (section === "nursery") {
        return {
            templateCode: "weekly_progress",
            annualTemplateCode: "annual_progress",
            levelOverrides: {},
            assessments: DEFAULT_WEEKLY_ASSESSMENTS,
            gradeBands: DEFAULT_PRIMARY_GRADE_BANDS,
            skillsList: DEFAULT_SKILLS_LIST,
            behavioursList: DEFAULT_BEHAVIOURS_LIST,
            showSubjectPosition: true,
            showClassPosition: true,
            showConduct: true,
            showPhysicalHealth: true,
            showNextTermNeeds: true,
        };
    }
    if (section === "primary") {
        return {
            templateCode: "ministry_comprehensive",
            annualTemplateCode: "annual_progress",
            levelOverrides: {},
            assessments: DEFAULT_WEEKLY_ASSESSMENTS,
            gradeBands: DEFAULT_PRIMARY_GRADE_BANDS,
            skillsList: DEFAULT_SKILLS_LIST,
            behavioursList: DEFAULT_BEHAVIOURS_LIST,
            showSubjectPosition: true,
            showClassPosition: true,
            showConduct: true,
            showPhysicalHealth: true,
            showNextTermNeeds: true,
        };
    }
    return {
        templateCode: "secondary_standard",
        annualTemplateCode: "annual_progress",
        levelOverrides: {},
        assessments: DEFAULT_SECONDARY_ASSESSMENTS,
        gradeBands: DEFAULT_SECONDARY_GRADE_BANDS,
        skillsList: DEFAULT_SKILLS_LIST,
        behavioursList: DEFAULT_BEHAVIOURS_LIST,
        showSubjectPosition: true,
        showClassPosition: true,
        showConduct: true,
        showPhysicalHealth: false,
        showNextTermNeeds: true,
    };
}

export function computeGradeFromBands(
    totalScore: number,
    bands: GradeBandConfig[] = DEFAULT_PRIMARY_GRADE_BANDS
): { grade: string; remark: string; point: number } {
    const rounded = Math.round(totalScore);
    for (const band of bands) {
        if (rounded >= band.min && rounded <= band.max) {
            return { grade: band.grade, remark: band.remark, point: band.point ?? 0 };
        }
    }
    const last = bands[bands.length - 1];
    return { grade: last?.grade || "F", remark: last?.remark || "Fail", point: last?.point ?? 0 };
}

function sectionFromNumericLevel(level: number): "nursery" | "primary" | "junior_secondary" | "senior_secondary" | null {
    if (level >= -3 && level <= 0) return "nursery";
    if (level >= 1 && level <= 6) return "primary";
    if (level >= 7 && level <= 9) return "junior_secondary";
    if (level >= 10 && level <= 12) return "senior_secondary";
    return null;
}

export function resolveTemplateForStudent(
    curriculum: BranchCurriculumConfig | null | undefined,
    level?: number | string | null,
    isAnnual?: boolean,
    isMidterm?: boolean
): ReportTemplateCode {
    if (isMidterm) return curriculum?.midtermTemplateCode || "midterm_report";
    if (!curriculum) return isAnnual ? "annual_progress" : "secondary_standard";
    if (isAnnual) return curriculum.annualTemplateCode || "annual_progress";

    if (level !== null && level !== undefined && level !== "") {
        // 1. Exact class-level override (highest priority)
        if (curriculum.levelOverrides) {
            const override = curriculum.levelOverrides[String(level)];
            if (override) return override;
        }
        // 2. Section-level assignment (Nursery / Primary / Junior Secondary / Senior Secondary)
        const num = typeof level === "string" ? parseInt(level, 10) : level;
        if (Number.isFinite(num) && curriculum.sectionTemplates) {
            const sec = sectionFromNumericLevel(num);
            if (sec && curriculum.sectionTemplates[sec]) {
                return curriculum.sectionTemplates[sec]!;
            }
        }
    }

    // 3. Branch default
    return curriculum.templateCode || "secondary_standard";
}
