import { useState, useEffect, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '@/services/api';
import { Card, CardHeader, CardContent } from '@/components/common/Card';
import { Table, Pagination } from '@/components/common/Table';
import { Button } from '@/components/common/Button';
import { Badge, StatusBadge, SeverityBadge, RiskBadge, ScoreDisplay, PriorityBadge } from '@/components/common/Badges';
import { Input, Select, Textarea } from '@/components/common/FormFields';
import { formatDateTime, formatRelativeTime, classNames, debounce, parseQueryString } from '@/utils/helpers';
import { Modal } from '@/components/common/Modal';
import {
  ChevronLeft, FolderKanban, Plus, Edit, Eye, Download, RefreshCw,
  Filter, ChevronDown, ChevronUp, MessageSquare, Gavel, Flag,
  User, AlertTriangle, Shield, Clock, MapPin, Smartphone, FlaskConical,
  FileText, MoreVertical, XCircle, CheckCircle
} from 'lucide-react';

const statusOptions = [
  { value: '', label: 'All Statuses' },
  { value: 'OPEN', label: 'Open' },
  { value: 'UNDER_INVESTIGATION', label: 'Under Investigation' },
  { value: 'ESCALATED', label: 'Escalated' },
  { value: 'RESOLVED', label: 'Resolved' },
  { value: 'CLOSED', label: 'Closed' },
];

const severityOptions = [
  { value: '', label: 'All Severities' },
  { value: 'LOW', label: 'Low' },
  { value: 'MODERATE', label: 'Moderate' },
  { value: 'HIGH', label: 'High' },
  { value: 'CRITICAL', label: 'Critical' },
];

const decisionOptions = [
  { value: 'BENIGN_CONFIRMED', label: 'Benign Confirmed' },
  { value: 'COMPROMISE_CONFIRMED', label: 'Compromise Confirmed' },
  { value: 'INCONCLUSIVE', label: 'Inconclusive' },
  { value: 'ESCALATED', label: 'Escalated' },
];

const listColumns = [
  { key: 'caseId', header: 'Case ID', className: 'font-mono text-xs' },
  { key: 'username', header: 'User', render: (_, row) => (
    <div>
      <p className="font-medium text-text-primary">{row.username}</p>
      <p className="text-xs text-text-muted">{row.displayName}</p>
    </div>
  )},
  { key: 'severity', header: 'Severity', render: (val) => <Badge variant={val === 'CRITICAL' ? 'critical' : val === 'HIGH' ? 'high' : val === 'MODERATE' ? 'moderate' : 'low'}>{val}</Badge> },
  { key: 'status', header: 'Status', render: (val) => <StatusBadge status={val} /> },
  { key: 'assignedAnalyst', header: 'Assigned', render: (val) => val?.name || <span className="text-text-muted">Unassigned</span> },
  { key: 'riskAssessment', header: 'Risk', render: (_, row) => row.riskAssessment ? (
    <div className="flex items-center gap-2">
      <ScoreDisplay score={row.riskAssessment.score} classification={row.riskAssessment.classification} size="sm" showLabel={false} />
      <RiskBadge classification={row.riskAssessment.classification} />
    </div>
  ) : <span className="text-text-muted">—</span> },
  { key: 'eventId', header: 'Event', render: (_, row) => row.riskAssessment?.event ? (
    <span className="font-mono text-xs">{row.riskAssessment.event.eventId}</span>
  ) : <span className="text-text-muted">—</span> },
  { key: 'createdAt', header: 'Created', render: (val) => formatRelativeTime(val) },
  { key: 'updatedAt', header: 'Updated', render: (val) => formatRelativeTime(val) },
  { key: 'actions', header: '', render: (_, row) => (
    <div className="flex items-center gap-1">
      <Button variant="ghost" size="sm" onClick={() => navigate(`/investigations/${row.id}`)} aria-label="View details">
        <Eye className="w-4 h-4" />
      </Button>
    </div>
  )},
];

export default function InvestigationsPage() {
  const navigate = useNavigate();
  const params = useParams();
  const [investigations, setInvestigations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 20, total: 0, totalPages: 0 });
  const [filters, setFilters] = useState({
    search: '',
    status: '',
    severity: '',
  });
  const [showFilters, setShowFilters] = useState(false);
  const [sortConfig, setSortConfig] = useState({ key: 'createdAt', direction: 'desc' });
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [modals, setModals] = useState({
    create: false,
    edit: false,
    note: false,
    decision: false,
  });
  const [formData, setFormData] = useState({
    riskAssessmentId: '',
    assignedAnalystId: '',
    severity: '',
    summary: '',
    noteBody: '',
    decision: '',
    decisionNotes: '',
  });
  const [analysts, setAnalysts] = useState([]);
  const [formErrors, setFormErrors] = useState({});

  const fetchInvestigations = async () => {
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
      
      const res = await api.get(`/investigations?${parseQueryString(query)}`);
      setInvestigations(res.data.items);
      setPagination(prev => ({ ...prev, ...res.data.pagination }));
    } catch (error) {
      console.error('Failed to fetch investigations:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchAnalysts = async () => {
    try {
      const res = await api.get('/analysts');
      setAnalysts(res.data.items);
    } catch (error) {
      console.error('Failed to fetch analysts:', error);
    }
  };

  const debouncedFetch = useMemo(() => debounce(fetchInvestigations, 300), []);
  
  useEffect(() => {
    fetchInvestigations();
    fetchAnalysts();
  }, [pagination.page, pagination.pageSize, sortConfig]);

  useEffect(() => {
    debouncedFetch();
  }, [filters, debouncedFetch]);

  // Load detail when params.id changes
  useEffect(() => {
    if (params.id) {
      loadDetail(params.id);
    } else {
      setDetail(null);
    }
  }, [params.id]);

  const loadDetail = async (id) => {
    setDetailLoading(true);
    try {
      const res = await api.get(`/investigations/${id}`);
      setDetail(res.data.investigation);
    } catch (error) {
      console.error('Failed to load investigation:', error);
      navigate('/investigations');
    } finally {
      setDetailLoading(false);
    }
  };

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
    setFilters({ search: '', status: '', severity: '' });
    setPagination(prev => ({ ...prev, page: 1 }));
  };

  const hasActiveFilters = Object.values(filters).some(v => v !== '');

  const openModal = (type, data = {}) => {
    if (type === 'create') {
      setFormData({ riskAssessmentId: data.assessmentId || '', assignedAnalystId: '', severity: '', summary: '' });
    } else if (type === 'edit' && detail) {
      setFormData({ assignedAnalystId: detail.assignedAnalyst?.id || '', severity: detail.severity, summary: detail.summary || '' });
    } else if (type === 'note') {
      setFormData({ noteBody: '' });
    } else if (type === 'decision') {
      setFormData({ decision: '', decisionNotes: '' });
    }
    setFormErrors({});
    setModals(prev => ({ ...prev, [type]: true }));
  };

  const closeModal = (type) => {
    setModals(prev => ({ ...prev, [type]: false }));
  };

  const handleCreate = async () => {
    const errors = {};
    if (!formData.riskAssessmentId) errors.riskAssessmentId = 'Risk assessment ID is required';
    if (Object.keys(errors).length) { setFormErrors(errors); return; }
    
    try {
      const payload = Object.fromEntries(
        Object.entries(formData).filter(([, value]) => value !== '' && value !== null && value !== undefined),
      );
      const res = await api.post('/investigations', payload);
      closeModal('create');
      fetchInvestigations();
      navigate(`/investigations/${res.data.investigation.id}`);
    } catch (error) {
      setFormErrors({ submit: error.response?.data?.error?.message || 'Failed to create investigation' });
    }
  };

  const handleUpdate = async () => {
    if (!detail) return;
    try {
      const payload = Object.fromEntries(
        Object.entries(formData).filter(([, value]) => value !== '' && value !== null && value !== undefined),
      );
      await api.patch(`/investigations/${detail.id}`, payload);
      closeModal('edit');
      loadDetail(detail.id);
    } catch (error) {
      setFormErrors({ submit: error.response?.data?.error?.message || 'Failed to update investigation' });
    }
  };

  const handleAddNote = async () => {
    if (!detail || !formData.noteBody.trim()) return;
    try {
      await api.post(`/investigations/${detail.id}/notes`, { body: formData.noteBody });
      closeModal('note');
      loadDetail(detail.id);
    } catch (error) {
      setFormErrors({ submit: error.response?.data?.error?.message || 'Failed to add note' });
    }
  };

  const handleDecision = async () => {
    if (!detail) return;
    const errors = {};
    if (!formData.decision) errors.decision = 'Decision is required';
    if (!formData.decisionNotes || formData.decisionNotes.trim().length < 5) errors.decisionNotes = 'Decision notes must be at least 5 characters';
    if (Object.keys(errors).length) { setFormErrors(errors); return; }
    
    try {
      await api.post(`/investigations/${detail.id}/decision`, { finalDecision: formData.decision, decisionNotes: formData.decisionNotes });
      closeModal('decision');
      loadDetail(detail.id);
    } catch (error) {
      setFormErrors({ submit: error.response?.data?.error?.message || 'Failed to record decision' });
    }
  };

  const handleRunSimulation = () => {
    if (detail?.riskAssessment?.id) {
      navigate(`/counterfactual?assessment=${detail.riskAssessment.id}&investigation=${detail.id}`);
    }
  };

  // Show detail view if params.id exists
  if (params.id) {
    return (
      <InvestigationDetailView
        detail={detail}
        loading={detailLoading}
        analysts={analysts}
        onClose={() => navigate('/investigations')}
        onEdit={() => openModal('edit')}
        onAddNote={() => openModal('note')}
        onDecision={() => openModal('decision')}
        onRunSimulation={handleRunSimulation}
        modals={modals}
        formData={formData}
        setFormData={setFormData}
        formErrors={formErrors}
        handleUpdate={handleUpdate}
        handleAddNote={handleAddNote}
        handleDecision={handleDecision}
        closeModal={closeModal}
      />
    );
  }

  return (
    <div className="space-y-6 animate-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Investigations</h1>
          <p className="text-text-secondary mt-1">Manage identity threat investigations and case workflows</p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="secondary" onClick={() => setShowFilters(!showFilters)} leftIcon={<Filter className="w-4 h-4" />}>
            Filters {hasActiveFilters && <Badge variant="info">{Object.values(filters).filter(v => v).length}</Badge>}
          </Button>
          <Button variant="secondary" onClick={fetchInvestigations} leftIcon={<RefreshCw className="w-4 h-4" />} disabled={loading}>
            Refresh
          </Button>
          <Button variant="primary" onClick={() => openModal('create')} leftIcon={<Plus className="w-4 h-4" />}>
            New Investigation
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
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <Input label="Search" placeholder="Case ID, username..." value={filters.search} onChange={(e) => handleFilterChange('search', e.target.value)} />
              <Select label="Status" options={statusOptions} value={filters.status} onChange={(e) => handleFilterChange('status', e.target.value)} placeholder="All Statuses" />
              <Select label="Severity" options={severityOptions} value={filters.severity} onChange={(e) => handleFilterChange('severity', e.target.value)} placeholder="All Severities" />
            </div>
          </CardContent>
        </Card>
      )}

      {/* Investigations Table */}
      <Card>
        <CardContent className="p-0">
          <Table
            columns={listColumns}
            data={investigations}
            keyField="id"
            sortable
            sortConfig={sortConfig}
            onSort={handleSort}
            onRowClick={(row) => navigate(`/investigations/${row.id}`)}
            emptyMessage="No investigations found matching your criteria"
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

      {/* Create Modal */}
      <Modal isOpen={modals.create} onClose={() => closeModal('create')} title="Create Investigation" size="lg">
        <div className="space-y-4">
          <Input label="Risk Assessment ID *" placeholder="asm_evt_..." value={formData.riskAssessmentId} onChange={(e) => setFormData({...formData, riskAssessmentId: e.target.value})} error={formErrors.riskAssessmentId} />
          <Select label="Assigned Analyst" options={[{ value: '', label: 'Unassigned' }, ...analysts.map(a => ({ value: a.id, label: `${a.name} (${a.email})` }) )]} value={formData.assignedAnalystId} onChange={(e) => setFormData({...formData, assignedAnalystId: e.target.value || ''})} placeholder="Select analyst" />
          <Select label="Severity" options={severityOptions.filter(o => o.value)} value={formData.severity} onChange={(e) => setFormData({...formData, severity: e.target.value})} placeholder="Select severity" />
          <Textarea label="Summary" placeholder="Brief summary of the investigation..." value={formData.summary} onChange={(e) => setFormData({...formData, summary: e.target.value})} rows={3} />
          {formErrors.submit && <p className="text-sm text-accent-danger">{formErrors.submit}</p>}
          <div className="flex justify-end gap-3 pt-4 border-t border-border">
            <Button variant="secondary" onClick={() => closeModal('create')}>Cancel</Button>
            <Button variant="primary" onClick={handleCreate}>Create Investigation</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function InvestigationDetailView({
  detail, loading, analysts, onClose, onEdit, onAddNote, onDecision, onRunSimulation,
  modals, formData, setFormData, formErrors, handleUpdate, handleAddNote, handleDecision, closeModal
}) {
  const [activeTab, setActiveTab] = useState('overview');

  if (loading) {
    return (
      <div className="space-y-6 animate-in">
        <div className="flex items-center gap-4">
          <Button variant="ghost" onClick={onClose} leftIcon={<ChevronLeft className="w-4 h-4" />}>Back</Button>
          <div className="animate-pulse"><div className="h-8 w-64 bg-bg-secondary rounded" /><div className="h-4 w-48 bg-bg-secondary rounded mt-1" /></div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">{[1,2,3].map(i => <Card key={i}><CardContent className="h-96 animate-pulse bg-bg-secondary" /></Card>)}</div>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="text-center py-12 animate-in">
        <FolderKanban className="w-16 h-16 mx-auto text-text-muted mb-4" />
        <h1 className="text-2xl font-bold text-text-primary mb-2">Investigation Not Found</h1>
        <Button variant="primary" onClick={onClose} leftIcon={<ChevronLeft className="w-4 h-4" />}>Back to Investigations</Button>
      </div>
    );
  }

  const inv = detail;
  const tabs = [
    { id: 'overview', label: 'Overview', icon: FileText },
    { id: 'timeline', label: 'Timeline', icon: Clock },
    { id: 'evidence', label: 'Evidence', icon: Shield },
    { id: 'simulations', label: 'Simulations', icon: FlaskConical },
    { id: 'recommendations', label: 'Recommendations', icon: Flag },
    { id: 'notes', label: 'Notes', icon: MessageSquare },
  ];

  return (
    <div className="space-y-6 animate-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <Button variant="ghost" onClick={onClose} leftIcon={<ChevronLeft className="w-4 h-4" />}>Back</Button>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold text-text-primary">{inv.caseId}</h1>
              <StatusBadge status={inv.status} />
              <Badge variant={inv.severity === 'CRITICAL' ? 'critical' : inv.severity === 'HIGH' ? 'high' : inv.severity === 'MODERATE' ? 'moderate' : 'low'}>{inv.severity}</Badge>
            </div>
            <p className="text-text-secondary mt-1">{inv.user?.username} • {inv.user?.displayName} • {inv.user?.department}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button variant="secondary" onClick={onEdit} leftIcon={<Edit className="w-4 h-4" />}>Edit</Button>
          <Button variant="secondary" onClick={onAddNote} leftIcon={<MessageSquare className="w-4 h-4" />}>Add Note</Button>
          <Button variant="secondary" onClick={onDecision} leftIcon={<Gavel className="w-4 h-4" />}>Record Decision</Button>
          <Button variant="primary" onClick={onRunSimulation} leftIcon={<FlaskConical className="w-4 h-4" />}>Run Simulation</Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-border">
        <nav className="flex gap-1" aria-label="Investigation tabs">
          {tabs.map((tab) => (
              <button key={tab.id} onClick={() => setActiveTab(tab.id)} className={classNames("px-4 py-2 text-sm font-medium rounded-t-lg transition-colors border-b-2 flex items-center gap-2", activeTab === tab.id ? "border-accent-blue text-accent-blue" : "border-transparent text-text-secondary hover:text-text-primary hover:bg-bg-secondary")}>
                <tab.icon className="w-4 h-4" />{tab.label}
              </button>
          ))}
        </nav>
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' && <OverviewTab inv={inv} />}
      {activeTab === 'timeline' && <TimelineTab timeline={inv.timeline} />}
      {activeTab === 'evidence' && <EvidenceTab inv={inv} />}
      {activeTab === 'simulations' && <SimulationsTab simulations={inv.simulations} />}
      {activeTab === 'recommendations' && <RecommendationsTab recommendations={inv.recommendations} />}
      {activeTab === 'notes' && <NotesTab notes={inv.notes} onAddNote={onAddNote} />}

    {/* Edit Modal */}
    <Modal isOpen={modals.edit} onClose={() => closeModal('edit')} title="Edit Investigation" size="md">
      <div className="space-y-4">
        <Select label="Assigned Analyst" options={[{ value: '', label: 'Unassigned' }, ...analysts.map(a => ({ value: a.id, label: `${a.name} (${a.email})` }) )]} value={formData.assignedAnalystId} onChange={(e) => setFormData({...formData, assignedAnalystId: e.target.value || ''})} placeholder="Select analyst" />
        <Select label="Severity" options={severityOptions.filter(o => o.value)} value={formData.severity} onChange={(e) => setFormData({...formData, severity: e.target.value})} placeholder="Select severity" />
        <Textarea label="Summary" placeholder="Brief summary..." value={formData.summary} onChange={(e) => setFormData({...formData, summary: e.target.value})} rows={3} />
        {formErrors.submit && <p className="text-sm text-accent-danger">{formErrors.submit}</p>}
        <div className="flex justify-end gap-3 pt-4 border-t border-border">
          <Button variant="secondary" onClick={() => closeModal('edit')}>Cancel</Button>
          <Button variant="primary" onClick={handleUpdate}>Save Changes</Button>
        </div>
      </div>
    </Modal>

    {/* Note Modal */}
    <Modal isOpen={modals.note} onClose={() => closeModal('note')} title="Add Analyst Note" size="md">
      <div className="space-y-4">
        <Textarea label="Note *" placeholder="Enter your investigation note..." value={formData.noteBody} onChange={(e) => setFormData({...formData, noteBody: e.target.value})} rows={4} error={formErrors.noteBody} />
        {formErrors.submit && <p className="text-sm text-accent-danger">{formErrors.submit}</p>}
        <div className="flex justify-end gap-3 pt-4 border-t border-border">
          <Button variant="secondary" onClick={() => closeModal('note')}>Cancel</Button>
          <Button variant="primary" onClick={handleAddNote}>Add Note</Button>
        </div>
      </div>
    </Modal>

    {/* Decision Modal */}
    <Modal isOpen={modals.decision} onClose={() => closeModal('decision')} title="Record Final Decision" size="md">
      <div className="space-y-4">
        <Select label="Final Decision *" options={decisionOptions} value={formData.decision} onChange={(e) => setFormData({...formData, decision: e.target.value})} error={formErrors.decision} />
        <Textarea label="Decision Notes *" placeholder="Provide reasoning for your decision..." value={formData.decisionNotes} onChange={(e) => setFormData({...formData, decisionNotes: e.target.value})} rows={4} error={formErrors.decisionNotes} />
        {formErrors.submit && <p className="text-sm text-accent-danger">{formErrors.submit}</p>}
        <div className="flex justify-end gap-3 pt-4 border-t border-border">
          <Button variant="secondary" onClick={() => closeModal('decision')}>Cancel</Button>
          <Button variant="primary" onClick={handleDecision}>Record Decision</Button>
        </div>
      </div>
    </Modal>
    </div>
  );
}

