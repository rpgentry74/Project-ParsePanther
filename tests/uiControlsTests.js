// tests/uiControlsTests.js
import { colorCodeCells } from '../colorCodeCells.js';
import { showDialog, showChoiceDialog } from '../dialogHandler.js';
import {
  generateSpreadsheetFile,
  initializeSpreadsheetDownload,
} from '../generateSpreadsheetFile.js';
import { clearDiagnostics, getDiagnostics } from '../diagnostics.js';
import {
  getState,
  resetState,
  setDirectPrerequisiteData,
  setRosterData,
} from '../state.js';
import {
  handleIndirectPrerequisiteReset,
  invalidateForIndirectPrerequisitePaste,
} from '../resetHandler.js';
import { parseIndirectClassData } from '../parseIndirectClassData.js';
import {
  evaluateSubmissionState,
  SUBMISSION_ACTIONS,
} from '../workflowRules.js';

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function assertEqual(actual, expected, message) {
  if (actual !== expected) {
    throw new Error(`${message}: expected "${expected}", received "${actual}"`);
  }
}

function createElement(tag, attrs = {}, text = '') {
  const element = document.createElement(tag);

  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'className') {
      element.className = value;
    } else if (key === 'id') {
      element.id = value;
    } else if (key === 'value') {
      element.value = value;
    } else if (key === 'disabled') {
      element.disabled = Boolean(value);
    } else {
      element.setAttribute(key, value);
    }
  }

  if (text) {
    element.textContent = text;
  }

  return element;
}

async function dismissOpenDialogWhenReady(actionPromise) {
  let dismissed = false;

  for (let attempt = 0; attempt < 20; attempt++) {
    await Promise.resolve();
    const button = document.querySelector('.dialog-overlay .dialog button');

    if (button) {
      button.click();
      dismissed = true;
      break;
    }
  }

  const result = await actionPromise;
  assert(dismissed, 'Expected modal dialog to appear and be dismissed');
  return result;
}

function runColorCodeCellsTests(fixture) {
  const table = createElement('table');
  const tbody = createElement('tbody');
  table.appendChild(tbody);
  fixture.appendChild(table);

  function buildRow(cellSpecs) {
    const row = createElement('tr');
    const idCell = createElement('td', { className: 'student-id-column' }, '0123456');
    const nameCell = createElement('td', { className: 'student-name-column' }, 'Alpha, Alex');
    row.appendChild(idCell);
    row.appendChild(nameCell);

    for (const classes of cellSpecs) {
      row.appendChild(createElement('td', { className: classes }));
    }

    tbody.appendChild(row);
    return { row, idCell, nameCell };
  }

  const emptyRow = buildRow([]);
  colorCodeCells(emptyRow.row);
  assert(
    !emptyRow.row.classList.contains('no-courses-taken') &&
      !emptyRow.row.classList.contains('all-courses-taken') &&
      !emptyRow.row.classList.contains('some-courses-taken'),
    'Row with zero prerequisites must have no status class'
  );
  assert(
    !emptyRow.idCell.classList.contains('student-info') &&
      !emptyRow.nameCell.classList.contains('student-info'),
    'Row with zero prerequisites must not have student-info highlight'
  );

  const noneRow = buildRow([
    'evaluated-prerequisite not-taken',
    'evaluated-prerequisite not-taken',
  ]);
  colorCodeCells(noneRow.row);
  assert(noneRow.row.classList.contains('no-courses-taken'), 'Expected no-courses-taken');
  assert(!noneRow.idCell.classList.contains('student-info'), 'Expected no student-info for 0/2');

  const allRow = buildRow([
    'evaluated-prerequisite taken',
    'evaluated-prerequisite taken',
  ]);
  colorCodeCells(allRow.row);
  assert(allRow.row.classList.contains('all-courses-taken'), 'Expected all-courses-taken');
  assert(!allRow.idCell.classList.contains('student-info'), 'Expected no student-info for 2/2');

  const partialRow = buildRow([
    'evaluated-prerequisite taken',
    'evaluated-prerequisite not-taken',
  ]);
  colorCodeCells(partialRow.row);
  assert(partialRow.row.classList.contains('some-courses-taken'), 'Expected some-courses-taken');
  assert(
    partialRow.idCell.classList.contains('student-info') &&
      partialRow.nameCell.classList.contains('student-info'),
    'Expected student-info highlight on ID and Name cells for partial completion'
  );

  // Re-coloring after completing the missing cell clears partial classes.
  const partialCells = partialRow.row.getElementsByTagName('td');
  partialCells[3].classList.remove('not-taken');
  partialCells[3].classList.add('taken');
  colorCodeCells(partialRow.row);
  assert(partialRow.row.classList.contains('all-courses-taken'), 'Expected updated all-courses-taken');
  assert(!partialRow.row.classList.contains('some-courses-taken'), 'Expected some-courses-taken cleared');
  assert(!partialRow.idCell.classList.contains('student-info'), 'Expected student-info cleared');
}

