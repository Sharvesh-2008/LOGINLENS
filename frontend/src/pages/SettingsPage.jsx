import { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/services/api';
import { Card, CardHeader, CardContent } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { Badge, RiskBadge, SeverityBadge } from '@/components/common/Badges';
import { Input, Select, Textarea } from '@/components/common/FormFields';
import { formatDateTime, classNames } from '@/utils/helpers';
import {
  Settings, Shield, Users, User, Key, Bell, Database, Server,
  Trash2, Edit, Save, RefreshCw, AlertTriangle, CheckCircle,
  XCircle, Info, ChevronDown, ChevronUp
} from 'lucide-react';

const tabs = [
  { id: 'general', label: 'General', icon: Settings },
  { id: 'scoring', label: 'Scoring Engine', icon: Shield },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'analysts', label: 'Analysts', icon: User },
  { id: 'audit', label: 'Audit Log', icon: Server },
  { id: 'health', label: 'System Health', icon: Database },
];

export default function SettingsPage() {
  const { analyst } = useAuth();
  const [activeTab, setActiveTab] = useState('general');
  const [scoringConfig, setScoringConfig] = useState(null);
  const [mlHealth, setMlHealth] = useState(null);
  const [systemHealth, setSystemHealth] = useState(null);
  const [users, setUsers] = useState([]);
  const [analysts, setAnalysts] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditPagination, setAuditPagination] = useState({ page: 1, pageSize: 25, total: 0, totalPages: 0 });
  const [auditFilters, setAuditFilters] = useState({ action: '', actorId: '' });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadSettings = async () => {
      setLoading(true);
      try {
        const [scoring, health, usersRes, analystsRes] = await Promise.all([
          api.get('/settings/scoring'),
          api.get('/system/health'),
          api.get('/users'),
          api.get('/analysts'),
        ]);
        setScoringConfig(scoring.data.scoring);
        setMlHealth(health.data.ml || null);
        setSystemHealth(health.data);
        setUsers(usersRes.data.items);
        setAnalysts(analystsRes.data.items);
      } catch (error) {
        console.error('Failed to load settings:', error);
      } finally {
        setLoading(false);
      }
    };
    loadSettings();
  }, []);

  const fetchAuditLogs = async () => {
    setAuditLoading(true);
    try {
      const query = { page: auditPagination.page, pageSize: auditPagination.pageSize, ...auditFilters };
      Object.keys(query).forEach(key => query[key] === '' && delete query[key]);
      const res = await api.get(`/settings/audit?${new URLSearchParams(query).toString()}`);
      setAuditLogs(res.data.items);
      setAuditPagination(prev => ({ ...prev, ...res.data.pagination }));
    } catch (error) {
      console.error('Failed to fetch audit logs:', error);
    } finally {
      setAuditLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'audit') fetchAuditLogs();
  }, [activeTab, auditPagination.page, auditFilters]);

  if (loading) {
    return (
      <div className="space-y-6 animate-in">
        <div className="animate-pulse"><div className="h-8 w-64 bg-bg-secondary rounded" /><div className="h-4 w-48 bg-bg-secondary rounded mt-1" /></div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">{[1,2,3,4].map(i => <Card key={i}><CardContent className="h-64 animate-pulse bg-bg-secondary" /></Card>)}</div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Settings</h1>
          <p className="text-text-secondary mt-1">System configuration and administration</p>
        </div>
        <div className="flex items-center gap-2 text-sm text-text-muted">
          <User className="w-4 h-4" /> Logged in as <strong>{analyst?.name}</strong> ({analyst?.role})
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-border">
        <nav className="flex gap-1" aria-label="Settings tabs">
          {tabs.map(tab => (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)} className={classNames('px-4 py-2 text-sm font-medium rounded-t-lg transition-colors border-b-2 flex items-center gap-2', activeTab === tab.id ? 'border-accent-blue text-accent-blue' : 'border-transparent text-text-secondary hover:text-text-primary hover:bg-bg-secondary')}>
              <tab.icon className="w-4 h-4" />{tab.label}
            </button>
          ))}
        </nav>
      </div>

      {/* Tab Content */}
      {activeTab === 'general' && <GeneralTab analyst={analyst} />}
      {activeTab === 'scoring' && <ScoringTab config={scoringConfig} />}
      {activeTab === 'users' && <UsersTab users={users} />}
      {activeTab === 'analysts' && <AnalystsTab analysts={analysts} currentRole={analyst?.role} onRefresh={async () => { const res = await api.get('/analysts'); setAnalysts(res.data.items); }} />}
      {activeTab === 'audit' && <AuditTab logs={auditLogs} loading={auditLoading} pagination={auditPagination} filters={auditFilters} setFilters={setAuditFilters} onPageChange={p => setAuditPagination(prev => ({ ...prev, page: p }))} onPageSizeChange={ps => setAuditPagination(prev => ({ ...prev, pageSize: ps, page: 1 }))} fetchLogs={fetchAuditLogs} />}
      {activeTab === 'health' && <HealthTab health={systemHealth} ml={mlHealth} />}
    </div>
  );
}