// Overview Tab
function OverviewTab({ inv }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <Card className="lg:col-span-2">
        <CardHeader title="Risk Assessment" action={
          inv.riskAssessment && <ScoreDisplay score={inv.riskAssessment.score} classification={inv.riskAssessment.classification} size="md" />
        } />
        <CardContent>
          {inv.riskAssessment && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div><p className="text-text-muted">Assessment ID</p><p className="font-mono">{inv.riskAssessment.id}</p></div>
                <div><p className="text-text-muted">Scoring Version</p><p className="font-mono">{inv.riskAssessment.scoringVersion}</p></div>
                <div><p className="text-text-muted">Assessed At</p><p className="font-mono">{formatDateTime(inv.riskAssessment.createdAt)}</p></div>
                <div><p className="text-text-muted">Summary</p><p className="text-text-secondary">{inv.riskAssessment.summary}</p></div>
              </div>
              <h4 className="font-medium text-text-primary">Evidence</h4>
              <div className="space-y-2">
                {inv.riskAssessment.evidence?.map(s => (
                  <div key={s.code} className="p-3 bg-bg-secondary rounded-lg flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className={s.direction === 'POSITIVE' ? 'text-accent-danger' : s.direction === 'NEGATIVE' ? 'text-accent-success' : 'text-text-muted'}>{s.contribution > 0 ? '+' : ''}{s.contribution}</span>
                      <span className="font-medium">{s.label}</span>
                    </div>
                    <span className="text-xs text-text-muted">Weight: {s.weight}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader title="Case Details" />
        <CardContent className="space-y-4">
          <dl className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-2">
              <dt className="text-text-muted">Case ID</dt><dd className="font-mono">{inv.caseId}</dd>
              <dt className="text-text-muted">Status</dt><dd><StatusBadge status={inv.status} /></dd>
              <dt className="text-text-muted">Severity</dt><dd><Badge variant={inv.severity === 'CRITICAL' ? 'critical' : inv.severity === 'HIGH' ? 'high' : inv.severity === 'MODERATE' ? 'moderate' : 'low'}>{inv.severity}</Badge></dd>
              <dt className="text-text-muted">Assigned Analyst</dt><dd>{inv.assignedAnalyst?.name || 'Unassigned'}</dd>
              <dt className="text-text-muted">Created By</dt><dd>{inv.createdBy?.name}</dd>
              <dt className="text-text-muted">Created At</dt><dd className="font-mono">{formatDateTime(inv.createdAt)}</dd>
              <dt className="text-text-muted">Updated At</dt><dd className="font-mono">{formatDateTime(inv.updatedAt)}</dd>
              {inv.finalDecision && (
                <>
                  <dt className="text-text-muted">Final Decision</dt><dd><Badge variant={inv.finalDecision === 'BENIGN_CONFIRMED' ? 'low' : inv.finalDecision === 'COMPROMISE_CONFIRMED' ? 'critical' : inv.finalDecision === 'INCONCLUSIVE' ? 'moderate' : 'high'}>{inv.finalDecision.replace(/_/g, ' ')}</Badge></dd>
                  <dt className="text-text-muted">Decided At</dt><dd className="font-mono">{formatDateTime(inv.decisionAt)}</dd>
                </>
              )}
            </div>
          </dl>
          {inv.summary && (
            <div className="p-3 bg-bg-secondary rounded-lg">
              <p className="text-sm text-text-muted mb-1">Summary</p>
              <p className="text-text-secondary">{inv.summary}</p>
            </div>
          )}
          {inv.decisionNotes && (
            <div className="p-3 bg-bg-secondary rounded-lg border-l-4 border-accent-blue">
              <p className="text-sm text-text-muted mb-1">Decision Notes</p>
              <p className="text-text-secondary">{inv.decisionNotes}</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// Timeline Tab
function TimelineTab({ timeline }) {
  if (!timeline?.length) {
    return <Card><CardContent className="py-12 text-center"><Clock className="w-12 h-12 mx-auto text-text-muted mb-4" /><h3 className="text-lg font-medium text-text-primary mb-2">No Timeline Events</h3><p className="text-text-secondary">No audit entries recorded for this investigation.</p></CardContent></Card>;
  }
  return (
    <Card><CardContent>
      <div className="space-y-4">
        {timeline.map((entry, i) => (
          <div key={entry.id} className="flex gap-4 pb-4 border-b border-border/50 last:border-0 last:pb-0">
            <div className="flex-shrink-0 w-10 flex flex-col items-center">
              <div className="w-2 h-2 rounded-full bg-accent-blue" />
              {i < timeline.length - 1 && <div className="flex-1 w-0.5 bg-border mt-2" />}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-3">
                <span className="font-medium text-text-primary">{entry.action.replace(/_/g, ' ')}</span>
                <Badge variant="info" className="text-xs">{entry.entityType}</Badge>
                <span className="text-text-muted text-sm">{formatRelativeTime(entry.createdAt)}</span>
              </div>
              <p className="text-sm text-text-secondary mt-1">{entry.details?.message || JSON.stringify(entry.details).slice(0, 200)}</p>
              {entry.actor && <p className="text-xs text-text-muted mt-1">By {entry.actor.name} ({entry.actor.role})</p>}
            </div>
          </div>
        ))}
      </div>
    </CardContent></Card>
  );
}

// Evidence Tab
function EvidenceTab({ inv }) {
  return (
    <Card><CardHeader title="Risk Assessment Evidence" /><CardContent>
      {inv.riskAssessment?.evidence?.map(s => (
        <div key={s.code} className="p-4 bg-bg-secondary rounded-lg border border-border mb-3">
          <div className="flex items-center gap-3 mb-2">
            <span className={s.direction === 'POSITIVE' ? 'text-accent-danger' : s.direction === 'NEGATIVE' ? 'text-accent-success' : 'text-text-muted'}>{s.contribution > 0 ? '+' : ''}{s.contribution}</span>
            <span className="font-medium text-text-primary">{s.label}</span>
            <Badge variant={s.direction === 'POSITIVE' ? 'danger' : s.direction === 'NEGATIVE' ? 'success' : 'info'} className="text-xs">{s.direction}</Badge>
            <Badge variant="info" className="text-xs font-mono">{s.code}</Badge>
          </div>
          <p className="text-sm text-text-secondary">{s.detail}</p>
          {s.evidence && <details className="mt-2"><summary className="text-xs text-text-muted cursor-pointer">View evidence</summary><pre className="mt-1 text-xs text-text-muted bg-bg-primary p-2 rounded overflow-auto">{JSON.stringify(s.evidence, null, 2)}</pre></details>}
        </div>
      ))}
    </CardContent></Card>
  );
}

// Simulations Tab
function SimulationsTab({ simulations }) {
  if (!simulations?.length) {
    return <Card><CardContent className="py-12 text-center"><FlaskConical className="w-12 h-12 mx-auto text-text-muted mb-4" /><h3 className="text-lg font-medium text-text-primary mb-2">No Simulations</h3><p className="text-text-secondary">No counterfactual simulations have been run for this investigation.</p></CardContent></Card>;
  }
  return (
    <Card><CardContent>
      <div className="space-y-3">
        {simulations.map(sim => (
          <div key={sim.id} className="p-4 bg-bg-secondary rounded-lg border border-border">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-medium text-text-primary">{sim.name}</p>
                <p className="text-sm text-text-muted mt-1">{sim.interpretation}</p>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <p className="text-sm text-text-muted">Score</p>
                  <p className="font-mono text-text-primary">{sim.originalScore} → {sim.simulatedScore}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm text-text-muted">Classification</p>
                  <div className="flex items-center gap-1">
                    <Badge variant={sim.originalClassification === 'LOW' ? 'low' : sim.originalClassification === 'MODERATE' ? 'moderate' : sim.originalClassification === 'HIGH' ? 'high' : 'critical'} className="text-xs">{sim.originalClassification}</Badge>
                    <span className="text-text-muted">→</span>
                    <Badge variant={sim.simulatedClassification === 'LOW' ? 'low' : sim.simulatedClassification === 'MODERATE' ? 'moderate' : sim.simulatedClassification === 'HIGH' ? 'high' : 'critical'} className="text-xs">{sim.simulatedClassification}</Badge>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </CardContent></Card>
  );
}

// Recommendations Tab
function RecommendationsTab({ recommendations }) {
  if (!recommendations?.length) {
    return <Card><CardContent className="py-12 text-center"><Flag className="w-12 h-12 mx-auto text-text-muted mb-4" /><h3 className="text-lg font-medium text-text-primary mb-2">No Recommendations</h3><p className="text-text-secondary">No recommendations generated for this investigation.</p></CardContent></Card>;
  }
  return (
    <Card><CardContent>
      <div className="space-y-3">
        {recommendations.map(rec => (
          <div key={rec.id} className="p-4 bg-bg-secondary rounded-lg border border-border">
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1">
                <p className="font-medium text-text-primary">{rec.title}</p>
                <p className="text-sm text-text-secondary mt-1">{rec.reason}</p>
                <p className="text-xs text-text-muted mt-2">{rec.nextStep}</p>
              </div>
              <div className="flex items-center gap-2">
                <PriorityBadge priority={rec.priority} />
                <StatusBadge status={rec.status} />
              </div>
            </div>
          </div>
        ))}
      </div>
    </CardContent></Card>
  );
}

// Notes Tab
function NotesTab({ notes, onAddNote }) {
  const [newNote, setNewNote] = useState('');
  
  return (
    <Card>
      <CardHeader title="Analyst Notes" action={
        <Button variant="primary" size="sm" onClick={onAddNote} leftIcon={<Plus className="w-4 h-4" />}>Add Note</Button>
      } />
      <CardContent>
        {notes?.length === 0 ? (
          <p className="text-text-muted text-center py-8">No notes added yet</p>
        ) : (
          <div className="space-y-4">
            {notes.map(note => (
              <div key={note.id} className="p-4 bg-bg-secondary rounded-lg border border-border">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1">
                    <p className="text-text-secondary whitespace-pre-wrap">{note.body}</p>
                  </div>
                  <div className="text-right text-sm text-text-muted">
                    <p>{note.analyst?.name}</p>
                    <p>{formatRelativeTime(note.createdAt)}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
