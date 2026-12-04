import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type { StudentReportSnapshot } from "@/actions/k12-result-governance";

function renderReportPage(doc: jsPDF, r: StudentReportSnapshot, isFrozenPdf: boolean) {
    const pageWidth = doc.internal.pageSize.getWidth();

    // Header banner
    doc.setFillColor(29, 78, 216);
    doc.rect(0, 0, pageWidth, 32, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text((r.branchName || "MINARET SCHOOL").toUpperCase(), pageWidth / 2, 12, { align: "center" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(r.branchMotto || "Knowledge, Discipline & Excellence", pageWidth / 2, 18.5, { align: "center" });
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text(
        `OFFICIAL TERMINAL REPORT CARD  |  ${r.sessionName} SESSION  |  TERM ${r.term}`,
        pageWidth / 2,
        26.5,
        { align: "center" }
    );

    // Student Biodata Box
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(14, 37, pageWidth - 28, 24, 2, 2, "FD");
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(9);

    doc.setFont("helvetica", "bold");
    doc.text("Student Name:", 18, 44);
    doc.setFont("helvetica", "normal");
    doc.text(r.studentName || "-", 46, 44);

    doc.setFont("helvetica", "bold");
    doc.text("Admission No.:", 120, 44);
    doc.setFont("helvetica", "normal");
    doc.text(r.matricNumber || "-", 148, 44);

    doc.setFont("helvetica", "bold");
    doc.text("Class Arm:", 18, 51);
    doc.setFont("helvetica", "normal");
    doc.text(r.classArm || "-", 46, 51);

    doc.setFont("helvetica", "bold");
    doc.text("Class Position:", 120, 51);
    doc.setFont("helvetica", "normal");
    doc.text(`${r.classPosition} out of ${r.classSize}`, 148, 51);

    doc.setFont("helvetica", "bold");
    doc.text("Total / Average:", 18, 58);
    doc.setFont("helvetica", "normal");
    doc.text(`${r.totalScore.toFixed(1)}  (${r.averageScore.toFixed(1)}% across ${r.subjectsCount} subjects)`, 46, 58);

    doc.setFont("helvetica", "bold");
    doc.text("Record Status:", 120, 58);
    doc.setTextColor(isFrozenPdf ? 22 : 180, isFrozenPdf ? 101 : 83, isFrozenPdf ? 52 : 9);
    doc.text(isFrozenPdf ? "OFFICIAL LOCKED PDF" : "DRAFT / NORMAL", 148, 58);

    // Subjects Table
    autoTable(doc, {
        startY: 66,
        head: [["#", "Subject", "Code", "C.A. (40)", "Exam (60)", "Total (100)", "Grade", "Pos.", "Remark"]],
        body:
            r.subjects.length > 0
                ? r.subjects.map((s, idx) => [
                      String(idx + 1),
                      s.courseName,
                      s.courseCode,
                      s.caScore.toFixed(1),
                      s.examScore.toFixed(1),
                      s.totalScore.toFixed(1),
                      s.grade,
                      s.position,
                      s.remark,
                  ])
                : [["-", "No subject scores recorded for this term yet.", "-", "-", "-", "-", "-", "-", "-"]],
        theme: "grid",
        headStyles: { fillColor: [30, 58, 138], textColor: 255, fontSize: 8, fontStyle: "bold" },
        bodyStyles: { fontSize: 8, textColor: [30, 41, 59], cellPadding: 2.2 },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        columnStyles: {
            0: { cellWidth: 8, halign: "center" },
            3: { cellWidth: 16, halign: "center" },
            4: { cellWidth: 17, halign: "center" },
            5: { cellWidth: 18, halign: "center", fontStyle: "bold" },
            6: { cellWidth: 13, halign: "center", fontStyle: "bold" },
            7: { cellWidth: 13, halign: "center" },
        },
        margin: { left: 14, right: 14 },
    });

    // Signatures footer
    const finalY = Math.min(255, (doc as any).lastAutoTable.finalY + 14);
    doc.setTextColor(51, 65, 85);
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "bold");
    doc.text("Class Teacher's Signature & Date: _________________________", 14, finalY);
    doc.text("Principal's Signature & Stamp: _________________________", 115, finalY);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
        `Generated via ${r.branchName} Portal  |  ${isFrozenPdf ? "Immutable Official PDF Snapshot" : "Live Draft Preview"}`,
        pageWidth / 2,
        doc.internal.pageSize.getHeight() - 8,
        { align: "center" }
    );
}

export function downloadSingleStudentReportPdf(report: StudentReportSnapshot, isFrozenPdf: boolean) {
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    renderReportPage(doc, report, isFrozenPdf);
    const safeName = `${report.matricNumber || report.studentName}_Term${report.term}_Report.pdf`.replace(/[^a-zA-Z0-9._-]/g, "_");
    doc.save(safeName);
}

export function downloadClassReportsPdfPacket(reports: StudentReportSnapshot[], className: string, term: number, isFrozenPdf: boolean) {
    if (!reports || reports.length === 0) return;
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    reports.forEach((r, idx) => {
        if (idx > 0) doc.addPage();
        renderReportPage(doc, r, isFrozenPdf);
    });
    const safeName = `${className}_Term${term}_All_Report_Cards.pdf`.replace(/[^a-zA-Z0-9._-]/g, "_");
    doc.save(safeName);
}