function GeneralTab({ analyst }) {
  return (
    <div className="space-y-6">
      <Card><CardHeader title="Account Information" /><CardContent>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div><label className="label">Name</label><p className="text-text-primary">{analyst?.name}</p></div>
          <div><label className="label">Email</label><p className="text-text-primary">{analyst?.email}</p></div>
          <div><label className="label">Role</label><Badge variant={analyst?.role === 'ADMIN' ? 'critical' : analyst?.role === 'ANALYST' ? 'high' : 'moderate'}>{analyst?.role}</Badge></div>
          <div><label className="label">Status</label><Badge variant={analyst?.isActive ? 'success' : 'danger'}>{analyst?.isActive ? 'Active' : 'Inactive'}</Badge></div>
          <div><label className="label">Created</label><p className="text-text-primary">{formatDateTime(analyst?.createdAt)}</p></div>
          <div><label className="label">Last Updated</label><p className="text-text-primary">{formatDateTime(analyst?.updatedAt)}</p></div>
        </div>
      </CardContent></Card>

      <Card><CardHeader title="System Information" /><CardContent>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div><label className="label">API Version</label><p className="text-text-primary font-mono">1.0.0</p></div>
          <div><label className="label">Rule Engine</label><p className="text-text-primary font-mono">rules-v1.0.0</p></div>
          <div><label className="label">Environment</label><p className="text-text-primary font-mono">development</p></div>
        </div>
      </CardContent></Card>

      <Card className="border-accent-danger/30 bg-accent-danger/5"><CardHeader title="Danger Zone" /><CardContent>
        <div className="flex items-center justify-between p-4 bg-bg-secondary rounded-lg">
          <div><p className="font-medium text-text-primary">Reset All Data</p><p className="text-sm text-text-secondary">This will permanently delete all events, assessments, investigations, and simulations. This action cannot be undone.</p></div>
          <Button variant="danger" disabled>Reset System</Button>
        </div>
      </CardContent></Card>
    </div>
  );
}

function ScoringTab({ config }) {
  if (!config) return <Card><CardContent className="py-12 text-center">Loading scoring configuration...</CardContent></Card>;

  const weights = config.weights || {};
  const thresholds = config.thresholds || {};
  const windows = config.windows || {};
  const riskLevels = config.riskLevels || [];

  return (
    <div className="space-y-6">
      <Card><CardHeader title="Scoring Weights" subtitle="Contribution of each signal to the risk score" /><CardContent>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Object.entries(weights).map(([key, value]) => (
            <Card key={key} className="card-hover"><CardContent className="p-4 text-center"><p className="text-sm text-text-muted capitalize">{key.replace(/([A-Z])/g, ' $1')}</p><p className="text-3xl font-bold font-mono text-text-primary mt-1">{value > 0 ? '+' : ''}{value}</p><p className="text-xs text-text-muted mt-2">Weight</p></CardContent></Card>
          ))}
        </div>
      </CardContent></Card>

      <Card><CardHeader title="Classification Thresholds" subtitle="Score boundaries for risk levels" /><CardContent>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard label="Low (Max)" value={thresholds.lowMax} />
          <MetricCard label="Moderate (Max)" value={thresholds.moderateMax} />
          <MetricCard label="High (Max)" value={thresholds.highMax} />
          <MetricCard label="Failure Count Threshold" value={thresholds.failureCount} />
          <MetricCard label="Frequency Count Threshold" value={thresholds.frequencyCount} />
        </div>
      </CardContent></Card>

      <Card><CardHeader title="Time Windows" subtitle="Observation windows for contextual analysis" /><CardContent>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <MetricCard label="Failure Window" value={`${windows.failureWindowMinutes} min`} />
          <MetricCard label="Frequency Window" value={`${windows.frequencyWindowMinutes} min`} />
          <MetricCard label="Device Change Window" value={`${windows.deviceChangeWindowHours} hours`} />
        </div>
      </CardContent></Card>

      <Card><CardHeader title="Risk Levels" subtitle="Available risk classifications" /><CardContent>
        <div className="flex flex-wrap gap-3">
          {riskLevels.map(level => (
            <Badge key={level} variant={level === 'LOW' ? 'low' : level === 'MODERATE' ? 'moderate' : level === 'HIGH' ? 'high' : 'critical'} className="text-sm px-3 py-1.5">{level}</Badge>
          ))}
        </div>
      </CardContent></Card>

      <Card className="border-accent-cyan/30 bg-accent-cyan/5"><CardHeader title="Scoring Version" /><CardContent>
        <p className="font-mono text-text-primary">{config.version}</p>
        <p className="text-sm text-text-secondary mt-2">All assessments store this version for reproducibility. Changing weights or thresholds creates a new version.</p>
      </CardContent></Card>
    </div>
  );
}

