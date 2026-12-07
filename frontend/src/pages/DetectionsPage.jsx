import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '@/services/api';
import { Card, CardHeader, CardContent } from '@/components/common/Card';
import { Table, Pagination } from '@/components/common/Table';
import { Button } from '@/components/common/Button';
import { Badge, SeverityBadge } from '@/components/common/Badges';
import { Input, Select } from '@/components/common/FormFields';
import { formatDateTime, formatRelativeTime, classNames, debounce, parseQueryString } from '@/utils/helpers';
import {
  Search, Filter, ChevronDown, ChevronUp, Eye, Download, RefreshCw,
  AlertTriangle, Shield, Clock, User, MapPin, Smartphone, Wifi, Globe
} from 'lucide-react';

const severityOptions = [
  { value: '', label: 'All Severities' },
  { value: 'INFO', label: 'Info' },
  { value: 'LOW', label: 'Low' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH', label: 'High' },
  { value: 'CRITICAL', label: 'Critical' },
];

const ruleCodeOptions = [
  { value: '', label: 'All Rules' },
  { value: 'R001', label: 'R001 - Repeated Failed Login Attempts' },
  { value: 'R002', label: 'R002 - Successful Login After Repeated Failures' },
  { value: 'R003', label: 'R003 - Unfamiliar Device' },
  { value: 'R004', label: 'R004 - Unusual Login Time' },
  { value: 'R005', label: 'R005 - Unfamiliar Location' },
  { value: 'R006', label: 'R006 - Unusual Authentication Frequency' },
  { value: 'R007', label: 'R007 - Suspicious Authentication Sequence' },
  { value: 'R008', label: 'R008 - Identity Independently Verified' },
  { value: 'R009', label: 'R009 - Strong Authentication Used' },
  { value: 'R010', label: 'R010 - Familiar Device Observed' },
];

const columns = [
  { key: 'ruleCode', header: 'Rule', className: 'font-mono text-xs' },
  { key: 'ruleName', header: 'Rule Name' },
  { key: 'severity', header: 'Severity', render: (val) => <SeverityBadge severity={val} /> },
  { key: 'description', header: 'Description', render: (val) => <span className="max-w-[300px] truncate block">{val}</span> },
  { key: 'event', header: 'Event', render: (_, row) => (
    <div>
      <p className="font-mono text-xs text-text-primary">{row.event?.eventId}</p>
      <p className="text-xs text-text-muted">{row.event?.username}</p>
    </div>
  )},
  { key: 'timestamp', header: 'Time', render: (_, row) => formatDateTime(row.event?.timestamp) },
  { key: 'loginResult', header: 'Result', render: (_, row) => <Badge variant={row.event?.loginResult === 'SUCCESS' ? 'success' : 'danger'}>{row.event?.loginResult === 'SUCCESS' ? 'Success' : 'Failed'}</Badge> },
  { key: 'assessment', header: 'Risk', render: (_, row) => row.assessment ? (
    <div className="flex items-center gap-2">
      <span className="font-mono text-xs">{row.assessment.score}/100</span>
      <Badge variant={row.assessment.classification === 'LOW' ? 'low' : row.assessment.classification === 'MODERATE' ? 'moderate' : row.assessment.classification === 'HIGH' ? 'high' : 'critical'}>{row.assessment.classification}</Badge>
    </div>
  ) : <span className="text-text-muted">Not assessed</span> },
  { key: 'createdAt', header: 'Detected', render: (val) => formatDateTime(val) },
  { key: 'actions', header: '', render: (_, row) => (
    <div className="flex items-center gap-1">
      <Button variant="ghost" size="sm" onClick={() => navigate(`/risk/${row.event?.id}`)} aria-label="View risk explanation">
        <Shield className="w-4 h-4" />
      </Button>
    </div>
  )},
];

export default function DetectionsPage() {
  const navigate = useNavigate();
  const [detections, setDetections] = useState([]);
  const [loading, setLoading] = useState(false);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 20, total: 0, totalPages: 0 });
  const [filters, setFilters] = useState({
    search: '',
    severity: '',
    ruleCode: '',
    from: '',
    to: '',
  });
  const [showFilters, setShowFilters] = useState(false);
  const [sortConfig, setSortConfig] = useState({ key: 'createdAt', direction: 'desc' });
  const [severityCounts, setSeverityCounts] = useState({});

  const fetchDetections = async () => {
    setLoading(true);
    try {
      const query = {
        page: pagination.page,
        pageSize: pagination.pageSize,
        sort: sortConfig.key,
        order: sortConfig.direction,
        ...filters,
      };
      Object.keys(query).forEach(key => query[key] === '' && delete query[key]);
      
      const res = await api.get(`/detections?${parseQueryString(query)}`);
      setDetections(res.data.items);
      setPagination(prev => ({ ...prev, ...res.data.pagination }));
      setSeverityCounts(res.data.severityCounts || {});
    } catch (error) {
      console.error('Failed to fetch detections:', error);
    } finally {
      setLoading(false);
    }
  };

  const debouncedFetch = useMemo(() => debounce(fetchDetections, 300), []);
  
  useEffect(() => {
    fetchDetections();
  }, [pagination.page, pagination.pageSize, sortConfig]);

  useEffect(() => {
    debouncedFetch();
  }, [filters, debouncedFetch]);

  const handleFilterChange = (key, value) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    setPagination(prev => ({ ...prev, page: 1 }));
  };

  const handleSort = (key) => {
    setSortConfig(prev => ({
      key,
      direction: prev.key === key && prev.direction === 'desc' ? 'asc' : 'desc',
    }));
  };

  const handlePageChange = (page) => {
    setPagination(prev => ({ ...prev, page }));
  };

  const handlePageSizeChange = (pageSize) => {
    setPagination(prev => ({ ...prev, pageSize, page: 1 }));
  };

  const clearFilters = () => {
    setFilters({
      search: '',
      severity: '',
      ruleCode: '',
      from: '',
      to: '',
    });
    setPagination(prev => ({ ...prev, page: 1 }));
  };

  const hasActiveFilters = Object.values(filters).some(v => v !== '');

  return (
    <div className="space-y-6 animate-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Threat Detection</h1>
          <p className="text-text-secondary mt-1">Rule-based detection alerts across all authentication events</p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="secondary" onClick={() => setShowFilters(!showFilters)} leftIcon={<Filter className="w-4 h-4" />}>
            Filters {hasActiveFilters && <Badge variant="info">{Object.values(filters).filter(v => v).length}</Badge>}
          </Button>
          <Button variant="secondary" onClick={fetchDetections} leftIcon={<RefreshCw className="w-4 h-4" />} disabled={loading}>
            Refresh
          </Button>
        </div>
      </div>

      {/* Severity Summary */}
      <Card>
        <CardHeader title="Detection Summary by Severity" />
        <CardContent>
          <div className="flex flex-wrap gap-4">
            {[
              { key: 'CRITICAL', label: 'Critical', color: 'danger' },
              { key: 'HIGH', label: 'High', color: 'high' },
              { key: 'MEDIUM', label: 'Medium', color: 'moderate' },
              { key: 'LOW', label: 'Low', color: 'low' },
              { key: 'INFO', label: 'Info', color: 'info' },
            ].map((sev) => (
              <Badge key={sev.key} variant={sev.color} className="text-sm px-3 py-1.5">
                {sev.label}: {severityCounts[sev.key] || 0}
              </Badge>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Filters Panel */}
      {showFilters && (
        <Card className="animate-in">
          <CardHeader title="Filters" action={
            <Button variant="ghost" size="sm" onClick={clearFilters} disabled={!hasActiveFilters}>
              Clear all
            </Button>
          } />
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-4">
              <Input label="Search" placeholder="Username, event ID, rule name..." value={filters.search} onChange={(e) => handleFilterChange('search', e.target.value)} />
              <Select label="Severity" options={severityOptions} value={filters.severity} onChange={(e) => handleFilterChange('severity', e.target.value)} placeholder="All Severities" />
              <Select label="Rule Code" options={ruleCodeOptions} value={filters.ruleCode} onChange={(e) => handleFilterChange('ruleCode', e.target.value)} placeholder="All Rules" />
              <Input label="From" type="date" value={filters.from} onChange={(e) => handleFilterChange('from', e.target.value)} />
              <Input label="To" type="date" value={filters.to} onChange={(e) => handleFilterChange('to', e.target.value)} />
            </div>
          </CardContent>
        </Card>
      )}

      {/* Detections Table */}
      <Card>
        <CardContent className="p-0">
          <Table
            columns={columns}
            data={detections}
            keyField="id"
            sortable
            sortConfig={sortConfig}
            onSort={handleSort}
            emptyMessage="No detections found matching your criteria"
          />
          {pagination.totalPages > 1 && (
            <Pagination
              currentPage={pagination.page}
              totalPages={pagination.totalPages}
              onPageChange={handlePageChange}
              pageSize={pagination.pageSize}
              onPageSizeChange={handlePageSizeChange}
              showPageSize
              className="border-t border-border"
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}