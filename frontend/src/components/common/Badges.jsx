import { classNames } from '../../utils/helpers';
import { getRiskBadgeClass, getSeverityBadgeClass, getStatusBadgeClass, getPriorityBadgeClass } from '../../utils/helpers';

export function Badge({ children, variant = 'info', className = '', ...props }) {
  const variantClasses = {
    low: 'badge-low',
    moderate: 'badge-moderate',
    high: 'badge-high',
    critical: 'badge-critical',
    info: 'badge-info',
    success: 'badge bg-accent-success/15 text-accent-success border-accent-success/30',
    warning: 'badge bg-accent-warning/15 text-accent-warning border-accent-warning/30',
    danger: 'badge bg-accent-danger/15 text-accent-danger border-accent-danger/30',
  };

  return (
    <span className={classNames('badge', variantClasses[variant], className)} {...props}>
      {children}
    </span>
  );
}

export function RiskBadge({ classification, className = '' }) {
  return <Badge variant={classification?.toLowerCase()} className={className}>{classification}</Badge>;
}

export function SeverityBadge({ severity, className = '' }) {
  const variantMap = {
    INFO: 'info',
    LOW: 'low',
    MEDIUM: 'moderate',
    HIGH: 'high',
    CRITICAL: 'critical',
  };
  return <Badge variant={variantMap[severity] || 'info'} className={className}>{severity}</Badge>;
}

export function StatusBadge({ status, className = '' }) {
  const variantMap = {
    OPEN: 'info',
    UNDER_INVESTIGATION: 'moderate',
    ESCALATED: 'high',
    RESOLVED: 'success',
    CLOSED: 'low',
    PENDING: 'info',
    ACCEPTED: 'low',
    REJECTED: 'moderate',
    COMPLETED: 'success',
    BENIGN_CONFIRMED: 'low',
    COMPROMISE_CONFIRMED: 'critical',
    INCONCLUSIVE: 'moderate',
  };
  return <Badge variant={variantMap[status] || 'info'} className={className}>{status.replace(/_/g, ' ')}</Badge>;
}

export function PriorityBadge({ priority, className = '' }) {
  return <Badge variant={priority?.toLowerCase()} className={className}>{priority}</Badge>;
}

export function ScoreDisplay({ score, classification, size = 'md', showLabel = true }) {
  const sizeClasses = {
    sm: 'text-xl',
    md: 'text-3xl',
    lg: 'text-5xl',
  };

  const getScoreColor = (score) => {
    if (score >= 75) return 'text-accent-danger';
    if (score >= 50) return 'text-orange-400';
    if (score >= 25) return 'text-accent-warning';
    return 'text-accent-success';
  };

  return (
    <div className="flex flex-col items-center gap-1">
      <div className={classNames(sizeClasses[size], 'font-mono font-bold', getScoreColor(score))}>
        {score}/100
      </div>
      {showLabel && classification && (
        <RiskBadge classification={classification} />
      )}
    </div>
  );
}