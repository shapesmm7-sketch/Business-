import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import { BusinessProfile } from '../../types';
import { BluetoothPrinterService } from '../../services/bluetoothPrinterService';
import { StorageService } from '../../services/storage';
import { saveFile, saveJsPdf, SaveFileResult } from '../../services/fileSaver';
import {
  ConsolidatedStudentRow,
  CustomAssessment,
  GradingScaleConfig,
  computeReportGrandTotals,
  computeSubjectExamTotals,
  filterAssessmentsForReportBreakdown,
  formatCleanNumber,
  formatFinalMark,
  formatPlainMarkValue,
  formatRawMark,
  formatReportScaleLabel,
  getReportExamColumns,
  groupReportCardAssessments,
  isCbcScale,
  resolveGrade,
  resolveNcdcIdentifier,
  scaleUsesPoints,
  shortExamColumnLabel,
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
  weightedMode: boolean,
  reportCardAssessments?: CustomAssessment[],
  examColumnsAssessments?: CustomAssessment[]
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
      ? 'PROGRESS REPORT'
      : isCbc
      ? 'COMPETENCY-BASED LEARNER REPORT CARD'
      : 'ACADEMIC REPORT CARD',
    `${academicYear ? `Academic Year ${academicYear} · ` : ''}${termName}`
  );

  y += 1.5;
  const infoBoxTop = y - 4;
  const infoRows = row.comment?.attendanceDays ? 4 : 3;
  const infoBoxH = infoRows * 5.4 + 3.5;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(220, 228, 223);
  doc.roundedRect(14, infoBoxTop, pageW - 28, infoBoxH, 2, 2, 'FD');

  doc.setFontSize(9.2);
  doc.setTextColor(25, 25, 25);
  doc.setFont('helvetica', 'bold');
  doc.text(`Learner: ${row.student.title}`, 17, y);
  doc.text(`Term: ${termName}`, pageW - 17, y, { align: 'right' });
  y += 5.4;
  doc.setFont('helvetica', 'normal');
  doc.text(`Class: ${row.student.subtitle || '—'}`, 17, y);
  doc.text(`Academic Year: ${academicYear || '—'}`, pageW - 17, y, { align: 'right' });
  y += 5.4;
  doc.text(`Learner ID: ${row.student.codeOrRef || '—'}`, 17, y);
  const safeTotalRanked = Math.max(totalRanked, row.position || 0);
  doc.text(
    `Class Position: ${row.position ? `${row.position} of ${safeTotalRanked}` : '—'}`,
    pageW - 17,
    y,
    { align: 'right' }
  );
  if (row.comment?.attendanceDays) {
    y += 5.4;
    doc.text(`Attendance: ${row.comment.attendanceDays}`, 17, y);
  }
  y += 8.5;

  const scoredSubjects = row.subjectResults.filter((sr) => sr.finalPercent !== null);
  const examCols = getReportExamColumns(row, examColumnsAssessments ?? reportCardAssessments);
  const showExamCols = examCols.length >= 2;
  const grandTotalsRaw = showExamCols ? computeReportGrandTotals(scoredSubjects, examCols) : null;
  const grandTotals = grandTotalsRaw && grandTotalsRaw.maxTotal > 0 ? grandTotalsRaw : null;
  const anyLinkedAssess = !showExamCols && scoredSubjects.some((sr) => sr.linkedAssessmentCount > 0);
  const anyHasTopic03 = isCbc && scoredSubjects.some((sr) => sr.topicScore03Avg !== null);

  const tableLeft = 14;
  const tableRight = pageW - 14;
  const tableW = tableRight - tableLeft;

  const examFontSize = examCols.length >= 5 ? 6.8 : examCols.length >= 4 ? 7.2 : showExamCols ? 7.6 : 8.8;
  const remarkMinW = isCbc ? 38 : isNursery ? 32 : 24;
  const totalW = showExamCols ? 14 : 0;
  const finalW = showExamCols ? 13 : 20;
  const gradeW = isNursery ? 0 : 11;
  const ptsW = usesPoints ? 9 : 0;
  const aoiW = anyHasTopic03 ? 12 : 0;
  const subjW = showExamCols
    ? examCols.length >= 5
      ? 28
      : examCols.length >= 4
      ? 32
      : 38
    : 60;
  const availForExams = showExamCols
    ? Math.max(24, tableW - subjW - aoiW - totalW - finalW - gradeW - ptsW - remarkMinW)
    : 0;
  const examLabels = examCols.map((col) => shortExamColumnLabel(col.name));
  const examWeights = examLabels.map((lbl) => Math.max(10, lbl.length * 1.4 + 4));
  const totalExamWeight = examWeights.reduce((s, w) => s + w, 0) || 1;
  const examColWidths = showExamCols
    ? examWeights.map((w) => (w / totalExamWeight) * availForExams)
    : [];
  const examXs: number[] = [];
  if (showExamCols) {
    let cursor = tableLeft + subjW;
    for (const cw of examColWidths) {
      examXs.push(cursor + cw / 2);
      cursor += cw;
    }
  }

  const assessX = 76;
  const aoiX = showExamCols
    ? tableLeft + subjW + availForExams + aoiW / 2
    : anyLinkedAssess
    ? 97
    : 82;
  const totalX = showExamCols ? tableLeft + subjW + availForExams + aoiW + totalW / 2 : 0;
  const markX = showExamCols
    ? tableLeft + subjW + availForExams + aoiW + totalW + finalW / 2
    : isNursery
    ? anyLinkedAssess
      ? 110
      : 94
    : isCbc
    ? anyLinkedAssess && anyHasTopic03
      ? 114
      : anyLinkedAssess || anyHasTopic03
      ? 103
      : 86
    : anyLinkedAssess
    ? 103
    : 86;
  const gradeX = showExamCols ? markX + finalW / 2 + gradeW / 2 : markX + 20;
  const ptsX = showExamCols ? gradeX + gradeW / 2 + ptsW / 2 : gradeX + 15;
  const remarkX = showExamCols
    ? isNursery
      ? markX + finalW / 2 + 2
      : usesPoints
      ? ptsX + ptsW / 2 + 2
      : gradeX + gradeW / 2 + 2
    : isNursery
    ? markX + 24
    : usesPoints
    ? ptsX + 12
    : gradeX + 13;

  // Table header
  doc.setFillColor(234, 246, 236);
  doc.rect(tableLeft, y - 4.8, tableW, 7.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(showExamCols ? examFontSize : 8.8);
  doc.setTextColor(14, 106, 51);
  doc.text('Subject', 16, y);
  if (showExamCols) {
    examLabels.forEach((lbl, idx) => {
      doc.text(lbl, examXs[idx], y, { align: 'center' });
    });
  }
  if (anyLinkedAssess) {
    doc.text('Assess', assessX, y, { align: 'center' });
  }
  if (anyHasTopic03) {
    doc.text('AoI /3', aoiX, y, { align: 'center' });
  }
  if (showExamCols) {
    doc.text('Total', totalX, y, { align: 'center' });
  }
  doc.text(showExamCols ? 'Avg' : 'Mark', markX, y, { align: 'center' });
  if (isNursery) {
    doc.text(showExamCols ? 'Remark' : 'Performance Remark', remarkX, y);
  } else if (!usesPoints) {
    doc.text('Grade', gradeX, y, { align: 'center' });
    doc.text(isCbc ? 'Achievement & Descriptor' : 'Remark', remarkX, y);
  } else {
    doc.text('Grade', gradeX, y, { align: 'center' });
    doc.text('Pts', ptsX, y, { align: 'center' });
    doc.text('Remark', remarkX, y);
  }
  y += 7;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(showExamCols ? examFontSize : 8.8);
  doc.setTextColor(30, 30, 30);

  const maxSubjChars = showExamCols ? (examCols.length >= 5 ? 14 : 18) : 30;
  const maxRemarkChars = showExamCols ? 16 : 34;

  for (const sr of scoredSubjects) {
    if (y > pageH - 58) {
      doc.addPage();
      y = 18;
    }
    doc.text(sr.subject.slice(0, maxSubjChars), 16, y);
    if (showExamCols) {
      examCols.forEach((col, idx) => {
        const cell = sr.byAssessment[col.id];
        const cellText = cell ? formatPlainMarkValue(cell.rawScore, cell.maxMarks) : '—';
        doc.text(cellText, examXs[idx], y, { align: 'center' });
      });
    }
    if (anyLinkedAssess) {
      const assessTag =
        sr.linkedAssessmentCount > 0
          ? sr.calculationMode === 'weighted'
            ? `${sr.linkedAssessmentCount} (${sr.weightCovered}%)`
            : String(sr.linkedAssessmentCount)
          : '—';
      doc.text(assessTag, assessX, y, { align: 'center' });
    }
    if (anyHasTopic03) {
      doc.text(sr.topicScore03Avg !== null ? sr.topicScore03Avg.toFixed(1) : '—', aoiX, y, {
        align: 'center',
      });
    }
    if (showExamCols) {
      const st = computeSubjectExamTotals(sr, examCols);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(14, 106, 51);
      doc.text(st.hasAny ? formatCleanNumber(st.total) : '—', totalX, y, { align: 'center' });
      doc.setTextColor(30, 30, 30);
    }
    doc.setFont('helvetica', 'bold');
    const markText =
      sr.finalPercent !== null
        ? formatPlainMarkValue(sr.displayRawScore ?? sr.finalPercent, sr.displayMaxMarks)
        : formatFinalMark(sr);
    doc.text(markText, markX, y, { align: 'center' });
    if (isNursery) {
      doc.setFont('helvetica', 'normal');
      doc.text((sr.grade?.remark || '—').slice(0, showExamCols ? maxRemarkChars : 42), remarkX, y);
      doc.setDrawColor(232, 232, 232);
      doc.line(tableLeft, y + 2, tableRight, y + 2);
      y += 7;
    } else if (!usesPoints) {
      doc.text(sr.grade?.grade || '—', gradeX, y, { align: 'center' });
      const remarkText = (sr.grade?.remark || '—').slice(0, showExamCols ? maxRemarkChars : 32);
      doc.setFont('helvetica', 'bold');
      doc.text(remarkText, remarkX, y);
      doc.setFont('helvetica', 'normal');
      let rowH = 7;
      if (isCbc && sr.grade?.descriptor) {
        doc.setFontSize(6.6);
        doc.setTextColor(85, 85, 85);
        const descLines = doc.splitTextToSize(sr.grade.descriptor, Math.max(20, tableRight - remarkX - 1));
        doc.text(descLines, remarkX, y + 3.4);
        rowH = Math.max(7.5, 4.4 + descLines.length * 2.9);
        doc.setFontSize(showExamCols ? examFontSize : 8.8);
        doc.setTextColor(30, 30, 30);
      }
      doc.setDrawColor(232, 232, 232);
      doc.line(tableLeft, y + rowH - 4.5, tableRight, y + rowH - 4.5);
      y += rowH;
    } else {
      doc.text(sr.grade?.grade || '—', gradeX, y, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.text(String(sr.grade?.points ?? 0), ptsX, y, { align: 'center' });
      doc.text((sr.grade?.remark || '—').slice(0, showExamCols ? maxRemarkChars : 30), remarkX, y);
      doc.setDrawColor(232, 232, 232);
      doc.line(tableLeft, y + 2, tableRight, y + 2);
      y += 7;
    }
  }

  y += 3;
  doc.setFillColor(244, 249, 245);
  doc.setDrawColor(209, 231, 213);
  doc.roundedRect(14, y - 4.8, pageW - 28, 9, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(20, 20, 20);
  doc.text(
    grandTotals
      ? `Total: ${formatCleanNumber(grandTotals.total)} / ${formatCleanNumber(grandTotals.maxTotal)}`
      : `Total: ${formatCleanNumber(row.total)} / ${row.maxTotal}`,
    17,
    y + 0.5
  );
  doc.text(
    isNursery
      ? `Average: ${formatCleanNumber(row.average)}`
      : `Average: ${formatCleanNumber(row.average)}%`,
    pageW / 2,
    y + 0.5,
    { align: 'center' }
  );
  doc.setTextColor(14, 106, 51);
  doc.text(
    isNursery
      ? `Overall: ${row.overallGrade?.remark || '—'}`
      : !usesPoints
      ? `Overall: ${row.overallGrade?.grade || '—'} · ${row.overallGrade?.remark || '—'}`
      : `Overall: ${row.overallGrade?.grade || '—'} (${row.totalPoints} pts)`,
    pageW - 17,
    y + 0.5,
    { align: 'right' }
  );
  doc.setTextColor(20, 20, 20);
  y += 10.5;

  // Separate section: Assessment Breakdown (A–E/CBC scales or when user added custom assessments)
  const selectedAssessList = filterAssessmentsForReportBreakdown(
    reportCardAssessments,
    row.scale,
    examColumnsAssessments ?? reportCardAssessments
  );
  const groupedPeriods = groupReportCardAssessments(selectedAssessList);
  const periodsWithMarks = groupedPeriods
    .map((group) => ({
      ...group,
      categories: group.categories
        .map((cat) => ({
          ...cat,
          rows: cat.assessments.flatMap((assess) =>
            row.subjectResults
              .map((sr) => ({ sr, assess, cell: sr.byAssessment[assess.id] }))
              .filter((x) => Boolean(x.cell) && Number.isFinite(x.cell?.rawScore))
          ),
        }))
        .filter((cat) => cat.rows.length > 0),
    }))
    .filter((g) => g.categories.length > 0);

  if (periodsWithMarks.length > 0) {
    if (y > pageH - 48) {
      doc.addPage();
      y = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(14, 106, 51);
    doc.text('ASSESSMENT BREAKDOWN', 15, y);
    y += 4.5;

    const showPeriodHeaders = periodsWithMarks.length > 1;
    for (const period of periodsWithMarks) {
      if (showPeriodHeaders) {
        if (y > pageH - 34) {
          doc.addPage();
          y = 18;
        }
        doc.setFillColor(240, 244, 248);
        doc.rect(14, y - 3.6, pageW - 28, 5.4, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(30, 41, 59);
        doc.text(period.periodLabel.toUpperCase(), 16, y);
        y += 5;
      }

      for (const cat of period.categories) {
        if (y > pageH - 26) {
          doc.addPage();
          y = 18;
        }
        const distinctNames = new Set(cat.rows.map((r) => r.assess.name.trim().toLowerCase()));
        const showCategoryLabel =
          distinctNames.size > 1 || !distinctNames.has(cat.category.trim().toLowerCase());
        if (showCategoryLabel) {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.8);
          doc.setTextColor(14, 106, 51);
          doc.text(cat.category, 16, y);
          y += 4;
        }

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.3);
        doc.setTextColor(90, 90, 90);
        doc.text('Subject', 16, y);
        doc.text('Assessment', 54, y);
        doc.text('Mark', 120, y, { align: 'center' });
        doc.text(isCbc ? 'Achievement' : 'Remark', 138, y);
        doc.setDrawColor(210, 220, 215);
        doc.line(14, y + 1.2, pageW - 14, y + 1.2);
        y += 4.3;

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.6);
        doc.setTextColor(30, 30, 30);

        for (const { sr, assess, cell } of cat.rows) {
          if (!cell) continue;
          const is03 = isCbc && (assess.scoringMode === 'ncdc_0_3' || assess.maxMarks === 3);
          const ncdcBand = is03 ? resolveNcdcIdentifier(cell.rawScore) : null;
          const cellBand = resolveGrade(cell.percent, row.scale.bands);
          const ev = cell.evidenceTypeOverride || assess.evidenceType || '';
          const metaParts: string[] = [];
          if (isCbc) {
            if (assess.subjectTopic) metaParts.push(`Topic: ${assess.subjectTopic}`);
            if (assess.topicCompetency) metaParts.push(`Competency: ${assess.topicCompetency}`);
            if (assess.learningOutcomes && assess.learningOutcomes.length > 0) {
              const ach = cell.achievedOutcomes?.length ?? 0;
              metaParts.push(`Outcomes: ${ach}/${assess.learningOutcomes.length}`);
            }
            if (ev) metaParts.push(`Evidence: ${ev}`);
          }
          if (cell.teacherRemark) metaParts.push(`Note: ${cell.teacherRemark}`);
          const detailLine = metaParts.join(' · ');
          const detailLines = detailLine ? doc.splitTextToSize(detailLine, pageW - 72) : [];
          const neededH = 5 + detailLines.length * 3.1;
          if (y + neededH > pageH - 22) {
            doc.addPage();
            y = 18;
          }

          doc.text(sr.subject.slice(0, 22), 16, y);
          doc.text(assess.name.slice(0, 34), 54, y);
          doc.setFont('helvetica', 'bold');
          doc.text(formatRawMark(cell.rawScore, cell.maxMarks), 120, y, { align: 'center' });
          doc.setFont('helvetica', 'normal');
          const resultLabel = ncdcBand
            ? `${ncdcBand.score}/3 · ${ncdcBand.label}`
            : isNursery
            ? cellBand.remark
            : `${cellBand.grade} · ${cellBand.remark}`;
          doc.text(resultLabel.slice(0, 42), 138, y);
          if (detailLines.length > 0) {
            doc.setFontSize(6.7);
            doc.setTextColor(90, 95, 105);
            doc.text(detailLines, 54, y + 3.2);
            doc.setFontSize(7.6);
            doc.setTextColor(30, 30, 30);
          }
          doc.setDrawColor(238, 238, 238);
          doc.line(14, y + neededH - 3.2, pageW - 14, y + neededH - 3.2);
          y += neededH;
        }
        y += 2;
      }
      y += 1;
    }
    y += 2;
  }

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
  const isCbc = isCbcScale(row.scale);

  let y = addSchoolHeader(
    doc,
    business,
    isCbc ? 'INTERNAL CBC PROGRESS & ASSESSMENT REPORT' : 'INDIVIDUAL ASSESSMENT REPORT',
    `${academicYear ? `Year ${academicYear} · ` : ''}${termName} · ${row.student.title}`
  );
  y += 1.5;
  doc.setFontSize(9.2);
  doc.setTextColor(30, 30, 30);
  doc.text(`Learner: ${row.student.title}`, 15, y);
  doc.text(`Class: ${row.student.subtitle || '—'}`, pageW - 15, y, { align: 'right' });
  y += 5.5;
  doc.text(`ID: ${row.student.codeOrRef || '—'}`, 15, y);
  doc.text(`Grading System: ${formatReportScaleLabel(row.scale)}`, pageW - 15, y, { align: 'right' });
  y += 8;

  // Table header
  doc.setFillColor(234, 246, 236);
  doc.rect(14, y - 4.5, pageW - 28, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(14, 106, 51);
  doc.text('Subject', 16, y);
  doc.text('Assessment', 46, y);
  doc.text('Category', 92, y);
  doc.text('Mark / Max', 130, y, { align: 'center' });
  doc.text('Wt%', 150, y, { align: 'center' });
  doc.text(isNursery ? 'Remark' : isCbc ? 'Achievement / Remark' : 'Grade / Remark', 161, y);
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
      const is03 = isCbc && (assess.scoringMode === 'ncdc_0_3' || assess.maxMarks === 3);
      const ncdcBand = is03 ? resolveNcdcIdentifier(cell.rawScore) : null;
      const ev = cell.evidenceTypeOverride || assess.evidenceType || '';
      const detailParts: string[] = [];
      if (isCbc) {
        if (assess.subjectTopic) detailParts.push(`Topic: ${assess.subjectTopic}`);
        if (assess.topicCompetency) detailParts.push(`Topic Competency: ${assess.topicCompetency}`);
        if (ev) detailParts.push(`Evidence: ${ev}`);
        if (assess.learningOutcomes && assess.learningOutcomes.length > 0) {
          const achievedSet = new Set(cell.achievedOutcomes || []);
          detailParts.push(
            `Learning Outcomes (${achievedSet.size}/${assess.learningOutcomes.length} achieved): ${assess.learningOutcomes
              .map((lo) => `${achievedSet.has(lo) ? '[✓]' : '[ ]'} ${lo}`)
              .join('; ')}`
          );
        }
      }
      if (ncdcBand) detailParts.push(`Identifier: ${ncdcBand.score} = ${ncdcBand.label}`);
      if (cell.teacherRemark) detailParts.push(`${isCbc ? 'Feedback' : 'Remark'}: ${cell.teacherRemark}`);
      detailParts.push(`Report Card: ${assess.includeInReportCard ? 'Included' : 'Hidden'}`);
      const detailLines = detailParts.length > 0 ? doc.splitTextToSize(detailParts.join(' · '), pageW - 64) : [];
      const rowH = 5.5 + detailLines.length * 3.1;

      if (y + rowH > pageH - 20) {
        doc.addPage();
        y = 18;
      }
      const band = resolveGrade(cell.percent, row.scale.bands);
      doc.text(sr.subject.slice(0, 17), 16, y);
      doc.text(assess.name.slice(0, 26), 46, y);
      doc.text(assess.category.slice(0, 20), 92, y);
      doc.text(formatRawMark(cell.rawScore, cell.maxMarks), 130, y, { align: 'center' });
      doc.text(cell.includedInFinal ? `${assess.contributionPercent || '—'}` : 'Diag', 150, y, { align: 'center' });
      doc.text(
        ncdcBand
          ? `${ncdcBand.score}/3 · ${ncdcBand.shortLabel}`
          : isNursery
          ? (band.remark || '—').slice(0, 22)
          : `${band.grade} · ${(band.remark || '').slice(0, 16)}`,
        161,
        y
      );
      if (detailLines.length > 0) {
        doc.setFontSize(6.8);
        doc.setTextColor(85, 92, 102);
        doc.text(detailLines, 46, y + 3.2);
        doc.setFontSize(8);
        doc.setTextColor(30, 30, 30);
      }
      doc.setDrawColor(235, 235, 235);
      doc.line(14, y + rowH - 3.6, pageW - 14, y + rowH - 3.6);
      y += rowH;
    }

    // Subject summary row
    if (y > pageH - 20) {
      doc.addPage();
      y = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.text(`${sr.subject} Final`, 16, y);
    doc.text(formatFinalMark(sr), 130, y, { align: 'center' });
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
      161,
      y
    );
    doc.setFont('helvetica', 'normal');
    y += 7;
  }

  if (!printedAny) {
    doc.text('No assessments recorded for this learner in the selected academic year and term.', 16, y);
  }
}