function MetricCard({ label, value }) {
  return <div className="p-4 bg-bg-secondary rounded-lg border border-border"><p className="text-sm text-text-muted mb-1">{label}</p><p className="text-xl font-bold font-mono text-text-primary">{value}</p></div>;
}

function UsersTab({ users }) {
  return (
    <Card><CardHeader title="User Directory" subtitle={`${users.length} users`} /><CardContent>
      <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-border"><th className="px-4 py-3 text-left font-medium text-text-secondary">Username</th><th className="px-4 py-3 text-left font-medium text-text-secondary">Display Name</th><th className="px-4 py-3 text-left font-medium text-text-secondary">Department</th><th className="px-4 py-3 text-left font-medium text-text-secondary">Home Location</th><th className="px-4 py-3 text-left font-medium text-text-secondary">Events</th><th className="px-4 py-3 text-left font-medium text-text-secondary">Devices</th></tr></thead><tbody>{users.map(u => <tr key={u.id} className="border-b border-border/50"><td className="px-4 py-3 font-mono text-xs">{u.username}</td><td className="px-4 py-3">{u.displayName}</td><td className="px-4 py-3">{u.department}</td><td className="px-4 py-3">{u.homeCity}, {u.homeCountry}</td><td className="px-4 py-3 font-mono">{u.eventCount}</td><td className="px-4 py-3 font-mono">{u.deviceCount}</td></tr>)}</tbody></table></div>
    </CardContent></Card>
  );
}

function AnalystsTab({ analysts, currentRole, onRefresh }) {
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'ANALYST' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSaving(true);
    try {
      await api.post('/analysts', form);
      setSuccess('Analyst account created.');
      setForm({ name: '', email: '', password: '', role: 'ANALYST' });
      await onRefresh?.();
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to create analyst');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {currentRole === 'ADMIN' && (
        <Card>
          <CardHeader title="Create Analyst Account" subtitle="Admin-only: add a new dashboard user" />
          <CardContent>
            <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input label="Name" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required disabled={saving} />
              <Input label="Email" type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} required disabled={saving} />
              <Input label="Password" type="password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} required disabled={saving} />
              <Select label="Role" value={form.role} onChange={e => setForm({ ...form, role: e.target.value })} options={[{ value: 'ADMIN', label: 'Admin' }, { value: 'ANALYST', label: 'Analyst' }, { value: 'VIEWER', label: 'Viewer' }]} />
              {error && <p className="text-sm text-accent-danger md:col-span-2">{error}</p>}
              {success && <p className="text-sm text-accent-success md:col-span-2">{success}</p>}
              <div className="md:col-span-2">
                <Button variant="primary" type="submit" disabled={saving} loading={saving}>Create Analyst</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card><CardHeader title="Analyst Accounts" subtitle={`${analysts.length} analysts`} /><CardContent>
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-border"><th className="px-4 py-3 text-left font-medium text-text-secondary">Name</th><th className="px-4 py-3 text-left font-medium text-text-secondary">Email</th><th className="px-4 py-3 text-left font-medium text-text-secondary">Role</th></tr></thead><tbody>{analysts.map(a => <tr key={a.id} className="border-b border-border/50"><td className="px-4 py-3">{a.name}</td><td className="px-4 py-3">{a.email}</td><td className="px-4 py-3"><Badge variant={a.role === 'ADMIN' ? 'critical' : a.role === 'ANALYST' ? 'high' : 'moderate'}>{a.role}</Badge></td></tr>)}</tbody></table></div>
      </CardContent></Card>
    </div>
  );
}

