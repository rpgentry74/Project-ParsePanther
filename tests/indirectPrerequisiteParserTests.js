// tests/indirectPrerequisiteParserTests.js
import {
  detectIndirectPrerequisiteVariant,
  parseIndirectPrerequisiteText,
} from '../indirectPrerequisiteParser.js';

const facultySample = `Sacramento City College Logo

Return to Services
Indirect Prerequisite Checker [Experimental Service]
Sacramento City College
Professor:\t \tDoe, Jane
Course:\t \tHVAC 364: Electrical Controls
Meetings:\t \t
 \t1:00 am-\t1:00 am\t \tRoom Online 000 (LEC - 18489)
Th\t \t6:00 pm-\t9:05 pm\t \tRoom Lab 116 (LAB - 18490)
Term:\t \tFall 2026
INDIRECT PREQUISITES
Different courses may share the same prerequisite.
LIST OF STUDENTS WHO HAVE COMPLETED THE PREREQUISITE COURSES INDIRECTLY
HVAC 256 (formerly MET 256):
Alpha\tAlex\t0123456\tFall 2025\t@ SCC
Beta\tBailey\t2234567\tSpring 2026\t@ SCC
HVAC 360 (formerly MET 255, MET 360):
Alpha\tAlex\t0123456\tSpring 2026\t@ SCC
HVAC 364 (formerly MET 364):
HVAC 372 (formerly MET 372):
Beta\tBailey\t2234567\tSpring 2026\t@ SCC
`;


const adminSample = `Skip to main content
Sacramento City College Logo
Admin Class List
Services
Indirect Prerequisite Checker
Instructor Jane Doe
Course:
HVAC 364:  Electrical Controls
Professor:
Doe, Jane
Meetings:
  \t 1:00 am - 1:00 am \t Online 000 \t  LEC (18489)
 Th \t 6:00 pm - 9:05 pm \t Lab 116 \t  LAB (18490)
Term:
Fall 2026
Indirect Prerequisites:
 Course Description
Different courses may share the same prerequisite.

List of students who have completed the HVAC 364 prerequisite courses indirectly
HVAC 256 (formerly MET 256):
Last Name\tFirst Name\tStudent ID\tTerm Completed\tCollege
Alpha\tAlex\t0123456\tFall 2025\t@ SCC
Beta\tBailey\t2234567\tSpring 2026\t@ SCC

HVAC 360 (formerly MET 255, MET 360):
Last Name\tFirst Name\tStudent ID\tTerm Completed\tCollege
Alpha\tAlex\t0123456\tSpring 2026\t@ SCC

HVAC 372 (formerly MET 372):
Last Name\tFirst Name\tStudent ID\tTerm Completed\tCollege
Beta\tBailey\t2234567\tSpring 2026\t@ SCC

Class rosters were last updated on Sep 25, 2026.
`;


const adminUnsupportedCourseBlockSample = `Admin Class List
Indirect Prerequisite Checker
Course:
PSYC 335: Research Methods in Psychology
Professor:
Doe, Jane
Meetings:
  \t 1:00 am - 1:00 am \t Online 000 \t LEC (11679)
Indirect Prerequisites:
List of students who have completed the PSYC 335 prerequisite courses indirectly
PSYC 300:
Last Name\tFirst Name\tStudent ID\tTerm Completed\tCollege
Alpha\tAlex\t0123456\tFall 2025\t@ ARC
STAT X-1000:
Last Name\tFirst Name\tStudent ID\tTerm Completed\tCollege
Beta\tBailey\t2234567\tSpring 2026\t@ FLC
`;

const adminCcnTargetSample = `Admin Class List
Indirect Prerequisite Checker
Course:
STAT C1000: Introduction to Statistics
Professor:
Doe, Jane
Meetings:
  \t 1:00 am - 1:00 am \t Online 000 \t LEC (12345)
Indirect Prerequisites:
List of students who have completed the STAT C1000 prerequisite courses indirectly
MATH 300:
Last Name\tFirst Name\tStudent ID\tTerm Completed\tCollege
Alpha\tAlex\t0123456\tFall 2025\t@ ARC
`;

const brokenFacultyStructure = `Indirect Prerequisite Checker [Experimental Service]
Professor:\t \tDoe, Jane
Course:\t \tHVAC 364: Electrical Controls
Meetings:\t \t
 \t1:00 am-\t1:00 am\t \tRoom Online 000 (LEC - 18489)
Th\t \t6:00 pm-\t9:05 pm\t \tRoom Lab 116 (LAB - 18490)
INDIRECT PREQUISITES
LIST OF STUDENTS WHO HAVE COMPLETED THE PREREQUISITE COURSES INDIRECTLY
A heading ParsePanther does not recognize
Alpha\tAlex\t0123456\tFall 2025\t@ SCC
`;

