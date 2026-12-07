import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api } from '@/services/api';
import { Card, CardHeader, CardContent } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { Badge, RiskBadge, ScoreDisplay, SeverityBadge, PriorityBadge, StatusBadge } from '@/components/common/Badges';
import { formatDateTime, formatRelativeTime, classNames, parseQueryString } from '@/utils/helpers';
import {
  ChevronLeft, Shield, AlertTriangle, Eye, EyeOff, Plus, Minus,
  CheckCircle, XCircle, HelpCircle, Info, Download, RefreshCw,
  ArrowUpRight, ArrowDownLeft, MinusCircle, PlusCircle
} from 'lucide-react';

const SIGNAL_COLORS = {
  POSITIVE: 'text-accent-danger',
  NEGATIVE: 'text-accent-success',
  NEUTRAL: 'text-text-muted',
};

const SIGNAL_BG = {
  POSITIVE: 'bg-accent-danger/10 border-accent-danger/20',
  NEGATIVE: 'bg-accent-success/10 border-accent-success/20',
  NEUTRAL: 'bg-bg-secondary border-border',
};

export default function RiskExplanationPage() {
  const { eventId } = useParams();
  const navigate = useNavigate();
  const [explanation, setExplanation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [expandedSections, setExpandedSections] = useState({
    positive: true,
    negative: true,
    neutral: true,
    missing: true,
    legitimate: true,
    rules: true,
    related: true,
  });

  useEffect(() => {
    const fetchExplanation = async () => {
      setLoading(true);
      try {
        const res = await api.get(`/risk/${eventId}/explanation`);
        setExplanation(res.data.explanation);
      } catch (err) {
        setError(err.response?.data?.error?.message || 'Failed to load explanation');
      } finally {
        setLoading(false);
      }
    };
    fetchExplanation();
  }, [eventId]);

  const toggleSection = (section) => {
    setExpandedSections(prev => ({ ...prev, [section]: !prev[section] }));
  };

  if (loading) {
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
            <Card key={i}><CardContent className="h-64 animate-pulse bg-bg-secondary" /></Card>
          ))}
        </div>
      </div>
    );
  }

  if (error || !explanation) {
    return (
      <div className="text-center py-12 animate-in">
        <Shield className="w-16 h-16 mx-auto text-text-muted mb-4" />
        <h1 className="text-2xl font-bold text-text-primary mb-2">Unable to Load Explanation</h1>
        <p className="text-text-secondary mb-6">{error || 'No explanation data available for this event.'}</p>
        <Button variant="primary" onClick={() => navigate(-1)} leftIcon={<ChevronLeft className="w-4 h-4" />}>
          Back to Events
        </Button>
      </div>
    );
  }

  const e = explanation;
  const isReproducible = e.reproducible;

  return (
    <div className="space-y-6 animate-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <Button variant="ghost" onClick={() => navigate(-1)} leftIcon={<ChevronLeft className="w-4 h-4" />}>
            Back
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-text-primary">Risk Explanation</h1>
            <p className="text-text-secondary mt-1">
              Event <span className="font-mono text-text-primary">{e.eventId}</span> •
              {e.username} • {formatDateTime(e.timestamp)}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-4 flex-wrap">
          <div className="flex items-center gap-2">
            <ScoreDisplay score={e.score} classification={e.classification} size="md" />
          </div>
          <div className="flex items-center gap-2 text-sm text-text-secondary">
            <span className={classNames('px-2 py-1 rounded bg-bg-secondary', isReproducible ? 'text-accent-success' : 'text-accent-danger')}>
              {isReproducible ? <CheckCircle className="w-4 h-4 inline" /> : <XCircle className="w-4 h-4 inline" />}
              {isReproducible ? 'Reproducible' : 'Not Reproducible'}
            </span>
            <span className="px-2 py-1 rounded bg-bg-secondary">v{e.scoringVersion}</span>
          </div>
          <Button variant="secondary" leftIcon={<Download className="w-4 h-4" />}>Export Report</Button>
        </div>
      </div>

      {/* Reproducibility Notice */}
      {!isReproducible && (
        <Card className="border-accent-warning/50 bg-accent-warning/5">
          <CardContent className="p-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-accent-warning flex-shrink-0 mt-0.5" />
              <div>
                <h4 className="font-medium text-accent-warning">Assessment Not Fully Reproducible</h4>
                <p className="text-sm text-text-secondary mt-1">
                  The recomputed score ({e.recomputedScore}) or classification ({e.recomputedClassification}) differs from the stored assessment.
                  This may indicate a scoring engine version mismatch or data integrity issue.
                </p>
                <p className="text-xs text-text-muted mt-2">Stored: {e.score} ({e.classification}) • Recomputed: {e.recomputedScore} ({e.recomputedClassification})</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column - Score & Evidence */}
        <div className="lg:col-span-2 space-y-6">
          {/* Score Card */}
          <Card>
            <CardHeader title="Risk Assessment" action={
              <ScoreDisplay score={e.score} classification={e.classification} size="lg" />
            } />
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                <div className="p-4 bg-bg-secondary rounded-lg">
                  <p className="text-sm text-text-muted mb-1">Raw Score</p>
                  <p className="text-2xl font-bold font-mono text-text-primary">{e.rawScore}</p>
                </div>
                <div className="p-4 bg-bg-secondary rounded-lg">
                  <p className="text-sm text-text-muted mb-1">Clamped</p>
                  <p className="text-2xl font-bold font-mono text-text-primary">{e.clamped ? 'Yes' : 'No'}</p>
                </div>
                <div className="p-4 bg-bg-secondary rounded-lg">
                  <p className="text-sm text-text-muted mb-1">Assessed At</p>
                  <p className="font-mono text-text-primary">{formatDateTime(e.assessmentTimestamp)}</p>
                </div>
              </div>

              <div className="p-4 bg-bg-secondary rounded-lg border border-border">
                <p className="text-sm font-medium text-text-primary mb-2">Summary</p>
                <p className="text-text-secondary">{e.summary}</p>
              </div>
            </CardContent>
          </Card>

          {/* Positive Evidence */}
          <Card>
            <CardHeader 
              title="Positive Evidence (Risk Increasing)" 
              subtitle={`${e.positiveEvidence?.length || 0} signals`}
              action={
                <Button variant="ghost" size="sm" onClick={() => toggleSection('positive')}>
                  {expandedSections.positive ? <Minus className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                </Button>
              }
            />
            {expandedSections.positive && (
              <CardContent>
                {e.positiveEvidence?.length === 0 ? (
                  <p className="text-text-muted text-center py-8">No risk-increasing signals detected</p>
                ) : (
                  <div className="space-y-3">
                    {e.positiveEvidence.map((signal, index) => (
                      <SignalCard key={signal.code} signal={signal} index={index} type="positive" />
                    ))}
                  </div>
                )}
              </CardContent>
            )}
          </Card>

          {/* Negative Evidence */}
          <Card>
            <CardHeader 
              title="Negative Evidence (Risk Reducing)" 
              subtitle={`${e.negativeEvidence?.length || 0} signals`}
              action={
                <Button variant="ghost" size="sm" onClick={() => toggleSection('negative')}>
                  {expandedSections.negative ? <Minus className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                </Button>
              }
            />
            {expandedSections.negative && (
              <CardContent>
                {e.negativeEvidence?.length === 0 ? (
                  <p className="text-text-muted text-center py-8">No risk-reducing signals detected</p>
                ) : (
                  <div className="space-y-3">
                    {e.negativeEvidence.map((signal, index) => (
                      <SignalCard key={signal.code} signal={signal} index={index} type="negative" />
                    ))}
                  </div>
                )}
              </CardContent>
            )}
          </Card>

          {/* Neutral Signals */}
          <Card>
            <CardHeader 
              title="Neutral Signals (No Contribution)" 
              subtitle={`${e.neutralSignals?.length || 0} signals`}
              action={
                <Button variant="ghost" size="sm" onClick={() => toggleSection('neutral')}>
                  {expandedSections.neutral ? <Minus className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                </Button>
              }
            />
            {expandedSections.neutral && (
              <CardContent>
                {e.neutralSignals?.length === 0 ? (
                  <p className="text-text-muted text-center py-8">All signals have non-zero contributions</p>
                ) : (
                  <div className="space-y-3">
                    {e.neutralSignals.map((signal, index) => (
                      <SignalCard key={signal.code} signal={signal} index={index} type="neutral" />
                    ))}
                  </div>
                )}
              </CardContent>
            )}
          </Card>

          {/* Missing Evidence */}
          <Card className="border-accent-warning/30">
            <CardHeader 
              title="Missing Evidence" 
              subtitle={`${e.missingEvidence?.length || 0} items`}
              action={
                <Button variant="ghost" size="sm" onClick={() => toggleSection('missing')}>
                  {expandedSections.missing ? <Minus className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                </Button>
              }
            />
            {expandedSections.missing && (
              <CardContent>
                {e.missingEvidence?.length === 0 ? (
                  <p className="text-text-muted text-center py-8">No missing evidence identified</p>
                ) : (
                  <div className="space-y-3">
                    {e.missingEvidence.map((item, index) => (
                      <MissingEvidenceCard key={item.code} item={item} index={index} />
                    ))}
                  </div>
                )}
              </CardContent>
            )}
          </Card>

          {/* Legitimate Explanations */}
          <Card className="border-accent-success/30">
            <CardHeader 
              title="Possible Legitimate Explanations" 
              subtitle={`${e.legitimateExplanations?.length || 0} explanations`}
              action={
                <Button variant="ghost" size="sm" onClick={() => toggleSection('legitimate')}>
                  {expandedSections.legitimate ? <Minus className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                </Button>
              }
            />
            {expandedSections.legitimate && (
              <CardContent>
                {e.legitimateExplanations?.length === 0 ? (
                  <p className="text-text-muted text-center py-8">No legitimate explanations generated for this pattern</p>
                ) : (
                  <div className="space-y-3">
                    {e.legitimateExplanations.map((item, index) => (
                      <LegitimateExplanationCard key={item.code} item={item} index={index} />
                    ))}
                  </div>
                )}
              </CardContent>
            )}
          </Card>

          {/* Triggered Rules */}
          <Card>
            <CardHeader 
              title="Triggered Detection Rules" 
              subtitle={`${e.triggeredRules?.length || 0} rules`}
              action={
                <Button variant="ghost" size="sm" onClick={() => toggleSection('rules')}>
                  {expandedSections.rules ? <Minus className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                </Button>
              }
            />
            {expandedSections.rules && (
              <CardContent>
                {e.triggeredRules?.length === 0 ? (
                  <p className="text-text-muted text-center py-8">No detection rules triggered</p>
                ) : (
                  <div className="space-y-3">
                    {e.triggeredRules.map((rule, index) => (
                      <RuleCard key={rule.id} rule={rule} index={index} />
                    ))}
                  </div>
                )}
              </CardContent>
            )}
          </Card>

          {/* Related Events */}
          <Card>
            <CardHeader 
              title="Related Authentication Events (±2 hours)" 
              subtitle={`${e.relatedEvents?.length || 0} events`}
              action={
                <Button variant="ghost" size="sm" onClick={() => toggleSection('related')}>
                  {expandedSections.related ? <Minus className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                </Button>
              }
            />
            {expandedSections.related && (
              <CardContent>
                {e.relatedEvents?.length === 0 ? (
                  <p className="text-text-muted text-center py-8">No related events found in the 2-hour window</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-border">
                          <th className="px-4 py-3 text-left font-medium text-text-secondary">Event ID</th>
                          <th className="px-4 py-3 text-left font-medium text-text-secondary">Time</th>
                          <th className="px-4 py-3 text-left font-medium text-text-secondary">Result</th>
                          <th className="px-4 py-3 text-left font-medium text-text-secondary">Device</th>
                          <th className="px-4 py-3 text-left font-medium text-text-secondary">Location</th>
                          <th className="px-4 py-3 text-left font-medium text-text-secondary">City, Country</th>
                          <th className="px-4 py-3 text-left font-medium text-text-secondary">Risk</th>
                        </tr>
                      </thead>
                      <tbody>
                        {e.relatedEvents.map((event) => (
                          <tr key={event.id} className="border-b border-border/50 hover:bg-bg-secondary/50">
                            <td className="px-4 py-3 font-mono text-xs text-text-primary">{event.eventId}</td>
                            <td className="px-4 py-3 text-text-secondary">{formatDateTime(event.timestamp)}</td>
                            <td className="px-4 py-3"><Badge variant={event.loginResult === 'SUCCESS' ? 'success' : 'danger'}>{event.loginResult === 'SUCCESS' ? 'Success' : 'Failed'}</Badge></td>
                            <td className="px-4 py-3"><Badge variant={event.deviceFamiliarity === 'UNFAMILIAR' ? 'moderate' : 'low'}>{event.deviceFamiliarity}</Badge></td>
                            <td className="px-4 py-3"><Badge variant={event.locationFamiliarity === 'UNFAMILIAR' ? 'moderate' : 'low'}>{event.locationFamiliarity}</Badge></td>
                            <td className="px-4 py-3">{event.city}, {event.country}</td>
                            <td className="px-4 py-3">
                              {event.score !== null ? (
                                <div className="flex items-center gap-2">
                                  <span className="font-mono text-xs">{event.score}/100</span>
                                  <Badge variant={event.classification === 'LOW' ? 'low' : event.classification === 'MODERATE' ? 'moderate' : event.classification === 'HIGH' ? 'high' : 'critical'}>{event.classification}</Badge>
                                </div>
                              ) : <span className="text-text-muted">Not assessed</span>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            )}
          </Card>

          {/* Context & Disclaimer */}
          <Card className="border-border/50">
            <CardHeader title="Stored Evidence Context" />
            <CardContent>
              <div className="max-h-64 overflow-auto p-4 bg-bg-secondary rounded-lg border border-border font-mono text-xs text-text-secondary">
                <pre>{JSON.stringify(e.context, null, 2)}</pre>
              </div>
              <p className="text-xs text-text-muted mt-4 text-center">{e.disclaimer}</p>
            </CardContent>
          </Card>
        </div>

        {/* Right Column - Quick Actions & Metadata */}
        <div className="space-y-6">
          {/* Quick Actions */}
          <Card>
            <CardHeader title="Quick Actions" />
            <CardContent className="space-y-3">
              <Button variant="primary" className="w-full" leftIcon={<Shield className="w-4 h-4" />} onClick={() => navigate(`/counterfactual?assessment=${e.assessmentId}`)}>
                Run Counterfactual Simulation
              </Button>
              <Button variant="secondary" className="w-full" leftIcon={<Plus className="w-4 h-4" />} onClick={() => navigate(`/investigations?assessment=${e.assessmentId}`)}>
                Create Investigation
              </Button>
              <Button variant="secondary" className="w-full" leftIcon={<Eye className="w-4 h-4" />} onClick={() => navigate(`/events/${e.eventDbId}`)}>
                View Full Event Details
              </Button>
              <Button variant="ghost" className="w-full" leftIcon={<Download className="w-4 h-4" />}>
                Download Explanation (JSON)
              </Button>
            </CardContent>
          </Card>

          {/* Metadata */}
          <Card>
            <CardHeader title="Assessment Metadata" />
            <CardContent>
              <dl className="space-y-3 text-sm">
                <div className="grid grid-cols-2 gap-2">
                  <dt className="text-text-muted">Assessment ID</dt>
                  <dd className="font-mono text-text-primary truncate">{e.assessmentId}</dd>
                  <dt className="text-text-muted">Event DB ID</dt>
                  <dd className="font-mono text-text-primary">{e.eventDbId}</dd>
                  <dt className="text-text-muted">User ID</dt>
                  <dd className="font-mono text-text-primary">{e.userId}</dd>
                  <dt className="text-text-muted">Username</dt>
                  <dd>{e.username}</dd>
                  <dt className="text-text-muted">Event Time (UTC)</dt>
                  <dd className="font-mono">{formatDateTime(e.timestamp)}</dd>
                  <dt className="text-text-muted">Assessed At</dt>
                  <dd className="font-mono">{formatDateTime(e.assessmentTimestamp)}</dd>
                  <dt className="text-text-muted">Scoring Version</dt>
                  <dd className="font-mono text-text-primary">{e.scoringVersion}</dd>
                  <dt className="text-text-muted">Reproducible</dt>
                  <dd><Badge variant={isReproducible ? 'success' : 'danger'}>{isReproducible ? 'Yes' : 'No'}</Badge></dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          {/* Recommendations Preview */}
          {e.recommendations?.length > 0 && (
            <Card>
              <CardHeader title="Recommendations" subtitle={`${e.recommendations.length} generated`} />
              <CardContent>
                <div className="space-y-3">
                  {e.recommendations.map((rec) => (
                    <div key={rec.id} className="p-3 bg-bg-secondary rounded-lg border border-border">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1">
                          <p className="font-medium text-text-primary">{rec.title}</p>
                          <p className="text-xs text-text-muted mt-1">{rec.nextStep}</p>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <PriorityBadge priority={rec.priority} />
                          <StatusBadge status={rec.status} />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

// Signal Card Component
function SignalCard({ signal, index, type }) {
  const colorClass = SIGNAL_COLORS[signal.direction] || 'text-text-muted';
  const bgClass = SIGNAL_BG[signal.direction] || 'bg-bg-secondary border-border';
  
  return (
    <div className={classNames('p-4 rounded-lg border', bgClass)}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1">
          <div className="flex items-center gap-3 mb-2">
            <span className={classNames('font-mono text-lg font-bold', colorClass)}>
              {signal.direction === 'POSITIVE' ? '+' : ''}{signal.contribution}
            </span>
            <span className="font-medium text-text-primary">{signal.label}</span>
            <Badge variant={signal.direction === 'POSITIVE' ? 'danger' : signal.direction === 'NEGATIVE' ? 'success' : 'info'} className="text-xs">
              {signal.direction}
            </Badge>
            <Badge variant="info" className="text-xs font-mono">{signal.code}</Badge>
          </div>
          <p className="text-sm text-text-secondary">{signal.detail}</p>
          {signal.evidence && Object.keys(signal.evidence).length > 0 && (
            <details className="mt-2">
              <summary className="text-xs text-text-muted cursor-pointer hover:text-text-secondary">View evidence details</summary>
              <pre className="mt-1 text-xs text-text-muted bg-bg-primary p-2 rounded overflow-auto max-h-32">
                {JSON.stringify(signal.evidence, null, 2)}
              </pre>
            </details>
          )}
        </div>
        <div className="text-right flex-shrink-0">
          <p className="text-sm font-mono text-text-secondary">Weight: {signal.weight}</p>
        </div>
      </div>
    </div>
  );
}

// Missing Evidence Card
function MissingEvidenceCard({ item, index }) {
  return (
    <div className="p-4 rounded-lg border border-accent-warning/30 bg-accent-warning/5">
      <div className="flex items-start gap-3">
        <HelpCircle className="w-5 h-5 text-accent-warning flex-shrink-0 mt-0.5" />
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <h4 className="font-medium text-text-primary">{item.label}</h4>
            <Badge variant="info" className="text-xs font-mono">{item.code}</Badge>
            <Badge variant="warning" className="text-xs">{item.plausibility || 'PLAUSIBLE'}</Badge>
          </div>
          <p className="text-sm text-text-secondary mb-2">{item.detail}</p>
          <p className="text-xs text-text-muted"><strong>Relevance:</strong> {item.relevance}</p>
          <p className="text-xs text-accent-success mt-1"><strong>Not proof of compromise:</strong> {item.isProofOfCompromise === false ? 'This missing information does not prove malicious activity.' : ''}</p>
        </div>
      </div>
    </div>
  );
}

// Legitimate Explanation Card
function LegitimateExplanationCard({ item, index }) {
  const plausibilityColors = {
    PLAUSIBLE: 'text-accent-success',
    POSSIBLE: 'text-accent-warning',
    UNLIKELY: 'text-accent-danger',
  };
  
  return (
    <div className="p-4 rounded-lg border border-accent-success/30 bg-accent-success/5">
      <div className="flex items-start gap-3">
        <Info className="w-5 h-5 text-accent-success flex-shrink-0 mt-0.5" />
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <h4 className="font-medium text-text-primary">{item.title}</h4>
            <Badge variant="info" className="text-xs font-mono">{item.code}</Badge>
            <Badge variant={item.plausibility === 'PLAUSIBLE' ? 'success' : item.plausibility === 'POSSIBLE' ? 'warning' : 'danger'} className="text-xs">
              {item.plausibility}
            </Badge>
          </div>
          <p className="text-sm text-text-secondary">{item.detail}</p>
          <p className="text-xs text-text-muted mt-1"><strong>Related signals:</strong> {item.relatedSignals?.join(', ')}</p>
        </div>
      </div>
    </div>
  );
}

// Rule Card
function RuleCard({ rule, index }) {
  return (
    <div className="p-4 rounded-lg border border-border bg-bg-secondary">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <SeverityBadge severity={rule.severity} />
            <span className="font-medium text-text-primary">{rule.ruleName}</span>
            <Badge variant="info" className="text-xs font-mono">{rule.ruleCode}</Badge>
          </div>
          <p className="text-sm text-text-secondary">{rule.description}</p>
          {rule.evidence && Object.keys(rule.evidence).length > 0 && (
            <details className="mt-2">
              <summary className="text-xs text-text-muted cursor-pointer hover:text-text-secondary">View evidence</summary>
              <pre className="mt-1 text-xs text-text-muted bg-bg-primary p-2 rounded overflow-auto max-h-32">
                {JSON.stringify(rule.evidence, null, 2)}
              </pre>
            </details>
          )}
        </div>
      </div>
    </div>
  );
}