function AuditTab({ logs, loading, pagination, filters, setFilters, onPageChange, onPageSizeChange, fetchLogs }) {
  const actionOptions = [
    { value: '', label: 'All Actions' },
    { value: 'LOGIN_SUCCESS', label: 'Login Success' },
    { value: 'LOGIN_FAILED', label: 'Login Failed' },
    { value: 'LOGOUT', label: 'Logout' },
    { value: 'INVESTIGATION_CREATED', label: 'Investigation Created' },
    { value: 'INVESTIGATION_UPDATED', label: 'Investigation Updated' },
    { value: 'NOTE_ADDED', label: 'Note Added' },
    { value: 'DECISION_RECORDED', label: 'Decision Recorded' },
    { value: 'SIMULATION_PERFORMED', label: 'Simulation Performed' },
    { value: 'RECOMMENDATION_ACCEPTED', label: 'Recommendation Accepted' },
    { value: 'RECOMMENDATION_REJECTED', label: 'Recommendation Rejected' },
    { value: 'RECOMMENDATION_COMPLETED', label: 'Recommendation Completed' },
    { value: 'ALERT_DETECTED', label: 'Alert Detected' },
    { value: 'ASSESSMENT_GENERATED', label: 'Assessment Generated' },
  ];

  return (
    <div className="space-y-6">
      <Card><CardHeader title="Filters" /><CardContent>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Select label="Action" options={actionOptions} value={filters.action} onChange={e => setFilters(prev => ({ ...prev, action: e.target.value }))} placeholder="All Actions" />
          <Input label="Actor ID" placeholder="Filter by analyst ID" value={filters.actorId} onChange={e => setFilters(prev => ({ ...prev, actorId: e.target.value }))} />
        </div>
      </CardContent></Card>

      <Card><CardContent className="p-0">
        {loading ? (
          <div className="h-64 flex items-center justify-center"><div className="animate-spin rounded-full h-10 w-10 border-3 border-accent-blue border-t-transparent" /></div>
        ) : (
          <>
            <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-border"><th className="px-4 py-3 text-left font-medium text-text-secondary">Time</th><th className="px-4 py-3 text-left font-medium text-text-secondary">Action</th><th className="px-4 py-3 text-left font-medium text-text-secondary">Entity</th><th className="px-4 py-3 text-left font-medium text-text-secondary">Actor</th><th className="px-4 py-3 text-left font-medium text-text-secondary">Investigation</th><th className="px-4 py-3 text-left font-medium text-text-secondary">IP</th></tr></thead><tbody>{logs.map(l => <tr key={l.id} className="border-b border-border/50"><td className="px-4 py-3 font-mono text-xs">{formatDateTime(l.createdAt)}</td><td className="px-4 py-3"><Badge variant="info" className="text-xs">{l.action}</Badge></td><td className="px-4 py-3">{l.entityType} {l.entityId ? <span className="font-mono text-xs ml-1">({l.entityId})</span> : null}</td><td className="px-4 py-3">{l.actor ? `${l.actor.name} (${l.actor.role})` : <span className="text-text-muted">System</span>}</td><td className="px-4 py-3">{l.investigationId ? <span className="font-mono text-xs">{l.investigationId}</span> : <span className="text-text-muted">—</span>}</td><td className="px-4 py-3 font-mono text-xs">{l.ipAddress || '—'}</td></tr>)}</tbody></table></div>
            {pagination.totalPages > 1 && <div className="border-t border-border px-4 py-3"><div className="flex items-center justify-between"><span>Page {pagination.page} of {pagination.totalPages}</span><select value={pagination.pageSize} onChange={e => onPageSizeChange(Number(e.target.value))} className="input w-auto px-2 py-1 text-xs"><option value={10}>10</option><option value={25}>25</option><option value={50}>50</option><option value={100}>100</option></select></div><div className="flex justify-center gap-1 mt-2">{Array.from({ length: pagination.totalPages }, (_, i) => i + 1).slice(Math.max(1, pagination.page - 2), Math.min(pagination.totalPages, pagination.page + 2)).map(p => <button key={p} onClick={() => onPageChange(p)} className={classNames('px-3 py-1.5 rounded-lg text-sm', p === pagination.page ? 'bg-accent-blue text-white' : 'text-text-secondary hover:bg-bg-secondary')}>{p}</button>)}</div></div>}
          </>
        )}
      </CardContent></Card>
    </div>
  );
}

