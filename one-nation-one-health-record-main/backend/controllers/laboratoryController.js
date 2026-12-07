const { v4: uuidv4 } = require('uuid');
const LabTest = require('../models/LabTest');
const HealthRecord = require('../models/HealthRecord');
const User = require('../models/User');
const Institution = require('../models/Institution');
const { TEST_STATUS, TEST_PRIORITY } = require('../config/constants');
const { createAuditLog } = require('../middleware/auditLogger');
const { escapeRegex, parsePagination, isSafeDocumentUrl } = require('../utils/queryHelpers');
const { decryptLabTest } = require('../utils/encryption');
const { serializeUser, serializeLabTest, serializeHealthRecord } = require('../utils/serializers');

const getLabScopeFilter = async (labUser, onlyAssigned = false) => {
  if (onlyAssigned || !labUser) return { laboratory: labUser._id };
  const otherLabInsts = await Institution.find({
    type: 'laboratory',
    ...(labUser.institutionId ? { _id: { $ne: labUser.institutionId } } : {}),
  }).select('_id');
  const excludedInstIds = otherLabInsts.map((i) => i._id);
  const unassignedCondition = {
    $or: [{ laboratory: null }, { laboratory: { $exists: false } }],
  };
  return {
    $or: [
      { laboratory: labUser._id },
      excludedInstIds.length > 0
        ? { $and: [unassignedCondition, { institution: { $nin: excludedInstIds } }] }
        : unassignedCondition,
    ],
  };
};

const canLabAccessTest = async (labUser, labTest) => {
  if (!labTest) return false;
  if (labTest.laboratory) {
    const assignedId = labTest.laboratory._id || labTest.laboratory;
    return assignedId.equals ? assignedId.equals(labUser._id) : String(assignedId) === String(labUser._id);
  }
  if (labTest.institution) {
    const instId = labTest.institution._id || labTest.institution;
    const inst = await Institution.findById(instId).select('type');
    if (
      inst &&
      inst.type === 'laboratory' &&
      (!labUser.institutionId || String(inst._id) !== String(labUser.institutionId))
    ) {
      return false;
    }
  }
  return true;
};

/**
 * GET /api/laboratory/dashboard & /api/laboratory/overview
 */
