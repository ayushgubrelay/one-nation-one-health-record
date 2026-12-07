import React from 'react';
import { FaHeartbeat } from 'react-icons/fa';

const SIZE_CLASSES = {
  sm: 'h-5 w-5 border-2',
  md: 'h-8 w-8 border-[3px]',
  lg: 'h-12 w-12 border-4',
};

const LoadingSpinner = ({
  fullPage = false,
  variant,
  size = 'md',
  text = 'Loading...',
  className = '',
}) => {
  const isFullPage = fullPage || variant === 'fullPage';
  const spinnerSize = SIZE_CLASSES[size] || SIZE_CLASSES.md;

  if (isFullPage) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-50/90 backdrop-blur-sm animate-fade-in"
      >
        <div className="relative flex items-center justify-center">
          <div className="h-16 w-16 rounded-full border-4 border-primary-100 border-t-primary-600 animate-spin" />
          <FaHeartbeat
            className="absolute h-6 w-6 text-primary-600 animate-pulse-soft"
            aria-hidden="true"
          />
        </div>
        <p className="mt-4 text-sm font-semibold text-slate-700 tracking-wide">
          {text}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          One Nation, One Health Record — ABHA Integrated Platform
        </p>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={`inline-flex items-center justify-center gap-2.5 ${className}`}
    >
      <span
        className={`inline-block rounded-full border-primary-200 border-t-primary-600 animate-spin ${spinnerSize}`}
        aria-hidden="true"
      />
      {text ? <span className="text-sm font-medium text-slate-600">{text}</span> : null}
    </div>
  );
};

export default LoadingSpinner;
