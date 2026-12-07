import React from 'react';
import { FaCheckCircle, FaRegCircle } from 'react-icons/fa';
import { getPasswordStrength } from '../../utils/passwordPolicy';

/**
 * Displays visual password strength bars and requirement checklist.
 */
const PasswordStrengthMeter = ({ password = '' }) => {
  const { passedCount, total, label, barClass, textClass, checks } = getPasswordStrength(password);

  return (
    <div className="mt-2 space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-semibold text-slate-600">Password Strength</span>
        <span className={`font-bold ${textClass}`}>
          {password ? `${label} (${passedCount}/${total})` : 'Enter password'}
        </span>
      </div>

      <div className="grid grid-cols-5 gap-1.5" aria-hidden="true">
        {Array.from({ length: total }).map((_, idx) => (
          <div
            key={idx}
            className={`h-1.5 rounded-full transition-colors ${
              password && idx < passedCount ? barClass : 'bg-slate-200'
            }`}
          />
        ))}
      </div>

      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px]">
        {checks.map((rule) => (
          <li
            key={rule.key}
            className={`flex items-center gap-1.5 ${
              rule.passed ? 'text-emerald-700 font-medium' : 'text-slate-500'
            }`}
          >
            {rule.passed ? (
              <FaCheckCircle className="h-3 w-3 shrink-0 text-emerald-600" aria-hidden="true" />
            ) : (
              <FaRegCircle className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
            )}
            <span>{rule.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default PasswordStrengthMeter;
