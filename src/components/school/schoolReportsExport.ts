import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import { BusinessProfile } from '../../types';
import { saveFile, saveJsPdf, SaveFileResult } from '../../services/fileSaver';
import {
  ConsolidatedStudentRow,
  CustomAssessment,
  GradingScaleConfig,
  isCbcScale,
  resolveGrade,
  resolveNcdcIdentifier,
  scaleUsesPoints,
} from './schoolGradingUtils';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function safeSlug(text: string): string {
  return String(text || 'Report').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'Report';
}

function addSchoolHeader(doc: jsPDF, business: BusinessProfile, title: string, subtitle?: string): number {
  const pageW = doc.internal.pageSize.getWidth();
  let y = 15;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(14, 106, 51);
  doc.text(business.name || 'Briivu School', pageW / 2, y, { align: 'center' });
  y += 5.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(90, 90, 90);
  const contactLine = [business.address, business.phone, business.email].filter(Boolean).join(' · ');
  if (contactLine) {
    doc.text(contactLine, pageW / 2, y, { align: 'center' });
    y += 5;
  }
  doc.setDrawColor(14, 106, 51);
  doc.setLineWidth(0.5);
  doc.line(14, y, pageW - 14, y);
  y += 7;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(20, 20, 20);
  doc.text(title, pageW / 2, y, { align: 'center' });
  y += 5;
  if (subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(90, 90, 90);
    doc.text(subtitle, pageW / 2, y, { align: 'center' });
    y += 5.5;
  }
  return y;
}

