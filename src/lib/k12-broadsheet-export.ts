"use client";

import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import type {
    BroadsheetMode,
    BroadsheetStudentRow,
    BroadsheetSubjectMeta,
    BroadsheetSubjectSummary,
} from "@/actions/k12-broadsheet";

export interface BroadsheetExportPayload {
    schoolName: string;
    schoolMotto?: string;
    scopeLabel: string;
    sessionName: string;
    mode: BroadsheetMode;
    subjects: BroadsheetSubjectMeta[];
    rows: BroadsheetStudentRow[];
    subjectSummaries: BroadsheetSubjectSummary[];
    displayMode?: "total_grade" | "ca_exam_total";
    showPosition?: boolean;
}

const MODE_LABEL: Record<BroadsheetMode, string> = {
    "1": "FIRST TERM MASTER BROADSHEET",
    "2": "SECOND TERM MASTER BROADSHEET",
    "3": "THIRD TERM MASTER BROADSHEET",
    annual: "ANNUAL CUMULATIVE SESSION BROADSHEET",
};

export function downloadMasterBroadsheetPdf(payload: BroadsheetExportPayload) {
    const useA3 = payload.subjects.length > 12;
    const doc = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: useA3 ? "a3" : "a4",
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const showPos = payload.showPosition !== false;

    // Header
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.setTextColor(30, 58, 138);
    doc.text(payload.schoolName.toUpperCase(), pageWidth / 2, 11, { align: "center" });

    if (payload.schoolMotto) {
        doc.setFont("helvetica", "italic");
        doc.setFontSize(8);
        doc.setTextColor(71, 85, 105);
        doc.text(payload.schoolMotto, pageWidth / 2, 15.5, { align: "center" });
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text(MODE_LABEL[payload.mode], pageWidth / 2, 21, { align: "center" });

    doc.setFontSize(8.5);
    doc.setFont("helvetica", "normal");
    doc.text(
        `CLASS / SCOPE: ${payload.scopeLabel}    |    SESSION: ${payload.sessionName}    |    STUDENTS: ${payload.rows.length}    |    SUBJECTS: ${payload.subjects.length}`,
        pageWidth / 2,
        26,
        { align: "center" }
    );

    const headRow = [
        "S/N",
        "STUDENT NAME",
        "SEX",
        ...payload.subjects.map((s) => s.shortCode),
        "SUBJ",
        "TOTAL",
        "AVG %",
        ...(showPos ? ["POS"] : []),
        "STATUS",
    ];

    const bodyRows = payload.rows.map((r, idx) => {
        const subjectCells = payload.subjects.map((sub) => {
            const c = r.subjects[sub.id];
            if (!c) return "—";
            if (payload.displayMode === "ca_exam_total") {
                return `${c.ca}/${c.exam}\n${c.total}`;
            }
            return `${c.total}\n${c.grade}`;
        });
        return [
            String(idx + 1),
            `${r.name}\n${r.admissionNumber}`,
            r.gender,
            ...subjectCells,
            String(r.subjectsOffered),
            r.subjectsOffered > 0 ? String(r.totalScore) : "—",
            r.subjectsOffered > 0 ? `${r.average}%` : "—",
            ...(showPos ? [r.position] : []),
            r.promotionStatus,
        ];
    });

    // Bottom analytics rows
    const summaryBySub = new Map(payload.subjectSummaries.map((s) => [s.subjectId, s]));
    const summaryRows = [
        [
            "",
            "SUBJECT AVERAGE (%)",
            "",
            ...payload.subjects.map((s) => {
                const sm = summaryBySub.get(s.id);
                return sm && sm.sat > 0 ? `${sm.average}%` : "—";
            }),
            "",
            "",
            "",
            ...(showPos ? [""] : []),
            "",
        ],
        [
            "",
            "HIGHEST SCORE",
            "",
            ...payload.subjects.map((s) => {
                const sm = summaryBySub.get(s.id);
                return sm && sm.sat > 0 ? String(sm.highest) : "—";
            }),
            "",
            "",
            "",
            ...(showPos ? [""] : []),
            "",
        ],
        [
            "",
            "LOWEST SCORE",
            "",
            ...payload.subjects.map((s) => {
                const sm = summaryBySub.get(s.id);
                return sm && sm.sat > 0 ? String(sm.lowest) : "—";
            }),
            "",
            "",
            "",
            ...(showPos ? [""] : []),
            "",
        ],
        [
            "",
            "PASS RATE (%)",
            "",
            ...payload.subjects.map((s) => {
                const sm = summaryBySub.get(s.id);
                return sm && sm.sat > 0 ? `${sm.passRate}%` : "—";
            }),
            "",
            "",
            "",
            ...(showPos ? [""] : []),
            "",
        ],
    ];

    autoTable(doc, {
        startY: 30,
        head: [headRow],
        body: [...bodyRows, ...summaryRows],
        theme: "grid",
        margin: { left: 8, right: 8, bottom: 22 },
        styles: {
            fontSize: useA3 ? 6.8 : 6.4,
            cellPadding: 1.1,
            halign: "center",
            valign: "middle",
            lineColor: [148, 163, 184],
            lineWidth: 0.15,
            textColor: [15, 23, 42],
        },
        headStyles: {
            fillColor: [30, 58, 138],
            textColor: [255, 255, 255],
            fontStyle: "bold",
            fontSize: 6.4,
        },
        columnStyles: {
            0: { cellWidth: 7 },
            1: { cellWidth: 38, halign: "left", fontStyle: "bold" },
            2: { cellWidth: 7 },
        },
        didParseCell: (data) => {
            if (data.section === "body" && data.row.index >= bodyRows.length) {
                data.cell.styles.fillColor = [239, 246, 255];
                data.cell.styles.fontStyle = "bold";
                data.cell.styles.textColor = [30, 58, 138];
            }
        },
        didDrawPage: (data) => {
            const pageCount = doc.getNumberOfPages();
            // Signature block on final page footer area
            const sigY = pageHeight - 12;
            doc.setDrawColor(100, 116, 139);
            doc.setLineWidth(0.2);
            doc.setFontSize(7);
            doc.setTextColor(51, 65, 85);

            const colW = (pageWidth - 24) / 3;
            const labels = ["Class Teacher's Signature & Date", "Exam Officer's Signature & Date", "Principal's Signature & Stamp"];
            labels.forEach((lbl, idx) => {
                const x = 12 + idx * colW;
                doc.line(x, sigY - 3, x + colW - 14, sigY - 3);
                doc.text(lbl, x, sigY + 1);
            });

            doc.setFontSize(6.5);
            doc.setTextColor(100, 116, 139);
            doc.text(
                `${payload.schoolName} · ${payload.scopeLabel} · Page ${data.pageNumber} of ${pageCount}`,
                pageWidth / 2,
                pageHeight - 4,
                { align: "center" }
            );
        },
    });

    const safeScope = payload.scopeLabel.replace(/[^A-Za-z0-9]+/g, "_");
    doc.save(`Broadsheet_${safeScope}_${payload.mode}_${payload.sessionName.replace("/", "-")}.pdf`);
}

export function downloadMasterBroadsheetExcel(payload: BroadsheetExportPayload) {
    // Sheet 1: Master Broadsheet
    const sheet1Rows = payload.rows.map((r, idx) => {
        const obj: Record<string, any> = {
            "S/N": idx + 1,
            "ADMISSION NO": r.admissionNumber,
            "STUDENT NAME": r.name,
            SEX: r.gender,
            "CLASS ARM": r.classArm,
        };
        for (const sub of payload.subjects) {
            const c = r.subjects[sub.id];
            obj[`${sub.shortCode} (${sub.name})`] = c ? `${c.total} (${c.grade})` : "";
        }
        obj["SUBJECTS"] = r.subjectsOffered;
        obj["TOTAL"] = r.totalScore;
        obj["AVERAGE (%)"] = r.average;
        obj["POSITION"] = r.position;
        obj["PASSED"] = r.passedCount;
        obj["FAILED"] = r.failedCount;
        obj["PROMOTION STATUS"] = r.promotionStatus;
        return obj;
    });

    // Sheet 2: Subject Performance Summary
    const sheet2Rows = payload.subjectSummaries.map((s, idx) => ({
        "S/N": idx + 1,
        CODE: s.code,
        SUBJECT: s.name,
        "STUDENTS SAT": s.sat,
        HIGHEST: s.highest,
        LOWEST: s.lowest,
        "AVERAGE (%)": s.average,
        PASSED: s.passCount,
        FAILED: s.failCount,
        "PASS RATE (%)": s.passRate,
        A1: s.gradeDist.A1 || 0,
        B2: s.gradeDist.B2 || 0,
        B3: s.gradeDist.B3 || 0,
        C4: s.gradeDist.C4 || 0,
        C5: s.gradeDist.C5 || 0,
        C6: s.gradeDist.C6 || 0,
        D7: s.gradeDist.D7 || 0,
        E8: s.gradeDist.E8 || 0,
        F9: s.gradeDist.F9 || 0,
    }));

    const wb = XLSX.utils.book_new();
    const ws1 = XLSX.utils.json_to_sheet(sheet1Rows);
    const ws2 = XLSX.utils.json_to_sheet(sheet2Rows);
    XLSX.utils.book_append_sheet(wb, ws1, "Master Broadsheet");
    XLSX.utils.book_append_sheet(wb, ws2, "Subject Analytics");

    const safeScope = payload.scopeLabel.replace(/[^A-Za-z0-9]+/g, "_");
    XLSX.writeFile(
        wb,
        `Broadsheet_${safeScope}_${payload.mode}_${payload.sessionName.replace("/", "-")}.xlsx`
    );
}
