import React from 'react';
import { FaArrowUp, FaArrowDown } from 'react-icons/fa';

const COLOR_VARIANTS = {
  blue: {
    iconBg: 'bg-primary-50 text-primary-600 ring-1 ring-primary-100',
    accent: 'border-l-primary-600',
  },
  green: {
    iconBg: 'bg-healthcare-50 text-healthcare-600 ring-1 ring-healthcare-100',
    accent: 'border-l-healthcare-600',
  },
  orange: {
    iconBg: 'bg-abha-50 text-abha-600 ring-1 ring-abha-100',
    accent: 'border-l-abha-600',
  },
  red: {
    iconBg: 'bg-red-50 text-red-600 ring-1 ring-red-100',
    accent: 'border-l-red-600',
  },
  indigo: {
    iconBg: 'bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100',
    accent: 'border-l-indigo-600',
  },
  purple: {
    iconBg: 'bg-purple-50 text-purple-600 ring-1 ring-purple-100',
    accent: 'border-l-purple-600',
  },
};

const StatCard = ({
  icon,
  title,
  value,
  trend,
  color = 'blue',
  subtitle,
  onClick,
  className = '',
}) => {
  const palette = COLOR_VARIANTS[color] || COLOR_VARIANTS.blue;

  const renderTrend = () => {
    if (!trend) return null;
    if (typeof trend === 'object') {
      const isPos = trend.isPositive !== false;
      return (
        <div className="mt-2 flex items-center gap-1.5 text-xs">
          <span
            className={`inline-flex items-center gap-1 font-semibold px-1.5 py-0.5 rounded ${
              isPos ? 'bg-healthcare-50 text-healthcare-700' : 'bg-red-50 text-red-700'
            }`}
          >
            {isPos ? (
              <FaArrowUp className="h-2.5 w-2.5" aria-hidden="true" />
            ) : (
              <FaArrowDown className="h-2.5 w-2.5" aria-hidden="true" />
            )}
            {trend.value}
          </span>
          {trend.label ? <span className="text-slate-500">{trend.label}</span> : null}
        </div>
      );
    }

    const str = String(trend);
    const isNegative = str.trim().startsWith('-');
    return (
      <div className="mt-2 flex items-center gap-1 text-xs">
        <span
          className={`inline-flex items-center gap-1 font-semibold px-1.5 py-0.5 rounded ${
            isNegative ? 'bg-red-50 text-red-700' : 'bg-healthcare-50 text-healthcare-700'
          }`}
        >
          {isNegative ? (
            <FaArrowDown className="h-2.5 w-2.5" aria-hidden="true" />
          ) : (
            <FaArrowUp className="h-2.5 w-2.5" aria-hidden="true" />
          )}
          {str}
        </span>
      </div>
    );
  };

  const Component = onClick ? 'button' : 'div';

  return (
    <Component
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`w-full text-left bg-white rounded-xl border border-slate-200/80 border-l-4 ${palette.accent} p-5 shadow-card hover:shadow-card-hover transition-all duration-200 ${
        onClick ? 'cursor-pointer hover:-translate-y-0.5' : ''
      } ${className}`}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 truncate">
            {title}
          </p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
            {value}
          </p>
          {subtitle ? <p className="mt-1 text-xs text-slate-500 truncate">{subtitle}</p> : null}
          {renderTrend()}
        </div>
        {icon ? (
          <div
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-xl ${palette.iconBg}`}
            aria-hidden="true"
          >
            {icon}
          </div>
        ) : null}
      </div>
    </Component>
  );
};

export default StatCard;
