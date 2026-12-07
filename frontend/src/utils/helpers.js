export function formatDate(dateString, options = {}) {
  const date = new Date(dateString);
  if (isNaN(date.getTime())) return 'Invalid date';
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    ...options,
  });
}

export function formatDateTime(dateString, options = {}) {
  const date = new Date(dateString);
  if (isNaN(date.getTime())) return 'Invalid date';
  return date.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    timeZone: 'UTC',
    ...options,
  });
}

export function formatRelativeTime(dateString) {
  const date = new Date(dateString);
  if (isNaN(date.getTime())) return 'Unknown';
  const now = new Date();
  const diffMs = now - date;
  const diffSecs = Math.floor(diffMs / 1000);
  const diffMins = Math.floor(diffSecs / 60);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffSecs < 60) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return formatDate(dateString);
}

export function getRiskBadgeClass(classification) {
  switch (classification) {
    case 'LOW': return 'badge-low';
    case 'MODERATE': return 'badge-moderate';
    case 'HIGH': return 'badge-high';
    case 'CRITICAL': return 'badge-critical';
    default: return 'badge-info';
  }
}

export function getSeverityBadgeClass(severity) {
  switch (severity) {
    case 'INFO': return 'badge-info';
    case 'LOW': return 'badge-low';
    case 'MEDIUM': return 'badge-moderate';
    case 'HIGH': return 'badge-high';
    case 'CRITICAL': return 'badge-critical';
    default: return 'badge-info';
  }
}

export function getPriorityBadgeClass(priority) {
  switch (priority) {
    case 'LOW': return 'badge-low';
    case 'MEDIUM': return 'badge-moderate';
    case 'HIGH': return 'badge-high';
    case 'CRITICAL': return 'badge-critical';
    default: return 'badge-info';
  }
}

export function getStatusBadgeClass(status) {
  switch (status) {
    case 'OPEN': return 'badge-info';
    case 'UNDER_INVESTIGATION': return 'badge-moderate';
    case 'ESCALATED': return 'badge-high';
    case 'RESOLVED': return 'badge-success';
    case 'CLOSED': return 'badge-low';
    case 'PENDING': return 'badge-info';
    case 'ACCEPTED': return 'badge-low';
    case 'REJECTED': return 'badge-moderate';
    case 'COMPLETED': return 'badge-success';
    case 'BENIGN_CONFIRMED': return 'badge-low';
    case 'COMPROMISE_CONFIRMED': return 'badge-critical';
    case 'INCONCLUSIVE': return 'badge-moderate';
    default: return 'badge-info';
  }
}

export function debounce(fn, delay) {
  let timeoutId;
  return (...args) => {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => fn(...args), delay);
  };
}

export function classNames(...classes) {
  return classes.filter(Boolean).join(' ');
}

export function truncate(str, length = 50) {
  if (!str) return '';
  if (str.length <= length) return str;
  return str.slice(0, length) + '...';
}

export function parseQueryString(obj) {
  const params = new URLSearchParams();
  Object.entries(obj).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      params.append(key, value);
    }
  });
  return params.toString();
}

export function buildApiUrl(path, params = {}) {
  const query = parseQueryString(params);
  return query ? `${path}?${query}` : path;
}
export function round(value, decimals = 1) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Number(num.toFixed(decimals));
}

