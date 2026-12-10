import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { LoadingSpinner, Skeleton } from '@/components/ui/loading-spinner';
import {
  Users,
  Calendar,
  Bed,
  CreditCard,
  TrendingUp,
  ArrowUpRight,
  ArrowDownRight,
  Stethoscope,
  Pill,
  FlaskConical,
} from 'lucide-react';
import { formatCurrency } from '@/utils/cn';
import { reportApi } from '@/services/api';
import { useAuth } from '@/hooks/useAuth';
import { cn } from '@/utils/cn';

const statCards = [
  { name: 'Total Patients', key: 'totalPatients', icon: Users, color: 'text-blue-500', bg: 'bg-blue-50 dark:bg-blue-900/20' },
  { name: 'Today\'s Appointments', key: 'todayAppointments', icon: Calendar, color: 'text-green-500', bg: 'bg-green-50 dark:bg-green-900/20' },
  { name: 'Admitted Patients', key: 'admittedPatients', icon: Bed, color: 'text-orange-500', bg: 'bg-orange-50 dark:bg-orange-900/20' },
  { name: 'Revenue This Month', key: 'monthlyRevenue', icon: CreditCard, color: 'text-purple-500', bg: 'bg-purple-50 dark:bg-purple-900/20', isCurrency: true },
];

