import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '@/services/api';
import { Card, CardHeader, CardContent } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { Badge, RiskBadge, ScoreDisplay, SeverityBadge } from '@/components/common/Badges';
import { Input, Select, Textarea } from '@/components/common/FormFields';
import { formatDateTime, formatRelativeTime, classNames, parseQueryString } from '@/utils/helpers';
import {
  ChevronLeft, FlaskConical, ArrowRight, ArrowLeft, RefreshCw, Save, Download,
  Plus, Minus, CheckCircle, XCircle, HelpCircle, Info, Eye, Copy,
  ArrowUpRight, ArrowDownLeft, MinusCircle, PlusCircle, Settings, History
} from 'lucide-react';

const CHANGE_FIELDS = [
  { key: 'priorFailureCount', label: 'Prior Failed Attempts (30 min)', type: 'number', min: 0, max: 50, step: 1, description: 'Number of failed login attempts in the 30 minutes before this event' },
  { key: 'priorEventCount', label: 'Prior Events (60 min)', type: 'number', min: 0, max: 50, step: 1, description: 'Total authentication events in the 60 minutes before this event' },
  { key: 'userHistoryCount', label: 'User History Count', type: 'number', min: 0, max: 5000, step: 1, description: 'Total prior authentication events for this user' },
  { key: 'deviceFamiliarity', label: 'Device Familiarity', type: 'select', options: [
    { value: 'FAMILIAR', label: 'Familiar - Device previously seen for this user' },
    { value: 'UNFAMILIAR', label: 'Unfamiliar - Device not previously seen for this user' },
  ], description: 'Whether the device has been observed for this user before' },
  { key: 'locationFamiliarity', label: 'Location Familiarity', type: 'select', options: [
    { value: 'FAMILIAR', label: 'Familiar - Location in user history' },
    { value: 'UNFAMILIAR', label: 'Unfamiliar - Location not in user history' },
  ], description: 'Whether the login location is in the user\'s established history' },
  { key: 'timeClassification', label: 'Time Classification', type: 'select', options: [
    { value: 'NORMAL', label: 'Normal - Within 06:00-22:00 UTC' },
    { value: 'UNUSUAL', label: 'Unusual - Outside 06:00-22:00 UTC' },
  ], description: 'Whether the login time falls within normal activity hours' },
  { key: 'loginResult', label: 'Login Result', type: 'select', options: [
    { value: 'SUCCESS', label: 'Success' },
    { value: 'FAILURE', label: 'Failure' },
  ], description: 'Whether the authentication succeeded or failed' },
  { key: 'identityVerified', label: 'Identity Verified', type: 'boolean', description: 'Whether identity was independently verified through a trusted channel' },
  { key: 'mfaUsed', label: 'MFA Used', type: 'boolean', description: 'Whether a phishing-resistant or multi-factor authentication method was used' },
  { key: 'deviceChanged24h', label: 'Device Changed in 24h', type: 'boolean', description: 'Whether a different device was used in the 24 hours before this event' },
];

const SIMULATION_NAME_PLACEHOLDER = 'Describe this simulation (e.g., "What if device was familiar and time was normal?")';

