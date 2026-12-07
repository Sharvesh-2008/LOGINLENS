import { useState } from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  LayoutDashboard,
  ListChecks,
  AlertTriangle,
  FileText,
  FlaskConical,
  GitCompare,
  ClipboardList,
  FolderKanban,
  BarChart3,
  Settings,
  LogOut,
  User,
  ChevronLeft,
  ChevronRight,
  Bell,
  Search,
  Menu,
  X,
} from 'lucide-react';

const navigation = [
  { name: 'Overview', href: '/dashboard', icon: LayoutDashboard },
  { name: 'Login Events', href: '/events', icon: ListChecks },
  { name: 'Threat Detection', href: '/detections', icon: AlertTriangle },
  { name: 'Risk Explanation', href: '/risk/:eventId', icon: FileText, disabled: true },
  { name: 'Counterfactual Lab', href: '/counterfactual', icon: FlaskConical },
  { name: 'Recommendations', href: '/recommendations', icon: GitCompare },
  { name: 'Investigations', href: '/investigations', icon: FolderKanban },
  { name: 'Analytics & Reports', href: '/analytics', icon: BarChart3 },
  { name: 'Settings', href: '/settings', icon: Settings },
];

export default function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const { analyst, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-bg-primary flex">
      {/* Mobile sidebar overlay */}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setMobileSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky lg:top-0 lg:self-start z-50 h-screen bg-bg-secondary border-r border-border transition-all duration-300 flex flex-col ${
          sidebarOpen ? 'w-64' : 'w-20'
        } ${mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
        aria-label="Main navigation"
      >
        {/* Logo / Brand */}
        <div className="flex items-center justify-between h-16 px-4 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-accent-blue">
              <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
            </div>
            {sidebarOpen && (
              <span className="font-semibold text-lg text-text-primary">LoginLens</span>
            )}
          </div>
          <button
            className={`lg:hidden p-2 rounded-lg hover:bg-bg-card transition-colors ${sidebarOpen ? 'hidden' : ''}`}
            onClick={() => setMobileSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5 text-text-secondary" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-2 py-4 space-y-1 overflow-y-auto" aria-label="Navigation menu">
          {navigation.map((item) => {
            const isActive = location.pathname === item.href || 
              (item.href !== '/dashboard' && location.pathname.startsWith(item.href));
            const isRiskExplanation = item.name === 'Risk Explanation';

            return (
              <NavLink
                key={item.name}
                to={isRiskExplanation ? '#' : item.href}
                className={({ isActive: active }) => `
                  ${sidebarOpen ? 'sidebar-link' : 'justify-center p-2'}
                  ${active && !isRiskExplanation ? 'sidebar-link-active' : ''}
                  ${isRiskExplanation ? 'opacity-50 cursor-not-allowed' : ''}
                `}
                title={sidebarOpen ? undefined : item.name}
                onClick={isRiskExplanation ? (e) => e.preventDefault() : undefined}
                aria-current={isActive && !isRiskExplanation ? 'page' : undefined}
                aria-disabled={isRiskExplanation}
              >
                <item.icon className="w-5 h-5 flex-shrink-0" aria-hidden="true" />
                {sidebarOpen && <span className="truncate">{item.name}</span>}
              </NavLink>
            );
          })}
        </nav>

        {/* User section */}
        <div className="p-3 border-t border-border">
          {sidebarOpen ? (
            <div className="flex items-center gap-3 p-2 rounded-lg bg-bg-card">
              <div className="flex items-center justify-center w-8 h-8 rounded-full bg-accent-blue/20">
                <User className="w-4 h-4 text-accent-blue" aria-hidden="true" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-text-primary truncate">{analyst?.name || 'Analyst'}</p>
                <p className="text-xs text-text-muted capitalize">{analyst?.role?.toLowerCase() || 'analyst'}</p>
              </div>
              <button
                onClick={handleLogout}
                className="p-2 rounded-lg hover:bg-bg-secondary transition-colors text-text-secondary hover:text-text-primary"
                aria-label="Log out"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              onClick={handleLogout}
              className="w-full p-2 rounded-lg hover:bg-bg-secondary transition-colors text-text-secondary hover:text-text-primary justify-center"
              aria-label="Log out"
            >
              <LogOut className="w-5 h-5" aria-hidden="true" />
            </button>
          )}
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0 lg:ml-0">
        {/* Top bar */}
        <header className="h-16 bg-bg-secondary border-b border-border flex items-center justify-between px-4 lg:px-6 sticky top-0 z-30">
          <div className="flex items-center gap-4">
            <button
              className="lg:hidden p-2 rounded-lg hover:bg-bg-card transition-colors text-text-secondary hover:text-text-primary"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu className="w-6 h-6" aria-hidden="true" />
            </button>
            <button
              className={`hidden lg:flex p-2 rounded-lg hover:bg-bg-card transition-colors text-text-secondary hover:text-text-primary ${sidebarOpen ? '' : 'justify-center'}`}
              onClick={() => setSidebarOpen(!sidebarOpen)}
              aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
            >
              {sidebarOpen ? <ChevronLeft className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
            </button>
            <div className="flex-1 max-w-md hidden md:block">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" aria-hidden="true" />
                <input
                  type="search"
                  placeholder="Search events, users, investigations..."
                  className="input pl-10 bg-bg-primary border-border/50"
                  aria-label="Global search"
                />
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button className="p-2 rounded-lg hover:bg-bg-card transition-colors text-text-secondary hover:text-text-primary relative" aria-label="Notifications">
              <Bell className="w-5 h-5" aria-hidden="true" />
              <span className="absolute top-1 right-1 w-2 h-2 bg-accent-danger rounded-full" aria-hidden="true" />
            </button>
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-bg-card border border-border">
              <div className="w-2 h-2 rounded-full bg-accent-success animate-pulse-soft" aria-hidden="true" />
              <span className="text-xs text-text-secondary font-medium">API Connected</span>
            </div>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 p-4 lg:p-6 overflow-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}