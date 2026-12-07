import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '@/services/api';
import { Card, CardHeader, CardContent } from '@/components/common/Card';
import { Table, Pagination } from '@/components/common/Table';
import { Button } from '@/components/common/Button';
import { Badge, PriorityBadge, StatusBadge } from '@/components/common/Badges';
import { Input, Select, Textarea } from '@/components/common/FormFields';
import { formatDateTime, formatRelativeTime, classNames, debounce, parseQueryString } from '@/utils/helpers';
import { Modal } from '@/components/common/Modal';
import {
  ChevronLeft, ClipboardList, CheckCircle, XCircle, Eye, AlertTriangle,
  Download, RefreshCw, Filter, ChevronDown, ChevronUp, Edit, MoreVertical
} from 'lucide-react';

const statusOptions = [
  { value: '', label: 'All Statuses' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'ACCEPTED', label: 'Accepted' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'COMPLETED', label: 'Completed' },
];

const priorityOptions = [
  { value: '', label: 'All Priorities' },
  { value: 'LOW', label: 'Low' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH', label: 'High' },
  { value: 'CRITICAL', label: 'Critical' },
];



export default function RecommendationsPage() {
  const navigate = useNavigate();
  const [recommendations, setRecommendations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 20, total: 0, totalPages: 0 });
  const [filters, setFilters] = useState({
    search: '',
    status: '',
    priority: '',
    assessmentId: '',
    investigationId: '',
  });
  const [showFilters, setShowFilters] = useState(false);
  const [sortConfig, setSortConfig] = useState({ key: 'createdAt', direction: 'desc' });
  const [statusCounts, setStatusCounts] = useState({});
  const [decisionModal, setDecisionModal] = useState({ open: false, recommendation: null });
  const [decisionLoading, setDecisionLoading] = useState(false);

  const fetchRecommendations = async () => {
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
      
      const res = await api.get(`/recommendations?${parseQueryString(query)}`);
      setRecommendations(res.data.items);
      setPagination(prev => ({ ...prev, ...res.data.pagination }));
      setStatusCounts(res.data.statusCounts || {});
    } catch (error) {
      console.error('Failed to fetch recommendations:', error);
    } finally {
      setLoading(false);
    }
  };

  const debouncedFetch = useMemo(() => debounce(fetchRecommendations, 300), []);
  
  useEffect(() => {
    fetchRecommendations();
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
      status: '',
      priority: '',
      assessmentId: '',
      investigationId: '',
    });
    setPagination(prev => ({ ...prev, page: 1 }));
  };

  const hasActiveFilters = Object.values(filters).some(v => v !== '');

  const openDecisionModal = (rec) => {
    setDecisionModal({ open: true, recommendation: rec });
  };

  const closeDecisionModal = () => {
    setDecisionModal({ open: false, recommendation: null });
  };

  const handleDecisionSubmit = async (status, decisionNote) => {
    if (!decisionModal.recommendation) return;

    setDecisionLoading(true);
    try {
      await api.patch(`/recommendations/${decisionModal.recommendation.id}`, { status, decisionNote });
      closeDecisionModal();
      fetchRecommendations();
    } catch (error) {
      console.error('Failed to update recommendation:', error);
      alert(error.response?.data?.error?.message || 'Failed to update recommendation');
    } finally {
      setDecisionLoading(false);
    }
  };

  const columns = useMemo(() => [
    { key: 'title', header: 'Recommendation', render: (_, row) => (
      <div>
        <p className="font-medium text-text-primary">{row.title}</p>
        <p className="text-xs text-text-muted truncate max-w-[300px]">{row.reason}</p>
      </div>
    )},
    { key: 'priority', header: 'Priority', render: (val) => <PriorityBadge priority={val} /> },
    { key: 'status', header: 'Status', render: (val) => <StatusBadge status={val} /> },
    { key: 'nextStep', header: 'Next Step', render: (val) => <span className="max-w-[250px] truncate block text-sm">{val}</span> },
    { key: 'assessment', header: 'Assessment', render: (_, row) => row.assessment ? (
      <div>
        <p className="font-mono text-xs text-text-primary">{row.assessment.event?.eventId}</p>
        <p className="text-xs text-text-muted">{row.assessment.event?.username}</p>
      </div>
    ) : <span className="text-text-muted">—</span> },
    { key: 'investigation', header: 'Investigation', render: (_, row) => row.investigation ? (
      <span className="font-mono text-xs">{row.investigation.caseId}</span>
    ) : <span className="text-text-muted">—</span> },
    { key: 'decidedBy', header: 'Decided By', render: (_, row) => row.decidedBy ? row.decidedBy.name : <span className="text-text-muted">—</span> },
    { key: 'decidedAt', header: 'Decided At', render: (val) => val ? formatDateTime(val) : <span className="text-text-muted">—</span> },
    { key: 'createdAt', header: 'Created', render: (val) => formatDateTime(val) },
    { key: 'actions', header: '', render: (_, row) => (
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="sm" onClick={() => openDecisionModal(row)} aria-label="Update status">
          <Edit className="w-4 h-4" />
        </Button>
      </div>
    )},
  ], []);

  return (
    <div className="space-y-6 animate-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Recommendations</h1>
          <p className="text-text-secondary mt-1">Advisory recommendations generated from risk assessments</p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="secondary" onClick={() => setShowFilters(!showFilters)} leftIcon={<Filter className="w-4 h-4" />}>
            Filters {hasActiveFilters && <Badge variant="info">{Object.values(filters).filter(v => v).length}</Badge>}
          </Button>
          <Button variant="secondary" onClick={fetchRecommendations} leftIcon={<RefreshCw className="w-4 h-4" />} disabled={loading}>
            Refresh
          </Button>
        </div>
      </div>

      {/* Status Summary */}
      <Card>
        <CardHeader title="Recommendation Summary by Status" />
        <CardContent>
          <div className="flex flex-wrap gap-4">
            {[
              { key: 'PENDING', label: 'Pending', color: 'info' },
              { key: 'ACCEPTED', label: 'Accepted', color: 'low' },
              { key: 'REJECTED', label: 'Rejected', color: 'moderate' },
              { key: 'COMPLETED', label: 'Completed', color: 'success' },
            ].map((st) => (
              <Badge key={st.key} variant={st.color} className="text-sm px-3 py-1.5">
                {st.label}: {statusCounts[st.key] || 0}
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
              <Input label="Search" placeholder="Title, username, event ID..." value={filters.search} onChange={(e) => handleFilterChange('search', e.target.value)} />
              <Select label="Status" options={statusOptions} value={filters.status} onChange={(e) => handleFilterChange('status', e.target.value)} placeholder="All Statuses" />
              <Select label="Priority" options={priorityOptions} value={filters.priority} onChange={(e) => handleFilterChange('priority', e.target.value)} placeholder="All Priorities" />
              <Input label="Assessment ID" placeholder="asm_evt_..." value={filters.assessmentId} onChange={(e) => handleFilterChange('assessmentId', e.target.value)} />
              <Input label="Investigation ID" placeholder="inv_..." value={filters.investigationId} onChange={(e) => handleFilterChange('investigationId', e.target.value)} />
            </div>
          </CardContent>
        </Card>
      )}

      {/* Recommendations Table */}
      <Card>
        <CardContent className="p-0">
          <Table
            columns={columns}
            data={recommendations}
            keyField="id"
            sortable
            sortConfig={sortConfig}
            onSort={handleSort}
            emptyMessage="No recommendations found matching your criteria"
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

      {/* Decision Modal */}
      <Modal
        isOpen={decisionModal.open}
        onClose={closeDecisionModal}
        title="Update Recommendation Status"
        size="md"
      >
        {decisionModal.recommendation && (
          <div className="space-y-4">
            <div className="p-3 bg-bg-secondary rounded-lg">
              <p className="font-medium text-text-primary">{decisionModal.recommendation.title}</p>
              <p className="text-sm text-text-secondary mt-1">{decisionModal.recommendation.reason}</p>
              <div className="flex items-center gap-2 mt-2">
                <PriorityBadge priority={decisionModal.recommendation.priority} />
                <StatusBadge status={decisionModal.recommendation.status} />
              </div>
            </div>
            
            <div>
              <label className="label">New Status</label>
              <Select
                value={decisionModal.recommendation.status}
                onChange={(e) => setDecisionModal(prev => ({ ...prev, recommendation: { ...prev.recommendation, status: e.target.value } }))}
                options={statusOptions.filter(o => o.value)}
              />
            </div>

            <div>
              <label className="label">Decision Note <span className="text-accent-danger">*</span></label>
              <Textarea
                placeholder="Explain the reasoning for this decision..."
                rows={3}
                onChange={(e) => setDecisionModal(prev => ({ ...prev, recommendation: { ...prev.recommendation, decisionNote: e.target.value } }))}
              />
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-border">
              <Button variant="secondary" onClick={closeDecisionModal} disabled={decisionLoading}>Cancel</Button>
              <Button 
                variant={['ACCEPTED', 'COMPLETED'].includes(decisionModal.recommendation?.status) ? 'success' : 
                        ['REJECTED'].includes(decisionModal.recommendation?.status) ? 'danger' : 'primary'}
                onClick={() => handleDecisionSubmit(decisionModal.recommendation.status, decisionModal.recommendation.decisionNote)}
                disabled={decisionLoading || !decisionModal.recommendation?.decisionNote?.trim()}
                loading={decisionLoading}
              >
                Update Status
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}