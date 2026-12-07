import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import {
  FaCalendarPlus,
  FaCalendarAlt,
  FaClock,
  FaHospital,
  FaUserMd,
  FaTimesCircle,
} from 'react-icons/fa';
import { appointmentAPI, patientAPI } from '../../services/api';
import {
  MOCK_DOCTORS_LIST,
  MOCK_PATIENT_OVERVIEW,
  formatDate,
  isDemoSession,
} from '../../utils/mockData';
import LoadingSpinner from '../../components/shared/LoadingSpinner';
import StatusBadge from '../../components/shared/StatusBadge';
import Modal from '../../components/shared/Modal';

const PAST_DEMO_APPOINTMENTS = [
  {
    id: 'APT-489',
    doctorId: 'doc-201',
    doctorName: 'Dr. Ananya Sharma',
    specialization: 'Internal Medicine & Diabetology',
    hospital: 'AIIMS Integrated Care Center',
    date: '2026-11-22',
    time: '10:30 AM',
    type: 'In-Person',
    status: 'completed',
    reason: 'Glycemic Control & Annual Follow-up',
  },
  {
    id: 'APT-442',
    doctorId: 'doc-203',
    doctorName: 'Dr. Rohan Kulkarni',
    specialization: 'Pulmonology',
    hospital: 'Manipal Specialty Hospital',
    date: '2026-10-30',
    time: '05:15 PM',
    type: 'In-Person',
    status: 'completed',
    reason: 'Persistent dry cough evaluation',
  },
];

const TIME_SLOTS = ['09:30 AM', '10:30 AM', '11:30 AM', '02:00 PM', '04:00 PM', '05:30 PM'];

