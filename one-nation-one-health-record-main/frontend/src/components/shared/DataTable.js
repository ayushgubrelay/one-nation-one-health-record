import React, { useMemo, useState, useEffect } from 'react';
import {
  FaSearch,
  FaSort,
  FaSortUp,
  FaSortDown,
  FaChevronLeft,
  FaChevronRight,
  FaInbox,
} from 'react-icons/fa';
import LoadingSpinner from './LoadingSpinner';

const DataTable = ({
  columns = [],
  data = [],
  loading = false,
  emptyMessage = 'No records found',
  emptyDescription = 'Try adjusting your search or filters.',
  emptyIcon,
  searchable = true,
  searchPlaceholder = 'Search records...',
  searchKeys,
  pagination = true,
  pageSize = 8,
  caption = 'Data table',
  onRowClick,
  headerExtra,
  className = '',
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, data.length]);

  const filteredData = useMemo(() => {
    if (!searchable || !searchQuery.trim()) return data;
    const q = searchQuery.toLowerCase().trim();
    const keysToSearch =
      searchKeys && searchKeys.length > 0
        ? searchKeys
        : columns.map((col) => col.accessor || col.key).filter(Boolean);

    return data.filter((row) =>
      keysToSearch.some((key) => {
        const val = row?.[key];
        if (val === null || val === undefined) return false;
        return String(val).toLowerCase().includes(q);
      })
    );
  }, [data, searchQuery, searchable, searchKeys, columns]);

  const sortedData = useMemo(() => {
    if (!sortConfig.key) return filteredData;
    const sorted = [...filteredData].sort((a, b) => {
      const aVal = a?.[sortConfig.key];
      const bVal = b?.[sortConfig.key];
      if (aVal === bVal) return 0;
      if (aVal === null || aVal === undefined) return 1;
      if (bVal === null || bVal === undefined) return -1;

      if (typeof aVal === 'number' && typeof bVal === 'number') {
        return sortConfig.direction === 'asc' ? aVal - bVal : bVal - aVal;
      }

      return sortConfig.direction === 'asc'
        ? String(aVal).localeCompare(String(bVal), undefined, { numeric: true })
        : String(bVal).localeCompare(String(aVal), undefined, { numeric: true });
    });
    return sorted;
  }, [filteredData, sortConfig]);

  const totalPages = pagination ? Math.max(1, Math.ceil(sortedData.length / pageSize)) : 1;
  const safePage = Math.min(currentPage, totalPages);

  const paginatedData = useMemo(() => {
    if (!pagination) return sortedData;
    const start = (safePage - 1) * pageSize;
    return sortedData.slice(start, start + pageSize);
  }, [sortedData, pagination, safePage, pageSize]);

  const handleSort = (colKey) => {
    setSortConfig((prev) => {
      if (prev.key === colKey) {
        return { key: colKey, direction: prev.direction === 'asc' ? 'desc' : 'asc' };
      }
      return { key: colKey, direction: 'asc' };
    });
  };

  const renderSortIcon = (colKey) => {
    if (sortConfig.key !== colKey) {
      return <FaSort className="h-3 w-3 text-slate-400" aria-hidden="true" />;
    }
    return sortConfig.direction === 'asc' ? (
      <FaSortUp className="h-3 w-3 text-primary-600" aria-hidden="true" />
    ) : (
      <FaSortDown className="h-3 w-3 text-primary-600" aria-hidden="true" />
    );
  };

  const startEntry = sortedData.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endEntry = Math.min(safePage * pageSize, sortedData.length);

  return (
    <div
      className={`bg-white rounded-xl border border-slate-200/80 shadow-card overflow-hidden ${className}`}
    >
      {(searchable || headerExtra) && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 bg-slate-50/50">
          {searchable ? (
            <div className="relative flex-1 max-w-sm">
              <FaSearch
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary-500 transition-colors"
              />
            </div>
          ) : (
            <div />
          )}
          {headerExtra ? <div className="flex flex-wrap items-center gap-2">{headerExtra}</div> : null}
        </div>
      )}

      <div className="overflow-x-auto custom-scrollbar">
        <table className="w-full border-collapse text-left text-sm">
          <caption className="visually-hidden">{caption}</caption>
          <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-600">
            <tr>
              {columns.map((col, idx) => {
                const colKey = col.accessor || col.key || `col-${idx}`;
                const isSortable = col.sortable !== false && Boolean(col.accessor || col.key);
                return (
                  <th
                    key={colKey}
                    scope="col"
                    className={`px-5 py-3.5 whitespace-nowrap ${col.headerClassName || ''}`}
                  >
                    {isSortable ? (
                      <button
                        type="button"
                        onClick={() => handleSort(colKey)}
                        className="inline-flex items-center gap-1.5 font-semibold text-slate-600 hover:text-slate-900 transition-colors"
                      >
                        <span>{col.header || col.label}</span>
                        {renderSortIcon(colKey)}
                      </button>
                    ) : (
                      <span>{col.header || col.label}</span>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={Math.max(1, columns.length)} className="px-5 py-12 text-center">
                  <LoadingSpinner size="md" text="Fetching records..." />
                </td>
              </tr>
            ) : paginatedData.length === 0 ? (
              <tr>
                <td colSpan={Math.max(1, columns.length)} className="px-5 py-12 text-center">
                  <div className="mx-auto flex max-w-sm flex-col items-center">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                      {emptyIcon || <FaInbox className="h-6 w-6" aria-hidden="true" />}
                    </div>
                    <p className="mt-3 text-sm font-semibold text-slate-800">{emptyMessage}</p>
                    <p className="mt-1 text-xs text-slate-500">{emptyDescription}</p>
                  </div>
                </td>
              </tr>
            ) : (
              paginatedData.map((row, rowIdx) => (
                <tr
                  key={row.id || row._id || rowIdx}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={`transition-colors hover:bg-primary-50/40 ${
                    onRowClick ? 'cursor-pointer' : ''
                  }`}
                >
                  {columns.map((col, colIdx) => {
                    const colKey = col.accessor || col.key || `col-${colIdx}`;
                    const cellContent = col.render
                      ? col.render(row, rowIdx)
                      : row?.[colKey] ?? '—';
                    return (
                      <td
                        key={colKey}
                        className={`px-5 py-3.5 text-slate-700 align-middle ${col.className || ''}`}
                      >
                        {cellContent}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {pagination && !loading && sortedData.length > 0 ? (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/50 px-5 py-3 text-xs text-slate-600">
          <p>
            Showing <span className="font-semibold text-slate-900">{startEntry}</span> to{' '}
            <span className="font-semibold text-slate-900">{endEntry}</span> of{' '}
            <span className="font-semibold text-slate-900">{sortedData.length}</span> entries
          </p>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              aria-label="Previous page"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <FaChevronLeft className="h-3 w-3" aria-hidden="true" />
            </button>
            {Array.from({ length: totalPages }, (_, idx) => idx + 1)
              .filter((p) => p === 1 || p === totalPages || Math.abs(p - safePage) <= 1)
              .map((pageNum, idx, arr) => {
                const showEllipsis = idx > 0 && pageNum - arr[idx - 1] > 1;
                return (
                  <React.Fragment key={pageNum}>
                    {showEllipsis ? <span className="px-1 text-slate-400">...</span> : null}
                    <button
                      type="button"
                      onClick={() => setCurrentPage(pageNum)}
                      aria-current={pageNum === safePage ? 'page' : undefined}
                      className={`inline-flex h-8 min-w-[2rem] items-center justify-center rounded-lg px-2 font-semibold transition-colors ${
                        pageNum === safePage
                          ? 'bg-primary-600 text-white shadow-sm'
                          : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {pageNum}
                    </button>
                  </React.Fragment>
                );
              })}
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Next page"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <FaChevronRight className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default DataTable;