async function runDialogOverlayTests(fixture) {
  const triggerBtn = createElement('button', { type: 'button' }, 'Open');
  fixture.appendChild(triggerBtn);
  triggerBtn.focus();

  const confirmPromise = showDialog('Confirm action?', true);
  const overlay = document.querySelector('.dialog-overlay');
  assert(overlay && overlay.isConnected, 'Dialog must be wrapped in .dialog-overlay');

  const dialog = overlay.querySelector('.dialog');
  assert(dialog, 'Expected .dialog inside .dialog-overlay');
  assertEqual(dialog.getAttribute('role'), 'dialog', 'Dialog role mismatch');
  assertEqual(dialog.getAttribute('aria-modal'), 'true', 'Dialog aria-modal mismatch');

  const buttons = Array.from(dialog.querySelectorAll('button'));
  assertEqual(buttons.length, 2, 'Confirmation dialog should render Close and Confirm buttons');
  buttons[1].click();

  const confirmed = await confirmPromise;
  assertEqual(confirmed, true, 'Confirm button should resolve true');
  assert(!overlay.isConnected, 'Dialog overlay should be removed after Confirm');
  assertEqual(document.activeElement, triggerBtn, 'Focus should return to triggering control');

  const choicePromise = showChoiceDialog(
    'Notice',
    [
      { label: 'Dismiss', value: 'dismiss' },
      { label: 'Later', value: 'later' },
    ],
    { escapeValue: 'later' }
  );

  const escapeOverlay = document.querySelector('.dialog-overlay');
  assert(escapeOverlay && escapeOverlay.isConnected, 'Expected choice dialog overlay');

  const escapeEvent = typeof KeyboardEvent === 'function'
    ? new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    : Object.assign(new Event('keydown', { cancelable: true }), { key: 'Escape' });
  document.dispatchEvent(escapeEvent);

  const escapeResult = await choicePromise;
  assertEqual(escapeResult, 'later', 'Escape should resolve custom escapeValue');
  assert(!escapeOverlay.isConnected, 'Escape should remove .dialog-overlay');

  const firstPromise = showDialog('First');
  const firstOverlay = document.querySelector('.dialog-overlay');
  const secondPromise = showDialog('Second');
  assertEqual(await firstPromise, false, 'Replacing an open dialog should resolve escapeValue');
  assert(!firstOverlay.isConnected, 'Replaced dialog overlay should be removed');

  const secondOverlay = document.querySelector('.dialog-overlay');
  assert(secondOverlay && secondOverlay !== firstOverlay, 'Second dialog overlay should be active');
  secondOverlay.querySelector('button').click();
  assertEqual(await secondPromise, false, 'Closing second dialog should resolve false');
  assert(!secondOverlay.isConnected, 'Second dialog overlay should be removed');
}

async function runDownloadControlTests(fixture) {
  clearDiagnostics();

  const formatSelect = createElement('select', { id: 'formatSelect', value: '' });
  for (const val of ['', 'xlsx', 'csv', 'ods']) {
    const option = createElement('option', { value: val }, val || 'Pick a format');
    formatSelect.appendChild(option);
  }
  formatSelect.value = '';

  const downloadBtn = createElement('button', { id: 'downloadBtn', type: 'button' }, 'Download');
  const downloadHelp = createElement('p', { id: 'downloadHelp' });

  fixture.appendChild(formatSelect);
  fixture.appendChild(downloadBtn);
  fixture.appendChild(downloadHelp);

  initializeSpreadsheetDownload();

  assertEqual(downloadBtn.disabled, true, 'Download button must start disabled without a format');
  assertEqual(
    downloadHelp.textContent,
    'Select XLSX, CSV, or ODS to enable Download.',
    'Initial downloadHelp text mismatch'
  );

  const expectedByFormat = [
    ['xlsx', 'Ready to download as XLSX.'],
    [
      'csv',
      'Ready to download as CSV. Note: Excel may remove leading zeros from Student IDs in CSV files; use XLSX to keep them.',
    ],
    ['ods', 'Ready to download as ODS.'],
    ['', 'Select XLSX, CSV, or ODS to enable Download.'],
  ];

  for (const [format, expectedHelp] of expectedByFormat) {
    formatSelect.value = format;
    formatSelect.dispatchEvent(new Event('change'));
    assertEqual(downloadBtn.disabled, !format, `Disabled state mismatch for "${format}"`);
    assertEqual(downloadHelp.textContent, expectedHelp, `Helper text mismatch for "${format}"`);
  }

  await dismissOpenDialogWhenReady(generateSpreadsheetFile(''));
  const diagnostics = getDiagnostics();
  assert(
    diagnostics.events.some(
      (entry) => entry.type === 'export-blocked' && entry.details.code === 'FORMAT_REQUIRED'
    ),
    'Empty format export must record FORMAT_REQUIRED diagnostic'
  );
}

