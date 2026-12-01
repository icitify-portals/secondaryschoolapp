/**
 * Canonical academic level handling for the whole portal.
 *
 * The portal presents four levels only: ND 1, ND 2, HND 1 and HND 2.
 *
 * Two conventions exist in storage and must never leak into the UI:
 *   - students.current_level and registration_level_controls.level use 1 / 2
 *   - course_department_settings.level uses 100 / 200 / 300 / 400
 *
 * resolveLevel() is the single place that bridges them.
 */

export type CanonicalLevel = 1 | 2;
export type ProgrammeType = 'ND' | 'HND';

/** The only course_department_settings.level values the portal defines. */
export type CourseLevel = 100 | 200 | 300 | 400;

export const COURSE_LEVELS: CourseLevel[] = [100, 200, 300, 400];

export interface ResolvedLevel {
    /** Canonical level: 1 or 2. This is what the student sees and what we store on students. */
    level: CanonicalLevel;
    /** Matching course_department_settings.level. */
    numeric: CourseLevel;
    programmeType: ProgrammeType;
    /** Display label, e.g. "ND 1". */
    label: string;
    /** Set when the stored value was not 1 or 2 and had to be translated. */
    normalised: boolean;
}

/**
 * Reads the programme type defensively. HND is detected from any spelling so
 * that a stray "HND", "hnd" or "H.N.D" still resolves correctly.
 */
export function toProgrammeType(value: string | null | undefined, matricNumber?: string | null): ProgrammeType {
    if (matricNumber) {
        const m = matricNumber.toUpperCase();
        if (m.includes('/HND/') || m.startsWith('HND/') || m.startsWith('DPP/HND/')) return 'HND';
        if (m.includes('/ND/') || m.startsWith('ND/') || m.startsWith('DPP/ND/')) return 'ND';
    }
    return String(value ?? '').toUpperCase().replace(/[^A-Z]/g, '').includes('HND')
        ? 'HND'
        : 'ND';
}

/**
 * Resolves any stored level (1, 2, 100, 200, 300, 400 or the legacy 500) to
 * the canonical four-level model.
 *
 * A 500 is HND 3, which no longer exists in the ND 1 / ND 2 / HND 1 / HND 2
 * model, so it collapses to HND 2. `normalised` is true whenever the input was
 * not already canonical, which lets callers log the translation.
 *
 * Returns null only for values that cannot be interpreted at all.
 */
export function resolveLevel(
    level: number | string | null | undefined,
    programmeType?: string | null,
    matricNumber?: string | null
): ResolvedLevel | null {
    if (level === null || level === undefined || level === '') return null;

    const raw = typeof level === 'string' ? parseInt(level, 10) : level;
    if (!Number.isFinite(raw)) return null;

    // Numeric 100-500 implies the programme type on its own.
    if (raw >= 100) {
        if (raw === 500) {
            return { level: 2, numeric: 400, programmeType: 'HND', label: 'HND 2', normalised: true };
        }
        const numeric = raw as CourseLevel;
        if (!COURSE_LEVELS.includes(numeric)) return null;
        const type: ProgrammeType = numeric >= 300 ? 'HND' : 'ND';
        const lvl: CanonicalLevel = numeric % 200 === 0 ? 2 : 1;
        return { level: lvl, numeric, programmeType: type, label: `${type} ${lvl}`, normalised: true };
    }

    if (raw === 3 || raw === 4) {
        const lvl: CanonicalLevel = raw === 3 ? 1 : 2;
        const numeric: CourseLevel = raw === 3 ? 300 : 400;
        return {
            level: lvl,
            numeric,
            programmeType: 'HND',
            label: `HND ${lvl}`,
            normalised: true
        };
    }

    if (raw === 1 || raw === 2) {
        const type = toProgrammeType(programmeType, matricNumber);
        const numeric: CourseLevel = type === 'HND'
            ? (raw === 1 ? 300 : 400)
            : (raw === 1 ? 100 : 200);
        return {
            level: raw,
            numeric,
            programmeType: type,
            label: `${type} ${raw}`,
            normalised: programmeType ? type !== toProgrammeType(programmeType) : false
        };
    }

    return null;
}

export type SchoolSection =
    | 'nursery'
    | 'nursery_primary'
    | 'primary'
    | 'junior_secondary'
    | 'senior_secondary'
    | 'secondary'
    | 'combined_k12'
    | 'tertiary';

export interface K12LevelDefinition {
    level: number;
    label: string;
    shortLabel: string;
    section: 'nursery' | 'primary' | 'junior_secondary' | 'senior_secondary';
}

export const K12_LEVELS: K12LevelDefinition[] = [
    { level: -3, label: 'Creche / Playgroup', shortLabel: 'Creche', section: 'nursery' },
    { level: -2, label: 'Nursery 1', shortLabel: 'NUR 1', section: 'nursery' },
    { level: -1, label: 'Nursery 2', shortLabel: 'NUR 2', section: 'nursery' },
    { level: 0, label: 'KG / Reception', shortLabel: 'KG', section: 'nursery' },
    { level: 1, label: 'Primary 1', shortLabel: 'PRY 1', section: 'primary' },
    { level: 2, label: 'Primary 2', shortLabel: 'PRY 2', section: 'primary' },
    { level: 3, label: 'Primary 3', shortLabel: 'PRY 3', section: 'primary' },
    { level: 4, label: 'Primary 4', shortLabel: 'PRY 4', section: 'primary' },
    { level: 5, label: 'Primary 5', shortLabel: 'PRY 5', section: 'primary' },
    { level: 6, label: 'Primary 6', shortLabel: 'PRY 6', section: 'primary' },
    { level: 7, label: 'JSS 1', shortLabel: 'JSS 1', section: 'junior_secondary' },
    { level: 8, label: 'JSS 2', shortLabel: 'JSS 2', section: 'junior_secondary' },
    { level: 9, label: 'JSS 3', shortLabel: 'JSS 3', section: 'junior_secondary' },
    { level: 10, label: 'SSS 1', shortLabel: 'SSS 1', section: 'senior_secondary' },
    { level: 11, label: 'SSS 2', shortLabel: 'SSS 2', section: 'senior_secondary' },
    { level: 12, label: 'SSS 3', shortLabel: 'SSS 3', section: 'senior_secondary' },
];

