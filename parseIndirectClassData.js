// parseIndirectClassData.js
import {
  getState,
  setIndirectPrerequisiteData,
  setIndirectParseFailed,
} from './state.js';
import { showDialog } from './dialogHandler.js';
import { updateStatusIndicator } from './statusIndicator.js';
import { parseIndirectPrerequisiteText } from './indirectPrerequisiteParser.js';
import { escapeHTML } from './htmlUtils.js';
import { recordDiagnostic, setDiagnosticState } from './diagnostics.js';

function cleanComparable(value) {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function sectionNumbersMatch(parsedValue, rosterValue) {
  const parsed = cleanComparable(parsedValue);
  const roster = cleanComparable(rosterValue);

  if (!parsed && !roster) {
    return true;
  }

  return parsed === roster;
}

function classContextMatches(parsed, rosterData) {
  return (
    cleanComparable(parsed.professor) === cleanComparable(rosterData.professor) &&
    cleanComparable(parsed.course) === cleanComparable(rosterData.course) &&
    sectionNumbersMatch(parsed.lecNum, rosterData.lecNum) &&
    sectionNumbersMatch(parsed.labNum, rosterData.labNum)
  );
}

function indirectVariantLabel(variant) {
  if (variant === 'faculty') {
    return 'Faculty';
  }

  if (variant === 'admin') {
    return 'Admin';
  }

  return 'Unknown';
}

export async function parseIndirectClassData() {
  const textbox = document.getElementById('indirectPrerequisiteData');
  const rawText = textbox.value;
  const result = parseIndirectPrerequisiteText(rawText);

  if (!result.ok) {
    setIndirectPrerequisiteData(null);
    setIndirectParseFailed(result.code !== 'EMPTY_INDIRECT_PREREQUISITE');
    setDiagnosticState({
      indirectAccepted: false,
      indirectVariant: null,
      outputGenerated: false,
    });
    recordDiagnostic('indirect-parse-failed', {
      variant: result.variant,
      code: result.code,
    });

    updateStatusIndicator(
      'indirectPrerequisiteStatus',
      'Unable to process Indirect Evidence data.',
      'bad'
    );

    await showDialog(
      `The Student Prerequisite Analyzer could not safely determine the Indirect Evidence from this page.<br><br><strong>Reason:</strong> ${escapeHTML(result.message)}<br><br>No prerequisite determination was made.`
    );

    textbox.value = '';
    return null;
  }

  const rosterData = getState().rosterData;

  if (!rosterData) {
    setIndirectPrerequisiteData(null);
    setIndirectParseFailed(false);
    setDiagnosticState({
      indirectAccepted: false,
      indirectVariant: null,
      outputGenerated: false,
    });
    recordDiagnostic('indirect-blocked-no-roster', {
      code: 'ROSTER_REQUIRED',
    });

    updateStatusIndicator(
      'indirectPrerequisiteStatus',
      'Class Roster data is required first.',
      'bad'
    );

    await showDialog(
      'Please paste and confirm the Class Roster before processing Indirect Evidence data.'
    );

    textbox.value = '';
    return null;
  }

  const parsed = result.data;

  if (!classContextMatches(parsed, rosterData)) {
    setIndirectPrerequisiteData(null);
    setIndirectParseFailed(true);
    setDiagnosticState({
      indirectAccepted: false,
      indirectVariant: null,
      outputGenerated: false,
    });
    recordDiagnostic('indirect-context-mismatch', {
      variant: parsed.variant,
      code: 'CLASS_CONTEXT_MISMATCH',
    });

    updateStatusIndicator(
      'indirectPrerequisiteStatus',
      'Indirect Evidence data does not match the roster.',
      'bad'
    );

    await showDialog(
      `The Indirect Evidence data does not match the confirmed Class Roster:<br>
      <strong>Professor:</strong> ${escapeHTML(parsed.professor || 'N/A')} vs ${escapeHTML(rosterData.professor || 'N/A')}<br>
      <strong>Course:</strong> ${escapeHTML(parsed.course || 'N/A')} vs ${escapeHTML(rosterData.course || 'N/A')}<br>
      <strong>LEC Number:</strong> ${escapeHTML(parsed.lecNum || 'N/A')} vs ${escapeHTML(rosterData.lecNum || 'N/A')}<br>
      <strong>LAB Number:</strong> ${escapeHTML(parsed.labNum || 'N/A')} vs ${escapeHTML(rosterData.labNum || 'N/A')}`
    );

    textbox.value = '';
    return null;
  }

  setIndirectPrerequisiteData(parsed);
  setIndirectParseFailed(false);
  setDiagnosticState({
    indirectAccepted: true,
    indirectVariant: parsed.variant,
    outputGenerated: false,
  });
  recordDiagnostic('indirect-accepted', {
    variant: parsed.variant,
  });

  updateStatusIndicator(
    'indirectPrerequisiteStatus',
    `${indirectVariantLabel(parsed.variant)} Indirect Evidence data processed successfully.`,
    'good'
  );

  return parsed;
}