const PatientAppointments = () => {
  const [appointments, setAppointments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('upcoming');

  const [bookModalOpen, setBookModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [availableSlots, setAvailableSlots] = useState(TIME_SLOTS);
  const [loadingSlots, setLoadingSlots] = useState(false);

  const [bookingForm, setBookingForm] = useState({
    doctorId: '',
    date: '',
    time: '10:30 AM',
    type: 'In-Person',
    reason: '',
  });

  useEffect(() => {
    if (isDemoSession() || !bookModalOpen || !bookingForm.doctorId || !bookingForm.date) {
      setAvailableSlots(TIME_SLOTS);
      return;
    }
    let cancelled = false;
    const fetchSlots = async () => {
      setLoadingSlots(true);
      try {
        const res = await appointmentAPI.getAvailableSlots(bookingForm.doctorId, bookingForm.date);
        const slots = res?.data?.slots || res?.data?.data || res?.data;
        if (!cancelled && Array.isArray(slots) && slots.length > 0) {
          const slotLabels = slots
            .filter((s) => (typeof s === 'string' ? true : s.available !== false))
            .map((s) => (typeof s === 'string' ? s : s.label || s.time));
          const resolved = slotLabels.length > 0 ? slotLabels : TIME_SLOTS;
          setAvailableSlots(resolved);
          setBookingForm((f) => ({
            ...f,
            time: resolved.includes(f.time) ? f.time : resolved[0],
          }));
        }
      } catch {
        if (!cancelled) setAvailableSlots(TIME_SLOTS);
      } finally {
        if (!cancelled) setLoadingSlots(false);
      }
    };
    fetchSlots();
    return () => {
      cancelled = true;
    };
  }, [bookModalOpen, bookingForm.doctorId, bookingForm.date]);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        if (isDemoSession()) {
          setAppointments([...MOCK_PATIENT_OVERVIEW.upcomingAppointments, ...PAST_DEMO_APPOINTMENTS]);
          setDoctors(MOCK_DOCTORS_LIST);
          setBookingForm((f) => ({ ...f, doctorId: MOCK_DOCTORS_LIST[0].id }));
        } else {
          const [aptRes, docRes] = await Promise.all([
            patientAPI.getAppointments(),
            appointmentAPI.getDoctors(),
          ]);
          const aptList = aptRes?.data?.data || aptRes?.data?.appointments || aptRes?.data || [];
          const docList = docRes?.data?.data || docRes?.data?.doctors || docRes?.data || [];
          setAppointments(Array.isArray(aptList) ? aptList : []);
          setDoctors(Array.isArray(docList) ? docList : []);
          if (Array.isArray(docList) && docList.length > 0) {
            setBookingForm((f) => ({ ...f, doctorId: docList[0].id || docList[0]._id }));
          }
        }
      } catch (err) {
        toast.error(err?.response?.data?.message || 'Unable to load appointments.');
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const displayedAppointments = useMemo(() => {
    if (activeTab === 'upcoming') {
      return appointments.filter((a) =>
        ['scheduled', 'upcoming', 'confirmed'].includes(String(a.status).toLowerCase())
      );
    }
    return appointments.filter((a) =>
      ['completed', 'cancelled', 'past'].includes(String(a.status).toLowerCase())
    );
  }, [appointments, activeTab]);

  const handleBookAppointment = async (e) => {
    e.preventDefault();
    if (!bookingForm.doctorId || !bookingForm.date || !bookingForm.reason.trim()) {
      toast.error('Please select a doctor, preferred date, and reason for visit.');
      return;
    }

    setSubmitting(true);
    try {
      const selectedDoc = doctors.find(
        (d) => (d.id || d._id) === bookingForm.doctorId
      );
      if (isDemoSession()) {
        const newApt = {
          id: `APT-${Math.floor(700 + Math.random() * 299)}`,
          doctorId: bookingForm.doctorId,
          doctorName: selectedDoc?.name || 'Selected Physician',
          specialization: selectedDoc?.specialization || 'General Consultation',
          hospital: selectedDoc?.hospital || 'ABDM Network Facility',
          date: bookingForm.date,
          time: bookingForm.time,
          type: bookingForm.type,
          status: 'scheduled',
          reason: bookingForm.reason.trim(),
        };
        setAppointments((prev) => [newApt, ...prev]);
      } else {
        const res = await appointmentAPI.bookAppointment(bookingForm);
        const created = res?.data?.data || res?.data;
        if (created) {
          setAppointments((prev) => [created, ...prev]);
        }
      }
      toast.success('Appointment booked successfully!');
      setBookModalOpen(false);
      setBookingForm((f) => ({ ...f, date: '', reason: '' }));
      setActiveTab('upcoming');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to book appointment.');
    } finally {
      setSubmitting(false);
    }
  };

  const confirmCancel = async () => {
    if (!cancelTarget) return;
    setSubmitting(true);
    try {
      if (!isDemoSession()) {
        await appointmentAPI.cancelAppointment(cancelTarget.id || cancelTarget._id, 'Cancelled by patient');
      }
      setAppointments((prev) =>
        prev.map((a) =>
          (a.id || a._id) === (cancelTarget.id || cancelTarget._id)
            ? { ...a, status: 'cancelled' }
            : a
        )
      );
      toast.success('Appointment cancelled.');
      setCancelTarget(null);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Unable to cancel appointment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Appointments</h1>
          <p className="mt-1 text-sm text-slate-600">
            Book consultations with ABDM-verified specialists and manage upcoming visits.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setBookModalOpen(true)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary-600 hover:bg-primary-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-colors"
        >
          <FaCalendarPlus className="h-4 w-4" aria-hidden="true" />
          Book New Appointment
        </button>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab('upcoming')}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
            activeTab === 'upcoming'
              ? 'border-primary-600 text-primary-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Upcoming
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('past')}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
            activeTab === 'past'
              ? 'border-primary-600 text-primary-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Past &amp; Cancelled
        </button>
      </div>

      {loading ? (
        <div className="py-16 flex justify-center">
          <LoadingSpinner size="lg" text="Loading your appointments..." />
        </div>
      ) : displayedAppointments.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center">
          <FaCalendarAlt className="mx-auto h-10 w-10 text-slate-300" aria-hidden="true" />
          <h2 className="mt-3 text-base font-bold text-slate-900">
            No {activeTab} appointments
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Click &ldquo;Book New Appointment&rdquo; to schedule a visit with a specialist.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {displayedAppointments.map((apt) => {
            const isUpcoming = ['scheduled', 'upcoming', 'confirmed'].includes(
              String(apt.status).toLowerCase()
            );
            return (
              <article
                key={apt.id || apt._id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="font-mono text-xs font-semibold text-slate-400">
                        {apt.id || apt._id}
                      </span>
                      <h2 className="mt-1 text-base font-bold text-slate-900 flex items-center gap-2">
                        <FaUserMd className="h-4 w-4 text-primary-600" aria-hidden="true" />
                        {apt.doctorName}
                      </h2>
                      <p className="text-xs font-medium text-primary-700">{apt.specialization}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1.5">
                      <StatusBadge status={apt.status} />
                      <StatusBadge status={apt.type} showDot={false} />
                    </div>
                  </div>

                  <div className="mt-4 space-y-1.5 text-xs text-slate-600">
                    <p className="flex items-center gap-2">
                      <FaClock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      <span>
                        {formatDate(apt.date)} at <strong>{apt.time}</strong>
                      </span>
                    </p>
                    <p className="flex items-center gap-2">
                      <FaHospital className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      <span>{apt.hospital}</span>
                    </p>
                  </div>

                  <p className="mt-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
                    <strong>Reason:</strong> {apt.reason}
                  </p>
                </div>

                {isUpcoming ? (
                  <div className="mt-4 flex justify-end border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={() => setCancelTarget(apt)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 transition-colors"
                    >
                      <FaTimesCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      Cancel Appointment
                    </button>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}

      {/* Book Appointment Modal */}
      <Modal
        isOpen={bookModalOpen}
        onClose={() => setBookModalOpen(false)}
        title="Book New Appointment"
        size="md"
      >
        <form onSubmit={handleBookAppointment} className="space-y-4">
          <div>
            <label htmlFor="apt-doctor" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Select Doctor &amp; Specialty
            </label>
            <select
              id="apt-doctor"
              value={bookingForm.doctorId}
              onChange={(e) => setBookingForm((f) => ({ ...f, doctorId: e.target.value }))}
              required
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            >
              {doctors.map((doc) => (
                <option key={doc.id || doc._id} value={doc.id || doc._id}>
                  {doc.name} — {doc.specialization} ({doc.hospital})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="apt-date" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Preferred Date
              </label>
              <input
                id="apt-date"
                type="date"
                min={new Date().toISOString().split('T')[0]}
                value={bookingForm.date}
                onChange={(e) => setBookingForm((f) => ({ ...f, date: e.target.value }))}
                required
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="apt-time" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Time Slot {loadingSlots ? '(Checking availability...)' : ''}
              </label>
              <select
                id="apt-time"
                disabled={loadingSlots}
                value={bookingForm.time}
                onChange={(e) => setBookingForm((f) => ({ ...f, time: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm disabled:opacity-60"
              >
                {availableSlots.map((slot) => (
                  <option key={slot} value={slot}>
                    {slot}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="apt-type" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Consultation Mode
            </label>
            <select
              id="apt-type"
              value={bookingForm.type}
              onChange={(e) => setBookingForm((f) => ({ ...f, type: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            >
              <option value="In-Person">In-Person OPD Visit</option>
              <option value="Teleconsultation">ABDM Teleconsultation</option>
            </select>
          </div>

          <div>
            <label htmlFor="apt-reason" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Symptoms / Reason for Visit
            </label>
            <textarea
              id="apt-reason"
              rows={3}
              value={bookingForm.reason}
              onChange={(e) => setBookingForm((f) => ({ ...f, reason: e.target.value }))}
              placeholder="Briefly describe your symptoms or follow-up need..."
              required
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setBookModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-primary-600 hover:bg-primary-700 px-5 py-2 text-sm font-bold text-white disabled:opacity-50"
            >
              {submitting ? 'Booking...' : 'Confirm Appointment'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Cancel Confirmation Modal */}
      <Modal
        isOpen={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Cancel Appointment?"
        size="sm"
        actions={[
          {
            label: 'Keep Appointment',
            variant: 'secondary',
            onClick: () => setCancelTarget(null),
          },
          {
            label: submitting ? 'Cancelling...' : 'Yes, Cancel Visit',
            variant: 'danger',
            loading: submitting,
            onClick: confirmCancel,
          },
        ]}
      >
        <p className="text-sm text-slate-600">
          Are you sure you want to cancel your appointment with{' '}
          <strong className="text-slate-900">{cancelTarget?.doctorName}</strong> on{' '}
          <strong>{formatDate(cancelTarget?.date)}</strong>?
        </p>
      </Modal>
    </div>
  );
};

export default PatientAppointments;