const getDashboard = async (req, res, next) => {
  try {
    const labId = req.user._id;
    const scope = await getLabScopeFilter(req.user);
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [
      pendingRequests,
      sampleCollected,
      inProgress,
      completedToday,
      totalCompleted,
      statPriorityCount,
      urgentTestsRaw,
      recentTestRequestsRaw,
    ] = await Promise.all([
      LabTest.countDocuments({
        ...scope,
        status: { $in: [TEST_STATUS.ORDERED, TEST_STATUS.REQUESTED] },
      }),
      LabTest.countDocuments({ ...scope, status: TEST_STATUS.SAMPLE_COLLECTED }),
      LabTest.countDocuments({ ...scope, status: TEST_STATUS.IN_PROGRESS }),
      LabTest.countDocuments({
        laboratory: labId,
        status: TEST_STATUS.COMPLETED,
        updatedAt: { $gte: startOfToday },
      }),
      LabTest.countDocuments({ ...scope, status: TEST_STATUS.COMPLETED }),
      LabTest.countDocuments({
        ...scope,
        priority: { $in: [TEST_PRIORITY.STAT, TEST_PRIORITY.URGENT] },
        status: { $ne: TEST_STATUS.COMPLETED },
      }),
      LabTest.find({
        ...scope,
        priority: { $in: [TEST_PRIORITY.STAT, TEST_PRIORITY.URGENT] },
        status: { $nin: [TEST_STATUS.COMPLETED, TEST_STATUS.CANCELLED] },
      })
        .sort({ createdAt: -1 })
        .limit(5)
        .populate('patient', 'name abhaId abhaAddress')
        .populate('orderedBy', 'name specialization')
        .populate('laboratory', 'name institutionName')
        .populate('institution', 'name type'),
      LabTest.find(scope)
        .sort({ createdAt: -1 })
        .limit(5)
        .populate('patient', 'name abhaId abhaAddress')
        .populate('orderedBy', 'name specialization')
        .populate('laboratory', 'name institutionName')
        .populate('institution', 'name type'),
    ]);

    const stats = {
      pendingRequests,
      pendingTests: pendingRequests + sampleCollected + inProgress,
      sampleCollected,
      inProgress,
      completedToday,
      totalCompleted,
      completedReports: totalCompleted,
      statPriorityCount,
      urgentCases: statPriorityCount,
    };

    return res.status(200).json({
      success: true,
      laboratory: serializeUser(req.user),
      stats,
      data: stats,
      urgentTests: urgentTestsRaw.map(serializeLabTest),
      recentTestRequests: recentTestRequestsRaw.map(serializeLabTest),
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/laboratory/test-requests
 */
const getTestRequests = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const andFilters = [await getLabScopeFilter(req.user, req.query.assignedToMe === 'true')];

    if (req.query.status) andFilters.push({ status: req.query.status });
    if (req.query.category) andFilters.push({ category: String(req.query.category).toLowerCase() });
    if (req.query.priority) andFilters.push({ priority: String(req.query.priority).toLowerCase() });
    if (req.query.patientId) andFilters.push({ patient: req.query.patientId });

    if (req.query.search) {
      const regex = new RegExp(escapeRegex(req.query.search), 'i');
      const matchingPatients = await User.find({
        $or: [{ name: regex }, { abhaId: regex }, { abhaAddress: regex }],
      }).select('_id');
      andFilters.push({
        $or: [
          { testName: regex },
          { testCode: regex },
          { patient: { $in: matchingPatients.map((p) => p._id) } },
        ],
      });
    }

    const filter = andFilters.length === 1 ? andFilters[0] : { $and: andFilters };

    const [testRequestsRaw, total] = await Promise.all([
      LabTest.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('patient', 'name abhaId abhaAddress gender dob')
        .populate('orderedBy', 'name specialization institutionName')
        .populate('laboratory', 'name institutionName')
        .populate('institution', 'name type')
        .populate('healthRecord', 'title recordType'),
      LabTest.countDocuments(filter),
    ]);

    const testRequests = testRequestsRaw.map(serializeLabTest);

    return res.status(200).json({
      success: true,
      testRequests,
      data: testRequests,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    return next(error);
  }
};

const getTestRequestById = async (req, res, next) => {
  try {
    const test = await LabTest.findById(req.params.id)
      .populate('patient', 'name abhaId abhaAddress gender dob')
      .populate('orderedBy', 'name specialization institutionName')
      .populate('laboratory', 'name institutionName')
      .populate('institution', 'name type');
    if (!test) {
      return res.status(404).json({ success: false, message: 'Lab test request not found.' });
    }
    if (!(await canLabAccessTest(req.user, test))) {
      await createAuditLog(
        req.user._id,
        'UNAUTHORIZED_LAB_ACCESS',
        'LabTest',
        test._id,
        { action: 'VIEW_LAB_TEST' },
        req,
        'denied'
      );
      return res.status(403).json({
        success: false,
        message: 'Access denied. This lab order is assigned to another laboratory.',
      });
    }
    const serialized = serializeLabTest(test);
    return res.status(200).json({ success: true, testRequest: serialized, data: serialized });
  } catch (error) {
    return next(error);
  }
};

/**
 * PUT /api/laboratory/test/:id/status & PATCH /api/laboratory/test-requests/:id/status
 */
const updateTestStatus = async (req, res, next) => {
  try {
    const { status, sampleCollectedAt, notes } = req.body;
    if (!status || !Object.values(TEST_STATUS).includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid status. Allowed values: ${Object.values(TEST_STATUS).join(', ')}`,
      });
    }

    const labTest = await LabTest.findById(req.params.id);
    if (!labTest) {
      return res.status(404).json({ success: false, message: 'Lab test request not found.' });
    }
    if (!(await canLabAccessTest(req.user, labTest))) {
      await createAuditLog(
        req.user._id,
        'UNAUTHORIZED_LAB_ACCESS',
        'LabTest',
        labTest._id,
        { action: 'UPDATE_STATUS' },
        req,
        'denied'
      );
      return res.status(403).json({
        success: false,
        message: 'Access denied. This lab order is assigned to another laboratory.',
      });
    }

    if (!labTest.laboratory) labTest.laboratory = req.user._id;
    if (!labTest.institution && req.user.institutionId) labTest.institution = req.user.institutionId;

    labTest.status = status;
    if (notes !== undefined) labTest.notes = notes;
    if (status === TEST_STATUS.SAMPLE_COLLECTED && !labTest.sampleCollectedAt) {
      labTest.sampleCollectedAt = sampleCollectedAt ? new Date(sampleCollectedAt) : new Date();
    }

    await labTest.save();
    await labTest.populate([
      { path: 'patient', select: 'name abhaId' },
      { path: 'orderedBy', select: 'name specialization' },
      { path: 'laboratory', select: 'name institutionName' },
      { path: 'institution', select: 'name type' },
    ]);

    await createAuditLog(
      req.user._id,
      'UPDATE_LAB_TEST_STATUS',
      'LabTest',
      labTest._id,
      { status: labTest.status, testName: labTest.testName },
      req
    );

    const serialized = serializeLabTest(labTest);

    return res.status(200).json({
      success: true,
      message: 'Lab test status updated',
      labTest: serialized,
      data: serialized,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/laboratory/test/:id/results & POST /api/laboratory/test-requests/:id/results
 */
const submitTestResults = async (req, res, next) => {
  try {
    let { results, parameters, normalRange, interpretation, isAbnormal } = req.body;

    if (typeof parameters === 'string') {
      try {
        parameters = JSON.parse(parameters);
      } catch {
        parameters = [];
      }
    }
    if (typeof results === 'string') {
      try {
        results = JSON.parse(results);
      } catch {
        // leave as string
      }
    }

    if (!results && Array.isArray(parameters) && parameters.length > 0) {
      results = parameters.reduce((acc, p) => {
        if (p.name) {
          acc[p.name] = p.unit ? `${p.value} ${p.unit}`.trim() : String(p.value || '');
        }
        return acc;
      }, {});
    }

    if ((results === undefined || results === null) && (!Array.isArray(parameters) || parameters.length === 0)) {
      return res.status(400).json({
        success: false,
        message: 'Test results or structured parameters are required.',
      });
    }

    const labTest = await LabTest.findById(req.params.id);
    if (!labTest) {
      return res.status(404).json({ success: false, message: 'Lab test request not found.' });
    }
    if (!(await canLabAccessTest(req.user, labTest))) {
      await createAuditLog(
        req.user._id,
        'UNAUTHORIZED_LAB_ACCESS',
        'LabTest',
        labTest._id,
        { action: 'SUBMIT_RESULTS' },
        req,
        'denied'
      );
      return res.status(403).json({
        success: false,
        message: 'Access denied. This lab order is assigned to another laboratory.',
      });
    }

    const existingDecrypted = decryptLabTest(labTest);
    const mergedResults = results !== undefined ? results : existingDecrypted.results;
    const mergedParameters = Array.isArray(parameters)
      ? parameters
      : existingDecrypted.parameters || [];
    const mergedInterpretation =
      interpretation !== undefined ? interpretation : existingDecrypted.interpretation;
    const mergedIsAbnormal =
      isAbnormal !== undefined
        ? isAbnormal === true || isAbnormal === 'true'
        : Boolean(labTest.isAbnormal);

    labTest.laboratory = labTest.laboratory || req.user._id;
    labTest.institution = labTest.institution || req.user.institutionId;
    if (mergedResults !== undefined) labTest.results = mergedResults;
    if (Array.isArray(mergedParameters)) labTest.parameters = mergedParameters;
    if (normalRange !== undefined) labTest.normalRange = normalRange;
    if (mergedInterpretation !== undefined) labTest.interpretation = mergedInterpretation;
    labTest.isAbnormal = mergedIsAbnormal;
    if (req.file) {
      labTest.reportUrl = `/api/documents/${req.file.filename}`;
    }
    labTest.status = TEST_STATUS.COMPLETED;

    let healthRecord = null;
    if (labTest.healthRecord) {
      healthRecord = await HealthRecord.findById(labTest.healthRecord);
    }

    const docEntries = [];
    if (req.file) {
      docEntries.push({
        fileName: req.file.originalname,
        fileUrl: `/api/documents/${req.file.filename}`,
        fileType: req.file.mimetype,
        uploadedAt: new Date(),
      });
    }

    const recordPayload = {
      testName: labTest.testName,
      testCode: labTest.testCode,
      category: labTest.category,
      results: mergedResults,
      parameters: mergedParameters,
      normalRange: labTest.normalRange,
      interpretation: mergedInterpretation,
      isAbnormal: mergedIsAbnormal,
      labTestId: labTest._id,
    };

    if (healthRecord && healthRecord.recordType === 'lab_report') {
      healthRecord.data = recordPayload;
      healthRecord.description = mergedInterpretation || healthRecord.description;
      if (docEntries.length) healthRecord.documents.push(...docEntries);
      await healthRecord.save();
    } else {
      healthRecord = await HealthRecord.create({
        patient: labTest.patient,
        recordType: 'lab_report',
        title: `Lab Report: ${labTest.testName}`,
        description: mergedInterpretation || `Diagnostic results for ${labTest.testName}`,
        data: recordPayload,
        fhirResourceType: 'DiagnosticReport',
        fhirResourceId: `diag-${uuidv4().slice(0, 10)}`,
        createdBy: req.user._id,
        institution: labTest.institution || req.user.institutionId,
        documents: docEntries,
        tags: [labTest.category, 'lab_report'].filter(Boolean),
      });
      labTest.healthRecord = healthRecord._id;
    }

    await labTest.save();
    await labTest.populate([
      { path: 'patient', select: 'name abhaId' },
      { path: 'orderedBy', select: 'name specialization' },
      { path: 'laboratory', select: 'name institutionName' },
      { path: 'institution', select: 'name type' },
    ]);

    await createAuditLog(
      req.user._id,
      'SUBMIT_LAB_RESULTS',
      'LabTest',
      labTest._id,
      { patientId: labTest.patient?._id || labTest.patient, testName: labTest.testName, healthRecordId: healthRecord._id },
      req
    );

    const serialized = serializeLabTest(labTest);

    return res.status(200).json({
      success: true,
      message: 'Lab test results submitted successfully',
      labTest: serialized,
      data: serialized,
      healthRecord: serializeHealthRecord(healthRecord),
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/laboratory/test/:id/report
 */
const uploadTestReport = async (req, res, next) => {
  try {
    const labTest = await LabTest.findById(req.params.id);
    if (!labTest) {
      return res.status(404).json({ success: false, message: 'Lab test request not found.' });
    }
    if (!(await canLabAccessTest(req.user, labTest))) {
      await createAuditLog(
        req.user._id,
        'UNAUTHORIZED_LAB_ACCESS',
        'LabTest',
        labTest._id,
        { action: 'UPLOAD_REPORT' },
        req,
        'denied'
      );
      return res.status(403).json({
        success: false,
        message: 'Access denied. This lab order is assigned to another laboratory.',
      });
    }

    let reportUrl = req.body.reportUrl;
    let fileName = req.body.fileName || `${labTest.testName}-report.pdf`;
    let fileType = req.body.fileType || 'application/pdf';

    if (req.file) {
      reportUrl = `/api/documents/${req.file.filename}`;
      fileName = req.file.originalname;
      fileType = req.file.mimetype;
    }

    if (!reportUrl) {
      return res.status(400).json({ success: false, message: 'Report file or reportUrl is required.' });
    }
    if (!req.file && !isSafeDocumentUrl(reportUrl)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid reportUrl. Only http(s) URLs or /api/documents/ paths are permitted.',
      });
    }

    const decryptedExisting = decryptLabTest(labTest);
    labTest.laboratory = labTest.laboratory || req.user._id;
    labTest.reportUrl = reportUrl;

    const docEntry = {
      fileName,
      fileUrl: reportUrl,
      fileType,
      uploadedAt: new Date(),
    };

    let healthRecord = labTest.healthRecord
      ? await HealthRecord.findById(labTest.healthRecord)
      : null;

    if (healthRecord) {
      healthRecord.documents.push(docEntry);
      await healthRecord.save();
    } else {
      healthRecord = await HealthRecord.create({
        patient: labTest.patient,
        recordType: 'lab_report',
        title: `Lab Report: ${labTest.testName}`,
        description: decryptedExisting.interpretation || `Uploaded report for ${labTest.testName}`,
        data: {
          testName: labTest.testName,
          testCode: labTest.testCode,
          category: labTest.category,
          results: decryptedExisting.results,
          parameters: decryptedExisting.parameters || [],
          normalRange: labTest.normalRange,
          interpretation: decryptedExisting.interpretation,
        },
        fhirResourceType: 'DiagnosticReport',
        fhirResourceId: `diag-${uuidv4().slice(0, 10)}`,
        createdBy: req.user._id,
        institution: labTest.institution || req.user.institutionId,
        documents: [docEntry],
        tags: [labTest.category, 'lab_report'].filter(Boolean),
      });
      labTest.healthRecord = healthRecord._id;
    }

    await labTest.save();

    await createAuditLog(
      req.user._id,
      'UPLOAD_LAB_REPORT',
      'LabTest',
      labTest._id,
      { reportUrl, fileName },
      req
    );

    const serialized = serializeLabTest(labTest);

    return res.status(200).json({
      success: true,
      message: 'Lab report uploaded successfully',
      labTest: serialized,
      data: serialized,
      healthRecord: serializeHealthRecord(healthRecord),
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/laboratory/reports
 */
const getReports = async (req, res, next) => {
  try {
    const scope = await getLabScopeFilter(req.user);
    const filter = {
      ...scope,
      status: { $in: [TEST_STATUS.COMPLETED, TEST_STATUS.IN_PROGRESS] },
    };

    const reportsRaw = await LabTest.find(filter)
      .sort({ updatedAt: -1 })
      .populate('patient', 'name abhaId')
      .populate('orderedBy', 'name specialization')
      .populate('laboratory', 'name institutionName')
      .populate('institution', 'name type');

    const reports = reportsRaw.map(serializeLabTest);
    return res.status(200).json({ success: true, reports, data: reports });
  } catch (error) {
    return next(error);
  }
};

const getReportById = async (req, res, next) => {
  return getTestRequestById(req, res, next);
};

const downloadReport = async (req, res, next) => {
  try {
    const test = await LabTest.findById(req.params.id)
      .populate('patient', 'name abhaId')
      .populate('orderedBy', 'name specialization')
      .populate('laboratory', 'name institutionName')
      .populate('institution', 'name type');

    if (!test) {
      return res.status(404).json({ success: false, message: 'Lab report not found.' });
    }
    if (!(await canLabAccessTest(req.user, test))) {
      await createAuditLog(
        req.user._id,
        'UNAUTHORIZED_LAB_ACCESS',
        'LabTest',
        test._id,
        { action: 'DOWNLOAD_REPORT' },
        req,
        'denied'
      );
      return res.status(403).json({
        success: false,
        message: 'Access denied. This lab report is assigned to another laboratory.',
      });
    }

    const serialized = serializeLabTest(test);
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="lab-report-${test._id}.json"`);
    return res.status(200).send(JSON.stringify(serialized, null, 2));
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getDashboard,
  getTestRequests,
  getTestRequestById,
  updateTestStatus,
  submitTestResults,
  uploadTestReport,
  getReports,
  getReportById,
  downloadReport,
};
