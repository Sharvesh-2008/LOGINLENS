import { useState, useEffect, useMemo } from 'react';
import { api } from '@/services/api';
import { Card, CardHeader, CardContent } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badges';
import { Input } from '@/components/common/FormFields';
import { formatDateTime, formatRelativeTime, classNames, parseQueryString, round } from '@/utils/helpers';
import {
  Download, RefreshCw, Calendar, Filter, ChevronDown, ChevronUp,
  BarChart3, PieChart, TrendingUp, TrendingDown, Users, AlertTriangle,
  Shield, Smartphone, Globe, Wifi, Hash, Target
} from 'lucide-react';
import {
  LineChart, Line, AreaChart, Area, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, PieChart as RechartsPieChart, Pie, Cell,
  ComposedChart, ScatterChart, Scatter, ReferenceLine
} from 'recharts';

const RISK_COLORS = { LOW: '#22C55E', MODERATE: '#F59E0B', HIGH: '#F97316', CRITICAL: '#EF4444' };
const CHART_COLORS = ['#3B82F6', '#06B6D4', '#22C55E', '#F59E0B', '#EF4444', '#F97316', '#8B5CF6', '#EC4899'];

export default function AnalyticsPage() {
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState({ from: '', to: '' });
  const [activeTab, setActiveTab] = useState('overview');

  const fetchAnalytics = async () => {
    setLoading(true);
    try {
      const query = { ...dateRange };
      Object.keys(query).forEach(key => query[key] === '' && delete query[key]);
      const res = await api.get(`/analytics/summary?${parseQueryString(query)}`);
      setAnalytics(res.data.analytics);
    } catch (error) {
      console.error('Failed to fetch analytics:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalytics();
  }, [dateRange]);

  const handleDateChange = (key, value) => {
    setDateRange(prev => ({ ...prev, [key]: value }));
  };

  const getDefaultDateRange = () => {
    const to = new Date();
    const from = new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);
    return { from: from.toISOString().split('T')[0], to: to.toISOString().split('T')[0] };
  };

  const tabs = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'detections', label: 'Detections', icon: AlertTriangle },
    { id: 'devices', label: 'Devices & Auth', icon: Smartphone },
    { id: 'investigations', label: 'Investigations', icon: Hash },
    { id: 'simulations', label: 'Simulations', icon: Target },
    { id: 'performance', label: 'Detection Performance', icon: Shield },
  ];

  if (loading && !analytics) {
    return (
      <div className="space-y-6 animate-in">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="animate-pulse"><div className="h-8 w-64 bg-bg-secondary rounded" /><div className="h-4 w-48 bg-bg-secondary rounded mt-1" /></div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 animate-pulse"><Calendar className="w-4 h-4" /><div className="h-8 w-32 bg-bg-secondary rounded" /><div className="h-8 w-32 bg-bg-secondary rounded" /></div>
            <Button variant="secondary" disabled>Refresh</Button>
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">{[1,2,3,4].map(i => <Card key={i}><CardContent className="h-80 animate-pulse bg-bg-secondary" /></Card>)}</div>
      </div>
    );
  }

  const a = analytics || {};
  const totals = a.totals || {};

  return (
    <div className="space-y-6 animate-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Analytics & Reports</h1>
          <p className="text-text-secondary mt-1">Security analytics and detection performance metrics — {a.range?.from ? `${new Date(a.range.from).toLocaleDateString()} to ${new Date(a.range.to).toLocaleDateString()}` : 'Last 30 days'}</p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-text-muted" />
            <Input type="date" value={dateRange.from || getDefaultDateRange().from} onChange={(e) => handleDateChange('from', e.target.value)} className="w-auto" />
            <span className="text-text-muted">to</span>
            <Input type="date" value={dateRange.to || getDefaultDateRange().to} onChange={(e) => handleDateChange('to', e.target.value)} className="w-auto" />
          </div>
          <Button variant="secondary" onClick={fetchAnalytics} leftIcon={<RefreshCw className="w-4 h-4" />} disabled={loading}>Refresh</Button>
          <Button variant="primary" leftIcon={<Download className="w-4 h-4" />}>Export Report</Button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="card-hover"><CardContent className="p-5"><div className="flex items-start justify-between"><div><p className="text-sm text-text-secondary">Total Events</p><p className="text-3xl font-bold text-text-primary mt-1">{totals.events?.toLocaleString() || 0}</p></div><div className="p-3 rounded-xl bg-accent-blue/10"><Users className="w-6 h-6 text-accent-blue" /></div></div></CardContent></Card>
        <Card className="card-hover"><CardContent className="p-5"><div className="flex items-start justify-between"><div><p className="text-sm text-text-secondary">Assessed Events</p><p className="text-3xl font-bold text-text-primary mt-1">{totals.assessed?.toLocaleString() || 0}</p></div><div className="p-3 rounded-xl bg-accent-cyan/10"><Shield className="w-6 h-6 text-accent-cyan" /></div></div></CardContent></Card>
        <Card className="card-hover"><CardContent className="p-5"><div className="flex items-start justify-between"><div><p className="text-sm text-text-secondary">Detections</p><p className="text-3xl font-bold text-text-primary mt-1">{totals.detections?.toLocaleString() || 0}</p></div><div className="p-3 rounded-xl bg-accent-warning/10"><AlertTriangle className="w-6 h-6 text-accent-warning" /></div></div></CardContent></Card>
        <Card className="card-hover"><CardContent className="p-5"><div className="flex items-start justify-between"><div><p className="text-sm text-text-secondary">Investigations</p><p className="text-3xl font-bold text-text-primary mt-1">{totals.investigations?.toLocaleString() || 0}</p></div><div className="p-3 rounded-xl bg-accent-success/10"><Hash className="w-6 h-6 text-accent-success" /></div></div></CardContent></Card>
      </div>

      {/* Tabs */}
      <div className="border-b border-border">
        <nav className="flex gap-1" aria-label="Analytics tabs">
          {tabs.map(tab => (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)} className={classNames('px-4 py-2 text-sm font-medium rounded-t-lg transition-colors border-b-2 flex items-center gap-2', activeTab === tab.id ? 'border-accent-blue text-accent-blue' : 'border-transparent text-text-secondary hover:text-text-primary hover:bg-bg-secondary')}>
              <tab.icon className="w-4 h-4" />{tab.label}
            </button>
          ))}
        </nav>
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' && <OverviewTab analytics={a} />}
      {activeTab === 'detections' && <DetectionsTab analytics={a} />}
      {activeTab === 'devices' && <DevicesTab analytics={a} />}
      {activeTab === 'investigations' && <InvestigationsTab analytics={a} />}
      {activeTab === 'simulations' && <SimulationsTab analytics={a} />}
      {activeTab === 'performance' && <PerformanceTab analytics={a} />}
    </div>
  );
}