const K12_LEVEL_MAP = new Map<number, K12LevelDefinition>(
    K12_LEVELS.map((def) => [def.level, def])
);

const K12_PROGRAMME_HINTS = new Set([
    'k12',
    'nursery',
    'creche',
    'preschool',
    'pre-school',
    'primary',
    'basic',
    'secondary',
    'junior_secondary',
    'senior_secondary',
    'jss',
    'sss',
    'combined_k12',
]);

export function isK12ProgrammeType(programmeType?: string | null): boolean {
    if (!programmeType) return false;
    const norm = programmeType.toLowerCase().trim().replace(/\s+/g, '_');
    return K12_PROGRAMME_HINTS.has(norm);
}

/**
 * Returns the canonical K-12 level definition for a numeric grade level (-3 to 12).
 */
export function resolveK12Level(level: number | string | null | undefined): K12LevelDefinition | null {
    if (level === null || level === undefined || level === '') return null;
    const raw = typeof level === 'string' ? parseInt(level, 10) : level;
    if (!Number.isFinite(raw)) return null;
    return K12_LEVEL_MAP.get(raw) ?? null;
}

/**
 * Returns the available levels for a branch based on its school section.
 */
export function getLevelsForBranch(section: SchoolSection): { level: number; label: string; shortLabel: string }[] {
    switch (section) {
        case 'nursery':
            return K12_LEVELS.filter((l) => l.section === 'nursery');
        case 'nursery_primary':
            return K12_LEVELS.filter((l) => l.section === 'nursery' || l.section === 'primary');
        case 'primary':
            return K12_LEVELS.filter((l) => l.section === 'primary');
        case 'junior_secondary':
            return K12_LEVELS.filter((l) => l.section === 'junior_secondary');
        case 'senior_secondary':
            return K12_LEVELS.filter((l) => l.section === 'senior_secondary');
        case 'secondary':
            return K12_LEVELS.filter((l) => l.section === 'junior_secondary' || l.section === 'senior_secondary');
        case 'combined_k12':
            return K12_LEVELS;
        case 'tertiary':
        default:
            return [
                { level: 100, label: 'ND 1', shortLabel: 'ND 1' },
                { level: 200, label: 'ND 2', shortLabel: 'ND 2' },
                { level: 300, label: 'HND 1', shortLabel: 'HND 1' },
                { level: 400, label: 'HND 2', shortLabel: 'HND 2' },
            ];
    }
}

/** Display label, e.g. "JSS 1", "Primary 3", "Nursery 2", or "ND 2". Falls back to the raw value rather than lying. */
export function levelLabel(
    level: number | string | null | undefined,
    programmeType?: string | null,
    matricNumber?: string | null
): string {
    if (level === null || level === undefined || level === '') return 'N/A';

    const raw = typeof level === 'string' ? parseInt(level, 10) : level;
    if (Number.isFinite(raw)) {
        // Explicit K-12 context OR unambiguous K-12 level numbers (-3..0, 5..12)
        if (isK12ProgrammeType(programmeType) || (raw >= -3 && raw <= 0) || (raw >= 5 && raw <= 12)) {
            const k12 = K12_LEVEL_MAP.get(raw);
            if (k12) return k12.label;
        }
    }

    const resolved = resolveLevel(level, programmeType, matricNumber);
    if (resolved) return resolved.label;
    return String(level);
}

/** All four levels a programme may offer, for admin selectors. */
export function allLevelsFor(programmeType?: string | null) {
    const type = toProgrammeType(programmeType);
    return ([1, 2] as CanonicalLevel[]).map((lvl) => resolveLevel(lvl, type)!);
}

/**
 * Only an unambiguous F is treated as a carry-over.
 *
 * The portal's scale is "FSS Standard 4.0" (grading_scales):
 *   A 75-100 (4.00), AB 70-74 (3.50), B 65-69 (3.25), BC 60-64 (3.00),
 *   C 55-59 (2.75), CD 50-54 (2.50), D 45-49 (2.25), E 40-44 (2.00),
 *   F 0-39 (0.00)
 *
 * So D and E are passes and only a score of 39 or below fails. That makes F the
 * single unambiguous fail grade. Treating D or E as a fail would force a passing
 * student back into a lower-level course, so they are never guessed at here.
 */
export const CARRY_OVER_GRADES = ['F'] as const;

/**
 * Resolves a course_department_settings.level row back to the student's
 * programme type, so a level can be compared across the two conventions.
 */
export function numericForLevel(level: CanonicalLevel, programmeType?: string | null): CourseLevel {
    return resolveLevel(level, programmeType)!.numeric;
}