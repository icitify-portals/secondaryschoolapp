"use client";

import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { resolveReportComments } from "@/lib/report-comments";
import { fetchImageAsDataUrl, drawPdfSignatureBlock } from "@/lib/pdf-signature-helper";

function unpackComment(raw: any): string {
    if (!raw) return "";
    const str = String(raw);
    if (str.trim().startsWith("{")) {
        try {
            const parsed = JSON.parse(str);
            return parsed.comment || "";
        } catch {
            return str;
        }
    }
    return str;
}

async function appendStudentReportPage(
    doc: jsPDF,
    st: any,
    opts: {
        mode: "term" | "session";
        term: string;
        sessionName: string;
        schoolName: string;
        groupName: string;
        showSubjectPosition: boolean;
        showClassPosition: boolean;
        signatories?: any;
    },
    isFirstPage: boolean
) {
    if (!isFirstPage) doc.addPage("a4", "portrait");

    const isSessionOrThird = opts.mode === "session" || opts.term === "3";
    const termTitle =
        opts.mode === "session"
            ? `ANNUAL SESSION PROGRESS REPORT — ${opts.sessionName}`
            : `${opts.term === "1" ? "FIRST" : opts.term === "2" ? "SECOND" : "THIRD (CUMULATIVE)"} TERM REPORT CARD — ${opts.sessionName}`;

    // Blue Header Banner
    doc.setFillColor(29, 78, 216); // blue-700
    doc.rect(0, 0, 210, 28, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text(opts.schoolName.toUpperCase(), 105, 12, { align: "center" });
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text(termTitle, 105, 20, { align: "center" });

    // Student Details Box
    doc.setTextColor(15, 23, 42);
    doc.setFillColor(239, 246, 255); // blue-50
    doc.roundedRect(14, 33, 182, 22, 2, 2, "F");
    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.text(`Student Name: ${st.student.name || "—"}`, 18, 40);
    doc.text(`Admission No: ${st.student.admissionNumber || st.student.matricNumber || "—"}`, 120, 40);
    doc.text(`Class Arm: ${opts.groupName}`, 18, 46);
    doc.text(`Gender: ${st.student.gender || "—"}`, 120, 46);

    const summaryMetric = isSessionOrThird
        ? `Cumulative Avg: ${st.cumulativeAverage}%  |  1st: ${st.term1Average ?? "—"}%  2nd: ${st.term2Average ?? "—"}%  3rd: ${st.term3Average ?? "—"}%`
        : `Term Total: ${st.termTotal}  |  Term Average: ${st.termAverage}%`;
    doc.text(summaryMetric, 18, 52);
    if (opts.showClassPosition) {
        doc.text(`Class Position: ${st.classPosition || "—"}`, 135, 52);
    }

    // Academic Table
    const headCols = isSessionOrThird
        ? [
              "Subject",
              "1st Term",
              "2nd Term",
              "3rd Term",
              "Cum. Avg",
              "Grade",
              ...(opts.showSubjectPosition ? ["Pos"] : []),
              "Remark",
          ]
        : [
              "Subject",
              "CA",
              "Exam",
              "Total (100)",
              "Class Avg",
              "Grade",
              ...(opts.showSubjectPosition ? ["Pos"] : []),
              "Remark",
          ];

    const bodyRows = (st.results || []).map((r: any) =>
        isSessionOrThird
            ? [
                  r.title,
                  r.term1Score ?? "—",
                  r.term2Score ?? "—",
                  r.term3Score ?? r.totalScore ?? "—",
                  r.cumulativeScore ?? r.totalScore ?? 0,
                  r.grade || "—",
                  ...(opts.showSubjectPosition ? [r.rankClass || "—"] : []),
                  r.remark || "—",
              ]
            : [
                  r.title,
                  r.caScore ?? 0,
                  r.examScore ?? 0,
                  r.totalScore ?? 0,
                  r.classAverage ?? "—",
                  r.grade || "—",
                  ...(opts.showSubjectPosition ? [r.rankClass || "—"] : []),
                  r.remark || "—",
              ]
    );

    autoTable(doc, {
        startY: 60,
        head: [headCols],
        body: bodyRows.length > 0 ? bodyRows : [["No subject scores recorded yet", "", "", "", "", "", ""]],
        theme: "grid",
        headStyles: { fillColor: [30, 58, 138], textColor: 255, fontSize: 8, fontStyle: "bold" },
        bodyStyles: { fontSize: 8, textColor: [15, 23, 42] },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        margin: { left: 14, right: 14 },
    });

    const afterTableY = (doc as any).lastAutoTable?.finalY ? (doc as any).lastAutoTable.finalY + 8 : 165;

    // Skills & Behaviours Snapshot
    const behaviors = st.behaviors || [];
    if (behaviors.length > 0 && afterTableY < 230) {
        autoTable(doc, {
            startY: afterTableY,
            head: [["Affective / Psychomotor Domain", "Category", "Rating (1-5)"]],
            body: behaviors.slice(0, 10).map((b: any) => [b.name, b.category, `${b.score} / 5`]),
            theme: "grid",
            headStyles: { fillColor: [37, 99, 235], textColor: 255, fontSize: 8 },
            bodyStyles: { fontSize: 7.5 },
            margin: { left: 14, right: 14 },
        });
    }

    const remarks = st.remarks || {};
    const avgScore = isSessionOrThird ? st.cumulativeAverage : st.termAverage;
    const resolved = resolveReportComments({
        averageScore: avgScore,
        classTeacherComment: remarks.classTeacherComment,
        headTeacherComment: remarks.headTeacherComment,
        isThirdTerm: isSessionOrThird,
    });
    const teacherComment =
        resolved.classTeacherComment ||
        "Shows steady engagement in classroom activities and maintains good conduct.";
    const headComment = resolved.principalComment;

    let remarksY = ((doc as any).lastAutoTable?.finalY || afterTableY) + 7;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.2);
    const teacherLines = doc.splitTextToSize(teacherComment, 174);
    const headLines = doc.splitTextToSize(headComment, 174);
    const boxHeight = Math.max(26, 14 + (teacherLines.length + headLines.length) * 4 + 8);

    if (remarksY + boxHeight + 14 > 282) {
        doc.addPage("a4", "portrait");
        remarksY = 18;
    }

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(148, 163, 184);
    doc.roundedRect(14, remarksY, 182, boxHeight, 2, 2, "FD");

    let textY = remarksY + 5.5;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.8);
    doc.setTextColor(30, 58, 138);
    doc.text("CLASS TEACHER'S COMMENT (Class Activities & General Behaviour):", 18, textY);
    textY += 4.2;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.2);
    doc.setTextColor(15, 23, 42);
    doc.text(teacherLines, 18, textY);
    textY += teacherLines.length * 4 + 3;

    doc.setDrawColor(226, 232, 240);
    doc.line(18, textY - 1.5, 192, textY - 1.5);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.8);
    doc.setTextColor(30, 58, 138);
    doc.text("PRINCIPAL / HEAD TEACHER'S COMMENT (Academic Performance):", 18, textY + 2);
    textY += 6.2;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.2);
    doc.setTextColor(15, 23, 42);
    doc.text(headLines, 18, textY);

    // Signatures & Per-Branch Stamp
    const sigs = opts.signatories || st.reportCardData?.signatories;
    const [teacherSigData, principalSigData, stampData] = await Promise.all([
        fetchImageAsDataUrl(sigs?.classTeacher?.signatureUrl),
        fetchImageAsDataUrl(sigs?.principal?.signatureUrl),
        fetchImageAsDataUrl(sigs?.schoolStampUrl),
    ]);
    const sigLineY = Math.min(276, remarksY + boxHeight + 18);
    drawPdfSignatureBlock(doc, {
        x: 16,
        y: sigLineY,
        width: 72,
        name: sigs?.classTeacher?.fullName || null,
        label: "Class Teacher's Signature & Date",
        signatureDataUrl: teacherSigData,
    });
    drawPdfSignatureBlock(doc, {
        x: 122,
        y: sigLineY,
        width: 72,
        name: sigs?.principal?.fullName || null,
        label: `${sigs?.principal?.officeTitle || "Principal"}'s Signature & Stamp`,
        signatureDataUrl: principalSigData,
        stampDataUrl: stampData,
    });

    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
        `Generated by ${opts.schoolName} Portal on ${new Date().toLocaleDateString()}`,
        105,
        288,
        { align: "center" }
    );
}