export default function CounterfactualLabPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  
  const [assessmentId, setAssessmentId] = useState(id || searchParams.get('assessment') || '');
  const [assessment, setAssessment] = useState(null);
  const [originalContext, setOriginalContext] = useState(null);
  const [changes, setChanges] = useState({});
  const [simulation, setSimulation] = useState(null);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState(null);
  const [simulationName, setSimulationName] = useState('');
  const [investigationId, setInvestigationId] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState([]);
  const [activeTab, setActiveTab] = useState('builder');

  // Compute simulated signals preview (client-side for immediate feedback)
  const simulatedSignals = useMemo(() => {
    if (!originalContext || Object.keys(changes).length === 0) return null;
    // We'd need the scoring engine on client for true preview - for now show original
    // The real calculation happens server-side when creating simulation
    return null;
  }, [originalContext, changes]);

  // Load assessment when assessmentId changes
  useEffect(() => {
    if (!assessmentId) return;
    
    const loadAssessment = async () => {
      setLoading(true);
      setError(null);
      try {
        const riskRes = await api.get(`/risk/${assessmentId}`);
        const assessmentDbId = riskRes.data.assessment?.id;
        const simRes = assessmentDbId
          ? await api.get(`/simulations?assessmentId=${assessmentDbId}&pageSize=20`)
          : { data: { items: [] } };
        setAssessment({ ...riskRes.data.assessment, event: riskRes.data.event });
        setOriginalContext(riskRes.data.context);
        setChanges({});
        setSimulation(null);
        setSimulationName('');
        setHistory(simRes.data.items || simRes.data.simulations || []);
      } catch (err) {
        setError(err.response?.data?.error?.message || 'Failed to load assessment');
      } finally {
        setLoading(false);
      }
    };
    
    loadAssessment();
  }, [assessmentId]);

  const handleChange = (key, value) => {
    setChanges(prev => ({ ...prev, [key]: value }));
  };

  const handleCreateSimulation = async () => {
    if (Object.keys(changes).length === 0) {
      setError('Please specify at least one change to simulate');
      return;
    }
    
    setCreating(true);
    setError(null);
    try {
      const res = await api.post('/simulations', {
        assessmentId: assessment?.id || assessmentId,
        name: simulationName || `Simulation ${new Date().toISOString()}`,
        changes,
        investigationId: investigationId || undefined,
      });
      setSimulation(res.data);
      // Refresh history
      const histRes = await api.get(`/simulations?assessmentId=${assessmentId}&pageSize=20`);
      setHistory(histRes.data.items || []);
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to create simulation');
    } finally {
      setCreating(false);
    }
  };

  const handleLoadSimulation = async (simId) => {
    setLoading(true);
    try {
      const res = await api.get(`/simulations/${simId}`);
      setSimulation({
        ...res.data,
        original: {
          score: res.data.originalAssessment.score,
          classification: res.data.originalAssessment.classification,
          signals: res.data.simulation.evidence.map(e => ({
            code: e.code,
            label: e.label,
            contribution: e.originalContribution,
            direction: e.originalContribution > 0 ? 'POSITIVE' : e.originalContribution < 0 ? 'NEGATIVE' : 'NEUTRAL',
          })),
        },
        simulated: {
          score: res.data.simulation.simulatedScore,
          classification: res.data.simulation.simulatedClassification,
          signals: res.data.simulation.evidence.map(e => ({
            code: e.code,
            label: e.label,
            contribution: e.simulatedContribution,
            direction: e.simulatedContribution > 0 ? 'POSITIVE' : e.simulatedContribution < 0 ? 'NEGATIVE' : 'NEUTRAL',
          })),
        },
      });
      setChanges(res.data.simulation.changes || {});
      setSimulationName(res.data.simulation.name || '');
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to load simulation');
    } finally {
      setLoading(false);
    }
  };

  const resetChanges = () => {
    setChanges({});
    setSimulation(null);
    setSimulationName('');
  };

  const getSignalDiff = (code) => {
    if (!simulation) return null;
    const orig = simulation.original?.signals?.find(s => s.code === code);
    const sim = simulation.simulated?.signals?.find(s => s.code === code);
    if (!orig || !sim) return null;
    return sim.contribution - orig.contribution;
  };

  const hasSignalChanged = (code) => {
    const diff = getSignalDiff(code);
    return diff !== null && diff !== 0;
  };

  if (loading && !assessment) {
    return (
      <div className="space-y-6 animate-in">
        <div className="flex items-center gap-4">
          <Button variant="ghost" onClick={() => navigate(-1)} leftIcon={<ChevronLeft className="w-4 h-4" />}>
            Back
          </Button>
          <div className="animate-pulse">
            <div className="h-8 w-64 bg-bg-secondary rounded" />
            <div className="h-4 w-48 bg-bg-secondary rounded mt-1" />
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {[1,2,3].map(i => (
            <Card key={i}><CardContent className="h-96 animate-pulse bg-bg-secondary" /></Card>
          ))}
        </div>
      </div>
    );
  }

  if (error && !assessment) {
    return (
      <div className="text-center py-12 animate-in">
        <FlaskConical className="w-16 h-16 mx-auto text-text-muted mb-4" />
        <h1 className="text-2xl font-bold text-text-primary mb-2">Unable to Load Assessment</h1>
        <p className="text-text-secondary mb-6">{error}</p>
        <div className="flex items-center justify-center gap-3">
          <Input 
            value={assessmentId} 
            onChange={(e) => setAssessmentId(e.target.value)} 
            placeholder="Enter assessment ID" 
            className="w-64"
          />
          <Button variant="primary" onClick={() => {}} disabled={!assessmentId}>Load</Button>
          <Button variant="secondary" onClick={() => navigate(-1)}>Back</Button>
        </div>
      </div>
    );
  }

  if (!assessment) {
    return (
      <div className="space-y-6 animate-in">
        <div className="flex items-center gap-4">
          <Button variant="ghost" onClick={() => navigate(-1)} leftIcon={<ChevronLeft className="w-4 h-4" />}>
            Back
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-text-primary">Counterfactual Lab</h1>
            <p className="text-text-secondary mt-1">Select an assessment to run counterfactual simulations</p>
          </div>
        </div>
        <Card>
          <CardHeader title="Load Assessment" />
          <CardContent>
            <div className="flex items-center gap-4 flex-wrap">
              <Input 
                value={assessmentId} 
                onChange={(e) => setAssessmentId(e.target.value)} 
                placeholder="Assessment ID (e.g., asm_evt_01234)" 
                className="w-80"
              />
              <Button variant="primary" onClick={() => {}} disabled={!assessmentId}>Load Assessment</Button>
            </div>
            <p className="text-sm text-text-muted mt-3">Find assessment IDs from the Risk Explanation page or Events page.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <Button variant="ghost" onClick={() => navigate(-1)} leftIcon={<ChevronLeft className="w-4 h-4" />}>
            Back
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-text-primary">Counterfactual Lab</h1>
            <p className="text-text-secondary mt-1">
              Assessment <span className="font-mono text-text-primary">{assessmentId}</span> •
              Event <span className="font-mono text-text-primary">{assessment.event?.eventId}</span> •
              {assessment.event?.username}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <Button variant="secondary" leftIcon={<History className="w-4 h-4" />} onClick={() => setShowHistory(!showHistory)}>
            History ({history.length})
          </Button>
          <Button variant="secondary" leftIcon={<Settings className="w-4 h-4" />} onClick={() => navigate(`/risk/${assessmentId}`)}>
            View Risk Explanation
          </Button>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <Card className="border-accent-danger/50 bg-accent-danger/5 animate-in">
          <CardContent className="p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <XCircle className="w-5 h-5 text-accent-danger" />
              <span className="text-text-secondary">{error}</span>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setError(null)}>Dismiss</Button>
          </CardContent>
        </Card>
      )}

      {/* Isolation Notice */}
      <Card className="border-accent-cyan/30 bg-accent-cyan/5 animate-in">
        <CardContent className="p-4">
          <div className="flex items-start gap-3">
            <Info className="w-5 h-5 text-accent-cyan flex-shrink-0 mt-0.5" />
            <div>
              <h4 className="font-medium text-accent-cyan">Isolated Simulation Environment</h4>
              <p className="text-sm text-text-secondary mt-1">
                Simulations run on a deep copy of the stored evidence snapshot. 
                Original login events, risk assessments, and account state are never modified.
                <br />
                <span className="font-mono text-xs">Verification: originalEventModified=false, originalAssessmentModified=false</span>
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Main Content */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Panel - Simulation Builder */}
        <div className="lg:col-span-1 space-y-6">
          <Card>
            <CardHeader title="Simulation Builder" subtitle="Modify evidence to test hypothetical scenarios" />
            <CardContent className="space-y-4">
              <div>
                <label className="label">Simulation Name</label>
                <Textarea
                  value={simulationName}
                  onChange={(e) => setSimulationName(e.target.value)}
                  placeholder={SIMULATION_NAME_PLACEHOLDER}
                  rows={2}
                />
              </div>

              <div className="space-y-3 max-h-[500px] overflow-y-auto pr-2">
                {CHANGE_FIELDS.map((field) => {
                  const originalValue = originalContext?.[field.key];
                  const currentValue = changes[field.key] !== undefined ? changes[field.key] : originalValue;
                  const hasChanged = changes[field.key] !== undefined;
                  
                  return (
                    <div key={field.key} className={classNames('p-3 rounded-lg border transition-colors', hasChanged ? 'border-accent-blue/50 bg-accent-blue/5' : 'border-border bg-bg-secondary')}>
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div className="flex-1">
                          <label className="label text-sm mb-1">{field.label}</label>
                          <p className="text-xs text-text-muted">{field.description}</p>
                        </div>
                        {hasChanged && (
                          <Button variant="ghost" size="sm" onClick={() => handleChange(field.key, undefined)} aria-label="Reset to original">
                            <XCircle className="w-4 h-4" />
                          </Button>
                        )}
                      </div>
                      
                      {field.type === 'number' && (
                        <Input
                          type="number"
                          min={field.min}
                          max={field.max}
                          step={field.step}
                          value={currentValue ?? ''}
                          onChange={(e) => handleChange(field.key, e.target.value === '' ? undefined : Number(e.target.value))}
                          placeholder={originalValue !== undefined ? `Original: ${originalValue}` : 'Not set'}
                        />
                      )}
                      
                      {field.type === 'select' && (
                        <Select
                          value={currentValue ?? ''}
                          onChange={(e) => handleChange(field.key, e.target.value || undefined)}
                          options={[{ value: '', label: 'Use original value' }, ...field.options]}
                          placeholder="Select value"
                        />
                      )}
                      
                      {field.type === 'boolean' && (
                        <div className="flex items-center gap-3">
                          {[
                            { value: true, label: 'True' },
                            { value: false, label: 'False' },
                          ].map((opt) => (
                            <label key={opt.value} className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="radio"
                                name={field.key}
                                value={opt.value}
                                checked={currentValue === opt.value}
                                onChange={() => handleChange(field.key, opt.value)}
                                className="w-4 h-4 text-accent-blue border-border bg-bg-primary focus:ring-accent-blue"
                              />
                              <span className="text-sm text-text-secondary">{opt.label}</span>
                            </label>
                          ))}
                          <Button variant="ghost" size="sm" onClick={() => handleChange(field.key, undefined)}>
                            Use original ({originalValue ? 'true' : 'false'})
                          </Button>
                        </div>
                      )}
                      
                      {hasChanged && originalValue !== undefined && (
                        <p className="text-xs text-accent-blue mt-2">
                          Original: <code className="font-mono">{typeof originalValue === 'boolean' ? (originalValue ? 'true' : 'false') : originalValue}</code>
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex gap-2 pt-2 border-t border-border">
                <Button variant="primary" className="flex-1" onClick={handleCreateSimulation} disabled={creating || Object.keys(changes).length === 0} leftIcon={<FlaskConical className="w-4 h-4" />}>
                  {creating ? 'Running...' : 'Run Simulation'}
                </Button>
                <Button variant="secondary" onClick={resetChanges} disabled={Object.keys(changes).length === 0} leftIcon={<RefreshCw className="w-4 h-4" />}>
                  Reset
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Simulation History */}
          {showHistory && history.length > 0 && (
            <Card>
              <CardHeader title="Simulation History" />
              <CardContent>
                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {history.map((sim) => (
                    <button
                      key={sim.id}
                      onClick={() => handleLoadSimulation(sim.id)}
                      className={classNames(
                        'w-full text-left p-3 rounded-lg border transition-colors text-sm',
                        simulation?.simulation?.id === sim.id
                          ? 'border-accent-blue bg-accent-blue/5'
                          : 'border-border bg-bg-secondary hover:bg-bg-card'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-medium text-text-primary truncate">{sim.name}</span>
                        <Badge variant={sim.delta < 0 ? 'success' : sim.delta > 0 ? 'danger' : 'info'} className="text-xs">
                          {sim.delta > 0 ? '+' : ''}{sim.delta}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-text-muted">
                        <span>{sim.originalClassification} → {sim.simulatedClassification}</span>
                        <span>{sim.originalScore} → {sim.simulatedScore}</span>
                        <span>{formatRelativeTime(sim.createdAt)}</span>
                      </div>
                    </button>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Center Panel - Original Assessment */}
        <div className="space-y-6">
          <Card>
            <CardHeader 
              title="Original Assessment" 
              subtitle="Baseline evidence and risk score"
            />
            <CardContent>
              <div className="text-center mb-6">
                <ScoreDisplay score={assessment.score} classification={assessment.classification} size="xl" />
              </div>
              <div className="space-y-3 max-h-[400px] overflow-y-auto">
                {assessment.evidence?.map((signal) => (
                  <SignalRow 
                    key={signal.code} 
                    signal={signal} 
                    showDiff={false} 
                    isOriginal={true}
                  />
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Event Context */}
          <Card>
            <CardHeader title="Event Context" subtitle="Stored evidence snapshot" />
            <CardContent>
              <div className="max-h-64 overflow-auto p-4 bg-bg-secondary rounded-lg border border-border font-mono text-xs text-text-secondary">
                <pre>{JSON.stringify(originalContext, null, 2)}</pre>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Panel - Simulated Assessment */}
        <div className="space-y-6">
          {simulation ? (
            <>
              <Card className="border-accent-blue/30">
                <CardHeader 
                  title="Simulated Assessment" 
                  subtitle={`Simulation: ${simulation.simulation?.name || 'Unnamed'}`}
                  action={
                    <ScoreDisplay 
                      score={simulation.simulated?.score || simulation.simulation?.simulatedScore} 
                      classification={simulation.simulated?.classification || simulation.simulation?.simulatedClassification} 
                      size="md" 
                    />
                  }
                />
                <CardContent>
                  {/* Score Comparison */}
                  <div className="grid grid-cols-2 gap-4 mb-6 p-4 bg-bg-secondary rounded-lg">
                    <div className="text-center">
                      <p className="text-xs text-text-muted mb-1">Original</p>
                      <ScoreDisplay 
                        score={simulation.original?.score || simulation.simulation?.originalScore} 
                        classification={simulation.original?.classification || simulation.simulation?.originalClassification} 
                        size="md" 
                      />
                    </div>
                    <div className="text-center">
                      <p className="text-xs text-text-muted mb-1">Simulated</p>
                      <ScoreDisplay 
                        score={simulation.simulated?.score || simulation.simulation?.simulatedScore} 
                        classification={simulation.simulated?.classification || simulation.simulation?.simulatedClassification} 
                        size="md" 
                      />
                    </div>
                  </div>

                  {/* Delta Summary */}
                  <div className={classNames('p-4 rounded-lg text-center', 
                    (simulation.simulation?.delta || 0) < 0 ? 'bg-accent-success/10 border-accent-success/20' :
                    (simulation.simulation?.delta || 0) > 0 ? 'bg-accent-danger/10 border-accent-danger/20' :
                    'bg-accent-cyan/10 border-accent-cyan/20'
                  )}>
                    <p className="text-sm text-text-secondary mb-1">Score Change</p>
                    <p className={classNames('text-3xl font-bold font-mono',
                      (simulation.simulation?.delta || 0) < 0 ? 'text-accent-success' :
                      (simulation.simulation?.delta || 0) > 0 ? 'text-accent-danger' :
                      'text-accent-cyan'
                    )}>
                      {(simulation.simulation?.delta || 0) > 0 ? '+' : ''}{simulation.simulation?.delta || 0}
                    </p>
                    <p className="text-xs text-text-muted mt-1">
                      Classification: {simulation.original?.classification || simulation.simulation?.originalClassification} → {simulation.simulated?.classification || simulation.simulation?.simulatedClassification}
                    </p>
                  </div>

                  {/* Interpretation */}
                  <div className="mt-4 p-4 bg-bg-secondary rounded-lg border border-border">
                    <p className="text-sm font-medium text-text-primary mb-2">Interpretation</p>
                    <p className="text-text-secondary">{simulation.interpretation || simulation.simulation?.interpretation}</p>
                  </div>

                  {/* Changed Signals */}
                  <div className="mt-4">
                    <p className="text-sm font-medium text-text-primary mb-2">Changed Signals</p>
                    <div className="space-y-2 max-h-[300px] overflow-y-auto">
                      {simulation.simulation?.evidence?.filter(e => e.changed).map((evidence) => (
                        <SignalDiffRow key={evidence.code} evidence={evidence} />
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Applied Changes */}
              <Card>
                <CardHeader title="Applied Changes" subtitle="Hypothetical modifications to evidence" />
                <CardContent>
                  <div className="space-y-2">
                    {Object.entries(changes).map(([key, value]) => {
                      const field = CHANGE_FIELDS.find(f => f.key === key);
                      const original = originalContext?.[key];
                      return (
                        <div key={key} className="p-3 bg-bg-secondary rounded-lg border border-border">
                          <div className="flex items-center justify-between">
                            <span className="font-medium text-text-primary">{field?.label || key}</span>
                            <Badge variant="info" className="text-xs font-mono">{key}</Badge>
                          </div>
                          <div className="flex items-center gap-2 mt-1 text-sm">
                            <span className="text-text-muted">Original:</span>
                            <code className="font-mono text-text-secondary bg-bg-primary px-1.5 py-0.5 rounded">{typeof original === 'boolean' ? (original ? 'true' : 'false') : original ?? 'unset'}</code>
                            <ArrowRight className="w-4 h-4 text-text-muted" />
                            <span className="text-accent-blue">New:</span>
                            <code className="font-mono text-text-primary bg-accent-blue/10 px-1.5 py-0.5 rounded">{typeof value === 'boolean' ? (value ? 'true' : 'false') : value}</code>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>

              {/* Actions */}
              <Card>
                <CardHeader title="Actions" />
                <CardContent className="space-y-2">
                  <Button variant="secondary" className="w-full" leftIcon={<Download className="w-4 h-4" />}>
                    Export Simulation (JSON)
                  </Button>
                  <Button variant="secondary" className="w-full" leftIcon={<Plus className="w-4 h-4" />} onClick={() => navigate(`/investigations?assessment=${assessment?.id || assessmentId}&simulation=${simulation.simulation?.id}`)}>
                    Link to Investigation
                  </Button>
                  <Button variant="ghost" className="w-full" leftIcon={<RefreshCw className="w-4 h-4" />} onClick={resetChanges}>
                    Create New Simulation
                  </Button>
                </CardContent>
              </Card>
            </>
          ) : (
            <Card>
              <CardHeader title="Simulated Assessment" subtitle="Run a simulation to see results" />
              <CardContent className="py-12 text-center">
                <FlaskConical className="w-16 h-16 mx-auto text-text-muted mb-4" />
                <h3 className="text-lg font-medium text-text-primary mb-2">No Simulation Yet</h3>
                <p className="text-text-secondary mb-6">Modify evidence fields in the builder panel and click "Run Simulation" to see how changes affect the risk score.</p>
                <div className="text-left text-sm text-text-muted space-y-1 max-w-xs mx-auto">
                  <p>• Simulations are isolated — original data never changes</p>
                  <p>• Each simulation stores a complete evidence snapshot</p>
                  <p>• Compare original vs simulated side-by-side</p>
                  <p>• Link simulations to investigations</p>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

// Signal Row Component
function SignalRow({ signal, showDiff = false, diff = 0, isOriginal = false }) {
  const direction = signal.direction || (signal.contribution > 0 ? 'POSITIVE' : signal.contribution < 0 ? 'NEGATIVE' : 'NEUTRAL');
  const colorClass = direction === 'POSITIVE' ? 'text-accent-danger' : direction === 'NEGATIVE' ? 'text-accent-success' : 'text-text-muted';
  const bgClass = direction === 'POSITIVE' ? 'bg-accent-danger/5 border-accent-danger/10' : direction === 'NEGATIVE' ? 'bg-accent-success/5 border-accent-success/10' : 'bg-bg-secondary border-border';
  
  return (
    <div className={classNames('p-3 rounded-lg border flex items-center justify-between gap-3', bgClass)}>
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <span className={classNames('font-mono font-bold text-sm', colorClass)}>{direction === 'POSITIVE' ? '+' : ''}{signal.contribution}</span>
        <div className="min-w-0">
          <p className="font-medium text-text-primary truncate">{signal.label}</p>
          <p className="text-xs text-text-muted truncate">{signal.detail}</p>
        </div>
        <Badge variant={direction === 'POSITIVE' ? 'danger' : direction === 'NEGATIVE' ? 'success' : 'info'} className="text-xs whitespace-nowrap">{direction}</Badge>
      </div>
      <div className="flex items-center gap-3 flex-shrink-0">
        <span className="text-xs font-mono text-text-secondary">Weight: {signal.weight}</span>
        {showDiff && diff !== 0 && (
          <span className={classNames('text-xs font-mono px-2 py-0.5 rounded', diff > 0 ? 'text-accent-danger bg-accent-danger/10' : 'text-accent-success bg-accent-success/10')}>
            {diff > 0 ? '+' : ''}{diff}
          </span>
        )}
      </div>
    </div>
  );
}

// Signal Diff Row
function SignalDiffRow({ evidence }) {
  const delta = evidence.delta;
  const increased = delta > 0;
  
  return (
    <div className="p-3 rounded-lg border border-border bg-bg-secondary">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <Badge variant={evidence.originalContribution > 0 ? 'danger' : evidence.originalContribution < 0 ? 'success' : 'info'} className="text-xs">
            {evidence.originalContribution > 0 ? '+' : ''}{evidence.originalContribution}
          </Badge>
          <Badge variant={evidence.simulatedContribution > 0 ? 'danger' : evidence.simulatedContribution < 0 ? 'success' : 'info'} className="text-xs">
            {evidence.simulatedContribution > 0 ? '+' : ''}{evidence.simulatedContribution}
          </Badge>
          <span className="font-medium text-text-primary truncate">{evidence.label}</span>
        </div>
        <span className={classNames('font-mono font-bold text-sm px-2 py-0.5 rounded', 
          increased ? 'text-accent-danger bg-accent-danger/10' : 'text-accent-success bg-accent-success/10'
        )}>
          {increased ? '+' : ''}{delta}
        </span>
      </div>
    </div>
  );
}