// Overview Tab
function OverviewTab({ analytics }) {
  const a = analytics || {};
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Activity Over Time */}
        <Card>
          <CardHeader title="Authentication Activity Over Time" subtitle="Daily login events" action={<Button variant="ghost" size="sm" leftIcon={<Download className="w-4 h-4" />}>Export</Button>} />
          <CardContent>
            <div className="h-80"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={a.loginTrends || []}><CartesianGrid strokeDasharray="3 3" stroke="#2D3A4F" /><XAxis dataKey="date" tick={{ fill: '#64748B', fontSize: 11 }} tickLine={false} axisLine={{ stroke: '#2D3A4F' }} /><YAxis tick={{ fill: '#64748B', fontSize: 11 }} tickLine={false} axisLine={false} /><Tooltip contentStyle={{ backgroundColor: '#172033', border: '1px solid #2D3A4F', borderRadius: '8px' }} labelFormatter={d => new Date(d).toLocaleDateString()} /><Legend /><Area type="monotone" dataKey="total" name="Total" stroke="#3B82F6" fill="#3B82F6" fillOpacity={0.1} /><Line type="monotone" dataKey="successful" name="Successful" stroke="#22C55E" strokeWidth={2} dot={false} /><Line type="monotone" dataKey="failed" name="Failed" stroke="#EF4444" strokeWidth={2} dot={false} /></ComposedChart></ResponsiveContainer></div>
          </CardContent>
        </Card>

        {/* Risk Distribution */}
        <Card>
          <CardHeader title="Risk Distribution" subtitle="Assessed events by classification" action={<Button variant="ghost" size="sm" leftIcon={<Download className="w-4 h-4" />}>Export</Button>} />
          <CardContent>
            <div className="h-80 flex items-center justify-center"><ResponsiveContainer width="100%" height="100%"><RechartsPieChart><Pie data={a.riskDistribution || []} cx="50%" cy="50%" innerRadius={60} outerRadius={100} paddingAngle={2} dataKey="value" nameKey="name" label={({ name, value, percent }) => `${name}: ${value} (${(percent * 100).toFixed(1)}%)`} labelLine={false}>{(a.riskDistribution || []).map((e, i) => <Cell key={i} fill={RISK_COLORS[e.name] || CHART_COLORS[i]} />)}</Pie><Tooltip contentStyle={{ backgroundColor: '#172033', border: '1px solid #2D3A4F', borderRadius: '8px' }} /></RechartsPieChart></ResponsiveContainer></div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Failed Login Trends */}
        <Card>
          <CardHeader title="Failed Login Trends" subtitle="Daily failed authentication count" />
          <CardContent><div className="h-80"><ResponsiveContainer width="100%" height="100%"><AreaChart data={a.failedLoginTrends || []}><CartesianGrid strokeDasharray="3 3" stroke="#2D3A4F" /><XAxis dataKey="date" tick={{ fill: '#64748B', fontSize: 11 }} tickLine={false} axisLine={{ stroke: '#2D3A4F' }} /><YAxis tick={{ fill: '#64748B', fontSize: 11 }} tickLine={false} axisLine={false} /><Tooltip contentStyle={{ backgroundColor: '#172033', border: '1px solid #2D3A4F', borderRadius: '8px' }} labelFormatter={d => new Date(d).toLocaleDateString()} /><Area type="monotone" dataKey="value" stroke="#EF4444" fill="#EF4444" fillOpacity={0.1} /></AreaChart></ResponsiveContainer></div></CardContent>
        </Card>

        {/* Detection Frequency */}
        <Card>
          <CardHeader title="Top Detection Rules" subtitle="Most frequently triggered rules" />
          <CardContent>
            <div className="space-y-3 max-h-80 overflow-y-auto">
              {(a.detectionFrequency || []).slice(0, 10).map((d, i) => (
                <div key={`${d.ruleCode}-${d.severity}`} className="p-3 bg-bg-secondary rounded-lg border border-border flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="w-8 text-center text-sm font-mono text-text-muted">{i + 1}</span>
                    <div>
                      <p className="font-medium text-text-primary">{d.ruleName}</p>
                      <p className="text-xs text-text-muted font-mono">{d.ruleCode} • {d.severity}</p>
                    </div>
                  </div>
                  <Badge variant="info">{d.count}</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Common Signals */}
      <Card>
        <CardHeader title="Most Common Risk Signals" subtitle="Signals contributing to risk scores" />
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {(a.commonSignals || []).slice(0, 12).map((s, i) => (
              <Card key={s.code} className="card-hover"><CardContent className="p-4"><div className="flex items-center justify-between"><div><p className="font-medium text-text-primary">{s.label}</p><p className="text-xs text-text-muted font-mono">{s.code}</p></div><Badge variant="info">{s.count}</Badge></div><div className="mt-2 text-sm"><span className="text-text-muted">Total contribution: </span><span className="font-mono text-accent-danger">{s.totalContribution > 0 ? '+' : ''}{s.totalContribution}</span></div></CardContent></Card>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// Detections Tab
function DetectionsTab({ analytics }) {
  const a = analytics || {};
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card><CardHeader title="Detection Frequency by Rule" /><CardContent>
          <div className="h-80"><ResponsiveContainer width="100%" height="100%"><BarChart data={(a.detectionFrequency || []).slice(0, 15)} layout="vertical"><CartesianGrid strokeDasharray="3 3" stroke="#2D3A4F" /><XAxis type="number" tick={{ fill: '#64748B', fontSize: 11 }} tickLine={false} axisLine={false} /><YAxis type="category" dataKey="ruleCode" tick={{ fill: '#64748B', fontSize: 11 }} tickLine={false} axisLine={{ stroke: '#2D3A4F' }} width={100} /><Tooltip contentStyle={{ backgroundColor: '#172033', border: '1px solid #2D3A4F', borderRadius: '8px' }} /><Bar dataKey="count" name="Count" fill="#3B82F6" radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer></div>
        </CardContent></Card>

        <Card><CardHeader title="Detection Severity Breakdown" /><CardContent>
          <div className="h-80 flex items-center justify-center"><ResponsiveContainer width="100%" height="100%"><RechartsPieChart><Pie data={(a.detectionFrequency || []).reduce((acc, d) => { acc[d.severity] = (acc[d.severity] || 0) + d.count; return acc; }, {})} cx="50%" cy="50%" innerRadius={60} outerRadius={100} dataKey="value" nameKey="name">{Object.entries(RISK_COLORS).map(([k, v]) => <Cell key={k} fill={v} />)}</Pie><Tooltip /></RechartsPieChart></ResponsiveContainer></div>
        </CardContent></Card>
      </div>

      <Card><CardHeader title="All Detection Rules" /><CardContent>
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-border"><th className="px-4 py-3 text-left font-medium text-text-secondary">Rule Code</th><th className="px-4 py-3 text-left font-medium text-text-secondary">Rule Name</th><th className="px-4 py-3 text-left font-medium text-text-secondary">Severity</th><th className="px-4 py-3 text-left font-medium text-text-secondary">Count</th></tr></thead><tbody>{(a.detectionFrequency || []).map(d => <tr key={`${d.ruleCode}-${d.severity}`} className="border-b border-border/50"><td className="px-4 py-3 font-mono text-xs">{d.ruleCode}</td><td className="px-4 py-3">{d.ruleName}</td><td className="px-4 py-3"><Badge variant={d.severity === 'CRITICAL' ? 'critical' : d.severity === 'HIGH' ? 'high' : d.severity === 'MEDIUM' ? 'moderate' : d.severity === 'LOW' ? 'low' : 'info'}>{d.severity}</Badge></td><td className="px-4 py-3 font-mono">{d.count}</td></tr>)}</tbody></table></div>
      </CardContent></Card>
    </div>
  );
}

// Devices & Auth Tab
function DevicesTab({ analytics }) {
  const a = analytics || {};
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card><CardHeader title="Device Familiarity Statistics" /><CardContent>
          <div className="h-80"><ResponsiveContainer width="100%" height="100%"><BarChart data={a.deviceFamiliarity || []} layout="vertical"><CartesianGrid strokeDasharray="3 3" stroke="#2D3A4F" /><XAxis type="number" tick={{ fill: '#64748B', fontSize: 11 }} tickLine={false} axisLine={false} /><YAxis type="category" dataKey="name" tick={{ fill: '#64748B', fontSize: 11 }} tickLine={false} axisLine={{ stroke: '#2D3A4F' }} width={100} /><Tooltip contentStyle={{ backgroundColor: '#172033', border: '1px solid #2D3A4F', borderRadius: '8px' }} formatter={v => [v, 'Events']} /><Legend /><Bar dataKey="success" name="Successful" fill="#22C55E" radius={[0, 4, 4, 0]} /><Bar dataKey="failure" name="Failed" fill="#EF4444" radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer></div>
        </CardContent></Card>

        <Card><CardHeader title="Authentication Methods" /><CardContent>
          <div className="h-80 flex items-center justify-center"><ResponsiveContainer width="100%" height="100%"><RechartsPieChart><Pie data={a.authMethods || []} cx="50%" cy="50%" innerRadius={60} outerRadius={100} paddingAngle={2} dataKey="value" nameKey="name" label={({ name, value, percent }) => `${name}: ${value} (${(percent * 100).toFixed(1)}%)`} labelLine={false}>{(a.authMethods || []).map((_, i) => <Cell key={i} fill={CHART_COLORS[i]} />)}</Pie><Tooltip /></RechartsPieChart></ResponsiveContainer></div>
        </CardContent></Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card><CardHeader title="Event Sources" /><CardContent>
          <div className="h-80 flex items-center justify-center"><ResponsiveContainer width="100%" height="100%"><RechartsPieChart><Pie data={a.eventSources || []} cx="50%" cy="50%" innerRadius={60} outerRadius={100} paddingAngle={2} dataKey="value" nameKey="name" labelLine={false}>{(a.eventSources || []).map((_, i) => <Cell key={i} fill={CHART_COLORS[i]} />)}</Pie><Tooltip /></RechartsPieChart></ResponsiveContainer></div>
        </CardContent></Card>

        <Card><CardHeader title="Device & Auth Summary" /><CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {(a.deviceFamiliarity || []).map(d => (
              <Card key={d.name} className="card-hover"><CardContent className="p-4"><div className="flex items-center justify-between"><div><p className="text-sm text-text-muted">{d.name} Device</p><p className="text-2xl font-bold text-text-primary">{d.total}</p></div><div className="text-right"><p className="text-sm text-accent-success font-medium">{round(d.successRate * 100)}% success</p><p className="text-xs text-text-muted">{d.success} success / {d.failure} failed</p></div></div></CardContent></Card>
            ))}
          </div>
        </CardContent></Card>
      </div>
    </div>
  );
}

// Investigations Tab
function InvestigationsTab({ analytics }) {
  const a = analytics || {};
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card><CardHeader title="Investigation Status" /><CardContent>
          <div className="h-80 flex items-center justify-center"><ResponsiveContainer width="100%" height="100%"><RechartsPieChart><Pie data={a.investigationOutcomes?.byStatus || []} cx="50%" cy="50%" innerRadius={60} outerRadius={100} dataKey="value" nameKey="name">{[...new Set((a.investigationOutcomes?.byStatus || []).map(d => d.name))].map((n, i) => <Cell key={n} fill={CHART_COLORS[i]} />)}</Pie><Tooltip /></RechartsPieChart></ResponsiveContainer></div>
        </CardContent></Card>

        <Card><CardHeader title="Investigation Decisions" /><CardContent>
          <div className="h-80 flex items-center justify-center"><ResponsiveContainer width="100%" height="100%"><RechartsPieChart><Pie data={a.investigationOutcomes?.byDecision || []} cx="50%" cy="50%" innerRadius={60} outerRadius={100} dataKey="value" nameKey="name">{[...new Set((a.investigationOutcomes?.byDecision || []).map(d => d.name))].map((n, i) => <Cell key={n} fill={CHART_COLORS[i]} />)}</Pie><Tooltip /></RechartsPieChart></ResponsiveContainer></div>
        </CardContent></Card>
      </div>

      <Card><CardHeader title="Investigation Outcomes Summary" /><CardContent>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {(a.investigationOutcomes?.byStatus || []).map(s => (
            <Card key={s.name} className="card-hover"><CardContent className="p-4 text-center"><p className="text-3xl font-bold text-text-primary">{s.value}</p><p className="text-sm text-text-muted capitalize">{s.name.replace(/_/g, ' ')}</p></CardContent></Card>
          ))}
          {(a.investigationOutcomes?.byDecision || []).map(s => (
            <Card key={`${s.name}-dec`} className="card-hover"><CardContent className="p-4 text-center"><p className="text-3xl font-bold text-text-primary">{s.value}</p><p className="text-sm text-text-muted capitalize">{s.name.replace(/_/g, ' ')}</p></CardContent></Card>
          ))}
        </div>
      </CardContent></Card>
    </div>
  );
}

// Simulations Tab
function SimulationsTab({ analytics }) {
  const a = analytics || {};
  const s = a.simulationStats || {};
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="card-hover"><CardContent className="p-5"><div className="flex items-start justify-between"><div><p className="text-sm text-text-secondary">Total Simulations</p><p className="text-3xl font-bold text-text-primary mt-1">{s.total || 0}</p></div><div className="p-3 rounded-xl bg-accent-cyan/10"><Target className="w-6 h-6 text-accent-cyan" /></div></div></CardContent></Card>
        <Card className="card-hover"><CardContent className="p-5"><div className="flex items-start justify-between"><div><p className="text-sm text-text-secondary">Avg Score Delta</p><p className="text-3xl font-bold text-text-primary mt-1">{s.averageDelta > 0 ? '+' : ''}{s.averageDelta || 0}</p></div><div className="p-3 rounded-xl bg-accent-warning/10"><TrendingUp className="w-6 h-6 text-accent-warning" /></div></div></CardContent></Card>
        <Card className="card-hover"><CardContent className="p-5"><div className="flex items-start justify-between"><div><p className="text-sm text-text-secondary">Risk Reduced</p><p className="text-3xl font-bold text-accent-success mt-1">{s.improved || 0}</p></div><div className="p-3 rounded-xl bg-accent-success/10"><TrendingDown className="w-6 h-6 text-accent-success" /></div></div></CardContent></Card>
        <Card className="card-hover"><CardContent className="p-5"><div className="flex items-start justify-between"><div><p className="text-sm text-text-secondary">Risk Increased</p><p className="text-3xl font-bold text-accent-danger mt-1">{s.worsened || 0}</p></div><div className="p-3 rounded-xl bg-accent-danger/10"><TrendingUp className="w-6 h-6 text-accent-danger" /></div></div></CardContent></Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card><CardHeader title="Most Changed Signals in Simulations" /><CardContent>
          <div className="space-y-3">
            {(s.mostChangedSignals || []).map((sig, i) => (
              <div key={sig.code} className="p-3 bg-bg-secondary rounded-lg border border-border flex items-center justify-between">
                <div className="flex items-center gap-3"><span className="w-8 text-center text-sm font-mono text-text-muted">{i + 1}</span><div><p className="font-medium text-text-primary">{sig.label}</p><p className="text-xs text-text-muted font-mono">{sig.code}</p></div></div>
                <Badge variant="info">{sig.count}</Badge>
              </div>
            ))}
          </div>
        </CardContent></Card>

        <Card><CardHeader title="Simulation Score Deltas" subtitle="Distribution of score changes" /><CardContent>
          <div className="h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={[{ name: 'Improved', value: s.improved || 0 }, { name: 'Worsened', value: s.worsened || 0 }, { name: 'Unchanged', value: s.unchanged || 0 }]}><CartesianGrid strokeDasharray="3 3" stroke="#2D3A4F" /><XAxis dataKey="name" tick={{ fill: '#64748B', fontSize: 11 }} axisLine={{ stroke: '#2D3A4F' }} /><YAxis tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} /><Tooltip contentStyle={{ backgroundColor: '#172033', border: '1px solid #2D3A4F', borderRadius: '8px' }} /><Bar dataKey="value" name="Count" fill="#3B82F6" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div>
        </CardContent></Card>
      </div>
    </div>
  );
}

// Performance Tab
function PerformanceTab({ analytics }) {
  const a = analytics || {};
  const dp = a.detectionPerformance || {};
  const rule = dp.ruleBaseline;
  const ml = dp.mlModel;
  const mlTrain = dp.mlTrainingMetrics;

  return (
    <div className="space-y-6">
      <Card className="border-accent-warning/30 bg-accent-warning/5"><CardContent className="p-4"><div className="flex items-start gap-3"><AlertTriangle className="w-5 h-5 text-accent-warning flex-shrink-0 mt-0.5" /><div><h4 className="font-medium text-accent-warning">Synthetic Data Disclaimer</h4><p className="text-sm text-text-secondary mt-1">{dp.note || 'Metrics are computed on synthetic, labelled demonstration data. They are not production performance claims.'}</p></div></div></CardContent></Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Rule Baseline */}
        <Card><CardHeader title="Rule Engine Baseline Performance" subtitle="Evaluated against synthetic ground-truth labels" /><CardContent>
          {rule ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <MetricCard label="Precision" value={`${round(rule.precision * 100)}%`} />
              <MetricCard label="Recall" value={`${round(rule.recall * 100)}%`} />
              <MetricCard label="F1 Score" value={`${round(rule.f1 * 100)}%`} />
              <MetricCard label="False Positive Rate" value={`${round(rule.falsePositiveRate * 100)}%`} />
              <MetricCard label="Accuracy" value={`${round(rule.accuracy * 100)}%`} className="sm:col-span-2" />
              <MetricCard label="Threshold" value={rule.threshold} className="sm:col-span-2" />
              <MetricCard label="Evaluated Events" value={rule.evaluatedEvents?.toLocaleString()} className="sm:col-span-2" />
              <MetricCard label="Labelled Suspicious" value={rule.labelledSuspicious?.toLocaleString()} className="sm:col-span-2" />
            </div>
          ) : (
            <p className="text-text-muted text-center py-8">No labelled evaluation events in this date range.</p>
          )}
        </CardContent></Card>

        {/* ML Model */}
        <Card><CardHeader title="ML Model Performance" subtitle="Isolation Forest anomaly detection" /><CardContent>
          {ml ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <MetricCard label="Precision" value={`${round(ml.precision * 100)}%`} />
              <MetricCard label="Recall" value={`${round(ml.recall * 100)}%`} />
              <MetricCard label="F1 Score" value={`${round(ml.f1 * 100)}%`} />
              <MetricCard label="False Positive Rate" value={`${round(ml.falsePositiveRate * 100)}%`} />
              <MetricCard label="Accuracy" value={`${round(ml.accuracy * 100)}%`} className="sm:col-span-2" />
              <MetricCard label="Threshold" value={ml.threshold} className="sm:col-span-2" />
              <MetricCard label="Evaluated Events" value={ml.evaluatedEvents?.toLocaleString()} className="sm:col-span-2" />
            </div>
          ) : (
            <p className="text-text-muted text-center py-8">ML model not evaluated (service disabled or no predictions).</p>
          )}
        </CardContent></Card>
      </div>

      {/* ML Training Metrics */}
      {mlTrain && (
        <Card><CardHeader title="ML Training Metrics" subtitle="From model training phase" /><CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {Object.entries(mlTrain).map(([key, value]) => (
              <MetricCard key={key} label={key.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase())} value={typeof value === 'number' ? round(value * 100) + '%' : value} />
            ))}
          </div>
        </CardContent></Card>
      )}

      {/* Labels Available */}
      <Card><CardHeader title="Labelled Data Availability" /><CardContent>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <MetricCard label="Labelled Events in Range" value={dp.labelsAvailable?.toLocaleString()} />
          <MetricCard label="Rule Baseline Available" value={rule ? 'Yes' : 'No'} />
          <MetricCard label="ML Model Available" value={ml ? 'Yes' : 'No'} />
        </div>
      </CardContent></Card>
    </div>
  );
}

function MetricCard({ label, value, className = '' }) {
  return (
    <div className={classNames('p-4 bg-bg-secondary rounded-lg border border-border', className)}>
      <p className="text-sm text-text-muted mb-1">{label}</p>
      <p className="text-2xl font-bold font-mono text-text-primary">{value}</p>
    </div>
  );
}