export async function downloadStudentReportPdf(
    st: any,
    collated: any,
    mode: "term" | "session"
) {
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    await appendStudentReportPage(
        doc,
        st,
        {
            mode,
            term: collated.term,
            sessionName: collated.sessionName,
            schoolName: collated.unit?.name || "Minaret School",
            groupName: collated.group?.name || "",
            showSubjectPosition: collated.curriculum?.showSubjectPosition !== false,
            showClassPosition: collated.curriculum?.showClassPosition !== false,
            signatories: collated.signatories || st.reportCardData?.signatories,
        },
        true
    );

    const safeName = String(st.student.name || "student").replace(/[^a-z0-9]+/gi, "_");
    const suffix = mode === "session" ? `Session_${collated.sessionName.replace("/", "-")}` : `Term${collated.term}_${collated.sessionName.replace("/", "-")}`;
    doc.save(`${safeName}_${suffix}_Report.pdf`);
}

export async function downloadAllClassReportCardsPdf(
    collated: any,
    mode: "term" | "session"
) {
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const studentsList = collated.students || [];
    for (let idx = 0; idx < studentsList.length; idx++) {
        await appendStudentReportPage(
            doc,
            studentsList[idx],
            {
                mode,
                term: collated.term,
                sessionName: collated.sessionName,
                schoolName: collated.unit?.name || "Minaret School",
                groupName: collated.group?.name || "",
                showSubjectPosition: collated.curriculum?.showSubjectPosition !== false,
                showClassPosition: collated.curriculum?.showClassPosition !== false,
                signatories: collated.signatories || studentsList[idx].reportCardData?.signatories,
            },
            idx === 0
        );
    }

    const grp = String(collated.group?.name || "Class").replace(/[^a-z0-9]+/gi, "_");
    const suffix = mode === "session" ? `Annual_${collated.sessionName.replace("/", "-")}` : `Term${collated.term}_${collated.sessionName.replace("/", "-")}`;
    doc.save(`${grp}_All_ReportCards_${suffix}.pdf`);
}

