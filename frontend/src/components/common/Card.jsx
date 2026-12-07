import { classNames } from '../../utils/helpers';

export function Card({ children, className = '', hover = false, padding = 'p-6', ...props }) {
  return (
    <div
      className={classNames(
        'card',
        hover && 'card-hover',
        padding,
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, action, className = '' }) {
  return (
    <div className={classNames('flex items-start justify-between gap-4 mb-4', className)}>
      <div>
        {title && <h3 className="text-lg font-semibold text-text-primary">{title}</h3>}
        {subtitle && <p className="text-sm text-text-secondary mt-0.5">{subtitle}</p>}
      </div>
      {action && <div className="flex-shrink-0">{action}</div>}
    </div>
  );
}

export function CardContent({ children, className = '' }) {
  return <div className={classNames(className)}>{children}</div>;
}

export function CardFooter({ children, className = '' }) {
  return (
    <div className={classNames('flex items-center gap-3 pt-4 border-t border-border', className)}>
      {children}
    </div>
  );
}