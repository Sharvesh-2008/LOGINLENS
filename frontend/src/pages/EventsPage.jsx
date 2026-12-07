import { useState, useEffect, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '@/services/api';
import { Card, CardHeader, CardContent } from '@/components/common/Card';
import { Table, Pagination } from '@/components/common/Table';
import { Button } from '@/components/common/Button';
import { Badge, RiskBadge, SeverityBadge, ScoreDisplay, PriorityBadge, StatusBadge } from '@/components/common/Badges';
import { Input, Select } from '@/components/common/FormFields';
import { formatDateTime, formatRelativeTime, classNames, debounce, parseQueryString } from '@/utils/helpers';
import {
  Search, Filter, ChevronDown, ChevronUp, ChevronLeft, Eye, Download, RefreshCw,
  AlertTriangle, Shield, Clock, User, MapPin, Smartphone, Wifi, Globe
} from 'lucide-react';

const resultOptions = [
  { value: '', label: 'All Results' },
  { value: 'SUCCESS', label: 'Success' },
  { value: 'FAILURE', label: 'Failure' },
];

const deviceFamiliarityOptions = [
  { value: '', label: 'All Devices' },
  { value: 'FAMILIAR', label: 'Familiar' },
  { value: 'UNFAMILIAR', label: 'Unfamiliar' },
];

const locationFamiliarityOptions = [
  { value: '', label: 'All Locations' },
  { value: 'FAMILIAR', label: 'Familiar' },
  { value: 'UNFAMILIAR', label: 'Unfamiliar' },
];

const riskLevelOptions = [
  { value: '', label: 'All Risk Levels' },
  { value: 'LOW', label: 'Low' },
  { value: 'MODERATE', label: 'Moderate' },
  { value: 'HIGH', label: 'High' },
  { value: 'CRITICAL', label: 'Critical' },
];

const eventSourceOptions = [
  { value: '', label: 'All Sources' },
  { value: 'WEB_APP', label: 'Web App' },
  { value: 'VPN', label: 'VPN' },
  { value: 'API', label: 'API' },
  { value: 'MOBILE', label: 'Mobile' },
];

const columns = [
  { key: 'eventId', header: 'Event ID', className: 'font-mono text-xs' },
  { key: 'username', header: 'User', render: (_, row) => (
    <div>
      <p className="font-medium text-text-primary">{row.username}</p>
      <p className="text-xs text-text-muted">{row.displayName}</p>
    </div>
  )},
  { key: 'timestamp', header: 'Time', render: (val) => (
    <div className="font-mono text-xs">
      <span className="text-text-primary">{formatDateTime(val)}</span>
      <span className="text-text-muted ml-2">{formatRelativeTime(val)}</span>
    </div>
  )},
  { key: 'ipAddress', header: 'IP Address', className: 'font-mono text-xs' },
  { key: 'deviceId', header: 'Device', render: (_, row) => (
    <div className="flex items-center gap-2">
      <Smartphone className="w-4 h-4 text-text-muted" />
      <span className="font-mono text-xs truncate max-w-[150px]">{row.deviceId}</span>
      <span className={classNames('badge badge-info', row.deviceFamiliarity === 'UNFAMILIAR' ? 'badge-moderate' : '')}>
        {row.deviceFamiliarity}
      </span>
    </div>
  )},
  { key: 'location', header: 'Location', render: (_, row) => (
    <div className="flex items-center gap-1">
      <MapPin className="w-3.5 h-3.5 text-text-muted" />
      <span>{row.city}, {row.country}</span>
      <span className={classNames('badge badge-info', row.locationFamiliarity === 'UNFAMILIAR' ? 'badge-moderate' : '')}>
        {row.locationFamiliarity}
      </span>
    </div>
  )},
  { key: 'authMethod', header: 'Auth Method' },
  { key: 'loginResult', header: 'Result', render: (val) => (
    <Badge variant={val === 'SUCCESS' ? 'success' : 'danger'}>
      {val === 'SUCCESS' ? 'Success' : 'Failed'}
    </Badge>
  )},
  { key: 'eventSource', header: 'Source', render: (val) => {
    const icons = { WEB_APP: Globe, VPN: Shield, API: Wifi, MOBILE: Smartphone };
    const Icon = icons[val] || Globe;
    return <span className="flex items-center gap-1"><Icon className="w-3.5 h-3.5" />{val}</span>;
  }},
  { key: 'risk', header: 'Risk', render: (_, row) => {
    if (!row.riskAssessment) return <span className="text-text-muted">Not assessed</span>;
    return (
      <div className="flex items-center gap-2">
        <ScoreDisplay score={row.riskAssessment.score} classification={row.riskAssessment.classification} size="sm" showLabel={false} />
        <RiskBadge classification={row.riskAssessment.classification} />
      </div>
    );
  }},
  { key: 'actions', header: '', render: (_, row) => (
    <div className="flex items-center gap-1">
      <Button variant="ghost" size="sm" onClick={() => navigate(`/events/${row.id}`)} aria-label="View details">
        <Eye className="w-4 h-4" />
      </Button>
      {row.riskAssessment && (
        <Button variant="ghost" size="sm" onClick={() => navigate(`/risk/${row.id}`)} aria-label="View risk explanation">
          <AlertTriangle className="w-4 h-4" />
        </Button>
      )}
    </div>
  )},
];

export default function EventsPage() {
  const navigate = useNavigate();
  const params = useParams();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 20, total: 0, totalPages: 0 });
  const [filters, setFilters] = useState({
    search: '',
    username: '',
    result: '',
    deviceFamiliarity: '',
    locationFamiliarity: '',
    riskLevel: '',
    eventSource: '',
    from: '',
    to: '',
  });
  const [showFilters, setShowFilters] = useState(false);
  const [sortConfig, setSortConfig] = useState({ key: 'timestamp', direction: 'desc' });
  const [detailEvent, setDetailEvent] = useState(null);

  const fetchEvents = async () => {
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
      
      const res = await api.get(`/events?${parseQueryString(query)}`);
      setEvents(res.data.items);
      setPagination(prev => ({ ...prev, ...res.data.pagination }));
    } catch (error) {
      console.error('Failed to fetch events:', error);
    } finally {
      setLoading(false);
    }
  };

  const debouncedFetch = useMemo(() => debounce(fetchEvents, 300), []);
  
  useEffect(() => {
    fetchEvents();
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

  const handleViewDetail = (event) => {
    setDetailEvent(event);
  };

  const clearFilters = () => {
    setFilters({
      search: '',
      username: '',
      result: '',
      deviceFamiliarity: '',
      locationFamiliarity: '',
      riskLevel: '',
      eventSource: '',
      from: '',
      to: '',
    });
    setPagination(prev => ({ ...prev, page: 1 }));
  };

  const hasActiveFilters = Object.values(filters).some(v => v !== '');

  // Show detail view if ID in params or detailEvent is set
  if (params.id || detailEvent) {
    return (
      <EventDetailView 
        eventId={params.id || detailEvent.id}
        onClose={() => { setDetailEvent(null); navigate('/events'); }}
      />
    );
  }

  return (
    <div className="space-y-6 animate-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Login Events</h1>
          <p className="text-text-secondary mt-1">Monitor and analyze authentication events across the organization</p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="secondary" onClick={() => setShowFilters(!showFilters)} leftIcon={<Filter className="w-4 h-4" />}>
            Filters {hasActiveFilters && <span className="badge badge-info">{Object.values(filters).filter(v => v).length}</span>}
          </Button>
          <Button variant="secondary" onClick={fetchEvents} leftIcon={<RefreshCw className="w-4 h-4" />} disabled={loading}>
            Refresh
          </Button>
          <Button variant="primary" leftIcon={<Download className="w-4 h-4" />}>
            Export CSV
          </Button>
        </div>
      </div>

      {/* Filters Panel */}
      {showFilters && (
        <Card className="animate-in">
          <CardHeader title="Filters" action={
            <Button variant="ghost" size="sm" onClick={clearFilters} disabled={!hasActiveFilters}>
              Clear all
            </Button>
          } />
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-4">
              <Input label="Search" placeholder="Event ID, username, IP, city..." value={filters.search} onChange={(e) => handleFilterChange('search', e.target.value)} />
              <Input label="Username" placeholder="Filter by username" value={filters.username} onChange={(e) => handleFilterChange('username', e.target.value)} />
              
              <Select label="Result" options={resultOptions} value={filters.result} onChange={(e) => handleFilterChange('result', e.target.value)} placeholder="All Results" />
              <Select label="Device" options={deviceFamiliarityOptions} value={filters.deviceFamiliarity} onChange={(e) => handleFilterChange('deviceFamiliarity', e.target.value)} placeholder="All Devices" />
              <Select label="Location" options={locationFamiliarityOptions} value={filters.locationFamiliarity} onChange={(e) => handleFilterChange('locationFamiliarity', e.target.value)} placeholder="All Locations" />
              <Select label="Risk Level" options={riskLevelOptions} value={filters.riskLevel} onChange={(e) => handleFilterChange('riskLevel', e.target.value)} placeholder="All Risk Levels" />
              <Select label="Source" options={eventSourceOptions} value={filters.eventSource} onChange={(e) => handleFilterChange('eventSource', e.target.value)} placeholder="All Sources" />
              
              <div className="sm:col-span-2 lg:col-span-3 xl:col-span-4 flex items-end gap-4">
                <Input label="From" type="date" value={filters.from} onChange={(e) => handleFilterChange('from', e.target.value)} />
                <Input label="To" type="date" value={filters.to} onChange={(e) => handleFilterChange('to', e.target.value)} />
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Events Table */}
      <Card>
        <CardContent className="p-0">
          <Table
            columns={columns}
            data={events}
            keyField="id"
            sortable
            sortConfig={sortConfig}
            onSort={handleSort}
            onRowClick={handleViewDetail}
            emptyMessage="No login events found matching your criteria"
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

// Event Detail View Component
function EventDetailView({ eventId, onClose }) {
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');

  useEffect(() => {
    const fetchDetail = async () => {
      setLoading(true);
      try {
        const res = await api.get(`/events/${eventId}`);
        setEvent(res.data);
      } catch (error) {
        console.error('Failed to fetch event detail:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchDetail();
  }, [eventId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-10 w-10 border-3 border-accent-blue border-t-transparent"></div>
      </div>
    );
  }

  if (!event) {
    return (
      <div className="text-center py-12">
        <p className="text-text-secondary">Event not found</p>
        <Button variant="secondary" onClick={onClose} className="mt-4">Back to Events</Button>
      </div>
    );
  }

  const tabs = [
    { id: 'overview', label: 'Overview', icon: User },
    { id: 'assessment', label: 'Risk Assessment', icon: Shield },
    { id: 'detections', label: 'Detections', icon: AlertTriangle },
    { id: 'related', label: 'Related Events', icon: Clock },
  ];

  return (
    <div className="animate-in">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          <Button variant="ghost" onClick={onClose} leftIcon={<ChevronLeft className="w-4 h-4" />}>
            Back
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-text-primary">Event {event.eventId}</h1>
            <p className="text-text-secondary">{event.username} • {formatDateTime(event.timestamp)}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <RiskBadge classification={event.riskAssessment?.classification || 'LOW'} />
          <Badge variant={event.loginResult === 'SUCCESS' ? 'success' : 'danger'}>{event.loginResult}</Badge>
        </div>
      </div>

      <div className="border-b border-border mb-6">
        <nav className="flex gap-1" aria-label="Event detail tabs">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={classNames(
                'px-4 py-2 text-sm font-medium rounded-t-lg transition-colors border-b-2',
                activeTab === tab.id
                  ? 'border-accent-blue text-accent-blue'
                  : 'border-transparent text-text-secondary hover:text-text-primary hover:bg-bg-secondary'
              )}
              aria-selected={activeTab === tab.id}
            >
              <tab.icon className="w-4 h-4 inline mr-1.5" />
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      {activeTab === 'overview' && <EventOverviewTab event={event} />}
      {activeTab === 'assessment' && <EventAssessmentTab event={event} />}
      {activeTab === 'detections' && <EventDetectionsTab event={event} />}
      {activeTab === 'related' && <EventRelatedTab event={event} />}
    </div>
  );
}

function EventOverviewTab({ event }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <Card>
        <CardHeader title="Event Details" />
        <CardContent>
          <dl className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-2">
              <dt className="text-text-muted">Event ID</dt>
              <dd className="font-mono text-text-primary">{event.eventId}</dd>
              <dt className="text-text-muted">Username</dt>
              <dd className="font-medium">{event.username}</dd>
              <dt className="text-text-muted">Display Name</dt>
              <dd>{event.displayName}</dd>
              <dt className="text-text-muted">Department</dt>
              <dd>{event.department}</dd>
              <dt className="text-text-muted">Timestamp (UTC)</dt>
              <dd className="font-mono">{formatDateTime(event.timestamp)}</dd>
              <dt className="text-text-muted">IP Address</dt>
              <dd className="font-mono">{event.ipAddress}</dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader title="Device & Location" />
        <CardContent>
          <dl className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-2">
              <dt className="text-text-muted">Device ID</dt>
              <dd className="font-mono truncate">{event.deviceId}</dd>
              <dt className="text-text-muted">Device Familiarity</dt>
              <dd><Badge variant={event.deviceFamiliarity === 'UNFAMILIAR' ? 'moderate' : 'low'}>{event.deviceFamiliarity}</Badge></dd>
              <dt className="text-text-muted">OS</dt>
              <dd>{event.device?.os || 'Unknown'}</dd>
              <dt className="text-text-muted">Browser</dt>
              <dd>{event.device?.browser || 'Unknown'}</dd>
              <dt className="text-text-muted">City</dt>
              <dd>{event.city}</dd>
              <dt className="text-text-muted">Country</dt>
              <dd>{event.country}</dd>
              <dt className="text-text-muted">Location Familiarity</dt>
              <dd><Badge variant={event.locationFamiliarity === 'UNFAMILIAR' ? 'moderate' : 'low'}>{event.locationFamiliarity}</Badge></dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader title="Authentication" />
        <CardContent>
          <dl className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-2">
              <dt className="text-text-muted">Auth Method</dt>
              <dd>{event.authMethod}</dd>
              <dt className="text-text-muted">Event Source</dt>
              <dd>{event.eventSource}</dd>
              <dt className="text-text-muted">Login Result</dt>
              <dd><Badge variant={event.loginResult === 'SUCCESS' ? 'success' : 'danger'}>{event.loginResult}</Badge></dd>
              <dt className="text-text-muted">Time Classification</dt>
              <dd><Badge variant={event.timeClassification === 'UNUSUAL' ? 'moderate' : 'low'}>{event.timeClassification}</Badge></dd>
              <dt className="text-text-muted">Identity Verified</dt>
              <dd>{event.identityVerified ? 'Yes' : 'No'}</dd>
              <dt className="text-text-muted">MFA Used</dt>
              <dd>{event.mfaUsed ? 'Yes' : 'No'}</dd>
              <dt className="text-text-muted">Ingested At</dt>
              <dd className="font-mono">{formatDateTime(event.ingestedAt)}</dd>
            </div>
          </dl>
        </CardContent>
      </Card>
    </div>
  );
}

function EventAssessmentTab({ event }) {
  if (!event.assessment) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <Shield className="w-12 h-12 mx-auto text-text-muted mb-4" />
          <h3 className="text-lg font-medium text-text-primary mb-2">No Risk Assessment</h3>
          <p className="text-text-secondary">This event has not been assessed yet.</p>
        </CardContent>
      </Card>
    );
  }

  const a = event.assessment;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Risk Assessment" action={
          <ScoreDisplay score={a.score} classification={a.classification} size="md" />
        } />
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
            <div>
              <p className="text-sm text-text-muted mb-1">Scoring Version</p>
              <p className="font-mono text-text-primary">{a.scoringVersion}</p>
            </div>
            <div>
              <p className="text-sm text-text-muted mb-1">Assessed At</p>
              <p className="font-mono text-text-primary">{formatDateTime(a.createdAt)}</p>
            </div>
            <div>
              <p className="text-sm text-text-muted mb-1">Reproducible</p>
              <Badge variant="success">Yes</Badge>
            </div>
          </div>
          
          <div className="space-y-4">
            <h4 className="text-sm font-medium text-text-primary">Summary</h4>
            <p className="text-text-secondary">{a.summary}</p>
            
            {a.mlScore !== null && a.mlScore !== undefined && (
              <div className="p-4 bg-bg-secondary rounded-lg border border-border">
                <h4 className="text-sm font-medium text-text-primary mb-2">ML Enrichment</h4>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-text-muted">Anomaly Score</p>
                    <p className="font-mono text-text-primary">{a.mlScore.toFixed(4)}</p>
                  </div>
                  <div>
                    <p className="text-text-muted">Anomaly Flag</p>
                    <Badge variant={a.mlFlag ? 'critical' : 'low'}>{a.mlFlag ? 'Anomaly' : 'Normal'}</Badge>
                  </div>
                  <div>
                    <p className="text-text-muted">Model Version</p>
                    <p className="font-mono text-text-primary">{a.mlVersion}</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader title="Evidence Breakdown" />
        <CardContent>
          <div className="space-y-3">
            {a.evidence?.map((signal) => (
              <div key={signal.code} className="flex items-center justify-between p-3 bg-bg-secondary rounded-lg">
                <div className="flex items-center gap-3">
                  <Badge variant={signal.direction === 'POSITIVE' ? 'danger' : signal.direction === 'NEGATIVE' ? 'success' : 'info'}>
                    {signal.direction === 'POSITIVE' ? '+' : ''}{signal.contribution}
                  </Badge>
                  <div>
                    <p className="font-medium text-text-primary">{signal.label}</p>
                    <p className="text-xs text-text-muted">{signal.detail}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-sm font-mono text-text-secondary">Weight: {signal.weight}</p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {event.detections?.length > 0 && (
        <Card>
          <CardHeader title="Triggered Detection Rules" />
          <CardContent>
            <div className="space-y-3">
              {event.detections.map((detection) => (
                <div key={detection.id} className="flex items-center justify-between p-3 bg-bg-secondary rounded-lg">
                  <div className="flex items-center gap-3">
                    <SeverityBadge severity={detection.severity} />
                    <div>
                      <p className="font-medium text-text-primary">{detection.ruleName}</p>
                      <p className="text-xs text-text-muted">{detection.description}</p>
                    </div>
                  </div>
                  <Badge variant="info">{detection.ruleCode}</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {event.assessment?.recommendations?.length > 0 && (
        <Card>
          <CardHeader title="Recommendations" />
          <CardContent>
            <div className="space-y-3">
              {event.assessment.recommendations.map((rec) => (
                <div key={rec.id} className="flex items-center justify-between p-3 bg-bg-secondary rounded-lg">
                  <div className="flex-1">
                    <p className="font-medium text-text-primary">{rec.title}</p>
                    <p className="text-xs text-text-muted">{rec.nextStep}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <PriorityBadge priority={rec.priority} />
                    <StatusBadge status={rec.status} />
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function EventDetectionsTab({ event }) {
  if (!event.detections?.length) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <AlertTriangle className="w-12 h-12 mx-auto text-text-muted mb-4" />
          <h3 className="text-lg font-medium text-text-primary mb-2">No Detections</h3>
          <p className="text-text-secondary">No detection rules were triggered for this event.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="p-0">
        <Table
          columns={[
            { key: 'ruleCode', header: 'Rule Code', className: 'font-mono text-xs' },
            { key: 'ruleName', header: 'Rule Name' },
            { key: 'severity', header: 'Severity', render: (val) => <SeverityBadge severity={val} /> },
            { key: 'description', header: 'Description' },
            { key: 'evidence', header: 'Evidence', render: (val) => <pre className="text-xs text-text-muted max-w-xs overflow-auto">{JSON.stringify(val, null, 2)}</pre> },
          ]}
          data={event.detections}
          keyField="id"
        />
      </CardContent>
    </Card>
  );
}

function EventRelatedTab({ event }) {
  if (!event.relatedEvents?.length) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <Clock className="w-12 h-12 mx-auto text-text-muted mb-4" />
          <h3 className="text-lg font-medium text-text-primary mb-2">No Related Events</h3>
          <p className="text-text-secondary">No authentication events found within 2 hours of this event.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="p-0">
        <Table
          columns={[
            { key: 'eventId', header: 'Event ID', className: 'font-mono text-xs' },
            { key: 'timestamp', header: 'Time', render: (val) => formatDateTime(val) },
            { key: 'loginResult', header: 'Result', render: (val) => <Badge variant={val === 'SUCCESS' ? 'success' : 'danger'}>{val === 'SUCCESS' ? 'Success' : 'Failed'}</Badge> },
            { key: 'deviceFamiliarity', header: 'Device', render: (val) => <Badge variant={val === 'UNFAMILIAR' ? 'moderate' : 'low'}>{val}</Badge> },
            { key: 'locationFamiliarity', header: 'Location', render: (val) => <Badge variant={val === 'UNFAMILIAR' ? 'moderate' : 'low'}>{val}</Badge> },
            { key: 'city', header: 'City', render: (_, row) => `${row.city}, ${row.country}` },
            { key: 'score', header: 'Risk Score', render: (val, row) => val !== null ? (
              <ScoreDisplay score={val} classification={row.classification} size="sm" showLabel />
            ) : <span className="text-text-muted">Not assessed</span> },
          ]}
          data={event.relatedEvents}
          keyField="id"
        />
      </CardContent>
    </Card>
  );
}