import React from 'react';

const STATUS_STYLES = {
  // Green / positive
  active: 'bg-healthcare-50 text-healthcare-700 border-healthcare-200 dot-green',
  verified: 'bg-healthcare-50 text-healthcare-700 border-healthcare-200 dot-green',
  approved: 'bg-healthcare-50 text-healthcare-700 border-healthcare-200 dot-green',
  granted: 'bg-healthcare-50 text-healthcare-700 border-healthcare-200 dot-green',
  completed: 'bg-healthcare-50 text-healthcare-700 border-healthcare-200 dot-green',
  dispensed: 'bg-healthcare-50 text-healthcare-700 border-healthcare-200 dot-green',
  normal: 'bg-healthcare-50 text-healthcare-700 border-healthcare-200 dot-green',
  in_stock: 'bg-healthcare-50 text-healthcare-700 border-healthcare-200 dot-green',
  success: 'bg-healthcare-50 text-healthcare-700 border-healthcare-200 dot-green',
  routine: 'bg-healthcare-50 text-healthcare-700 border-healthcare-200 dot-green',

  // Orange / warning / in-progress
  pending: 'bg-abha-50 text-abha-700 border-abha-200 dot-orange',
  ordered: 'bg-abha-50 text-abha-700 border-abha-200 dot-orange',
  requested: 'bg-abha-50 text-abha-700 border-abha-200 dot-orange',
  in_progress: 'bg-abha-50 text-abha-700 border-abha-200 dot-orange',
  processing: 'bg-abha-50 text-abha-700 border-abha-200 dot-orange',
  partially_dispensed: 'bg-abha-50 text-abha-700 border-abha-200 dot-orange',
  low_stock: 'bg-abha-50 text-abha-700 border-abha-200 dot-orange',
  expiring_soon: 'bg-abha-50 text-abha-700 border-abha-200 dot-orange',
  high: 'bg-abha-50 text-abha-700 border-abha-200 dot-orange',
  low: 'bg-abha-50 text-abha-700 border-abha-200 dot-orange',
  urgent: 'bg-abha-50 text-abha-700 border-abha-200 dot-orange',

  // Red / critical / negative
  revoked: 'bg-red-50 text-red-700 border-red-200 dot-red',
  denied: 'bg-red-50 text-red-700 border-red-200 dot-red',
  rejected: 'bg-red-50 text-red-700 border-red-200 dot-red',
  cancelled: 'bg-red-50 text-red-700 border-red-200 dot-red',
  expired: 'bg-red-50 text-red-700 border-red-200 dot-red',
  critical: 'bg-red-50 text-red-700 border-red-200 dot-red',
  abnormal: 'bg-red-50 text-red-700 border-red-200 dot-red',
  out_of_stock: 'bg-red-50 text-red-700 border-red-200 dot-red',
  disabled: 'bg-red-50 text-red-700 border-red-200 dot-red',
  suspended: 'bg-red-50 text-red-700 border-red-200 dot-red',
  failed: 'bg-red-50 text-red-700 border-red-200 dot-red',
  stat: 'bg-red-50 text-red-700 border-red-200 dot-red',

  // Blue / informational / roles
  scheduled: 'bg-primary-50 text-primary-700 border-primary-200 dot-blue',
  upcoming: 'bg-primary-50 text-primary-700 border-primary-200 dot-blue',
  sample_collected: 'bg-primary-50 text-primary-700 border-primary-200 dot-blue',
  patient: 'bg-primary-50 text-primary-700 border-primary-200 dot-blue',
  doctor: 'bg-healthcare-50 text-healthcare-700 border-healthcare-200 dot-green',
  pharmacy: 'bg-abha-50 text-abha-700 border-abha-200 dot-orange',
  laboratory: 'bg-indigo-50 text-indigo-700 border-indigo-200 dot-indigo',
  admin: 'bg-purple-50 text-purple-700 border-purple-200 dot-purple',
  'in-person': 'bg-primary-50 text-primary-700 border-primary-200 dot-blue',
  teleconsultation: 'bg-indigo-50 text-indigo-700 border-indigo-200 dot-indigo',
};

const DOT_COLORS = {
  'dot-green': 'bg-healthcare-600',
  'dot-orange': 'bg-abha-600',
  'dot-red': 'bg-red-600',
  'dot-blue': 'bg-primary-600',
  'dot-indigo': 'bg-indigo-600',
  'dot-purple': 'bg-purple-600',
  'dot-gray': 'bg-slate-500',
};

const formatStatusLabel = (status) => {
  if (!status) return 'Unknown';
  return String(status)
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
};

const StatusBadge = ({ status, label, size = 'sm', showDot = true, className = '' }) => {
  const normalized = String(status || 'unknown').toLowerCase().trim();
  const matched = STATUS_STYLES[normalized] || 'bg-slate-100 text-slate-700 border-slate-200 dot-gray';
  const parts = matched.split(' ');
  const dotKey = parts.pop();
  const badgeClasses = parts.join(' ');
  const dotClass = DOT_COLORS[dotKey] || DOT_COLORS['dot-gray'];

  const sizeClass =
    size === 'md' ? 'px-3 py-1 text-xs' : 'px-2.5 py-0.5 text-[11px]';

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-semibold rounded-full border whitespace-nowrap ${badgeClasses} ${sizeClass} ${className}`}
    >
      {showDot ? <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} aria-hidden="true" /> : null}
      {label || formatStatusLabel(status)}
    </span>
  );
};

export default StatusBadge;
