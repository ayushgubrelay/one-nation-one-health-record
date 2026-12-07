const Prescription = require('../models/Prescription');
const Medicine = require('../models/Medicine');
const User = require('../models/User');
const Consent = require('../models/Consent');
const { PRESCRIPTION_STATUS, CONSENT_STATUS } = require('../config/constants');
const { createAuditLog } = require('../middleware/auditLogger');
const { escapeRegex, parsePagination, findActiveConsent } = require('../utils/queryHelpers');
const {
  serializeUser,
  serializePrescription,
  serializeMedicine,
} = require('../utils/serializers');

const getAuthorizedPrescriptionFilter = async (pharmacyId) => {
  const now = new Date();
  const consents = await Consent.find({
    requester: pharmacyId,
    status: CONSENT_STATUS.GRANTED,
    $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
  }).select('patient healthRecordTypes');

  const consentedPatientIds = consents
    .filter((c) => {
      const types = c.healthRecordTypes || [];
      return types.length === 0 || types.includes('all') || types.includes('prescription');
    })
    .map((c) => c.patient);

  return {
    $or: [
      { patient: { $in: consentedPatientIds } },
      { authorizedPharmacies: pharmacyId },
      { dispensedBy: pharmacyId },
      { verifiedBy: pharmacyId },
    ],
  };
};

const canPharmacyAccessPrescription = async (pharmacyId, prescription) => {
  if (!prescription) return false;
  if (
    Array.isArray(prescription.authorizedPharmacies) &&
    prescription.authorizedPharmacies.some((id) => id.equals(pharmacyId))
  ) {
    return true;
  }
  if (prescription.dispensedBy && String(prescription.dispensedBy._id || prescription.dispensedBy) === String(pharmacyId)) {
    return true;
  }
  if (prescription.verifiedBy && String(prescription.verifiedBy._id || prescription.verifiedBy) === String(pharmacyId)) {
    return true;
  }
  const patientId = prescription.patient?._id || prescription.patient;
  const activeConsent = await findActiveConsent(patientId, pharmacyId, 'prescription');
  return Boolean(activeConsent);
};

/**
 * GET /api/pharmacy/dashboard & /api/pharmacy/overview
 */