const quickActions = [
  { name: 'New Patient', href: '/patients/new', icon: Users, color: 'bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400' },
  { name: 'Schedule Appointment', href: '/appointments/new', icon: Calendar, color: 'bg-green-100 text-green-600 dark:bg-green-900/30 dark:text-green-400' },
  { name: 'Admit Patient', href: '/admissions/new', icon: Bed, color: 'bg-orange-100 text-orange-600 dark:bg-orange-900/30 dark:text-orange-400' },
  { name: 'Create Prescription', href: '/pharmacy/prescriptions/new', icon: Pill, color: 'bg-purple-100 text-purple-600 dark:bg-purple-900/30 dark:text-purple-400' },
  { name: 'Lab Order', href: '/laboratory/orders/new', icon: FlaskConical, color: 'bg-cyan-100 text-cyan-600 dark:bg-cyan-900/30 dark:text-cyan-400' },
  { name: 'Generate Bill', href: '/billing/new', icon: CreditCard, color: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400' },
];

export function DashboardPage() {
  const { user } = useAuth();

  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ['dashboard-stats'],
    queryFn: () => reportApi.getDashboardStats(),
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-muted-foreground">
            Welcome back, {user?.firstName}! Here's an overview of your hospital.
          </p>
        </div>
        <Button>
          <span className="mr-2">+</span> Quick Action
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {statCards.map((stat) => (
          <Card key={stat.key}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">{stat.name}</CardTitle>
              <div className={cn('h-12 w-12 rounded-lg flex items-center justify-center', stat.bg)}>
                <stat.icon className={cn('h-6 w-6', stat.color)} aria-hidden="true" />
              </div>
            </CardHeader>
            <CardContent>
              {statsLoading ? (
                <Skeleton className="h-8 w-24" />
              ) : (
                <div className="text-2xl font-bold">
                  {stat.isCurrency
                    ? formatCurrency(stats?.data?.[stat.key] || 0)
                    : stats?.data?.[stat.key] || 0}
                </div>
              )}
              <p className="text-xs text-muted-foreground">
                <span className="text-green-500">+12%</span> vs last month
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7">
        {quickActions.map((action) => (
          <Button
            key={action.name}
            variant="outline"
            className={cn('h-24 flex-col gap-2', action.color)}
            asChild
          >
            <a href={action.href}>
              <div className={cn('h-12 w-12 rounded-lg flex items-center justify-center', action.color)}>
                <action.icon className="h-6 w-6" aria-hidden="true" />
              </div>
              <span className="text-sm font-medium text-center">{action.name}</span>
            </a>
          </Button>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              Recent Activity
              <Badge variant="outline">Live</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {statsLoading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="flex items-center gap-4">
                    <Skeleton className="h-10 w-10 rounded-full" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="h-3 w-1/2" />
                    </div>
                  </div>
                ))
              ) : (
                [
                  { type: 'admission', patient: 'John Doe', time: '2 min ago', icon: Bed, color: 'text-orange-500' },
                  { type: 'appointment', patient: 'Jane Smith', time: '15 min ago', icon: Calendar, color: 'text-green-500' },
                  { type: 'payment', patient: 'Robert Johnson', amount: '$250', time: '1 hour ago', icon: CreditCard, color: 'text-purple-500' },
                  { type: 'lab_result', patient: 'Emily Davis', time: '2 hours ago', icon: FlaskConical, color: 'text-cyan-500' },
                  { type: 'prescription', patient: 'Michael Wilson', time: '3 hours ago', icon: Pill, color: 'text-purple-500' },
                ].map((activity, i) => (
                  <div key={i} className="flex items-center gap-4">
                    <div className={cn('h-10 w-10 rounded-full flex items-center justify-center bg-muted', activity.color)}>
                      <activity.icon className="h-5 w-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">
                        {activity.type === 'admission' && `New admission: ${activity.patient}`}
                        {activity.type === 'appointment' && `Appointment: ${activity.patient}`}
                        {activity.type === 'payment' && `Payment received: ${activity.patient}`}
                        {activity.type === 'lab_result' && `Lab result ready: ${activity.patient}`}
                        {activity.type === 'prescription' && `Prescription: ${activity.patient}`}
                      </p>
                      <p className="text-xs text-muted-foreground">{activity.time}</p>
                    </div>
                    {activity.amount && <span className="text-sm font-medium text-green-600">{activity.amount}</span>}
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Department Overview</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {statsLoading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <Skeleton className="h-8 w-8 rounded" />
                      <div>
                        <Skeleton className="h-4 w-24" />
                        <Skeleton className="h-3 w-16" />
                      </div>
                    </div>
                    <Skeleton className="h-6 w-16" />
                  </div>
                ))
              ) : (
                [
                  { name: 'Cardiology', patients: 45, doctors: 8, occupancy: 78, color: 'text-red-500' },
                  { name: 'Neurology', patients: 32, doctors: 6, occupancy: 65, color: 'text-blue-500' },
                  { name: 'Orthopedics', patients: 28, doctors: 5, occupancy: 72, color: 'text-green-500' },
                  { name: 'Pediatrics', patients: 38, doctors: 7, occupancy: 85, color: 'text-yellow-500' },
                ].map((dept, i) => (
                  <div key={i} className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className={cn('h-8 w-8 rounded-full flex items-center justify-center', dept.color.replace('text', 'bg').replace('500', '100'))}>
                        <Stethoscope className={cn('h-4 w-4', dept.color)} />
                      </div>
                      <div>
                        <p className="text-sm font-medium">{dept.name}</p>
                        <p className="text-xs text-muted-foreground">{dept.doctors} doctors • {dept.patients} patients</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-medium">{dept.occupancy}%</p>
                      <p className="text-xs text-muted-foreground">Occupancy</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="md:col-span-2 lg:col-span-3">
          <CardHeader>
            <CardTitle>Revenue Overview</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64 flex items-end justify-center gap-4 px-2">
              {statsLoading ? (
                Array.from({ length: 7 }).map((_, i) => (
                  <Skeleton key={i} className="flex-1 max-w-20 rounded-t" />
                ))
              ) : (
                [
                  { day: 'Mon', revenue: 45000 },
                  { day: 'Tue', revenue: 52000 },
                  { day: 'Wed', revenue: 48000 },
                  { day: 'Thu', revenue: 61000 },
                  { day: 'Fri', revenue: 55000 },
                  { day: 'Sat', revenue: 38000 },
                  { day: 'Sun', revenue: 22000 },
                ].map((data, i) => (
                  <div key={i} className="flex flex-col items-center flex-1">
                    <div
                      className="w-full bg-primary rounded-t transition-all hover:bg-primary/80"
                      style={{ height: `${(data.revenue / 61000) * 100}%`, minHeight: '20px' }}
                    />
                    <span className="text-xs text-muted-foreground mt-2">{data.day}</span>
                    <span className="text-xs font-medium">{formatCurrency(data.revenue)}</span>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}