function HealthTab({ health, ml }) {
  const dbStatus = health?.database === 'ok';
  const mlStatus = ml?.available;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className={classNames('card-hover', dbStatus ? 'border-accent-success/30' : 'border-accent-danger/30')}>
          <CardContent className="p-5 text-center">
            <div className={classNames('w-12 h-12 rounded-full mx-auto mb-3 flex items-center justify-center', dbStatus ? 'bg-accent-success/10' : 'bg-accent-danger/10')}>
              <Server className={classNames('w-6 h-6', dbStatus ? 'text-accent-success' : 'text-accent-danger')} />
            </div>
            <h3 className="font-medium text-text-primary">Database</h3>
            <Badge variant={dbStatus ? 'success' : 'danger'} className="mt-2">{dbStatus ? 'Connected' : 'Unavailable'}</Badge>
          </CardContent>
        </Card>

        <Card className={classNames('card-hover', mlStatus ? 'border-accent-success/30' : 'border-accent-warning/30')}>
          <CardContent className="p-5 text-center">
            <div className={classNames('w-12 h-12 rounded-full mx-auto mb-3 flex items-center justify-center', mlStatus ? 'bg-accent-success/10' : 'bg-accent-warning/10')}>
              <Shield className={classNames('w-6 h-6', mlStatus ? 'text-accent-success' : 'text-accent-warning')} />
            </div>
            <h3 className="font-medium text-text-primary">ML Service</h3>
            <Badge variant={mlStatus ? 'success' : 'warning'} className="mt-2">{mlStatus ? 'Available' : ml?.enabled ? 'Unavailable' : 'Disabled'}</Badge>
            {ml?.model && <p className="text-xs text-text-muted mt-1">v{ml.model.version}</p>}
          </CardContent>
        </Card>

        <Card className="card-hover border-accent-blue/30">
          <CardContent className="p-5 text-center">
            <div className="w-12 h-12 rounded-full mx-auto mb-3 flex items-center justify-center bg-accent-blue/10">
              <CheckCircle className="w-6 h-6 text-accent-blue" />
            </div>
            <h3 className="font-medium text-text-primary">API Service</h3>
            <Badge variant="success" className="mt-2">Healthy</Badge>
            <p className="text-xs text-text-muted mt-1">v{health?.version}</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card><CardHeader title="System Counts" /><CardContent>
          <div className="grid grid-cols-2 gap-4">
            <MetricCard label="Events" value={health?.counts?.events?.toLocaleString()} />
            <MetricCard label="Assessments" value={health?.counts?.assessments?.toLocaleString()} />
            <MetricCard label="Simulations" value={health?.counts?.simulations?.toLocaleString()} />
            <MetricCard label="Investigations" value={health?.counts?.investigations?.toLocaleString()} />
            <MetricCard label="Analysts" value={health?.counts?.analysts?.toLocaleString()} />
          </div>
        </CardContent></Card>

        <Card><CardHeader title="ML Service Details" /><CardContent>
          <dl className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-2"><dt className="text-text-muted">Enabled</dt><dd>{ml?.enabled ? 'Yes' : 'No'}</dd><dt className="text-text-muted">URL</dt><dd className="font-mono truncate">{ml?.url}</dd><dt className="text-text-muted">Available</dt><dd><Badge variant={ml?.available ? 'success' : 'danger'}>{ml?.available ? 'Yes' : 'No'}</Badge></dd><dt className="text-text-muted">Model Version</dt><dd className="font-mono">{ml?.model?.version || 'N/A'}</dd></div>
          </dl>
        </CardContent></Card>
      </div>
    </div>
  );
}