export function downloadClassBroadsheetPdf(
    collated: any,
    mode: "term" | "session"
) {
    const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    const isSessionOrThird = mode === "session" || collated.term === "3";
    const schoolName = collated.unit?.name || "Minaret School";
    const groupName = collated.group?.name || "Class";
    const showClassPos = collated.curriculum?.showClassPosition !== false;

    doc.setFillColor(29, 78, 216);
    doc.rect(0, 0, 297, 22, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text(
        `${schoolName.toUpperCase()} — ${groupName} ${
            mode === "session"
                ? `FULL SESSION BROADSHEET (${collated.sessionName})`
                : `TERM ${collated.term}${collated.term === "3" ? " CUMULATIVE" : ""} BROADSHEET (${collated.sessionName})`
        }`,
        148.5,
        13,
        { align: "center" }
    );

    const subjects = collated.subjects || [];
    const head = [
        "Student",
        ...subjects.map((s: any) => s.code),
        ...(isSessionOrThird
            ? ["1st Avg", "2nd Avg", "3rd Avg", "Cum. Avg"]
            : ["Total", "Avg %"]),
        ...(showClassPos ? ["Class Pos"] : []),
    ];

    const body = (collated.students || []).map((st: any) => [
        st.student.name,
        ...subjects.map((sub: any) => {
            const r = (st.results || []).find((x: any) => x.courseId === sub.id);
            const val = isSessionOrThird ? r?.cumulativeScore : r?.totalScore;
            return val !== undefined && val !== null ? val : "—";
        }),
        ...(isSessionOrThird
            ? [st.term1Average ?? "—", st.term2Average ?? "—", st.term3Average ?? "—", `${st.cumulativeAverage}%`]
            : [st.termTotal, `${st.termAverage}%`]),
        ...(showClassPos ? [st.classPosition] : []),
    ]);

    autoTable(doc, {
        startY: 28,
        head: [head],
        body,
        theme: "grid",
        headStyles: { fillColor: [30, 58, 138], textColor: 255, fontSize: 7.5 },
        bodyStyles: { fontSize: 7.5 },
        margin: { left: 10, right: 10 },
    });

    const grp = groupName.replace(/[^a-z0-9]+/gi, "_");
    const suffix = mode === "session" ? `Session_${collated.sessionName.replace("/", "-")}` : `Term${collated.term}_${collated.sessionName.replace("/", "-")}`;
    doc.save(`${grp}_Broadsheet_${suffix}.pdf`);
}
