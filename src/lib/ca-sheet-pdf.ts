"use client";

import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import {
    CaSheetMaxConfig,
    CaSheetRowComputed,
    getActivityMaxTotal,
} from "./ca-sheet-types";

export interface CaSheetPdfMeta {
    schoolName?: string;
    teacherName: string;
    className: string;
    subjectName: string;
    subjectCode?: string;
    term: number;
    sessionName: string;
}

const TERM_LABELS: Record<number, string> = {
    1: "FIRST TERM",
    2: "SECOND TERM",
    3: "THIRD TERM",
};

function fmt(n: number): string {
    if (!n) return "";
    return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

export function downloadCaSheetPdf(
    meta: CaSheetPdfMeta,
    rows: CaSheetRowComputed[],
    maxConfig: CaSheetMaxConfig
) {
    const doc = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4",
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const schoolTitle = (meta.schoolName || "MINARET SCHOOL").toUpperCase();
    const termLabel = TERM_LABELS[meta.term] || `TERM ${meta.term}`;
    const maxAct = getActivityMaxTotal(maxConfig);

    // Header
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.setTextColor(30, 58, 138); // Minaret Royal Blue
    doc.text(schoolTitle, pageWidth / 2, 10, { align: "center" });

    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text("C.A. SHEET (CONTINUOUS ASSESSMENT RECORD)", pageWidth / 2, 16, { align: "center" });

    // Metadata Row
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "bold");
    doc.text(`NAME OF TEACHER: `, 10, 23);
    doc.setFont("helvetica", "normal");
    doc.text(meta.teacherName || "______________________", 41, 23);

    doc.setFont("helvetica", "bold");
    doc.text(`SUBJECT: `, 155, 23);
    doc.setFont("helvetica", "normal");
    doc.text(
        meta.subjectCode ? `${meta.subjectName} (${meta.subjectCode})` : meta.subjectName,
        172,
        23
    );

    doc.setFont("helvetica", "bold");
    doc.text(`CLASS: `, 10, 28);
    doc.setFont("helvetica", "normal");
    doc.text(meta.className, 24, 28);

    doc.setFont("helvetica", "bold");
    doc.text(`TERM: `, 155, 28);
    doc.setFont("helvetica", "normal");
    doc.text(termLabel, 167, 28);

    doc.setFont("helvetica", "bold");
    doc.text(`YEAR: `, 232, 28);
    doc.setFont("helvetica", "normal");
    doc.text(meta.sessionName, 244, 28);

    const head: any[] = [
        [
            { content: "S/N", rowSpan: 2, styles: { valign: "middle" } },
            { content: "NAMES", rowSpan: 2, styles: { valign: "middle", halign: "left" } },
            { content: "QUIZ/\nORAL", styles: { halign: "center" } },
            { content: "PRAC-\nTICAL", styles: { halign: "center" } },
            { content: "CREAT.\n& PROJ", styles: { halign: "center" } },
            { content: "ATTEND-\nANCE", styles: { halign: "center" } },
            { content: "CLASS-WORK", colSpan: 4, styles: { halign: "center" } },
            { content: "ASSIGNMENT", colSpan: 4, styles: { halign: "center" } },
            { content: "NEAT-\nNESS", styles: { halign: "center" } },
            { content: "ATTI-\nTUDE", styles: { halign: "center" } },
            { content: "EXCUR-\nSION", styles: { halign: "center" } },
            { content: "FIELD\nTRIP", styles: { halign: "center" } },
            { content: "TOTAL", styles: { halign: "center" } },
            { content: "20%", styles: { halign: "center" } },
            { content: "1ST\nC.A.", styles: { halign: "center" } },
            { content: "2ND\nC.A.", styles: { halign: "center" } },
            { content: "40%", styles: { halign: "center" } },
            { content: "EXAM\n60%", styles: { halign: "center" } },
            { content: "100%", styles: { halign: "center" } },
            { content: "POS", rowSpan: 2, styles: { valign: "middle" } },
            { content: "REMARKS", rowSpan: 2, styles: { valign: "middle" } },
        ],
        [
            String(maxConfig.quiz),
            String(maxConfig.practical),
            String(maxConfig.creativity),
            String(maxConfig.attendance),
            String(maxConfig.cw1),
            String(maxConfig.cw2),
            String(maxConfig.cw3),
            String(maxConfig.cw4),
            String(maxConfig.ass1),
            String(maxConfig.ass2),
            String(maxConfig.ass3),
            String(maxConfig.ass4),
            String(maxConfig.neatness),
            String(maxConfig.attitude),
            String(maxConfig.excursion),
            String(maxConfig.fieldTrip),
            String(maxAct),
            "20",
            String(maxConfig.ca1),
            String(maxConfig.ca2),
            "40",
            String(maxConfig.exam60),
            "100",
        ],
    ];

    const body = rows.map((r, idx) => [
        String(idx + 1),
        r.studentName,
        fmt(r.quiz),
        fmt(r.practical),
        fmt(r.creativity),
        fmt(r.attendance),
        fmt(r.cw1),
        fmt(r.cw2),
        fmt(r.cw3),
        fmt(r.cw4),
        fmt(r.ass1),
        fmt(r.ass2),
        fmt(r.ass3),
        fmt(r.ass4),
        fmt(r.neatness),
        fmt(r.attitude),
        fmt(r.excursion),
        fmt(r.fieldTrip),
        fmt(r.activityTotal),
        fmt(r.activity20),
        fmt(r.ca1),
        fmt(r.ca2),
        fmt(r.totalCa40),
        fmt(r.exam60),
        fmt(r.total100),
        r.position === "—" ? "" : r.position,
        (r.remarks || r.autoRemark || "").slice(0, 14),
    ]);

    autoTable(doc, {
        startY: 32,
        head,
        body,
        theme: "grid",
        margin: { left: 8, right: 8, bottom: 12 },
        styles: {
            fontSize: 6.5,
            cellPadding: 1.1,
            halign: "center",
            valign: "middle",
            lineColor: [100, 116, 139],
            lineWidth: 0.15,
            textColor: [15, 23, 42],
        },
        headStyles: {
            fillColor: [30, 58, 138],
            textColor: [255, 255, 255],
            fontStyle: "bold",
            fontSize: 5.8,
        },
        columnStyles: {
            0: { cellWidth: 7 },
            1: { cellWidth: 38, halign: "left", fontStyle: "bold" },
            18: { fillColor: [239, 246, 255], fontStyle: "bold" },
            19: { fillColor: [219, 234, 254], fontStyle: "bold" },
            22: { fillColor: [219, 234, 254], fontStyle: "bold" },
            24: { fillColor: [191, 219, 254], fontStyle: "bold" },
            25: { cellWidth: 10, fontStyle: "bold" },
            26: { cellWidth: 18, halign: "left" },
        },
        didDrawPage: (data) => {
            const pageCount = doc.getNumberOfPages();
            doc.setFontSize(7);
            doc.setTextColor(100, 116, 139);
            doc.text(
                `Minaret School Digital C.A. Sheet · ${meta.className} · ${meta.subjectName} · Page ${data.pageNumber} of ${pageCount}`,
                pageWidth / 2,
                doc.internal.pageSize.getHeight() - 5,
                { align: "center" }
            );
        },
    });

    const safeClass = meta.className.replace(/[^A-Za-z0-9]+/g, "_");
    const safeSubj = meta.subjectName.replace(/[^A-Za-z0-9]+/g, "_");
    doc.save(`CA_Sheet_${safeClass}_${safeSubj}_Term${meta.term}.pdf`);
}