const facultyNonExperimentalColonlessSample = `Sacramento City College Logo
Indirect Prerequisite Checker
Professor:\t \tDoe, Jane
Course:\t \tHVAC 364: Electrical Controls
Meetings:\t \t
 \t1:00 am-\t1:00 am\t \tRoom Online 000 (LEC - 18489)
Th\t \t6:00 pm-\t9:05 pm\t \tRoom Lab 116 (LAB - 18490)
INDIRECT PREREQUISITES
LIST OF STUDENTS WHO HAVE COMPLETED THE PREREQUISITE COURSES INDIRECTLY
HVAC 256 (formerly MET 256)
Alpha\tAlex\t0123456\tFall 2025\t@ SCC
HVAC 360 (formerly MET 255, MET 360)
Beta\tBailey\t2234567\tSpring 2026\t@ SCC
Fall 2026
`;

const adminColonlessSample = `Admin Class List
Indirect Prerequisite Checker
Course:
HVAC 364: Electrical Controls
Professor:
Doe, Jane
Meetings:
  \t 1:00 am - 1:00 am \t Online 000 \t LEC (18489)
 Th \t 6:00 pm - 9:05 pm \t Lab 116 \t LAB (18490)
Indirect Prerequisites:
List of students who have completed the HVAC 364 prerequisite courses indirectly
HVAC 256 (formerly MET 256)
Last Name\tFirst Name\tStudent ID\tTerm Completed\tCollege
Alpha\tAlex\t0123456\tFall 2025\t@ SCC
HVAC 360 (formerly MET 255, MET 360)
Last Name\tFirst Name\tStudent ID\tTerm Completed\tCollege
Beta\tBailey\t2234567\tSpring 2026\t@ SCC
`;