export async function downloadReportCardsPdf(params: {
  rows: ConsolidatedStudentRow[];
  business: BusinessProfile;
  termName: string;
  academicYear: string;
  weightedMode: boolean;
  filenameSuffix: string;
  reportCardAssessments?: CustomAssessment[];
  examColumnsAssessments?: CustomAssessment[];
  totalRanked?: number;
}): Promise<SaveFileResult> {
  const {
    rows,
    business,
    termName,
    academicYear,
    weightedMode,
    filenameSuffix,
    reportCardAssessments,
    examColumnsAssessments,
    totalRanked: explicitTotalRanked,
  } = params;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const maxPos = Math.max(0, ...rows.map((r) => r.position || 0));
  const totalRanked = Math.max(
    explicitTotalRanked && explicitTotalRanked > 0
      ? explicitTotalRanked
      : rows.filter((r) => r.position > 0).length,
    maxPos
  );
  rows.forEach((row, idx) => {
    if (idx > 0) doc.addPage();
    renderReportCardPage(
      doc,
      row,
      totalRanked,
      business,
      termName,
      academicYear,
      weightedMode,
      reportCardAssessments,
      examColumnsAssessments
    );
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
    doc.text('Avg Mark', sumX + 26, y, { align: 'center' });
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
    const totalDisp = isAllSubjects
      ? formatCleanNumber(row.total)
      : subjRes && subjRes.finalPercent !== null
      ? formatFinalMark(subjRes)
      : '—';
    const avgDisp = isAllSubjects ? formatCleanNumber(row.average) : totalDisp;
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
      out[sr.subject] = sr.finalPercent !== null ? formatFinalMark(sr) : '';
    }
    out['Total'] = `${formatCleanNumber(row.total)} / ${row.maxTotal}`;
    out['Average Mark'] = `${formatCleanNumber(row.average)}/100`;
    out['Grade / Band'] = row.scale.numericOnly ? `${formatCleanNumber(row.average)}/100` : row.overallGrade?.grade || '';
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
        const colName = `${a.name} (/${a.maxMarks}${a.isDiagnostic ? ' Diag' : a.includeInFinal ? (a.contributionPercent > 0 ? ` · ${a.contributionPercent}%` : '') : ' Excl'})`;
        out[colName] = cell ? formatRawMark(cell.rawScore, cell.maxMarks) : '';
      }
      out['Final Mark'] = sr && sr.finalPercent !== null ? formatFinalMark(sr) : '';
      if (anyIsCbc) {
        out['Topics Avg (0–3)'] =
          isCbc && sr?.topicScore03Avg !== null && sr?.topicScore03Avg !== undefined
            ? `${sr.topicScore03Avg.toFixed(1)}/3 (${resolveNcdcIdentifier(sr.topicScore03Avg).shortLabel})`
            : '';
      }
      out['Grade / Band'] = row.scale.numericOnly
        ? sr?.finalPercent !== null && sr?.finalPercent !== undefined
          ? formatFinalMark(sr)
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
        const rowIsCbc = isCbcScale(row.scale);
        const is03 = rowIsCbc && (a.scoringMode === 'ncdc_0_3' || a.maxMarks === 3);
        const ncdcBand = is03 ? resolveNcdcIdentifier(cell.rawScore) : null;
        flatRows.push({
          'Academic Year': academicYear || '',
          Term: termName,
          Learner: row.student.title,
          ID: row.student.codeOrRef || '',
          Class: row.student.subtitle || '',
          Subject: sr.subject,
          Assessment: a.name,
          Category: a.category,
          Topic: a.subjectTopic || '',
          'Topic Competency': a.topicCompetency || '',
          'Learning Outcomes': (a.learningOutcomes || []).join('; '),
          'Outcomes Achieved': (cell.achievedOutcomes || []).join('; '),
          'Evidence Approach': cell.evidenceTypeOverride || a.evidenceType || '',
          Date: cell.date || a.assessmentDate || '',
          'Raw Score': cell.rawScore,
          'Max Marks': cell.maxMarks,
          Mark: formatRawMark(cell.rawScore, cell.maxMarks),
          'NCDC 0–3 Identifier': ncdcBand ? `${ncdcBand.score} = ${ncdcBand.label}` : '',
          'Weight (%)': a.includeInFinal && !a.isDiagnostic ? a.contributionPercent : 0,
          'Weighted Contribution': cell.weightedContribution,
          'Included in Final': cell.includedInFinal ? 'Yes' : 'No (Diagnostic/Excluded)',
          'Include in Report Card': a.includeInReportCard ? 'Yes' : 'No',
          'Grade / Band': ncdcBand
            ? `${ncdcBand.score}/3 · ${ncdcBand.shortLabel}`
            : row.scale.numericOnly
            ? formatRawMark(cell.rawScore, cell.maxMarks)
            : band.grade,
          Remark: ncdcBand ? ncdcBand.label : band.remark,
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
  reportCardAssessments?: CustomAssessment[];
  examColumnsAssessments?: CustomAssessment[];
}): Promise<SaveFileResult> {
  const { rows, termName, academicYear, filenameSuffix, reportCardAssessments, examColumnsAssessments } = params;
  const wb = XLSX.utils.book_new();
  const cards: Record<string, string | number>[] = [];
  const competencies: Record<string, string | number>[] = [];
  const selectedAssessRows: Record<string, string | number>[] = [];

  const anyUsesPoints = rows.some((r) => scaleUsesPoints(r.scale));
  const anyIsCbc = rows.some((r) => isCbcScale(r.scale));

  for (const row of rows) {
    const groupedSelected = groupReportCardAssessments(
      filterAssessmentsForReportBreakdown(
        reportCardAssessments,
        row.scale,
        examColumnsAssessments ?? reportCardAssessments
      )
    );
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
    const examCols = getReportExamColumns(row, examColumnsAssessments ?? reportCardAssessments);
    const scoredSubjs = row.subjectResults.filter((sr) => sr.finalPercent !== null);
    const grandTotalsRaw = examCols.length >= 2 ? computeReportGrandTotals(scoredSubjs, examCols) : null;
    const grandTotals = grandTotalsRaw && grandTotalsRaw.maxTotal > 0 ? grandTotalsRaw : null;
    for (const sr of scoredSubjs) {
      if (examCols.length >= 2) {
        for (const col of examCols) {
          const cell = sr.byAssessment[col.id];
          base[`${sr.subject} (${shortExamColumnLabel(col.name)})`] = cell
            ? formatPlainMarkValue(cell.rawScore, cell.maxMarks)
            : '—';
        }
        const st = computeSubjectExamTotals(sr, examCols);
        base[`${sr.subject} (Total)`] = st.hasAny ? st.total : '—';
      }
      const markLabel =
        sr.finalPercent !== null
          ? formatPlainMarkValue(sr.displayRawScore ?? sr.finalPercent, sr.displayMaxMarks)
          : formatFinalMark(sr);
      const topicTag =
        isCbc && sr.topicScore03Avg !== null ? `, T:${sr.topicScore03Avg.toFixed(1)}/3` : '';
      base[examCols.length >= 2 ? `${sr.subject} (Avg)` : sr.subject] = row.scale.numericOnly
        ? `${markLabel} (${sr.grade?.remark || ''})`
        : isCbc
        ? `${markLabel} (${sr.grade?.grade || ''} · ${sr.grade?.remark || ''}${topicTag})`
        : `${markLabel} (${sr.grade?.grade || ''})`;
    }
    base['Total'] = grandTotals ? grandTotals.total : row.total;
    base['Max Total'] = grandTotals ? grandTotals.maxTotal : row.maxTotal;
    base['Average Mark'] = row.scale.numericOnly
      ? formatCleanNumber(row.average)
      : `${formatCleanNumber(row.average)}%`;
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

    for (const group of groupedSelected) {
      for (const cat of group.categories) {
        for (const a of cat.assessments) {
          for (const sr of row.subjectResults) {
            const cell = sr.byAssessment[a.id];
            if (!cell) continue;
            const band = resolveGrade(cell.percent, row.scale.bands);
            const is03 = isCbc && (a.scoringMode === 'ncdc_0_3' || a.maxMarks === 3);
            const ncdcBand = is03 ? resolveNcdcIdentifier(cell.rawScore) : null;
            selectedAssessRows.push({
              Learner: row.student.title,
              Class: row.student.subtitle || '',
              Period: group.periodLabel,
              Category: cat.category,
              Subject: sr.subject,
              Assessment: a.name,
              Mark: formatRawMark(cell.rawScore, cell.maxMarks),
              'Obtained Marks': cell.rawScore,
              'Max Marks': cell.maxMarks,
              'Grade / Achievement': ncdcBand
                ? `${ncdcBand.score}/3 · ${ncdcBand.label}`
                : row.scale.numericOnly
                ? band.remark
                : `${band.grade} · ${band.remark}`,
              ...(anyIsCbc
                ? {
                    Topic: a.subjectTopic || '',
                    'Topic Competency': a.topicCompetency || '',
                    'Outcomes Achieved':
                      a.learningOutcomes && a.learningOutcomes.length > 0
                        ? `${cell.achievedOutcomes?.length ?? 0}/${a.learningOutcomes.length}`
                        : '',
                    'Evidence Approach': cell.evidenceTypeOverride || a.evidenceType || '',
                  }
                : {}),
              Feedback: cell.teacherRemark || '',
            });
          }
        }
      }
    }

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
  if (selectedAssessRows.length > 0) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(selectedAssessRows), 'Selected Assessments');
  }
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

// =========================================================================
// Direct Thermal (Bluetooth / USB / Wi-Fi / LAN) & Isolated HTML Printing
// =========================================================================

function escapeHtml(text: unknown): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toAsciiPrinterText(text: unknown): string {
  return String(text ?? '')
    .replace(/[–—]/g, '-')
    .replace(/[·•]/g, '|')
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function wrapPrinterLine(text: string, width: number): string[] {
  const clean = toAsciiPrinterText(text);
  if (!clean) return [];
  const words = clean.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const word of words) {
    if (!cur) {
      cur = word.length > width ? word.slice(0, width) : word;
    } else if (cur.length + 1 + word.length <= width) {
      cur = `${cur} ${word}`;
    } else {
      lines.push(cur);
      cur = word.length > width ? word.slice(0, width) : word;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function padTwoCols(left: string, right: string, width: number): string {
  const l = toAsciiPrinterText(left);
  const r = toAsciiPrinterText(right);
  const maxL = Math.max(1, width - r.length - 1);
  const lCut = l.length > maxL ? l.slice(0, maxL) : l;
  const spaces = Math.max(1, width - lCut.length - r.length);
  return `${lCut}${' '.repeat(spaces)}${r}`;
}

export function buildReportCardEscPosBytes(params: {
  row: ConsolidatedStudentRow;
  totalRanked: number;
  business: BusinessProfile;
  termName: string;
  academicYear: string;
  paperWidth?: '58mm' | '80mm';
  reportCardAssessments?: CustomAssessment[];
  examColumnsAssessments?: CustomAssessment[];
}): Uint8Array {
  const {
    row,
    totalRanked,
    business,
    termName,
    academicYear,
    paperWidth = '80mm',
    reportCardAssessments,
    examColumnsAssessments,
  } = params;
  const width = paperWidth === '58mm' ? 32 : 48;
  const sep = '-'.repeat(width);
  const isNursery = Boolean(row.scale.numericOnly);
  const isCbc = isCbcScale(row.scale);
  const usesPoints = scaleUsesPoints(row.scale);

  const chunks: number[] = [];
  const enc = new TextEncoder();
  const pushBytes = (bytes: number[]) => {
    for (const b of bytes) chunks.push(b);
  };
  const pushText = (line: string) => {
    const encoded = enc.encode(`${line}\n`);
    for (let i = 0; i < encoded.length; i += 1) chunks.push(encoded[i]);
  };
  const alignCenter = () => pushBytes([0x1b, 0x61, 0x01]);
  const alignLeft = () => pushBytes([0x1b, 0x61, 0x00]);
  const boldOn = () => pushBytes([0x1b, 0x45, 0x01]);
  const boldOff = () => pushBytes([0x1b, 0x45, 0x00]);

  // Initialize printer
  pushBytes([0x1b, 0x40]);

  // Header
  alignCenter();
  boldOn();
  for (const l of wrapPrinterLine(business.name || 'Briivu School', width)) pushText(l);
  boldOff();
  const contact = [business.address, business.phone].filter(Boolean).join(' | ');
  if (contact) {
    for (const l of wrapPrinterLine(contact, width)) pushText(l);
  }
  pushText(sep);
  boldOn();
  pushText(
    isNursery ? 'PROGRESS REPORT CARD' : isCbc ? 'CBC ACADEMIC REPORT CARD' : 'ACADEMIC REPORT CARD'
  );
  boldOff();
  pushText(toAsciiPrinterText(`${academicYear ? `${academicYear} | ` : ''}${termName}`));
  pushText(toAsciiPrinterText(formatReportScaleLabel(row.scale)));
  pushText(sep);

  // Learner Info
  alignLeft();
  pushText(padTwoCols(`Learner: ${row.student.title}`, '', width).trimEnd());
  if (row.student.subtitle) pushText(toAsciiPrinterText(`Class: ${row.student.subtitle}`));
  if (row.student.codeOrRef) pushText(toAsciiPrinterText(`ID: ${row.student.codeOrRef}`));
  const safeThermalTotalRanked = Math.max(totalRanked, row.position || 0);
  pushText(
    toAsciiPrinterText(`Position: ${row.position ? `${row.position} of ${safeThermalTotalRanked}` : '-'}`)
  );
  if (row.comment?.attendanceDays) {
    pushText(toAsciiPrinterText(`Attendance: ${row.comment.attendanceDays}`));
  }
  pushText(sep);

  // Subject results
  boldOn();
  pushText(padTwoCols('SUBJECT', isNursery ? 'MARK' : 'MARK / GRADE', width));
  boldOff();
  pushText(sep);

  const scoredSubjects = row.subjectResults.filter((sr) => sr.finalPercent !== null);
  const thermalExamCols = getReportExamColumns(row, examColumnsAssessments ?? reportCardAssessments);
  const thermalGrandTotals =
    thermalExamCols.length >= 2 ? computeReportGrandTotals(scoredSubjects, thermalExamCols) : null;
  for (const sr of scoredSubjects) {
    const markStr =
      sr.finalPercent !== null
        ? formatPlainMarkValue(sr.displayRawScore ?? sr.finalPercent, sr.displayMaxMarks)
        : formatFinalMark(sr);
    const rightCol = isNursery
      ? markStr
      : usesPoints
      ? `${markStr} ${sr.grade?.grade || ''} (${sr.grade?.points ?? 0}pt)`
      : `${markStr} ${sr.grade?.grade || ''}`;
    pushText(padTwoCols(sr.subject, rightCol, width));
    if (thermalExamCols.length >= 2) {
      const parts = thermalExamCols.map((col) => {
        const cell = sr.byAssessment[col.id];
        const v = cell ? formatPlainMarkValue(cell.rawScore, cell.maxMarks) : '-';
        return `${shortExamColumnLabel(col.name)}:${v}`;
      });
      const st = computeSubjectExamTotals(sr, thermalExamCols);
      if (st.hasAny) parts.push(`Total:${formatCleanNumber(st.total)}`);
      const joined = parts.join(' | ');
      if (joined.length <= width - 2) {
        pushText(`  ${toAsciiPrinterText(joined)}`);
      } else {
        for (const p of parts) pushText(`  ${toAsciiPrinterText(p)}`);
      }
    }
    if (sr.grade?.remark) {
      pushText(`  ${toAsciiPrinterText(sr.grade.remark).slice(0, width - 2)}`);
    }
    if (isCbc && sr.topicScore03Avg !== null) {
      const ncdc = resolveNcdcIdentifier(sr.topicScore03Avg);
      pushText(`  Topics: ${sr.topicScore03Avg.toFixed(1)}/3 (${toAsciiPrinterText(ncdc.shortLabel)})`);
    }
  }

  pushText(sep);
  boldOn();
  pushText(
    padTwoCols(
      'TOTAL',
      thermalGrandTotals
        ? `${formatCleanNumber(thermalGrandTotals.total)} / ${formatCleanNumber(thermalGrandTotals.maxTotal)}`
        : `${formatCleanNumber(row.total)} / ${row.maxTotal}`,
      width
    )
  );
  pushText(
    padTwoCols(
      'AVG MARK',
      isNursery ? `${formatCleanNumber(row.average)}` : `${formatCleanNumber(row.average)}%`,
      width
    )
  );
  const overallLabel = isNursery
    ? row.overallGrade?.remark || '-'
    : !usesPoints
    ? `${row.overallGrade?.grade || '-'} ${row.overallGrade?.remark || ''}`.trim()
    : `${row.overallGrade?.grade || '-'} (${row.totalPoints} pts)`;
  pushText(padTwoCols('OVERALL', overallLabel, width));
  boldOff();

  // Selected individual assessments (A–E/CBC scales or when user added custom assessments)
  const selectedAssessList = filterAssessmentsForReportBreakdown(
    reportCardAssessments,
    row.scale,
    examColumnsAssessments ?? reportCardAssessments
  );
  const assessLines: Array<{ subject: string; name: string; result: string; extra?: string }> = [];
  for (const a of selectedAssessList) {
    for (const sr of row.subjectResults) {
      const cell = sr.byAssessment[a.id];
      if (!cell || !Number.isFinite(cell.rawScore)) continue;
      const is03 = isCbc && (a.scoringMode === 'ncdc_0_3' || a.maxMarks === 3);
      const ncdc = is03 ? resolveNcdcIdentifier(cell.rawScore) : null;
      const band = resolveGrade(cell.percent, row.scale.bands);
      const result = ncdc
        ? `${ncdc.score}/3 ${ncdc.shortLabel}`
        : isNursery
        ? formatRawMark(cell.rawScore, cell.maxMarks)
        : `${formatRawMark(cell.rawScore, cell.maxMarks)} ${band.grade}`;
      assessLines.push({
        subject: sr.subject,
        name: a.name,
        result,
        extra: cell.teacherRemark,
      });
    }
  }

  if (assessLines.length > 0) {
    pushText(sep);
    boldOn();
    pushText('ASSESSMENT BREAKDOWN');
    boldOff();
    for (const item of assessLines) {
      pushText(padTwoCols(`${item.subject}: ${item.name}`, item.result, width));
      if (item.extra) {
        for (const l of wrapPrinterLine(`Note: ${item.extra}`, width - 2)) {
          pushText(`  ${l}`);
        }
      }
    }
  }

  if (row.comment?.classTeacherComment || row.comment?.headTeacherComment || row.comment?.conductRemark) {
    pushText(sep);
    if (row.comment.classTeacherComment) {
      for (const l of wrapPrinterLine(`Class Teacher: ${row.comment.classTeacherComment}`, width)) pushText(l);
    }
    if (row.comment.headTeacherComment) {
      for (const l of wrapPrinterLine(`Head Teacher: ${row.comment.headTeacherComment}`, width)) pushText(l);
    }
    if (row.comment.conductRemark) {
      for (const l of wrapPrinterLine(`Conduct: ${row.comment.conductRemark}`, width)) pushText(l);
    }
  }

  pushText(sep);
  alignCenter();
  pushText('Thank you');
  pushBytes([0x1b, 0x64, 0x04]); // Feed 4 lines
  pushBytes([0x1d, 0x56, 0x42, 0x00]); // Partial cut

  return new Uint8Array(chunks);
}

export function buildReportCardPrintableHtml(params: {
  row: ConsolidatedStudentRow;
  totalRanked: number;
  business: BusinessProfile;
  termName: string;
  academicYear: string;
  weightedMode: boolean;
  reportCardAssessments?: CustomAssessment[];
  examColumnsAssessments?: CustomAssessment[];
}): string {
  const {
    row,
    totalRanked,
    business,
    termName,
    academicYear,
    weightedMode,
    reportCardAssessments,
    examColumnsAssessments,
  } = params;
  const isNursery = Boolean(row.scale.numericOnly);
  const isCbc = isCbcScale(row.scale);
  const usesPoints = scaleUsesPoints(row.scale);
  const scoredSubjects = row.subjectResults.filter((sr) => sr.finalPercent !== null);
  const examCols = getReportExamColumns(row, examColumnsAssessments ?? reportCardAssessments);
  const showExamCols = examCols.length >= 2;
  const grandTotalsRaw = showExamCols ? computeReportGrandTotals(scoredSubjects, examCols) : null;
  const grandTotals = grandTotalsRaw && grandTotalsRaw.maxTotal > 0 ? grandTotalsRaw : null;
  const anyLinkedAssess = !showExamCols && scoredSubjects.some((sr) => sr.linkedAssessmentCount > 0);
  const anyHasTopic03 = isCbc && scoredSubjects.some((sr) => sr.topicScore03Avg !== null);
  const contactLine = [business.address, business.phone, business.email].filter(Boolean).join(' · ');
  const reportTitle = isNursery
    ? 'Progress Report'
    : isCbc
    ? 'Competency-Based Learner Report Card'
    : 'Academic Report Card';

  const subjectRowsHtml = scoredSubjects
    .map((sr) => {
      const examCellsHtml = showExamCols
        ? examCols
            .map((col) => {
              const cell = sr.byAssessment[col.id];
              const v = cell ? formatPlainMarkValue(cell.rawScore, cell.maxMarks) : '—';
              return `<td class="center">${escapeHtml(v)}</td>`;
            })
            .join('')
        : '';
      const subjTotals = showExamCols ? computeSubjectExamTotals(sr, examCols) : null;
      const markText =
        sr.finalPercent !== null
          ? formatPlainMarkValue(sr.displayRawScore ?? sr.finalPercent, sr.displayMaxMarks)
          : formatFinalMark(sr);
      const assessTag =
        sr.linkedAssessmentCount > 0
          ? sr.calculationMode === 'weighted'
            ? `${sr.linkedAssessmentCount} (${sr.weightCovered}%)`
            : String(sr.linkedAssessmentCount)
          : '—';
      const descLine =
        isCbc && sr.grade?.descriptor ? `<div class="muted">${escapeHtml(sr.grade.descriptor)}</div>` : '';
      return `
        <tr>
          <td><strong>${escapeHtml(sr.subject)}</strong></td>
          ${examCellsHtml}
          ${anyLinkedAssess ? `<td class="center">${escapeHtml(assessTag)}</td>` : ''}
          ${
            anyHasTopic03
              ? `<td class="center">${sr.topicScore03Avg !== null ? `${sr.topicScore03Avg.toFixed(1)}` : '—'}</td>`
              : ''
          }
          ${showExamCols ? `<td class="center" style="color:#0E6A33;"><strong>${subjTotals?.hasAny ? escapeHtml(formatCleanNumber(subjTotals.total)) : '—'}</strong></td>` : ''}
          <td class="center"><strong>${escapeHtml(markText)}</strong></td>
          ${isNursery ? '' : `<td class="center"><strong>${escapeHtml(sr.grade?.grade || '—')}</strong></td>`}
          ${usesPoints ? `<td class="center">${escapeHtml(sr.grade?.points ?? 0)}</td>` : ''}
          <td><strong>${escapeHtml(sr.grade?.remark || '—')}</strong>${descLine}</td>
        </tr>
      `;
    })
    .join('');

  const selectedAssessList = filterAssessmentsForReportBreakdown(
    reportCardAssessments,
    row.scale,
    examColumnsAssessments ?? reportCardAssessments
  );
  const groupedSelected = groupReportCardAssessments(selectedAssessList)
    .map((period) => ({
      ...period,
      categories: period.categories
        .map((cat) => ({
          ...cat,
          items: cat.assessments.flatMap((assess) =>
            row.subjectResults
              .map((sr) => ({ sr, assess, cell: sr.byAssessment[assess.id] }))
              .filter((x) => Boolean(x.cell) && Number.isFinite(x.cell?.rawScore))
          ),
        }))
        .filter((cat) => cat.items.length > 0),
    }))
    .filter((p) => p.categories.length > 0);

  const showPeriodHeadersHtml = groupedSelected.length > 1;
  const selectedHtml =
    groupedSelected.length === 0
      ? ''
      : `
        <div class="section">
          <h3>Assessment Breakdown</h3>
          ${groupedSelected
            .map(
              (period) => `
                ${showPeriodHeadersHtml ? `<div class="period-bar">${escapeHtml(period.periodLabel)}</div>` : ''}
                ${period.categories
                  .map((cat) => {
                    const distinctNames = new Set(cat.items.map((x) => x.assess.name.trim().toLowerCase()));
                    const showCatTitle =
                      distinctNames.size > 1 || !distinctNames.has(cat.category.trim().toLowerCase());
                    return `
                      ${showCatTitle ? `<div class="cat-title">${escapeHtml(cat.category)}</div>` : ''}
                      <table>
                        <thead>
                          <tr>
                            <th>Subject</th>
                            <th>Assessment</th>
                            <th class="center">Mark</th>
                            <th>${isCbc ? 'Achievement' : 'Remark'}</th>
                          </tr>
                        </thead>
                        <tbody>
                          ${cat.items
                            .map(({ sr, assess, cell }) => {
                              if (!cell) return '';
                              const is03 = isCbc && (assess.scoringMode === 'ncdc_0_3' || assess.maxMarks === 3);
                              const ncdc = is03 ? resolveNcdcIdentifier(cell.rawScore) : null;
                              const band = resolveGrade(cell.percent, row.scale.bands);
                              const ev = cell.evidenceTypeOverride || assess.evidenceType || '';
                              const details: string[] = [];
                              if (isCbc) {
                                if (assess.subjectTopic) details.push(`Topic: ${assess.subjectTopic}`);
                                if (assess.topicCompetency) details.push(`Competency: ${assess.topicCompetency}`);
                                if (assess.learningOutcomes && assess.learningOutcomes.length > 0) {
                                  details.push(
                                    `Outcomes: ${cell.achievedOutcomes?.length ?? 0}/${assess.learningOutcomes.length}`
                                  );
                                }
                                if (ev) details.push(`Evidence: ${ev}`);
                              }
                              if (cell.teacherRemark) details.push(`Note: ${cell.teacherRemark}`);
                              const outcomeLabel = ncdc
                                ? `${ncdc.score}/3 · ${ncdc.label}`
                                : isNursery
                                ? band.remark
                                : `${band.grade} · ${band.remark}`;
                              return `
                                <tr>
                                  <td>${escapeHtml(sr.subject)}</td>
                                  <td><strong>${escapeHtml(assess.name)}</strong>${
                                details.length > 0
                                  ? `<div class="muted">${escapeHtml(details.join(' · '))}</div>`
                                  : ''
                              }</td>
                                  <td class="center"><strong>${escapeHtml(
                                    formatRawMark(cell.rawScore, cell.maxMarks)
                                  )}</strong></td>
                                  <td>${escapeHtml(outcomeLabel)}</td>
                                </tr>
                              `;
                            })
                            .join('')}
                        </tbody>
                      </table>
                    `;
                  })
                  .join('')}
              `
            )
            .join('')}
        </div>
      `;

  const comps = (row.comment?.competencies || []).filter((c) => c.area && (c.rating || c.comment));
  const compsHtml =
    comps.length === 0
      ? ''
      : `
        <div class="section">
          <h3>${isCbc ? 'NCDC Generic Skills & Competencies' : 'Developmental Competencies & Skills'}</h3>
          <div class="comp-grid">
            ${comps
              .map(
                (c) => `<div class="comp-item"><span>${escapeHtml(c.area)}</span><strong>${escapeHtml(
                  c.rating || 'Noted'
                )}</strong></div>`
              )
              .join('')}
          </div>
        </div>
      `;

  const commentsHtml = `
    <div class="section comments">
      <div><strong>Class Teacher Comment:</strong> ${escapeHtml(
        row.comment?.classTeacherComment || '_______________________________'
      )}</div>
      <div><strong>Head Teacher Comment:</strong> ${escapeHtml(
        row.comment?.headTeacherComment || '_______________________________'
      )}</div>
      ${
        row.comment?.conductRemark
          ? `<div><strong>Conduct / Behaviour:</strong> ${escapeHtml(row.comment.conductRemark)}</div>`
          : ''
      }
    </div>
  `;

  const gradingKey = row.scale.bands
    .map((b) =>
      isNursery
        ? `${b.minScore}–${b.maxScore}: ${b.remark}`
        : isCbc && b.descriptor
        ? `${b.grade} (${b.minScore}–${b.maxScore}%) ${b.remark}: ${b.descriptor}`
        : `${b.grade} (${b.minScore}–${b.maxScore}%): ${b.remark}`
    )
    .join(' | ');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(reportTitle)} - ${escapeHtml(row.student.title)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      color: #0f172a;
      background: #fff;
      margin: 0;
      padding: 16px;
      font-size: 12px;
      line-height: 1.4;
    }
    .sheet { max-width: 780px; margin: 0 auto; border: 1px solid #cbd5e1; border-radius: 10px; padding: 20px; }
    .header { text-align: center; border-bottom: 2px solid #0E6A33; padding-bottom: 10px; margin-bottom: 14px; }
    .header h1 { margin: 0; color: #0E6A33; font-size: 20px; letter-spacing: 0.2px; }
    .header .contact { margin: 3px 0 0; color: #475569; font-size: 11px; }
    .header .title { margin: 8px 0 0; font-size: 13px; font-weight: 800; text-transform: uppercase; color: #1e293b; }
    .header .subtitle { margin: 2px 0 0; font-size: 11px; color: #64748b; }
    .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 16px; margin-bottom: 14px; font-size: 11.5px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px 12px; }
    .meta .right { text-align: right; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
    th { background: #eaf6ec; color: #0E6A33; font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.2px; padding: 7px 8px; border: 1px solid #d1e7d5; text-align: left; }
    td { padding: 7px 8px; border: 1px solid #e2e8f0; vertical-align: top; font-size: 11.5px; }
    .center { text-align: center; white-space: nowrap; }
    .muted { font-size: 10px; color: #64748b; margin-top: 2px; }
    .summary { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; background: #f6f9f7; border: 1px solid #d1e7d5; border-radius: 6px; padding: 10px; text-align: center; margin-top: 8px; }
    .summary span { display: block; font-size: 9.5px; text-transform: uppercase; color: #64748b; }
    .summary strong { font-size: 13px; color: #0f172a; }
    .summary .overall { color: #0E6A33; }
    .section { margin-top: 14px; padding-top: 10px; border-top: 1px solid #e2e8f0; }
    .section h3 { margin: 0 0 6px; font-size: 11.5px; text-transform: uppercase; color: #0E6A33; }
    .period-bar { background: #f1f5f9; padding: 4px 8px; font-size: 10.5px; font-weight: 800; text-transform: uppercase; color: #334155; margin-top: 6px; }
    .cat-title { font-size: 10.5px; font-weight: 700; color: #0E6A33; margin: 5px 0 3px; }
    .comp-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
    .comp-item { display: flex; justify-content: space-between; gap: 8px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 5px; padding: 5px 8px; font-size: 11px; }
    .comments div { margin-bottom: 6px; font-size: 11.5px; }
    .sigs { display: flex; justify-content: space-between; margin-top: 32px; font-size: 10.5px; color: #475569; }
    .sig-line { width: 200px; border-top: 1px solid #64748b; padding-top: 4px; }
    .sig-line.right { text-align: right; }
    .key { margin-top: 12px; font-size: 9.5px; color: #64748b; text-align: center; line-height: 1.35; }
    @media print {
      body { padding: 0; }
      .sheet { border: none; border-radius: 0; padding: 0; max-width: none; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <h1>${escapeHtml(business.name || 'Briivu School')}</h1>
      ${contactLine ? `<p class="contact">${escapeHtml(contactLine)}</p>` : ''}
      <p class="title">${escapeHtml(reportTitle)}</p>
      <p class="subtitle">${escapeHtml(
        `${academicYear ? `Academic Year ${academicYear} · ` : ''}${termName}`
      )}</p>
    </div>

    <div class="meta">
      <div><strong>Learner:</strong> ${escapeHtml(row.student.title)}</div>
      <div class="right"><strong>Term:</strong> ${escapeHtml(termName)}</div>
      <div><strong>Class:</strong> ${escapeHtml(row.student.subtitle || '—')}</div>
      <div class="right"><strong>Academic Year:</strong> ${escapeHtml(academicYear || '—')}</div>
      <div><strong>Learner ID:</strong> ${escapeHtml(row.student.codeOrRef || '—')}</div>
      <div class="right"><strong>Class Position:</strong> ${escapeHtml(
        row.position ? `${row.position} of ${Math.max(totalRanked, row.position)}` : '—'
      )}</div>
      ${
        row.comment?.attendanceDays
          ? `<div><strong>Attendance:</strong> ${escapeHtml(row.comment.attendanceDays)}</div>`
          : ''
      }
    </div>

    <table>
      <thead>
        <tr>
          <th>Subject</th>
          ${showExamCols ? examCols.map((col) => `<th class="center">${escapeHtml(shortExamColumnLabel(col.name))}</th>`).join('') : ''}
          ${anyLinkedAssess ? '<th class="center">Assessments</th>' : ''}
          ${anyHasTopic03 ? '<th class="center">AoI /3</th>' : ''}
          ${showExamCols ? '<th class="center">Total</th>' : ''}
          <th class="center">${showExamCols ? 'Avg' : 'Mark'}</th>
          ${isNursery ? '' : '<th class="center">Grade</th>'}
          ${usesPoints ? '<th class="center">Pts</th>' : ''}
          <th>${isCbc ? 'Achievement &amp; Descriptor' : 'Performance Remark'}</th>
        </tr>
      </thead>
      <tbody>${subjectRowsHtml}</tbody>
    </table>

    <div class="summary">
      <div><span>Total</span><strong>${escapeHtml(
        grandTotals
          ? `${formatCleanNumber(grandTotals.total)} / ${formatCleanNumber(grandTotals.maxTotal)}`
          : `${formatCleanNumber(row.total)} / ${row.maxTotal}`
      )}</strong></div>
      <div><span>Average</span><strong>${escapeHtml(formatCleanNumber(row.average))}${isNursery ? '' : '%'}</strong></div>
      <div><span>${isCbc ? 'Overall Achievement' : 'Overall'}</span><strong class="overall">${escapeHtml(
        isNursery
          ? row.overallGrade?.remark || '—'
          : !usesPoints
          ? `${row.overallGrade?.grade || '—'} · ${row.overallGrade?.remark || '—'}`
          : `${row.overallGrade?.grade || '—'} (${row.totalPoints} pts)`
      )}</strong></div>
    </div>

    ${selectedHtml}
    ${compsHtml}
    ${commentsHtml}

    <div class="sigs">
      <div class="sig-line">Class Teacher Signature</div>
      <div class="sig-line right">Head Teacher Signature &amp; Stamp</div>
    </div>
    <div class="key">${escapeHtml(gradingKey)}</div>
  </div>
</body>
</html>`;
}

export async function printSchoolReportCard(params: {
  row: ConsolidatedStudentRow;
  totalRanked: number;
  business: BusinessProfile;
  termName: string;
  academicYear: string;
  weightedMode: boolean;
  reportCardAssessments?: CustomAssessment[];
  examColumnsAssessments?: CustomAssessment[];
  forceSystemPrint?: boolean;
}): Promise<{ success: boolean; mode: 'thermal' | 'system'; message: string }> {
  const { forceSystemPrint = false, ...rest } = params;
  const savedPrinter = StorageService.getSavedThermalPrinter();
  const hasThermalPrinter = Boolean(savedPrinter && savedPrinter.id && savedPrinter.id !== 'system-default');

  if (!forceSystemPrint && hasThermalPrinter && savedPrinter) {
    const bytes = buildReportCardEscPosBytes({
      row: rest.row,
      totalRanked: rest.totalRanked,
      business: rest.business,
      termName: rest.termName,
      academicYear: rest.academicYear,
      paperWidth: savedPrinter.paperWidth || '80mm',
      reportCardAssessments: rest.reportCardAssessments,
      examColumnsAssessments: rest.examColumnsAssessments,
    });
    const res = await BluetoothPrinterService.sendEscPosBytesToPrinter(
      savedPrinter,
      bytes,
      `report card for ${rest.row.student.title}`
    );
    return {
      success: res.success,
      mode: 'thermal',
      message: res.message,
    };
  }

  const html = buildReportCardPrintableHtml(rest);
  const res = await BluetoothPrinterService.printHtmlDocument(
    html,
    `ReportCard_${rest.row.student.title}`
  );
  return {
    success: res.success,
    mode: 'system',
    message: res.message,
  };
}
