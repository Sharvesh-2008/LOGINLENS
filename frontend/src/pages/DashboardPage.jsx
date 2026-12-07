import { useState, useEffect } from 'react';
import { api } from '@/services/api';
import { Card, CardHeader, CardContent } from '@/components/common/Card';
import { Table, Pagination } from '@/components/common/Table';
import { Badge, RiskBadge, ScoreDisplay } from '@/components/common/Badges';
import { Button } from '@/components/common/Button';
import { formatDateTime, formatRelativeTime, classNames, parseQueryString } from '@/utils/helpers';
import {
  Users, AlertTriangle, Shield, FileText, FlaskConical, GitCompare,
  FolderKanban, BarChart3, TrendingUp, TrendingDown, Clock, Download,
  RefreshCw, Calendar, Filter, ChevronDown, ChevronUp
} from 'lucide-react';
import {
  LineChart, Line, AreaChart, Area, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, PieChart, Pie, Cell,
  ComposedChart
} from 'recharts';

const RISK_COLORS = {
  LOW: '#22C55E',
  MODERATE: '#F59E0B',
  HIGH: '#F97316',
  CRITICAL: '#EF4444',
};

const CHART_COLORS = ['#3B82F6', '#06B6D4', '#22C55E', '#F59E0B', '#EF4444', '#F97316', '#8B5CF6', '#EC4899'];

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState({ from: '', to: '' });
  const [recentInvestigations, setRecentInvestigations] = useState([]);

  const fetchDashboard = async () => {
    setLoading(true);
    try {
      const query = { ...dateRange };
      Object.keys(query).forEach(key => query[key] === '' && delete query[key]);
      const res = await api.get(`/dashboard/summary?${parseQueryString(query)}`);
      setData(res.data);
      setRecentInvestigations(res.data.recentInvestigations || []);
    } catch (error) {
      console.error('Failed to fetch dashboard:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, [dateRange]);

  const handleDateChange = (key, value) => {
    setDateRange(prev => ({ ...prev, [key]: value }));
  };

  const getDefaultDateRange = () => {
    const to = new Date();
    const from = new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);
    return {
      from: from.toISOString().split('T')[0],
      to: to.toISOString().split('T')[0],
    };
  };

  if (loading && !data) {
    return (
      <div className="space-y-6 animate-in">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1,2,3,4].map(i => (
            <Card key={i} className="animate-pulse">
              <CardContent className="h-24" />
            </Card>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="animate-pulse"><CardContent className="h-80" /></Card>
          <Card className="animate-pulse"><CardContent className="h-80" /></Card>
        </div>
      </div>
    );
  }

  const kpis = data?.kpis || {};
  const kpiCards = [
    { title: 'Total Login Events', value: kpis.totalEvents || 0, icon: Users, color: 'text-accent-blue', trend: null },
    { title: 'Suspicious Events', value: kpis.suspiciousEvents || 0, icon: AlertTriangle, color: 'text-accent-warning', trend: { value: '+12%', positive: false } },
    { title: 'High-Risk Alerts', value: kpis.highRiskAlerts || 0, icon: Shield, color: 'text-accent-danger', trend: { value: '+5%', positive: false } },
    { title: 'Active Investigations', value: kpis.activeInvestigations || 0, icon: FolderKanban, color: 'text-accent-cyan', trend: { value: '-2%', positive: true } },
  ];

  return (
    <div className="space-y-6 animate-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Overview</h1>
          <p className="text-text-secondary mt-1">Security operations dashboard — {data?.range?.from ? `Showing ${new Date(data.range.from).toLocaleDateString()} to ${new Date(data.range.to).toLocaleDateString()}` : 'Last 30 days'}</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-text-muted" />
            <input
              type="date"
              value={dateRange.from || getDefaultDateRange().from}
              onChange={(e) => handleDateChange('from', e.target.value)}
              className="input w-auto"
            />
            <span className="text-text-muted">to</span>
            <input
              type="date"
              value={dateRange.to || getDefaultDateRange().to}
              onChange={(e) => handleDateChange('to', e.target.value)}
              className="input w-auto"
            />
          </div>
          <Button variant="secondary" onClick={fetchDashboard} leftIcon={<RefreshCw className="w-4 h-4" />} disabled={loading}>
            Refresh
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((kpi, index) => (
          <Card key={index} className="card-hover">
            <CardContent className="p-5">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm text-text-secondary">{kpi.title}</p>
                  <p className="text-3xl font-bold text-text-primary mt-1">{kpi.value.toLocaleString()}</p>
                  {kpi.trend && (
                    <p className={classNames('text-sm mt-1', kpi.trend.positive ? 'text-accent-success' : 'text-accent-danger')}>
                      {kpi.trend.positive ? <TrendingUp className="w-4 h-4 inline" /> : <TrendingDown className="w-4 h-4 inline" />}
                      {kpi.trend.value} vs previous period
                    </p>
                  )}
                </div>
                <div className={classNames('p-3 rounded-xl', kpi.color.replace('text-', 'bg-') + '/10')}>
                  <kpi.icon className={classNames('w-6 h-6', kpi.color)} />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Activity Over Time */}
        <Card>
          <CardHeader title="Authentication Activity Over Time" subtitle="Daily login events" action={
            <Button variant="ghost" size="sm" leftIcon={<Download className="w-4 h-4" />}>Export</Button>
          } />
          <CardContent>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={data?.activitySeries || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#2D3A4F" />
                  <XAxis dataKey="date" tick={{ fill: '#64748B', fontSize: 11 }} tickLine={false} axisLine={{ stroke: '#2D3A4F' }} />
                  <YAxis tick={{ fill: '#64748B', fontSize: 11 }} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#172033', border: '1px solid #2D3A4F', borderRadius: '8px' }}
                    labelFormatter={(date) => new Date(date).toLocaleDateString()}
                    formatter={(value, name) => [value, name]}
                  />
                  <Legend />
                  <Area type="monotone" dataKey="total" name="Total Events" stroke="#3B82F6" fill="#3B82F6" fillOpacity={0.1} />
                  <Line type="monotone" dataKey="successful" name="Successful" stroke="#22C55E" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="failed" name="Failed" stroke="#EF4444" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="suspicious" name="Suspicious" stroke="#F59E0B" strokeWidth={2} dot={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Risk Distribution */}
        <Card>
          <CardHeader title="Risk Distribution" subtitle="Assessed events by classification" action={
            <Button variant="ghost" size="sm" leftIcon={<Download className="w-4 h-4" />}>Export</Button>
          } />
          <CardContent>
            <div className="h-72 flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data?.riskDistribution || []}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={100}
                    paddingAngle={2}
                    dataKey="value"
                    nameKey="name"
                    label={({ name, value, percent }) => `${name}: ${value} (${(percent * 100).toFixed(1)}%)`}
                    labelLine={false}
                  >
                    {(data?.riskDistribution || []).map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={RISK_COLORS[entry.name] || CHART_COLORS[index]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{ backgroundColor: '#172033', border: '1px solid #2D3A4F', borderRadius: '8px' }}
                    formatter={(value, name) => [value, name]}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Success vs Failure */}
        <Card>
          <CardHeader title="Successful vs Failed Logins" subtitle="Daily breakdown" />
          <CardContent>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data?.activitySeries || []} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#2D3A4F" />
                  <XAxis type="number" tick={{ fill: '#64748B', fontSize: 11 }} tickLine={false} axisLine={false} />
                  <YAxis type="category" dataKey="date" tick={{ fill: '#64748B', fontSize: 11 }} tickLine={false} axisLine={{ stroke: '#2D3A4F' }} width={80} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#172033', border: '1px solid #2D3A4F', borderRadius: '8px' }}
                    labelFormatter={(date) => new Date(date).toLocaleDateString()}
                    formatter={(value, name) => [value, name]}
                  />
                  <Legend />
                  <Bar dataKey="successful" name="Successful" fill="#22C55E" radius={[0, 4, 4, 0]} />
                  <Bar dataKey="failed" name="Failed" fill="#EF4444" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Suspicious Trend */}
        <Card>
          <CardHeader title="Suspicious Login Trend" subtitle="Daily count of events with risk score ≥ 25" />
          <CardContent>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data?.suspiciousTrend || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#2D3A4F" />
                  <XAxis dataKey="date" tick={{ fill: '#64748B', fontSize: 11 }} tickLine={false} axisLine={{ stroke: '#2D3A4F' }} />
                  <YAxis tick={{ fill: '#64748B', fontSize: 11 }} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#172033', border: '1px solid #2D3A4F', borderRadius: '8px' }}
                    labelFormatter={(date) => new Date(date).toLocaleDateString()}
                    formatter={(value) => [value, 'Suspicious Events']}
                  />
                  <Area type="monotone" dataKey="value" stroke="#F59E0B" fill="#F59E0B" fillOpacity={0.1} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent Alerts & Investigations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent High-Risk Alerts */}
        <Card>
          <CardHeader title="Recent High-Risk Alerts" subtitle="Events with risk score ≥ 50" action={
            <Button variant="ghost" size="sm" onClick={() => window.location.href = '/events?riskLevel=HIGH'}>View All</Button>
          } />
          <CardContent className="p-0">
            <Table
              columns={[
                { key: 'eventId', header: 'Event ID', className: 'font-mono text-xs' },
                { key: 'username', header: 'User', render: (_, row) => (
                  <div>
                    <p className="font-medium text-text-primary">{row.username}</p>
                    <p className="text-xs text-text-muted">{row.displayName}</p>
                  </div>
                )},
                { key: 'timestamp', header: 'Time', render: (val) => formatDateTime(val) },
                { key: 'loginResult', header: 'Result', render: (val) => <Badge variant={val === 'SUCCESS' ? 'success' : 'danger'}>{val === 'SUCCESS' ? 'Success' : 'Failed'}</Badge> },
                { key: 'deviceFamiliarity', header: 'Device', render: (val) => <Badge variant={val === 'UNFAMILIAR' ? 'moderate' : 'low'}>{val}</Badge> },
                { key: 'locationFamiliarity', header: 'Location', render: (val) => <Badge variant={val === 'UNFAMILIAR' ? 'moderate' : 'low'}>{val}</Badge> },
                { key: 'score', header: 'Risk', render: (val, row) => (
                  <div className="flex items-center gap-2">
                    <ScoreDisplay score={val} classification={row.classification} size="sm" showLabel={false} />
                    <RiskBadge classification={row.classification} />
                  </div>
                )},
              ]}
              data={data?.recentAlerts || []}
              keyField="id"
              emptyMessage="No high-risk alerts in this period"
            />
          </CardContent>
        </Card>

        {/* Recent Investigations */}
        <Card>
          <CardHeader title="Recent Investigation Activity" subtitle="Latest updates" action={
            <Button variant="ghost" size="sm" onClick={() => window.location.href = '/investigations'}>View All</Button>
          } />
          <CardContent className="p-0">
            <Table
              columns={[
                { key: 'caseId', header: 'Case ID', className: 'font-mono text-xs' },
                { key: 'username', header: 'User', render: (_, row) => (
                  <div>
                    <p className="font-medium text-text-primary">{row.username}</p>
                    <p className="text-xs text-text-muted">{row.displayName}</p>
                  </div>
                )},
                { key: 'severity', header: 'Severity', render: (val) => <Badge variant={val === 'CRITICAL' ? 'critical' : val === 'HIGH' ? 'high' : val === 'MODERATE' ? 'moderate' : 'low'}>{val}</Badge> },
                { key: 'status', header: 'Status', render: (val) => <Badge variant={val === 'OPEN' ? 'info' : val === 'UNDER_INVESTIGATION' ? 'moderate' : val === 'ESCALATED' ? 'high' : val === 'RESOLVED' ? 'success' : 'low'}>{val.replace(/_/g, ' ')}</Badge> },
                { key: 'assignedAnalyst', header: 'Assigned' },
                { key: 'score', header: 'Risk', render: (val, row) => (
                  <div className="flex items-center gap-2">
                    <ScoreDisplay score={val} classification={row.classification} size="sm" showLabel={false} />
                    <RiskBadge classification={row.classification} />
                  </div>
                )},
                { key: 'updatedAt', header: 'Updated', render: (val) => formatRelativeTime(val) },
              ]}
              data={recentInvestigations}
              keyField="id"
              emptyMessage="No recent investigations"
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}