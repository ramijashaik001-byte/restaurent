import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Avatar, UserAvatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import {
  LayoutDashboard,
  Users,
  UserPlus,
  Stethoscope,
  Calendar,
  Bed,
  Pill,
  FlaskConical,
  Scan,
  CreditCard,
  Package,
  BarChart3,
  Settings,
  User,
  LogOut,
  Menu,
  X,
  Bell,
  ChevronDown,
  Building2,
  FileText,
  Shield,
  Send,
  Video,
  Users as UsersIcon,
  Building,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';

const navigation = [
  { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard, roles: ['*'] },
  { name: 'Patients', href: '/patients', icon: Users, roles: ['SUPER_ADMIN', 'ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST', 'BILLING_OFFICER'] },
  { name: 'Doctors', href: '/doctors', icon: Stethoscope, roles: ['SUPER_ADMIN', 'ADMIN', 'DOCTOR', 'RECEPTIONIST'] },
  { name: 'Appointments', href: '/appointments', icon: Calendar, roles: ['*'] },
  { name: 'Admissions', href: '/admissions', icon: Bed, roles: ['SUPER_ADMIN', 'ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST'] },
  { name: 'Wards', href: '/wards', icon: Building2, roles: ['SUPER_ADMIN', 'ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST'] },
  { name: 'Clinical Notes', href: '/clinical-notes', icon: FileText, roles: ['SUPER_ADMIN', 'ADMIN', 'DOCTOR', 'NURSE'] },
  { name: 'Medical Records', href: '/medical-records', icon: FileText, roles: ['SUPER_ADMIN', 'ADMIN', 'DOCTOR', 'NURSE'] },
  { name: 'Immunizations', href: '/immunizations', icon: Shield, roles: ['SUPER_ADMIN', 'ADMIN', 'DOCTOR', 'NURSE'] },
  { name: 'Referrals', href: '/referrals', icon: Send, roles: ['SUPER_ADMIN', 'ADMIN', 'DOCTOR', 'NURSE'] },
  { name: 'Telemedicine', href: '/telemedicine', icon: Video, roles: ['SUPER_ADMIN', 'ADMIN', 'DOCTOR', 'NURSE'] },
  { name: 'Family History', href: '/family-history', icon: UsersIcon, roles: ['SUPER_ADMIN', 'ADMIN', 'DOCTOR', 'NURSE'] },
  { name: 'Healthcare Providers', href: '/healthcare-providers', icon: Building, roles: ['SUPER_ADMIN', 'ADMIN'] },
  { name: 'Pharmacy', href: '/pharmacy', icon: Pill, roles: ['SUPER_ADMIN', 'ADMIN', 'PHARMACIST', 'DOCTOR'] },
  { name: 'Laboratory', href: '/laboratory', icon: FlaskConical, roles: ['SUPER_ADMIN', 'ADMIN', 'LAB_TECHNICIAN', 'DOCTOR'] },
  { name: 'Imaging', href: '/imaging', icon: Scan, roles: ['SUPER_ADMIN', 'ADMIN', 'DOCTOR'] },
  { name: 'Billing', href: '/billing', icon: CreditCard, roles: ['SUPER_ADMIN', 'ADMIN', 'BILLING_OFFICER', 'DOCTOR'] },
  { name: 'Inventory', href: '/inventory', icon: Package, roles: ['SUPER_ADMIN', 'ADMIN', 'INVENTORY_MANAGER'] },
  { name: 'Reports', href: '/reports', icon: BarChart3, roles: ['SUPER_ADMIN', 'ADMIN', 'DOCTOR'] },
  { name: 'Settings', href: '/settings', icon: Settings, roles: ['SUPER_ADMIN', 'ADMIN'] },
];

export function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);

  const filteredNavigation = navigation.filter((item) =>
    item.roles.includes('*') || (user && item.roles.includes(user.role))
  );

  const handleLogout = async () => {
    await logout();
    navigate('/login');
    setLogoutDialogOpen(false);
  };

  return (
    <div className="flex h-screen bg-background">
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 w-64 transform bg-card border-r transition-transform duration-200 ease-in-out lg:relative lg:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="flex h-full flex-col">
          <div className="flex h-16 items-center justify-between px-4 border-b lg:justify-center">
            <h1 className="text-xl font-bold text-primary">Healthcare</h1>
            <button
              className="lg:hidden p-2 rounded-md text-muted-foreground hover:bg-accent"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close sidebar"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="flex-1 space-y-1 p-4 overflow-y-auto" aria-label="Main navigation">
            {filteredNavigation.map((item) => (
              <NavLink
                key={item.name}
                to={item.href}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                  )
                }
                onClick={() => setSidebarOpen(false)}
              >
                <item.icon className="h-5 w-5" aria-hidden="true" />
                {item.name}
              </NavLink>
            ))}
          </nav>

          <div className="border-t p-4">
            <div className="flex items-center gap-3">
              <UserAvatar
                firstName={user?.firstName}
                lastName={user?.lastName}
                imageUrl={user?.avatarUrl}
                size="md"
              />
              <div className="flex-1 min-w-0">
                <p className="truncate text-sm font-medium">{user?.firstName} {user?.lastName}</p>
                <p className="truncate text-xs text-muted-foreground capitalize">{user?.role.toLowerCase().replace('_', ' ')}</p>
              </div>
            </div>
          </div>
        </div>
      </aside>

      <div className="flex flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-40 flex h-16 items-center gap-4 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 px-4 lg:px-6">
          <button
            className="lg:hidden p-2 rounded-md text-muted-foreground hover:bg-accent"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open sidebar"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="flex-1" />

          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" className="relative">
              <Bell className="h-5 w-5" />
              <span className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-destructive text-xs text-destructive-foreground">3</span>
            </Button>

            <div className="hidden sm:flex sm:items-center sm:gap-2">
              <UserAvatar
                firstName={user?.firstName}
                lastName={user?.lastName}
                imageUrl={user?.avatarUrl}
                size="sm"
              />
              <span className="text-sm font-medium">{user?.firstName} {user?.lastName}</span>
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 lg:p-6">
          <Outlet />
        </main>
      </div>

      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <Dialog open={logoutDialogOpen} onOpenChange={setLogoutDialogOpen}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Logout</DialogTitle>
            <DialogDescription>Are you sure you want to logout?</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLogoutDialogOpen(false)}>Cancel</Button>
            <Button variant="destructive" onClick={handleLogout}>Logout</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}