const getDashboard = async (req, res, next) => {
  try {
    const pharmacyId = req.user._id;
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const thirtyDaysLater = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const authFilter = await getAuthorizedPrescriptionFilter(pharmacyId);

    const [
      pendingPrescriptions,
      verifiedPrescriptions,
      dispensedToday,
      totalDispensed,
      totalMedicines,
      lowStockMedicinesRaw,
      expiringSoonCount,
      recentPrescriptionsRaw,
    ] = await Promise.all([
      Prescription.countDocuments({
        ...authFilter,
        status: { $in: [PRESCRIPTION_STATUS.ACTIVE, PRESCRIPTION_STATUS.PENDING, PRESCRIPTION_STATUS.VERIFIED] },
      }),
      Prescription.countDocuments({ ...authFilter, status: PRESCRIPTION_STATUS.VERIFIED }),
      Prescription.countDocuments({
        dispensedBy: pharmacyId,
        status: PRESCRIPTION_STATUS.DISPENSED,
        dispensedAt: { $gte: startOfToday },
      }),
      Prescription.countDocuments({ dispensedBy: pharmacyId, status: PRESCRIPTION_STATUS.DISPENSED }),
      Medicine.countDocuments({ pharmacy: pharmacyId, isActive: true }),
      Medicine.find({
        pharmacy: pharmacyId,
        isActive: true,
        $expr: { $lte: ['$quantity', '$reorderLevel'] },
      }).sort({ quantity: 1 }),
      Medicine.countDocuments({
        pharmacy: pharmacyId,
        isActive: true,
        expiryDate: { $gte: now, $lte: thirtyDaysLater },
      }),
      Prescription.find(authFilter)
        .sort({ createdAt: -1 })
        .limit(5)
        .populate('patient', 'name abhaId abhaAddress')
        .populate('doctor', 'name specialization institutionName'),
    ]);

    const stats = {
      pendingPrescriptions,
      verifiedPrescriptions,
      authorizedPrescriptions: pendingPrescriptions + totalDispensed,
      dispensedToday,
      totalDispensed,
      dispensedCount: totalDispensed,
      totalMedicines,
      totalSkus: totalMedicines,
      lowStockCount: lowStockMedicinesRaw.length,
      expiringSoonCount,
    };

    return res.status(200).json({
      success: true,
      pharmacy: serializeUser(req.user),
      stats,
      data: stats,
      lowStockMedicines: lowStockMedicinesRaw.map(serializeMedicine),
      recentPrescriptions: recentPrescriptionsRaw.map(serializePrescription),
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/pharmacy/prescriptions
 */
const getPrescriptions = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const authFilter = await getAuthorizedPrescriptionFilter(req.user._id);
    const andFilters = [authFilter];

    if (req.query.status) andFilters.push({ status: req.query.status });
    if (req.query.patientId) andFilters.push({ patient: req.query.patientId });

    if (req.query.search) {
      const regex = new RegExp(escapeRegex(req.query.search), 'i');
      const matchingPatients = await User.find({
        $or: [{ name: regex }, { abhaId: regex }, { abhaAddress: regex }],
      }).select('_id');
      const patientIds = matchingPatients.map((p) => p._id);
      andFilters.push({ $or: [{ diagnosis: regex }, { patient: { $in: patientIds } }] });
    }

    const filter = andFilters.length === 1 ? andFilters[0] : { $and: andFilters };

    const [prescriptionsRaw, total] = await Promise.all([
      Prescription.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('patient', 'name abhaId abhaAddress')
        .populate('doctor', 'name specialization registrationNumber institutionName')
        .populate('verifiedBy', 'name institutionName')
        .populate('dispensedBy', 'name institutionName'),
      Prescription.countDocuments(filter),
    ]);

    const prescriptions = prescriptionsRaw.map(serializePrescription);

    return res.status(200).json({
      success: true,
      prescriptions,
      data: prescriptions,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/pharmacy/prescriptions/:id
 */
const getPrescriptionById = async (req, res, next) => {
  try {
    const rx = await Prescription.findById(req.params.id)
      .populate('patient', 'name abhaId abhaAddress')
      .populate('doctor', 'name specialization registrationNumber institutionName');
    if (!rx) {
      return res.status(404).json({ success: false, message: 'Prescription not found.' });
    }
    const allowed = await canPharmacyAccessPrescription(req.user._id, rx);
    if (!allowed) {
      await createAuditLog(
        req.user._id,
        'UNAUTHORIZED_PRESCRIPTION_ACCESS',
        'Prescription',
        rx._id,
        { patientId: rx.patient?._id || rx.patient },
        req,
        'denied'
      );
      return res.status(403).json({
        success: false,
        consentRequired: true,
        message: 'Access denied. Valid patient consent or pharmacy authorization is required.',
      });
    }
    const serialized = serializePrescription(rx);
    return res.status(200).json({ success: true, prescription: serialized, data: serialized });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/pharmacy/verify-prescription/:id & PATCH /api/pharmacy/prescriptions/:id/verify
 */
const verifyPrescription = async (req, res, next) => {
  try {
    const prescription = await Prescription.findById(req.params.id)
      .populate('patient', 'name abhaId abhaAddress')
      .populate('doctor', 'name specialization registrationNumber institutionName');

    if (!prescription) {
      return res.status(404).json({ success: false, message: 'Prescription not found.' });
    }

    const allowed = await canPharmacyAccessPrescription(req.user._id, prescription);
    if (!allowed) {
      await createAuditLog(
        req.user._id,
        'UNAUTHORIZED_PRESCRIPTION_ACCESS',
        'Prescription',
        prescription._id,
        { patientId: prescription.patient?._id || prescription.patient, action: 'VERIFY' },
        req,
        'denied'
      );
      return res.status(403).json({
        success: false,
        consentRequired: true,
        message: 'Access denied. Not authorized to verify this prescription.',
      });
    }

    if (
      [PRESCRIPTION_STATUS.CANCELLED, PRESCRIPTION_STATUS.EXPIRED, PRESCRIPTION_STATUS.DISPENSED].includes(
        prescription.status
      )
    ) {
      return res.status(400).json({
        success: false,
        message: `Cannot verify prescription with status "${prescription.status}".`,
      });
    }

    const stockCheck = await Promise.all(
      prescription.medicines.map(async (med) => {
        const regex = new RegExp(`^${escapeRegex(med.name.split(' ')[0])}`, 'i');
        const stockItem = await Medicine.findOne({
          pharmacy: req.user._id,
          isActive: true,
          $or: [{ name: regex }, { genericName: regex }],
        });
        const requiredQty = Number(med.quantity) || 1;
        return {
          medicine: med.name,
          requiredQuantity: requiredQty,
          inInventory: Boolean(stockItem),
          availableQuantity: stockItem ? stockItem.quantity : 0,
          sufficient: stockItem ? stockItem.quantity >= requiredQty : false,
        };
      })
    );

    prescription.isVerified = true;
    prescription.verifiedBy = req.user._id;
    prescription.verifiedAt = new Date();
    prescription.status = PRESCRIPTION_STATUS.VERIFIED;
    await prescription.save();

    await createAuditLog(
      req.user._id,
      'VERIFY_PRESCRIPTION',
      'Prescription',
      prescription._id,
      { patientId: prescription.patient?._id, stockCheck },
      req
    );

    const serialized = serializePrescription(prescription);

    return res.status(200).json({
      success: true,
      message: 'Prescription verified successfully',
      prescription: serialized,
      data: serialized,
      stockCheck,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/pharmacy/dispense/:id & POST /api/pharmacy/prescriptions/:id/dispense
 */
const dispensePrescription = async (req, res, next) => {
  try {
    const prescription = await Prescription.findById(req.params.id);
    if (!prescription) {
      return res.status(404).json({ success: false, message: 'Prescription not found.' });
    }

    const allowed = await canPharmacyAccessPrescription(req.user._id, prescription);
    if (!allowed) {
      await createAuditLog(
        req.user._id,
        'UNAUTHORIZED_PRESCRIPTION_ACCESS',
        'Prescription',
        prescription._id,
        { patientId: prescription.patient, action: 'DISPENSE' },
        req,
        'denied'
      );
      return res.status(403).json({
        success: false,
        consentRequired: true,
        message: 'Access denied. Not authorized to dispense this prescription.',
      });
    }

    if (prescription.status === PRESCRIPTION_STATUS.DISPENSED) {
      return res.status(400).json({ success: false, message: 'Prescription has already been dispensed.' });
    }

    if ([PRESCRIPTION_STATUS.CANCELLED, PRESCRIPTION_STATUS.EXPIRED].includes(prescription.status)) {
      return res.status(400).json({
        success: false,
        message: `Cannot dispense prescription with status "${prescription.status}".`,
      });
    }

    const customItems = Array.isArray(req.body.items) ? req.body.items : null;
    const itemsToProcess = customItems || prescription.medicines;

    const inventoryUpdates = [];
    for (const item of itemsToProcess) {
      let medDoc = null;
      if (item.medicineId && /^[0-9a-fA-F]{24}$/.test(String(item.medicineId))) {
        medDoc = await Medicine.findOne({
          _id: item.medicineId,
          pharmacy: req.user._id,
          isActive: true,
        });
      }
      if (!medDoc && item.name) {
        const regex = new RegExp(`^${escapeRegex(item.name.split(' ')[0])}`, 'i');
        medDoc = await Medicine.findOne({
          pharmacy: req.user._id,
          isActive: true,
          $or: [{ name: regex }, { genericName: regex }],
        });
      }

      const qtyToDeduct = Number(item.quantity) || 1;
      if (medDoc) {
        if (medDoc.quantity < qtyToDeduct) {
          return res.status(400).json({
            success: false,
            message: `Insufficient inventory for ${medDoc.name}: available ${medDoc.quantity}, required ${qtyToDeduct}.`,
          });
        }
        medDoc.quantity -= qtyToDeduct;
        await medDoc.save();
        inventoryUpdates.push({
          medicineId: medDoc._id,
          name: medDoc.name,
          deducted: qtyToDeduct,
          remainingQuantity: medDoc.quantity,
        });
      }
    }

    prescription.status = PRESCRIPTION_STATUS.DISPENSED;
    prescription.dispensedBy = req.user._id;
    prescription.dispensedAt = new Date();
    if (req.body.counselingNotes) prescription.counselingNotes = req.body.counselingNotes;
    if (customItems) prescription.dispensedItems = customItems;
    if (!prescription.isVerified) {
      prescription.isVerified = true;
      prescription.verifiedBy = req.user._id;
      prescription.verifiedAt = new Date();
    }
    await prescription.save();

    await prescription.populate([
      { path: 'patient', select: 'name abhaId abhaAddress' },
      { path: 'doctor', select: 'name specialization institutionName' },
      { path: 'dispensedBy', select: 'name institutionName' },
    ]);

    await createAuditLog(
      req.user._id,
      'DISPENSE_PRESCRIPTION',
      'Prescription',
      prescription._id,
      { inventoryUpdates },
      req
    );

    const serialized = serializePrescription(prescription);

    return res.status(200).json({
      success: true,
      message: 'Prescription dispensed successfully',
      prescription: serialized,
      data: serialized,
      inventoryUpdates,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/pharmacy/dispenses
 */
const getDispenseHistory = async (req, res, next) => {
  try {
    const dispensesRaw = await Prescription.find({
      dispensedBy: req.user._id,
      status: PRESCRIPTION_STATUS.DISPENSED,
    })
      .sort({ dispensedAt: -1 })
      .populate('patient', 'name abhaId')
      .populate('doctor', 'name specialization institutionName')
      .populate('dispensedBy', 'name institutionName');

    const dispenses = dispensesRaw.map(serializePrescription);
    return res.status(200).json({ success: true, dispenses, data: dispenses });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/pharmacy/inventory
 */
const getInventory = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = { pharmacy: req.user._id, isActive: true };

    if (req.query.category) filter.category = req.query.category;
    if (req.query.dosageForm) filter.dosageForm = req.query.dosageForm;
    if (req.query.lowStock === 'true') {
      filter.$expr = { $lte: ['$quantity', '$reorderLevel'] };
    }
    if (req.query.expired === 'true') {
      filter.expiryDate = { $lt: new Date() };
    }
    if (req.query.search) {
      const regex = new RegExp(escapeRegex(req.query.search), 'i');
      filter.$or = [{ name: regex }, { genericName: regex }, { manufacturer: regex }];
    }

    const [medicinesRaw, total] = await Promise.all([
      Medicine.find(filter).sort({ name: 1 }).skip(skip).limit(limit),
      Medicine.countDocuments(filter),
    ]);

    const medicines = medicinesRaw.map(serializeMedicine);

    return res.status(200).json({
      success: true,
      medicines,
      data: medicines,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/pharmacy/inventory/low-stock
 */
const getLowStockAlerts = async (req, res, next) => {
  try {
    const alertsRaw = await Medicine.find({
      pharmacy: req.user._id,
      isActive: true,
      $expr: { $lte: ['$quantity', '$reorderLevel'] },
    }).sort({ quantity: 1 });
    const alerts = alertsRaw.map(serializeMedicine);
    return res.status(200).json({ success: true, alerts, data: alerts });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/pharmacy/inventory
 */
const addInventoryItem = async (req, res, next) => {
  try {
    const payload = {
      name: req.body.name,
      genericName: req.body.genericName,
      manufacturer: req.body.manufacturer,
      category: req.body.category,
      dosageForm: req.body.dosageForm || 'tablet',
      strength: req.body.strength,
      batchNumber: req.body.batchNumber || req.body.batchNo,
      expiryDate: req.body.expiryDate,
      quantity: req.body.quantity !== undefined ? Number(req.body.quantity) : Number(req.body.stock || 0),
      reorderLevel: Number(req.body.reorderLevel || 10),
      price: req.body.price !== undefined ? Number(req.body.price) : Number(req.body.unitPrice || 0),
      pharmacy: req.user._id,
    };

    const medicine = await Medicine.create(payload);

    await createAuditLog(
      req.user._id,
      'ADD_MEDICINE',
      'Medicine',
      medicine._id,
      { name: medicine.name, quantity: medicine.quantity },
      req
    );

    const serialized = serializeMedicine(medicine);

    return res.status(201).json({
      success: true,
      message: 'Medicine added to inventory',
      medicine: serialized,
      data: serialized,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * PUT/PATCH /api/pharmacy/inventory/:id
 */
const updateInventoryItem = async (req, res, next) => {
  try {
    const medicine = await Medicine.findOne({
      _id: req.params.id,
      pharmacy: req.user._id,
    });

    if (!medicine) {
      return res.status(404).json({
        success: false,
        message: 'Medicine item not found in your pharmacy inventory.',
      });
    }

    const updatableFields = [
      'name',
      'genericName',
      'manufacturer',
      'category',
      'dosageForm',
      'strength',
      'batchNumber',
      'expiryDate',
      'quantity',
      'reorderLevel',
      'price',
      'isActive',
    ];

    updatableFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        medicine[field] = req.body[field];
      }
    });

    if (req.body.stock !== undefined) medicine.quantity = Number(req.body.stock);
    if (req.body.batchNo !== undefined) medicine.batchNumber = req.body.batchNo;
    if (req.body.unitPrice !== undefined) medicine.price = Number(req.body.unitPrice);

    await medicine.save();

    await createAuditLog(
      req.user._id,
      'UPDATE_MEDICINE',
      'Medicine',
      medicine._id,
      { name: medicine.name, quantity: medicine.quantity },
      req
    );

    const serialized = serializeMedicine(medicine);

    return res.status(200).json({
      success: true,
      message: 'Medicine inventory updated',
      medicine: serialized,
      data: serialized,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * DELETE /api/pharmacy/inventory/:id
 */
const deleteInventoryItem = async (req, res, next) => {
  try {
    const medicine = await Medicine.findOneAndUpdate(
      { _id: req.params.id, pharmacy: req.user._id },
      { isActive: false },
      { new: true }
    );
    if (!medicine) {
      return res.status(404).json({ success: false, message: 'Medicine item not found.' });
    }
    return res.status(200).json({ success: true, message: 'Medicine removed from inventory.' });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getDashboard,
  getPrescriptions,
  getPrescriptionById,
  verifyPrescription,
  dispensePrescription,
  getDispenseHistory,
  getInventory,
  getLowStockAlerts,
  addInventoryItem,
  updateInventoryItem,
  deleteInventoryItem,
};
