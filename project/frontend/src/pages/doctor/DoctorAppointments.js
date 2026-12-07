import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { FaCalendarAlt, FaClock, FaCheckCircle, FaFolderOpen, FaNotesMedical } from 'react-icons/fa';
import { doctorAPI } from '../../services/api';
import { MOCK_DOCTOR_APPOINTMENTS, formatDate, isDemoSession } from '../../utils/mockData';
import StatusBadge from '../../components/shared/StatusBadge';
import LoadingSpinner from '../../components/shared/LoadingSpinner';

const TABS = [
  { id: 'today', label: "Today's Queue" },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'past', label: 'Past Visits' },
];

const DoctorAppointments = () => {
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('today');
  const [updatingId, setUpdatingId] = useState('');

  useEffect(() => {
    const loadAppointments = async () => {
      setLoading(true);
      try {
        if (isDemoSession()) {
          setAppointments(MOCK_DOCTOR_APPOINTMENTS);
        } else {
          const res = await doctorAPI.getAppointments();
          const list = res?.data?.data || res?.data || [];
          setAppointments(Array.isArray(list) ? list : []);
        }
      } catch (err) {
        if (!isDemoSession()) {
          toast.error(err?.response?.data?.message || 'Unable to fetch doctor appointments.');
        }
      } finally {
        setLoading(false);
      }
    };
    loadAppointments();
  }, []);

  const filtered = useMemo(() => {
    return appointments.filter((apt) => {
      if (apt.bucket) {
        return activeTab === 'past'
          ? apt.bucket === 'past' || apt.status === 'completed' || apt.status === 'cancelled'
          : apt.bucket === activeTab && apt.status !== 'completed';
      }
      if (activeTab === 'past') {
        return apt.status === 'completed' || apt.status === 'cancelled';
      }
      return apt.status === 'scheduled';
    });
  }, [appointments, activeTab]);

  const handleMarkComplete = async (apt) => {
    setUpdatingId(apt.id);
    try {
      if (!isDemoSession()) {
        await doctorAPI.updateAppointmentStatus(apt.id, 'completed', 'Consultation completed');
      }
      setAppointments((prev) =>
        prev.map((item) =>
          item.id === apt.id ? { ...item, status: 'completed', bucket: 'past' } : item
        )
      );
      toast.success(`Consultation with ${apt.patientName} marked complete.`);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to update appointment.');
    } finally {
      setUpdatingId('');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Appointments Schedule</h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage daily consultations, review ABHA patient records, and finalize completed visits.
          </p>
        </div>
        <Link
          to="/doctor/add-diagnosis"
          className="inline-flex items-center gap-2 rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700"
        >
          <FaNotesMedical className="h-4 w-4" aria-hidden="true" />
          Write Consultation Note
        </Link>
      </div>

      {/* Tabs */}
      <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
              activeTab === tab.id
                ? 'bg-primary-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-12 flex justify-center">
          <LoadingSpinner size="lg" text="Loading appointment schedule..." />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <p className="text-sm font-semibold text-slate-800">No appointments in this tab</p>
          <p className="mt-1 text-xs text-slate-500">Switch tabs above to review other scheduled or past visits.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filtered.map((apt) => (
            <div
              key={apt.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card hover:shadow-card-hover transition-all flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">{apt.patientName}</h2>
                    <p className="text-xs font-mono text-slate-500 mt-0.5">ABHA: {apt.abhaId}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <StatusBadge status={apt.type} />
                    <StatusBadge status={apt.status} />
                  </div>
                </div>

                <p className="mt-3 text-sm text-slate-700">{apt.reason}</p>

                <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <FaCalendarAlt className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    {formatDate(apt.date)}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <FaClock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    {apt.time}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <Link
                  to={`/doctor/patient-records/${apt.patientId}`}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-primary-600 hover:text-primary-700"
                >
                  <FaFolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  Open Records
                </Link>

                {apt.status === 'scheduled' ? (
                  <button
                    type="button"
                    disabled={updatingId === apt.id}
                    onClick={() => handleMarkComplete(apt)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-healthcare-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-healthcare-700 disabled:opacity-50"
                  >
                    <FaCheckCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    {updatingId === apt.id ? 'Updating...' : 'Mark Complete'}
                  </button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default DoctorAppointments;
