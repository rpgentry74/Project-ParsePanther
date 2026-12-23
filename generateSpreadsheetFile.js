// generateSpreadsheetFile.js
import { getState } from './state.js';
import { formatPrerequisiteDisplayName } from './prerequisiteDataUtils.js';
import { buildResultsModel } from './resultsModel.js';
import { recordDiagnostic } from './diagnostics.js';
import { showDialog } from './dialogHandler.js';

export function syncDownloadControls() {
  const formatSelect = document.getElementById('formatSelect');
  const downloadButton = document.getElementById('downloadBtn');
  const downloadHelp = document.getElementById('downloadHelp');
  const format = formatSelect?.value || '';

  if (downloadButton) {
    downloadButton.disabled = !format;
  }

  if (!downloadHelp) {
    return;
  }

  if (!format) {
    downloadHelp.textContent = 'Select XLSX, CSV, or ODS to enable Download.';
  } else if (format === 'csv') {
    downloadHelp.textContent =
      'Ready to download as CSV. Note: Excel may remove leading zeros from Student IDs in CSV files; use XLSX to keep them.';
  } else {
    downloadHelp.textContent = `Ready to download as ${format.toUpperCase()}.`;
  }
}

export async function generateSpreadsheetFile(format) {
  if (!format) {
    recordDiagnostic('export-blocked', {
      code: 'FORMAT_REQUIRED',
    });
    await showDialog(
      'Please select a file format (XLSX, CSV, or ODS) before downloading.'
    );
    return;
  }

  recordDiagnostic('export-selected', { format });

  const {
    rosterData,
    directPrerequisiteData,
    indirectPrerequisiteData,
  } = getState();

  if (!rosterData || (!directPrerequisiteData && !indirectPrerequisiteData)) {
    recordDiagnostic('export-blocked', {
      code: 'DATA_REQUIRED',
    });
    console.error('Invalid roster data or prerequisite data.');
    await showDialog(
      'Please process valid Class Roster and prerequisite data before downloading results.'
    );
    return;
  }

  const resultsModel = buildResultsModel(
    rosterData,
    directPrerequisiteData,
    indirectPrerequisiteData
  );

  const {
    prerequisiteNames,
    indirectEvidenceNames,
    courseAliases,
    indirectEvidenceAliases,
    students,
  } = resultsModel;

  const prerequisiteHeaders = prerequisiteNames.map((prerequisite) =>
    formatPrerequisiteDisplayName(
      prerequisite,
      courseAliases[prerequisite] || []
    )
  );

  const indirectEvidenceHeaders = indirectEvidenceNames.map((courseName) =>
    `${formatPrerequisiteDisplayName(
      courseName,
      indirectEvidenceAliases[courseName] || []
    )}\n(Indirect)`
  );

  const workbook = XLSX.utils.book_new();

  const rows = [
    ['Course:', rosterData.course],
    ['Professor:', rosterData.professor],
    ['LEC Number:', rosterData.lecNum],
    ['LAB Number:', rosterData.labNum],
    ['', '', '', ''],
    [
      'Student ID',
      'Student Name',
      ...prerequisiteHeaders,
      ...indirectEvidenceHeaders,
      'Status',
    ],
  ];

  students.forEach((studentModel) => {
    const prerequisiteResults = prerequisiteNames.map((courseName) => {
      const prerequisite = studentModel.prerequisites.find(
        (item) => item.courseName === courseName
      );
      return prerequisite?.completed ? '✓' : '';
    });

    const indirectEvidenceCourseNames = new Set(
      studentModel.indirectEvidence.map((item) => item.courseName)
    );
    const indirectEvidenceResults = indirectEvidenceNames.map((courseName) =>
      indirectEvidenceCourseNames.has(courseName) ? '✓' : ''
    );

    rows.push([
      studentModel.student.studentID,
      studentModel.student.studentName,
      ...prerequisiteResults,
      ...indirectEvidenceResults,
      studentModel.status.text,
    ]);
  });

  const worksheet = XLSX.utils.aoa_to_sheet(rows);
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Roster');

  let fileExtension;
  let mimeType;

  switch (format) {
    case 'xlsx':
      fileExtension = 'xlsx';
      mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      break;
    case 'csv':
      fileExtension = 'csv';
      mimeType = 'text/csv;charset=utf-8';
      break;
    case 'ods':
      fileExtension = 'ods';
      mimeType = 'application/vnd.oasis.opendocument.spreadsheet';
      break;
    default:
      recordDiagnostic('export-blocked', {
        code: 'INVALID_FORMAT',
      });
      console.error('Invalid format specified.');
      await showDialog(
        'The selected download format is not supported. Please choose XLSX, CSV, or ODS.'
      );
      return;
  }

  const fileData = XLSX.write(workbook, {
    type: 'array',
    bookType: fileExtension,
  });

  const blob = new Blob([fileData], { type: mimeType });

  const courseName = (rosterData.course || 'Course').replace(/[^a-zA-Z0-9]/g, '_');
  const lectureNumber = rosterData.lecNum || 'N/A';
  const labNumber = rosterData.labNum || 'N/A';
  const currentDate = new Date()
    .toISOString()
    .slice(0, 10)
    .replace(/-/g, '');

  const fileName =
    `${courseName}_LEC${lectureNumber}_LAB${labNumber}_${currentDate}.${fileExtension}`;

  saveAs(blob, fileName);
  recordDiagnostic('export-generated', { format });

  const downloadHelp = document.getElementById('downloadHelp');

  if (downloadHelp) {
    downloadHelp.textContent = `Downloaded ${format.toUpperCase()} file.`;
  }
}

export function generateSelectedSpreadsheetFile() {
  const formatSelect = document.getElementById('formatSelect');
  return generateSpreadsheetFile(formatSelect?.value || '');
}

export function initializeSpreadsheetDownload() {
  const downloadButton = document.getElementById('downloadBtn');
  const formatSelect = document.getElementById('formatSelect');

  formatSelect?.addEventListener('change', syncDownloadControls);
  syncDownloadControls();

  if (!downloadButton) {
    return;
  }

  downloadButton.addEventListener(
    'click',
    generateSelectedSpreadsheetFile
  );
}