function assertEqual(actual, expected, message) {
  if (actual !== expected) {
    throw new Error(`${message}: expected "${expected}", received "${actual}"`);
  }
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function runFacultyTest() {
  assertEqual(
    detectIndirectPrerequisiteVariant(facultySample),
    'faculty',
    'Faculty indirect prerequisite detection failed'
  );

  const result = parseIndirectPrerequisiteText(facultySample);

  assert(result.ok, result.message || 'Faculty indirect prerequisite parsing failed');
  assertEqual(result.data.variant, 'faculty', 'Faculty variant missing from output');
  assertEqual(result.data.professor, 'Doe, Jane', 'Faculty professor parsing failed');
  assertEqual(
    result.data.course,
    'HVAC 364: Electrical Controls',
    'Faculty course parsing failed'
  );
  assertEqual(result.data.lecNum, '18489', 'Faculty LEC parsing failed');
  assertEqual(result.data.labNum, '18490', 'Faculty LAB parsing failed');
  assertEqual(
    result.data.prerequisiteCourses['HVAC 256'][0],
    '0123456',
    'Faculty leading-zero student ID was not preserved'
  );
  assertEqual(
    result.data.prerequisiteCourses['HVAC 364'].length,
    0,
    'Empty indirect prerequisite section should be preserved'
  );
  assertEqual(
    result.data.courseAliases['HVAC 360'][0],
    'MET 255',
    'First former-course alias was not captured'
  );
  assertEqual(
    result.data.courseAliases['HVAC 360'][1],
    'MET 360',
    'Second former-course alias was not captured'
  );
}


function runAdminTest() {
  assertEqual(
    detectIndirectPrerequisiteVariant(adminSample),
    'admin',
    'Admin indirect prerequisite detection failed'
  );

  const result = parseIndirectPrerequisiteText(adminSample);

  assert(result.ok, result.message || 'Admin indirect prerequisite parsing failed');
  assertEqual(result.data.variant, 'admin', 'Admin variant missing from output');
  assertEqual(result.data.professor, 'Doe, Jane', 'Admin professor parsing failed');
  assertEqual(
    result.data.course,
    'HVAC 364: Electrical Controls',
    'Admin course parsing failed'
  );
  assertEqual(result.data.lecNum, '18489', 'Admin LEC parsing failed');
  assertEqual(result.data.labNum, '18490', 'Admin LAB parsing failed');
  assertEqual(
    result.data.prerequisiteCourses['HVAC 256'][0],
    '0123456',
    'Admin leading-zero student ID was not preserved'
  );
  assertEqual(
    result.data.courseAliases['HVAC 360'][0],
    'MET 255',
    'Admin first former-course alias was not captured'
  );
  assertEqual(
    result.data.courseAliases['HVAC 360'][1],
    'MET 360',
    'Admin second former-course alias was not captured'
  );
  assert(
    !Object.prototype.hasOwnProperty.call(
      result.data.prerequisiteCourses,
      'HVAC 364'
    ),
    'Admin parser should not invent course sections that are absent from the page'
  );
}


function runAdminCcnTargetTest() {
  assertEqual(
    detectIndirectPrerequisiteVariant(adminCcnTargetSample),
    'admin',
    'Admin CCN target-course detection failed'
  );

  const result = parseIndirectPrerequisiteText(adminCcnTargetSample);

  assert(result.ok, result.message || 'Admin CCN target-course parsing failed');
  assertEqual(
    result.data.course,
    'STAT C1000: Introduction to Statistics',
    'Admin CCN target course was not preserved'
  );
}

function runUnsupportedIndirectCourseBlockFailClosedTest() {
  const result = parseIndirectPrerequisiteText(adminUnsupportedCourseBlockSample);

  assert(!result.ok, 'Unsupported Indirect course blocks with student rows must fail closed');
  assertEqual(
    result.code,
    'INDIRECT_PREREQUISITE_PARSE_FAILED',
    'Unexpected failure code for an unsupported Indirect course block'
  );
}

function runFailClosedTest() {
  const result = parseIndirectPrerequisiteText(brokenFacultyStructure);

  assert(!result.ok, 'Unrecognized indirect course headings must fail closed');
  assertEqual(
    result.code,
    'INDIRECT_PREREQUISITE_PARSE_FAILED',
    'Unexpected failure code for unrecognized indirect headings'
  );
}

function runFacultyNonExperimentalColonlessTest() {
  assertEqual(
    detectIndirectPrerequisiteVariant(facultyNonExperimentalColonlessSample),
    'faculty',
    'Non-experimental Faculty indirect detection failed'
  );

  const result = parseIndirectPrerequisiteText(facultyNonExperimentalColonlessSample);

  assert(result.ok, result.message || 'Non-experimental Faculty indirect parsing failed');
  assertEqual(
    result.data.prerequisiteCourses['HVAC 256'][0],
    '0123456',
    'Faculty colon-less indirect student ID was not preserved'
  );
  assertEqual(
    result.data.courseAliases['HVAC 256'][0],
    'MET 256',
    'Faculty colon-less indirect alias was not captured'
  );
  assertEqual(
    result.data.prerequisiteCourses['HVAC 360'][0],
    '2234567',
    'Faculty colon-less multi-alias course student ID was not preserved'
  );
  assertEqual(
    result.data.courseAliases['HVAC 360'][1],
    'MET 360',
    'Faculty colon-less second alias was not captured'
  );
  assert(
    !Object.prototype.hasOwnProperty.call(result.data.prerequisiteCourses, 'FALL 2026'),
    'Title Case standalone line must not be treated as a Faculty indirect course header'
  );
}

function runAdminColonlessTest() {
  assertEqual(
    detectIndirectPrerequisiteVariant(adminColonlessSample),
    'admin',
    'Admin colon-less indirect detection failed'
  );

  const result = parseIndirectPrerequisiteText(adminColonlessSample);

  assert(result.ok, result.message || 'Admin colon-less indirect parsing failed');
  assertEqual(
    result.data.prerequisiteCourses['HVAC 256'][0],
    '0123456',
    'Admin colon-less indirect student ID was not preserved'
  );
  assertEqual(
    result.data.courseAliases['HVAC 256'][0],
    'MET 256',
    'Admin colon-less indirect alias was not captured'
  );
  assertEqual(
    result.data.prerequisiteCourses['HVAC 360'][0],
    '2234567',
    'Admin colon-less multi-alias course student ID was not preserved'
  );
  assertEqual(
    result.data.courseAliases['HVAC 360'][1],
    'MET 360',
    'Admin colon-less second alias was not captured'
  );
}

const output = document.getElementById('testResults');

try {
  runFacultyTest();
  runAdminTest();
  runAdminCcnTargetTest();
  runUnsupportedIndirectCourseBlockFailClosedTest();
  runFailClosedTest();
  runFacultyNonExperimentalColonlessTest();
  runAdminColonlessTest();

  output.textContent = 'All indirect prerequisite parser tests passed.';
  output.dataset.status = 'passed';
  console.log('All indirect prerequisite parser tests passed.');
} catch (error) {
  output.textContent = `Indirect prerequisite parser test failed: ${error.message}`;
  output.dataset.status = 'failed';
  console.error(error);
}