async function runIndirectPasteLifecycleTests(fixture) {
  resetState();
  clearDiagnostics();

  const indirectTextarea = createElement('textarea', { id: 'indirectPrerequisiteData', value: '' });
  const indirectStatus = createElement('span', { id: 'indirectPrerequisiteStatus' });
  const outputDiv = createElement('div', { id: 'output' });
  const tableContainer = createElement('section', { id: 'tableContainer' });

  fixture.appendChild(indirectTextarea);
  fixture.appendChild(indirectStatus);
  fixture.appendChild(outputDiv);
  fixture.appendChild(tableContainer);

  setRosterData({
    professor: 'Doe, Jane',
    course: 'PSYC 335',
    lecNum: '12345',
    labNum: null,
    studentRoster: [],
  });
  setDirectPrerequisiteData({
    prerequisiteCourses: { 'PSYC 300': [] },
    courseAliases: {},
  });

  function evaluateCurrent() {
    const state = getState();
    return evaluateSubmissionState({
      prerequisiteSelected: true,
      indirectSelected: true,
      rosterAccepted: Boolean(state.rosterData),
      prerequisiteAccepted: Boolean(state.directPrerequisiteData),
      indirectAccepted: Boolean(state.indirectPrerequisiteData),
      indirectTextPresent: indirectTextarea.value.trim().length > 0,
      indirectParseFailed: Boolean(state.indirectParseFailed),
    });
  }

  assertEqual(
    evaluateCurrent(),
    SUBMISSION_ACTIONS.INDIRECT_EMPTY_CAN_CONTINUE,
    'Empty indirect box with valid direct data should allow continuing'
  );

  invalidateForIndirectPrerequisitePaste();
  indirectTextarea.value = 'Unrecognized indirect page content';
  await dismissOpenDialogWhenReady(parseIndirectClassData());

  assertEqual(indirectTextarea.value, '', 'Failed indirect paste clears textarea');
  assertEqual(
    getState().indirectParseFailed,
    true,
    'Failed indirect paste must set indirectParseFailed flag'
  );
  assertEqual(
    evaluateCurrent(),
    SUBMISSION_ACTIONS.INDIRECT_REQUIRES_REVIEW,
    'Cleared failed indirect paste must still require review'
  );

  handleIndirectPrerequisiteReset();
  assertEqual(
    getState().indirectParseFailed,
    false,
    'Reset Indirect Evidence must clear indirectParseFailed flag'
  );
  assertEqual(
    evaluateCurrent(),
    SUBMISSION_ACTIONS.INDIRECT_EMPTY_CAN_CONTINUE,
    'Reset Indirect Evidence should restore empty-continue behavior'
  );

  invalidateForIndirectPrerequisitePaste();
  indirectTextarea.value = '   \n\t  ';
  await dismissOpenDialogWhenReady(parseIndirectClassData());
  assertEqual(
    getState().indirectParseFailed,
    false,
    'Whitespace-only paste must not mark indirectParseFailed'
  );
  assertEqual(
    evaluateCurrent(),
    SUBMISSION_ACTIONS.INDIRECT_EMPTY_CAN_CONTINUE,
    'Whitespace-only paste should allow empty-continue'
  );
}

const output = document.getElementById('testResults');
const fixture = createElement('div', { id: 'uiControlsTestFixture' });
document.body.appendChild(fixture);

try {
  runColorCodeCellsTests(fixture);
  await runDialogOverlayTests(fixture);
  await runDownloadControlTests(fixture);
  await runIndirectPasteLifecycleTests(fixture);

  output.textContent = 'All UI controls and workflow integration tests passed.';
  output.dataset.status = 'passed';
  console.log('All UI controls and workflow integration tests passed.');
} catch (error) {
  output.textContent = `UI controls test failed: ${error.message}`;
  output.dataset.status = 'failed';
  console.error(error);
} finally {
  fixture.remove();
  resetState();
  clearDiagnostics();
}
