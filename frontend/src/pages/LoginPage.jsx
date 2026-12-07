import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/common/Button';
import { Input } from '@/components/common/FormFields';
import { Card, CardHeader, CardContent } from '@/components/common/Card';
import { classNames } from '@/utils/helpers';
import { Lock, Unlock, AlertCircle, CheckCircle, Eye, EyeOff, Loader2, Info } from 'lucide-react';

export default function LoginPage() {
  const navigate = useNavigate();
  const { login, isAuthenticated } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Redirect if already authenticated
  if (isAuthenticated) {
    navigate('/dashboard');
    return null;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await login(email, password);
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Invalid email or password');
    } finally {
      setLoading(false);
    }
  };


  return (
    <div className="min-h-screen bg-bg-primary flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-accent-blue mb-4">
            <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-text-primary">LoginLens</h1>
          <p className="text-text-secondary mt-1">Adaptive Identity Threat Intelligence & Digital Twin</p>
        </div>

        {/* Login Card */}
        <Card>
          <CardHeader>
            <h2 className="text-lg font-semibold text-text-primary">Sign In</h2>
            <p className="text-text-secondary mt-1">Enter your analyst credentials to access the dashboard</p>
          </CardHeader>

          <CardContent className="space-y-5">
            {/* Error Message */}
            {error && (
              <div className="p-3 rounded-lg bg-accent-danger/10 border border-accent-danger/20 flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-accent-danger flex-shrink-0 mt-0.5" />
                <p className="text-sm text-accent-danger">{error}</p>
              </div>
            )}

            {/* Email Field */}
            <Input
              label="Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your email"
              autoComplete="email"
              required
              disabled={loading}
            />

            {/* Password Field */}
            <div>
              <label className="label">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  className="input pr-12"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  required
                  disabled={loading}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary transition-colors"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            {/* Submit Button */}
            <Button
              variant="primary"
              className="w-full"
              onClick={handleSubmit}
              disabled={loading}
              loading={loading}
              leftIcon={loading ? null : <Unlock className="w-4 h-4" />}
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </Button>
          </CardContent>


        </Card>

        {/* Info Card */}
        <Card className="mt-6 border-accent-cyan/30 bg-accent-cyan/5">
          <CardContent className="p-4">
            <div className="flex items-start gap-3">
              <Info className="w-5 h-5 text-accent-cyan flex-shrink-0 mt-0.5" />
              <div>
                <h4 className="font-medium text-accent-cyan">About LoginLens</h4>
                <p className="text-sm text-text-secondary mt-1">
                  This is a demonstration environment with synthetic authentication data.
                  The rule-based detection engine, explainability module, counterfactual simulation
                  lab, and investigation workflow are fully functional.
                </p>
                <p className="text-xs text-text-muted mt-2">
                  Machine learning enrichment is disabled by default. Enable with ML_ENABLED=true
                  and run the Python FastAPI service on port 8000.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Footer */}
        <p className="text-center text-xs text-text-muted mt-6">
          LoginLens v1.0.0 • Rules Engine: rules-v1.0.0
        </p>
      </div>
    </div>
  );
}