function renderReportCardPage(
  doc: jsPDF,
  row: ConsolidatedStudentRow,
  totalRanked: number,
  business: BusinessProfile,
  termName: string,
  academicYear: string,
  weightedMode: boolean
): void {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const isNursery = Boolean(row.scale.numericOnly);
  const isCbc = isCbcScale(row.scale);
  const usesPoints = scaleUsesPoints(row.scale);

  let y = addSchoolHeader(
    doc,
    business,
    isNursery
      ? 'NURSERY PROGRESS REPORT CARD'
      : isCbc
      ? 'COMPETENCY-BASED ACADEMIC REPORT CARD'
      : 'FINAL TERM ACADEMIC REPORT CARD',
    `${academicYear ? `Academic Year ${academicYear} · ` : ''}${termName} · ${row.scale.name}`
  );

  y += 2;
  doc.setFontSize(9.5);
  doc.setTextColor(25, 25, 25);
  doc.setFont('helvetica', 'bold');
  doc.text(`Learner: ${row.student.title}`, 15, y);
  doc.text(`Term: ${termName}`, pageW - 15, y, { align: 'right' });
  y += 5.5;
  doc.setFont('helvetica', 'normal');
  doc.text(`Class: ${row.student.subtitle || '—'}`, 15, y);
  doc.text(`Academic Year: ${academicYear || '—'}`, pageW - 15, y, { align: 'right' });
  y += 5.5;
  doc.text(`Learner ID: ${row.student.codeOrRef || '—'}`, 15, y);
  doc.text(
    `Class Position: ${row.position ? `${row.position} of ${totalRanked}` : '—'}`,
    pageW - 15,
    y,
    { align: 'right' }
  );
  if (row.comment?.attendanceDays) {
    y += 5.5;
    doc.text(`Attendance: ${row.comment.attendanceDays}`, 15, y);
  }
  y += 8;

  // Table header
  doc.setFillColor(234, 246, 236);
  doc.rect(14, y - 4.8, pageW - 28, 7.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(14, 106, 51);
  doc.text('Subject', 16, y);
  doc.text('Assessments', 74, y, { align: 'center' });
  doc.text(isNursery ? 'Mark / 100' : 'Final (%)', 102, y, { align: 'center' });
  if (isNursery) {
    doc.text('Performance Remark', 128, y);
  } else if (!usesPoints) {
    doc.text('Grade', 122, y, { align: 'center' });
    doc.text(isCbc ? 'Achievement & Description' : 'Remark', 134, y);
  } else {
    doc.text('Grade', 126, y, { align: 'center' });
    doc.text('Pts', 142, y, { align: 'center' });
    doc.text('Remark', 154, y);
  }
  y += 7;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(30, 30, 30);

  const scoredSubjects = row.subjectResults.filter((sr) => sr.finalPercent !== null);
  for (const sr of scoredSubjects) {
    if (y > pageH - 58) {
      doc.addPage();
      y = 18;
    }
    const baseModeTag =
      sr.calculationMode === 'weighted' ? `${sr.assessmentCount} (W:${sr.weightCovered}%)` : `${sr.assessmentCount} avg`;
    const modeTag =
      isCbc && sr.topicScore03Avg !== null ? `${baseModeTag} · T:${sr.topicScore03Avg.toFixed(1)}/3` : baseModeTag;
    doc.text(sr.subject.slice(0, 28), 16, y);
    doc.text(modeTag, 74, y, { align: 'center' });
    doc.setFont('helvetica', 'bold');
    doc.text(`${(sr.finalPercent ?? 0).toFixed(1)}`, 102, y, { align: 'center' });
    if (isNursery) {
      doc.setFont('helvetica', 'normal');
      doc.text((sr.grade?.remark || '—').slice(0, 34), 128, y);
      doc.setDrawColor(232, 232, 232);
      doc.line(14, y + 2, pageW - 14, y + 2);
      y += 7;
    } else if (!usesPoints) {
      doc.text(sr.grade?.grade || '—', 122, y, { align: 'center' });
      const remarkText = sr.grade?.remark || '—';
      doc.setFont('helvetica', 'bold');
      doc.text(remarkText, 134, y);
      doc.setFont('helvetica', 'normal');
      let rowH = 7;
      if (isCbc && sr.grade?.descriptor) {
        doc.setFontSize(7.2);
        doc.setTextColor(85, 85, 85);
        const descLines = doc.splitTextToSize(sr.grade.descriptor, pageW - 148);
        doc.text(descLines, 134, y + 3.6);
        rowH = Math.max(7.5, 4.5 + descLines.length * 3.1);
        doc.setFontSize(8.8);
        doc.setTextColor(30, 30, 30);
      }
      doc.setDrawColor(232, 232, 232);
      doc.line(14, y + rowH - 4.5, pageW - 14, y + rowH - 4.5);
      y += rowH;
    } else {
      doc.text(sr.grade?.grade || '—', 126, y, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.text(String(sr.grade?.points ?? 0), 142, y, { align: 'center' });
      doc.text((sr.grade?.remark || '—').slice(0, 22), 154, y);
      doc.setDrawColor(232, 232, 232);
      doc.line(14, y + 2, pageW - 14, y + 2);
      y += 7;
    }
  }

  y += 3;
  doc.setFillColor(246, 249, 247);
  doc.rect(14, y - 4.5, pageW - 28, 12, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(20, 20, 20);
  doc.text(`Total: ${row.total.toFixed(1)} / ${row.maxTotal}`, 17, y);
  doc.text(`Average: ${row.average.toFixed(1)}%`, pageW / 2, y, { align: 'center' });
  doc.text(
    isNursery
      ? `Overall: ${row.overallGrade?.remark || '—'}`
      : !usesPoints
      ? `Overall: ${row.overallGrade?.grade || '—'} (${row.overallGrade?.remark || '—'})`
      : `Overall: ${row.overallGrade?.grade || '—'} (${row.totalPoints} pts)`,
    pageW - 17,
    y,
    { align: 'right' }
  );
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 100, 100);
  doc.text(
    `Calculation: ${weightedMode ? 'Weighted assessments' : 'Equal average'} · Scale: ${row.scale.name}`,
    17,
    y
  );
  y += 9;

  // Developmental Competencies (Nursery / Primary / Secondary)
  const comps = (row.comment?.competencies || []).filter((c) => c.area && (c.rating || c.comment));
  if (comps.length > 0) {
    if (y > pageH - 65) {
      doc.addPage();
      y = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(14, 106, 51);
    doc.text(isCbc ? 'NCDC GENERIC SKILLS & COMPETENCIES' : 'DEVELOPMENTAL COMPETENCIES & SKILLS', 15, y);
    y += 5.5;
    doc.setFontSize(8.5);
    doc.setTextColor(30, 30, 30);
    for (const c of comps) {
      doc.setFont('helvetica', 'bold');
      doc.text(c.area.slice(0, 36), 16, y);
      doc.setFont('helvetica', 'normal');
      doc.text(c.rating || '—', 92, y);
      if (c.comment) {
        doc.text(c.comment.slice(0, 42), 120, y);
      }
      doc.setDrawColor(235, 235, 235);
      doc.line(14, y + 1.8, pageW - 14, y + 1.8);
      y += 5.8;
    }
    y += 4;
  }

  // Comments
  if (y > pageH - 46) {
    doc.addPage();
    y = 18;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(25, 25, 25);
  doc.text('Class Teacher Comment:', 15, y);
  doc.setFont('helvetica', 'normal');
  const ctLines = doc.splitTextToSize(row.comment?.classTeacherComment || '_______________________________', pageW - 68);
  doc.text(ctLines, 58, y);
  y += Math.max(7, ctLines.length * 4.5 + 2);

  doc.setFont('helvetica', 'bold');
  doc.text('Head Teacher Comment:', 15, y);
  doc.setFont('helvetica', 'normal');
  const htLines = doc.splitTextToSize(row.comment?.headTeacherComment || '_______________________________', pageW - 68);
  doc.text(htLines, 58, y);
  y += Math.max(7, htLines.length * 4.5 + 2);

  if (row.comment?.conductRemark) {
    doc.setFont('helvetica', 'bold');
    doc.text('Conduct / Behaviour:', 15, y);
    doc.setFont('helvetica', 'normal');
    doc.text(row.comment.conductRemark, 58, y);
    y += 7;
  }

  y = Math.max(y + 12, pageH - 28);
  doc.setDrawColor(120, 120, 120);
  doc.line(16, y, 75, y);
  doc.line(pageW - 75, y, pageW - 16, y);
  y += 4.5;
  doc.setFontSize(8.2);
  doc.setTextColor(80, 80, 80);
  doc.text('Class Teacher Signature', 16, y);
  doc.text('Head Teacher Signature & Stamp', pageW - 16, y, { align: 'right' });

  // Grading key footer
  y += 6;
  doc.setFontSize(isCbc ? 6.6 : 7);
  doc.setTextColor(115, 115, 115);
  const keyText = row.scale.bands
    .map((b) =>
      isNursery
        ? `${b.minScore}–${b.maxScore}: ${b.remark}`
        : isCbc && b.descriptor
        ? `${b.grade} (${b.minScore}–${b.maxScore}%) ${b.remark}: ${b.descriptor}`
        : `${b.grade} (${b.minScore}–${b.maxScore}%): ${b.remark}`
    )
    .join(isCbc ? ' | ' : '  |  ');
  const keyLines = doc.splitTextToSize(keyText, pageW - 24);
  doc.text(keyLines, pageW / 2, y, { align: 'center' });
}

function renderIndividualAssessmentPage(
  doc: jsPDF,
  row: ConsolidatedStudentRow,
  assessments: CustomAssessment[],
  business: BusinessProfile,
  termName: string,
  academicYear: string
): void {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const isNursery = Boolean(row.scale.numericOnly);

  let y = addSchoolHeader(
    doc,
    business,
    'INDIVIDUAL ASSESSMENT REPORT',
    `${academicYear ? `Year ${academicYear} · ` : ''}${termName} · ${row.student.title}`
  );
  y += 1.5;
  doc.setFontSize(9.2);
  doc.setTextColor(30, 30, 30);
  doc.text(`Learner: ${row.student.title}`, 15, y);
  doc.text(`Class: ${row.student.subtitle || '—'}`, pageW - 15, y, { align: 'right' });
  y += 5.5;
  doc.text(`ID: ${row.student.codeOrRef || '—'}`, 15, y);
  doc.text(`Grading System: ${row.scale.name}`, pageW - 15, y, { align: 'right' });
  y += 8;

  // Table header
  doc.setFillColor(234, 246, 236);
  doc.rect(14, y - 4.5, pageW - 28, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(14, 106, 51);
  doc.text('Subject', 16, y);
  doc.text('Assessment', 49, y);
  doc.text('Category', 94, y);
  doc.text('Raw / Max', 124, y, { align: 'center' });
  doc.text('%', 142, y, { align: 'center' });
  doc.text('Wt%', 156, y, { align: 'center' });
  doc.text(isNursery ? 'Remark' : 'Grade / Remark', 165, y);
  y += 6.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(30, 30, 30);

  let printedAny = false;
  for (const sr of row.subjectResults) {
    const entries = assessments
      .map((a) => ({ assess: a, cell: sr.byAssessment[a.id] }))
      .filter((x) => Boolean(x.cell));
    if (entries.length === 0) continue;
    printedAny = true;

    for (const { assess, cell } of entries) {
      if (!cell) continue;
      if (y > pageH - 25) {
        doc.addPage();
        y = 18;
      }
      const band = resolveGrade(cell.percent, row.scale.bands);
      doc.text(sr.subject.slice(0, 18), 16, y);
      doc.text(assess.name.slice(0, 24), 49, y);
      doc.text(assess.category.slice(0, 16), 94, y);
      doc.text(`${cell.rawScore} / ${cell.maxMarks}`, 124, y, { align: 'center' });
      doc.text(`${cell.percent.toFixed(1)}`, 142, y, { align: 'center' });
      doc.text(cell.includedInFinal ? `${assess.contributionPercent || '—'}` : 'Diag', 156, y, { align: 'center' });
      doc.text(
        isNursery ? (band.remark || '—').slice(0, 20) : `${band.grade} · ${(band.remark || '').slice(0, 14)}`,
        165,
        y
      );
      doc.setDrawColor(235, 235, 235);
      doc.line(14, y + 1.8, pageW - 14, y + 1.8);
      y += 6;
    }

    // Subject summary row
    doc.setFont('helvetica', 'bold');
    doc.text(`${sr.subject} Final`, 16, y);
    doc.text(
      sr.finalPercent !== null ? `${sr.finalPercent.toFixed(1)}%` : '—',
      142,
      y,
      { align: 'center' }
    );
    const indivUsesPoints = scaleUsesPoints(row.scale);
    doc.text(
      isNursery
        ? sr.grade?.remark || '—'
        : !indivUsesPoints
        ? sr.grade
          ? `${sr.grade.grade} · ${sr.grade.remark}`
          : '—'
        : sr.grade
        ? `${sr.grade.grade} (${sr.grade.points} pt)`
        : '—',
      165,
      y
    );
    doc.setFont('helvetica', 'normal');
    y += 7;
  }

  if (!printedAny) {
    doc.text('No assessment marks recorded for this learner in the selected academic year and term.', 16, y);
  }
}

export async function downloadReportCardsPdf(params: {
  rows: ConsolidatedStudentRow[];
  business: BusinessProfile;
  termName: string;
  academicYear: string;
  weightedMode: boolean;
  filenameSuffix: string;
}): Promise<SaveFileResult> {
  const { rows, business, termName, academicYear, weightedMode, filenameSuffix } = params;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const totalRanked = rows.filter((r) => r.position > 0).length;
  rows.forEach((row, idx) => {
    if (idx > 0) doc.addPage();
    renderReportCardPage(doc, row, totalRanked, business, termName, academicYear, weightedMode);
  });
  return saveJsPdf(
    doc,
    `ReportCards_${safeSlug(filenameSuffix)}_${safeSlug(termName)}.pdf`,
    `${filenameSuffix} Report Cards`
  );
}

export async function downloadIndividualAssessmentsPdf(params: {
  rows: ConsolidatedStudentRow[];
  assessments: CustomAssessment[];
  business: BusinessProfile;
  termName: string;
  academicYear: string;
  filenameSuffix: string;
}): Promise<SaveFileResult> {
  const { rows, assessments, business, termName, academicYear, filenameSuffix } = params;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  rows.forEach((row, idx) => {
    if (idx > 0) doc.addPage();
    renderIndividualAssessmentPage(doc, row, assessments, business, termName, academicYear);
  });
  return saveJsPdf(
    doc,
    `AssessmentReport_${safeSlug(filenameSuffix)}_${safeSlug(termName)}.pdf`,
    `${filenameSuffix} Assessment Report`
  );
}

export async function downloadConsolidatedClassPdf(params: {
  rows: ConsolidatedStudentRow[];
  assessments: CustomAssessment[];
  business: BusinessProfile;
  classLabel: string;
  subjectLabel: string; // 'All Subjects' or single subject name
  termName: string;
  academicYear: string;
  weightedMode: boolean;
}): Promise<SaveFileResult> {
  const { rows, assessments, business, classLabel, subjectLabel, termName, academicYear, weightedMode } = params;
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const isAllSubjects = subjectLabel === 'All Subjects';

  let y = addSchoolHeader(
    doc,
    business,
    'CLASS CONSOLIDATED MARKS REPORT',
    `${classLabel} · ${subjectLabel} · ${academicYear ? `Year ${academicYear} · ` : ''}${termName} · ${weightedMode ? 'Weighted' : 'Equal Average'}`
  );
  y += 2;

  const usableW = pageW - 28;
  const nameColW = 54;
  const summaryColW = 58;
  const assessCols = isAllSubjects ? [] : assessments;
  const dynamicCols = isAllSubjects ? (rows[0]?.subjectResults || []).map((s) => s.subject) : assessCols.map((a) => `${a.name}${a.isDiagnostic ? ' (D)' : ''}`);
  const colCount = Math.max(1, dynamicCols.length);
  const colW = Math.min(28, Math.max(15, (usableW - nameColW - summaryColW) / colCount));

  const drawHeader = () => {
    doc.setFillColor(234, 246, 236);
    doc.rect(14, y - 4.5, usableW, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.3);
    doc.setTextColor(14, 106, 51);
    doc.text('#  Learner', 16, y);
    let x = 14 + nameColW;
    dynamicCols.forEach((lbl) => {
      if (x + colW > pageW - 14 - summaryColW) return;
      doc.text(lbl.slice(0, 10), x + colW / 2, y, { align: 'center' });
      x += colW;
    });
    const sumX = pageW - 14 - summaryColW;
    doc.text('Total', sumX + 12, y, { align: 'center' });
    doc.text('Avg %', sumX + 26, y, { align: 'center' });
    doc.text('Grade', sumX + 41, y, { align: 'center' });
    doc.text('Pos', sumX + 52, y, { align: 'center' });
    y += 7;
  };

  drawHeader();
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(30, 30, 30);

  for (const row of rows) {
    if (y > pageH - 18) {
      doc.addPage();
      y = 18;
      drawHeader();
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(30, 30, 30);
    }
    doc.text(`${row.position || '-'}  ${row.student.title}`.slice(0, 32), 16, y);
    let x = 14 + nameColW;

    if (isAllSubjects) {
      for (const sr of row.subjectResults) {
        if (x + colW > pageW - 14 - summaryColW) break;
        doc.text(sr.finalPercent !== null ? sr.finalPercent.toFixed(0) : '—', x + colW / 2, y, { align: 'center' });
        x += colW;
      }
    } else {
      const sr = row.subjectResults[0];
      for (const a of assessCols) {
        if (x + colW > pageW - 14 - summaryColW) break;
        const cell = sr?.byAssessment[a.id];
        doc.text(cell ? `${cell.rawScore}/${cell.maxMarks}` : '—', x + colW / 2, y, { align: 'center' });
        x += colW;
      }
    }

    const sumX = pageW - 14 - summaryColW;
    const isNursery = Boolean(row.scale.numericOnly);
    const subjRes = !isAllSubjects ? row.subjectResults[0] : null;
    const totalDisp = isAllSubjects ? row.total.toFixed(0) : subjRes?.finalPercent !== null && subjRes?.finalPercent !== undefined ? subjRes.finalPercent.toFixed(1) : '—';
    const avgDisp = isAllSubjects ? row.average.toFixed(1) : totalDisp;
    const gradeDisp = isAllSubjects
      ? isNursery
        ? (row.overallGrade?.remark || '—').slice(0, 8)
        : row.overallGrade?.grade || '—'
      : isNursery
      ? (subjRes?.grade?.remark || '—').slice(0, 8)
      : subjRes?.grade?.grade || '—';

    doc.setFont('helvetica', 'bold');
    doc.text(totalDisp, sumX + 12, y, { align: 'center' });
    doc.text(avgDisp, sumX + 26, y, { align: 'center' });
    doc.text(gradeDisp, sumX + 41, y, { align: 'center' });
    doc.text(row.position ? String(row.position) : '—', sumX + 52, y, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setDrawColor(235, 235, 235);
    doc.line(14, y + 2, pageW - 14, y + 2);
    y += 6.5;
  }

  return saveJsPdf(
    doc,
    `Consolidated_${safeSlug(classLabel)}_${safeSlug(subjectLabel)}_${safeSlug(termName)}.pdf`,
    `Consolidated Marks - ${classLabel}`
  );
}

export async function downloadConsolidatedExcel(params: {
  rows: ConsolidatedStudentRow[];
  assessments: CustomAssessment[];
  classLabel: string;
  subjectLabel: string;
  termName: string;
  academicYear: string;
  subjects: string[];
}): Promise<SaveFileResult> {
  const { rows, assessments, classLabel, subjectLabel, termName, academicYear, subjects } = params;
  const wb = XLSX.utils.book_new();

  const anyUsesPoints = rows.some((r) => scaleUsesPoints(r.scale));
  const anyIsCbc = rows.some((r) => isCbcScale(r.scale));

  // Sheet 1: Summary across all selected subjects
  const summaryData = rows.map((row) => {
    const usesPts = scaleUsesPoints(row.scale);
    const isCbc = isCbcScale(row.scale);
    const out: Record<string, string | number> = {
      Position: row.position || '',
      Learner: row.student.title,
      ID: row.student.codeOrRef || '',
      Class: row.student.subtitle || '',
      Level: row.educationLevel,
      'Grading Scale': row.scale.name,
    };
    for (const sr of row.subjectResults) {
      out[sr.subject] = sr.finalPercent !== null ? sr.finalPercent : '';
    }
    out['Total'] = row.total;
    out['Average (%)'] = row.average;
    out['Grade / Band'] = row.scale.numericOnly ? `${row.average.toFixed(0)}/100` : row.overallGrade?.grade || '';
    if (anyUsesPoints) {
      out['Points'] = usesPts ? row.totalPoints : '';
    }
    out['Remark'] = row.overallGrade?.remark || '';
    if (anyIsCbc) {
      out['Achievement Description'] = isCbc ? row.overallGrade?.descriptor || '' : '';
    }
    return out;
  });
  const wsSummary = XLSX.utils.json_to_sheet(summaryData);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

  // Additional per-subject sheet(s) showing every assessment column (incl. diagnostic)
  const targetSubjects = subjectLabel === 'All Subjects' ? subjects.slice(0, 15) : [subjectLabel];
  for (const subj of targetSubjects) {
    const sheetData = rows.map((row) => {
      const usesPts = scaleUsesPoints(row.scale);
      const isCbc = isCbcScale(row.scale);
      const sr = row.subjectResults.find((s) => s.subject.toLowerCase() === subj.toLowerCase());
      const out: Record<string, string | number> = {
        Position: row.position || '',
        Learner: row.student.title,
        ID: row.student.codeOrRef || '',
        Class: row.student.subtitle || '',
      };
      for (const a of assessments) {
        if (!a.allSubjects && !a.subjectNames.some((n) => n.toLowerCase() === subj.toLowerCase())) continue;
        const cell = sr?.byAssessment[a.id];
        const colName = `${a.name} (${a.maxMarks}${a.isDiagnostic ? ' Diag' : a.includeInFinal ? ` · ${a.contributionPercent}%` : ' Excl'})`;
        out[colName] = cell ? cell.rawScore : '';
      }
      out['Final (%)'] = sr?.finalPercent !== null && sr?.finalPercent !== undefined ? sr.finalPercent : '';
      if (anyIsCbc) {
        out['Topics Avg (0–3)'] =
          isCbc && sr?.topicScore03Avg !== null && sr?.topicScore03Avg !== undefined
            ? `${sr.topicScore03Avg.toFixed(1)}/3 (${resolveNcdcIdentifier(sr.topicScore03Avg).shortLabel})`
            : '';
      }
      out['Grade / Band'] = row.scale.numericOnly
        ? sr?.finalPercent !== null && sr?.finalPercent !== undefined
          ? `${sr.finalPercent.toFixed(0)}/100`
          : ''
        : sr?.grade?.grade || '';
      if (anyUsesPoints) {
        out['Points'] = usesPts ? sr?.grade?.points ?? '' : '';
      }
      out['Remark'] = sr?.grade?.remark || '';
      if (anyIsCbc) {
        out['Achievement Description'] = isCbc ? sr?.grade?.descriptor || '' : '';
      }
      return out;
    });
    const safeSheetName = subj.replace(/[\\/?*[\]:]/g, '').slice(0, 30) || 'Subject';
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sheetData), safeSheetName);
  }

  const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  return saveFile({
    data: buf,
    filename: `Consolidated_${safeSlug(classLabel)}_${safeSlug(academicYear || termName)}_${safeSlug(termName)}.xlsx`,
    mimeType: XLSX_MIME,
    title: `Consolidated Marks - ${classLabel}`,
  });
}

export async function downloadIndividualAssessmentsExcel(params: {
  rows: ConsolidatedStudentRow[];
  assessments: CustomAssessment[];
  termName: string;
  academicYear: string;
  filenameSuffix: string;
}): Promise<SaveFileResult> {
  const { rows, assessments, termName, academicYear, filenameSuffix } = params;
  const wb = XLSX.utils.book_new();
  const flatRows: Record<string, string | number>[] = [];
  for (const row of rows) {
    for (const sr of row.subjectResults) {
      for (const a of assessments) {
        const cell = sr.byAssessment[a.id];
        if (!cell) continue;
        const band = resolveGrade(cell.percent, row.scale.bands);
        flatRows.push({
          'Academic Year': academicYear || '',
          Term: termName,
          Learner: row.student.title,
          ID: row.student.codeOrRef || '',
          Class: row.student.subtitle || '',
          Subject: sr.subject,
          Assessment: a.name,
          Category: a.category,
          'Evidence Type': a.evidenceType || '',
          Date: cell.date || a.assessmentDate || '',
          'Raw Score': cell.rawScore,
          'Max Marks': cell.maxMarks,
          'Percent (%)': cell.percent,
          'Weight (%)': a.includeInFinal && !a.isDiagnostic ? a.contributionPercent : 0,
          'Weighted Contribution': cell.weightedContribution,
          'Included in Final': cell.includedInFinal ? 'Yes' : 'No (Diagnostic/Excluded)',
          'Grade / Band': row.scale.numericOnly ? `${cell.percent.toFixed(0)}/100` : band.grade,
          Remark: band.remark,
          'Actionable Feedback': cell.teacherRemark || '',
        });
      }
    }
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(flatRows), 'Assessment Details');
  const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  return saveFile({
    data: buf,
    filename: `AssessmentReport_${safeSlug(filenameSuffix)}_${safeSlug(termName)}.xlsx`,
    mimeType: XLSX_MIME,
    title: `${filenameSuffix} Assessment Report`,
  });
}

export async function downloadReportCardsExcel(params: {
  rows: ConsolidatedStudentRow[];
  termName: string;
  academicYear: string;
  filenameSuffix: string;
  scale?: GradingScaleConfig;
}): Promise<SaveFileResult> {
  const { rows, termName, academicYear, filenameSuffix } = params;
  const wb = XLSX.utils.book_new();
  const cards: Record<string, string | number>[] = [];
  const competencies: Record<string, string | number>[] = [];

  const anyUsesPoints = rows.some((r) => scaleUsesPoints(r.scale));
  const anyIsCbc = rows.some((r) => isCbcScale(r.scale));

  for (const row of rows) {
    const usesPts = scaleUsesPoints(row.scale);
    const isCbc = isCbcScale(row.scale);
    const base: Record<string, string | number> = {
      Position: row.position || '',
      Learner: row.student.title,
      ID: row.student.codeOrRef || '',
      Class: row.student.subtitle || '',
      Level: row.educationLevel,
      'Academic Year': academicYear || '',
      Term: termName,
      'Grading Scale': row.scale.name,
    };
    for (const sr of row.subjectResults) {
      if (sr.finalPercent === null) continue;
      const topicTag =
        isCbc && sr.topicScore03Avg !== null ? `, T:${sr.topicScore03Avg.toFixed(1)}/3` : '';
      base[sr.subject] = row.scale.numericOnly
        ? `${sr.finalPercent.toFixed(1)} (${sr.grade?.remark || ''})`
        : isCbc
        ? `${sr.finalPercent.toFixed(1)} (${sr.grade?.grade || ''} · ${sr.grade?.remark || ''}${topicTag})`
        : `${sr.finalPercent.toFixed(1)} (${sr.grade?.grade || ''})`;
    }
    base['Total'] = row.total;
    base['Max Total'] = row.maxTotal;
    base['Average (%)'] = row.average;
    base['Overall'] = row.scale.numericOnly
      ? row.overallGrade?.remark || ''
      : isCbc
      ? `${row.overallGrade?.grade || ''} · ${row.overallGrade?.remark || ''}`
      : row.overallGrade?.grade || '';
    if (anyUsesPoints) {
      base['Total Points'] = usesPts ? row.totalPoints : '';
    }
    if (anyIsCbc) {
      base['Achievement Description'] = isCbc ? row.overallGrade?.descriptor || '' : '';
    }
    base['Attendance'] = row.comment?.attendanceDays || '';
    base['Conduct'] = row.comment?.conductRemark || '';
    base['Class Teacher Comment'] = row.comment?.classTeacherComment || '';
    base['Head Teacher Comment'] = row.comment?.headTeacherComment || '';
    cards.push(base);

    for (const c of row.comment?.competencies || []) {
      if (!c.area) continue;
      competencies.push({
        Learner: row.student.title,
        Class: row.student.subtitle || '',
        Term: termName,
        'Competency Area': c.area,
        Rating: c.rating || '',
        Comment: c.comment || '',
      });
    }
  }

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(cards), 'Report Cards');
  if (competencies.length > 0) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(competencies), 'Competencies');
  }
  const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  return saveFile({
    data: buf,
    filename: `ReportCards_${safeSlug(filenameSuffix)}_${safeSlug(termName)}.xlsx`,
    mimeType: XLSX_MIME,
    title: `${filenameSuffix} Report Cards`,
  });
}
