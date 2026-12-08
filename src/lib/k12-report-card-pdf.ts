import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type { StudentReportSnapshot } from "@/actions/k12-result-governance";
import { getPerformancePrincipalComment } from "@/lib/report-comments";
import { fetchImageAsDataUrl, drawPdfSignatureBlock } from "@/lib/pdf-signature-helper";

async function renderReportPage(doc: jsPDF, r: StudentReportSnapshot, isFrozenPdf: boolean) {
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

    // Compact Attendance & Traits Strip (if recorded)
    let cursorY = ((doc as any).lastAutoTable?.finalY || 140) + 6;
    if (r.attendance && (r.attendance.daysOpen > 0 || r.attendance.daysPresent > 0)) {
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(203, 213, 225);
        doc.roundedRect(14, cursorY, pageWidth - 28, 10, 1.5, 1.5, "FD");
        doc.setFontSize(8);
        doc.setTextColor(30, 41, 59);
        doc.setFont("helvetica", "bold");
        const attText = `Attendance:  Days Opened: ${r.attendance.daysOpen}   |   Days Present: ${r.attendance.daysPresent}   |   Days Absent: ${r.attendance.daysAbsent}${
            r.attendance.nextTermStarts ? `   |   Next Term Begins: ${r.attendance.nextTermStarts}` : ""
        }`;
        doc.text(attText, 18, cursorY + 6.3);
        cursorY += 14;
    }

    if (r.behaviors && r.behaviors.length > 0 && cursorY < 205) {
        const half = Math.ceil(Math.min(r.behaviors.length, 10) / 2);
        const leftItems = r.behaviors.slice(0, half);
        const rightItems = r.behaviors.slice(half, half * 2);
        const traitRows = leftItems.map((left, i) => {
            const right = rightItems[i];
            return [
                left.name,
                `${left.score} / 5`,
                right ? right.name : "",
                right ? `${right.score} / 5` : "",
            ];
        });
        autoTable(doc, {
            startY: cursorY,
            head: [["Affective / Psychomotor Trait", "Rating", "Affective / Psychomotor Trait", "Rating"]],
            body: traitRows,
            theme: "grid",
            headStyles: { fillColor: [51, 65, 85], textColor: 255, fontSize: 7.5, fontStyle: "bold" },
            bodyStyles: { fontSize: 7.5, textColor: [30, 41, 59], cellPadding: 1.6 },
            columnStyles: {
                1: { cellWidth: 18, halign: "center", fontStyle: "bold" },
                3: { cellWidth: 18, halign: "center", fontStyle: "bold" },
            },
            margin: { left: 14, right: 14 },
        });
        cursorY = ((doc as any).lastAutoTable?.finalY || cursorY + 25) + 6;
    }

    // Official Remarks & Comments Box (Class Teacher + Principal)
    const teacherComment =
        (r.classTeacherComment || "").trim() ||
        "Shows steady engagement in classroom activities and maintains good conduct.";
    const principalComment =
        (r.principalComment || "").trim() ||
        getPerformancePrincipalComment(r.averageScore, r.term === 3);

    const maxTextWidth = pageWidth - 36;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    const teacherLines = doc.splitTextToSize(teacherComment, maxTextWidth);
    const principalLines = doc.splitTextToSize(principalComment, maxTextWidth);
    const boxHeight = Math.max(28, 14 + (teacherLines.length + principalLines.length) * 4.2 + 8);

    if (cursorY + boxHeight + 22 > doc.internal.pageSize.getHeight() - 12) {
        doc.addPage();
        cursorY = 18;
    }

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(148, 163, 184);
    doc.roundedRect(14, cursorY, pageWidth - 28, boxHeight, 2, 2, "FD");

    let textY = cursorY + 6;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(30, 58, 138);
    doc.text("CLASS TEACHER'S COMMENT (Class Activities & General Behaviour):", 18, textY);
    textY += 4.5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(teacherLines, 18, textY);
    textY += teacherLines.length * 4.2 + 3.5;

    doc.setDrawColor(226, 232, 240);
    doc.line(18, textY - 2, pageWidth - 18, textY - 2);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(30, 58, 138);
    doc.text("PRINCIPAL'S COMMENT (Academic Performance):", 18, textY + 2);
    textY += 6.5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(principalLines, 18, textY);

    // Signatures footer (pulling uploaded Class Teacher, Principal & Per-Branch Stamp)
    const [teacherSigData, principalSigData, stampData] = await Promise.all([
        fetchImageAsDataUrl(r.signatories?.classTeacher?.signatureUrl),
        fetchImageAsDataUrl(r.signatories?.principal?.signatureUrl),
        fetchImageAsDataUrl(r.signatories?.schoolStampUrl),
    ]);

    const finalY = Math.min(doc.internal.pageSize.getHeight() - 22, cursorY + boxHeight + 20);
    drawPdfSignatureBlock(doc, {
        x: 16,
        y: finalY,
        width: 72,
        name: r.signatories?.classTeacher?.fullName || null,
        label: "Class Teacher's Signature & Date",
        signatureDataUrl: teacherSigData,
    });
    drawPdfSignatureBlock(doc, {
        x: pageWidth - 88,
        y: finalY,
        width: 72,
        name: r.signatories?.principal?.fullName || null,
        label: `${r.signatories?.principal?.officeTitle || "Principal"}'s Signature & Stamp`,
        signatureDataUrl: principalSigData,
        stampDataUrl: stampData,
    });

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

export async function downloadSingleStudentReportPdf(report: StudentReportSnapshot, isFrozenPdf: boolean) {
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    await renderReportPage(doc, report, isFrozenPdf);
    const safeName = `${report.matricNumber || report.studentName}_Term${report.term}_Report.pdf`.replace(/[^a-zA-Z0-9._-]/g, "_");
    doc.save(safeName);
}

export async function downloadClassReportsPdfPacket(reports: StudentReportSnapshot[], className: string, term: number, isFrozenPdf: boolean) {
    if (!reports || reports.length === 0) return;
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    for (let idx = 0; idx < reports.length; idx++) {
        if (idx > 0) doc.addPage();
        await renderReportPage(doc, reports[idx], isFrozenPdf);
    }
    const safeName = `${className}_Term${term}_All_Report_Cards.pdf`.replace(/[^a-zA-Z0-9._-]/g, "_");
    doc.save(safeName);
}
