import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SelectField } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { DataTable, Column } from '@/components/ui/table';
import { LoadingSpinner, Skeleton } from '@/components/ui/loading-spinner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useForm } from 'react-hook_form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { telemedicineApi, doctorApi, appointmentApi } from '@/services/api';
import { toast } from '@/components/ui/toaster';
import {
  Search,
  Plus,
  Filter,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Edit,
  Eye,
  Video,
  Play,
  CheckCircle,
  XCircle,
  Calendar,
  Clock,
  AlertCircle,
  Monitor,
  Mic,
  MessageSquare,
  ExternalLink,
} from 'lucide-react';
import { formatDate, formatDateTime, cn } from '@/utils/cn';

const sessionTypeOptions = [
  { value: '', label: 'All Types' },
  { value: 'VIDEO', label: 'Video' },
  { value: 'AUDIO', label: 'Audio' },
  { value: 'CHAT', label: 'Chat' },
];

const sessionStatusOptions = [
  { value: '', label: 'All Status' },
  { value: 'SCHEDULED', label: 'Scheduled' },
  { value: 'WAITING', label: 'Waiting' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: 'NO_SHOW', label: 'No Show' },
  { value: 'TECHNICAL_ISSUE', label: 'Technical Issue' },
];

const telemedicineTabs = [
  { value: 'all', label: 'All Sessions', icon: Video },
  { value: 'today', label: 'Today', icon: Calendar },
  { value: 'upcoming', label: 'Upcoming', icon: Clock },
];

const sessionColumns: Column<any>[] = [
  {
    key: 'session',
    header: 'Session',
    render: (row) => (
      <div>
        <p className="font-medium">{row.appointment?.appointmentId || 'N/A'}</p>
        <p className="text-sm text-muted-foreground">
          {row.patient?.user?.firstName} {row.patient?.user?.lastName}
        </p>
      </div>
    ),
  },
  {
    key: 'provider',
    header: 'Provider',
    render: (row) => <p className="text-sm">Dr. {row.provider?.user?.firstName} {row.provider?.user?.lastName}</p>,
  },
  {
    key: 'type',
    header: 'Type',
    render: (row) => {
      const icons: Record<string, any> = { VIDEO: Video, AUDIO: Mic, CHAT: MessageSquare };
      const Icon = icons[row.sessionType] || Video;
      return (
        <Badge variant="outline" className="gap-1">
          <Icon className="h-3 w-3" />
          {row.sessionType}
        </Badge>
      );
    },
  },
  {
    key: 'dateTime',
    header: 'Scheduled',
    render: (row) => formatDateTime(row.scheduledAt),
  },
  {
    key: 'duration',
    header: 'Duration',
    render: (row) => `${row.duration} min`,
  },
  {
    key: 'status',
    header: 'Status',
    render: (row) => {
      const statusColors: Record<string, any> = {
        SCHEDULED: 'default',
        WAITING: 'warning',
        IN_PROGRESS: 'info',
        COMPLETED: 'success',
        CANCELLED: 'destructive',
        NO_SHOW: 'destructive',
        TECHNICAL_ISSUE: 'destructive',
      };
      return <Badge variant={statusColors[row.status] || 'default'}>{row.status}</Badge>;
    },
  },
  {
    key: 'actions',
    header: 'Actions',
    render: (row) => (
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" asChild>
          <a href={`/telemedicine/${row.id}`}>
            <Eye className="h-4 w-4" />
          </a>
        </Button>
        {row.meetingUrl && (
          <Button variant="ghost" size="icon" asChild>
            <a href={row.meetingUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="h-4 w-4" />
            </a>
          </Button>
        )}
        {row.status === 'SCHEDULED' && (
          <>
            <Button variant="ghost" size="icon" onClick={() => handleStart(row.id)}>
              <Play className="h-4 w-4 text-green-600" />
            </Button>
            <Button variant="ghost" size="icon" onClick={() => handleCancel(row.id)}>
              <XCircle className="h-4 w-4 text-red-600" />
            </Button>
          </>
        )}
        {row.status === 'IN_PROGRESS' && (
          <Button variant="ghost" size="icon" onClick={() => handleEnd(row.id)}>
            <CheckCircle className="h-4 w-4 text-green-600" />
          </Button>
        )}
      </div>
    ),
  },
];

let handleStart: (id: string) => void;
let handleEnd: (id: string) => void;
let handleCancel: (id: string) => void;

export function TelemedicinePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('all');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [sessionType, setSessionType] = useState('');
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);

  const { data: sessions, isLoading: loading } = useQuery({
    queryKey: ['telemedicine', activeTab, page, limit, search, status, sessionType],
    queryFn: () => {
      if (activeTab === 'today') return telemedicineApi.getToday({ page, limit, search, status });
      if (activeTab === 'upcoming') return telemedicineApi.getUpcoming({ page, limit, search, status, days: 30 });
      return telemedicineApi.list({ page, limit, search, status, sessionType });
    },
  );

  const { data: doctors } = useQuery({
    queryKey: ['doctors-list'],
    queryFn: () => doctorApi.list({ limit: 100, isAvailable: true }),
  });

  const { data: appointments } = useQuery({
    queryKey: ['appointments-list'],
    queryFn: () => appointmentApi.list({ limit: 100, type: 'TELEMEDICINE', status: 'SCHEDULED' }),
  });

  const { data: stats } = useQuery({
    queryKey: ['telemedicine-stats'],
    queryFn: () => telemedicineApi.getStats(),
  });

  const startMutation = useMutation({
    mutationFn: (id: string) => telemedicineApi.start(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['telemedicine'] });
      toast({ title: 'Session started', variant: 'success' });
    },
    onError: (error: any) => toast({ title: 'Failed to start', description: error.message, variant: 'destructive' }),
  });

  const endMutation = useMutation({
    mutationFn: (id: string) => telemedicineApi.end(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['telemedicine'] });
      toast({ title: 'Session ended', variant: 'success' });
    },
    onError: (error: any) => toast({ title: 'Failed to end', description: error.message, variant: 'destructive' }),
  });

  const cancelMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => telemedicineApi.cancel(id, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['telemedicine'] });
      toast({ title: 'Session cancelled', variant: 'success' });
    },
    onError: (error: any) => toast({ title: 'Cancellation failed', description: error.message, variant: 'destructive' }),
  });

  const createMutation = useMutation({
    mutationFn: (data: any) => telemedicineApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['telemedicine'] });
      toast({ title: 'Session scheduled', variant: 'success' });
      setCreateDialogOpen(false);
    },
    onError: (error: any) => toast({ title: 'Failed to schedule', description: error.message, variant: 'destructive' }),
  });

  handleStart = (id: string) => startMutation.mutate(id);
  handleEnd = (id: string) => endMutation.mutate(id);
  handleCancel = (id: string) => {
    const reason = prompt('Cancellation reason:');
    if (reason) cancelMutation.mutate({ id, reason });
  };

  const { register, handleSubmit, formState: { errors }, reset, watch, setValue } = useForm({
    resolver: zodResolver(z.object({
      appointmentId: z.string().uuid('Appointment is required'),
      patientId: z.string().uuid('Patient is required'),
      providerId: z.string().uuid('Provider is required'),
      sessionType: z.enum(['VIDEO', 'AUDIO', 'CHAT']).default('VIDEO'),
      scheduledAt: z.string().min(1, 'Date and time is required'),
      duration: z.coerce.number().min(5).max(120).default(30),
      meetingUrl: z.string().url().optional().or(z.literal('')),
      meetingId: z.string().optional(),
      meetingPassword: z.string().optional(),
      notes: z.string().optional(),
    })),
  });

  const onCreateSubmit = (data: any) => {
    createMutation.mutate({
      ...data,
      meetingUrl: data.meetingUrl || undefined,
    });
    reset();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Telemedicine</h1>
          <p className="text-muted-foreground">Manage virtual consultations and telehealth sessions</p>
        </div>
        <Button onClick={() => setCreateDialogOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Schedule Session
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Total Sessions</p><p className="text-2xl font-bold">{stats?.data?.totalSessions || 0}</p></div><div className="h-12 w-12 rounded-lg bg-blue-100 flex items-center justify-center"><Video className="h-6 w-6 text-blue-600" /></div></div></CardContent></Card>
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Today</p><p className="text-2xl font-bold">{stats?.data?.todaySessions || 0}</p></div><div className="h-12 w-12 rounded-lg bg-green-100 flex items-center justify-center"><Calendar className="h-6 w-6 text-green-600" /></div></div></CardContent></Card>
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">This Week</p><p className="text-2xl font-bold">{stats?.data?.thisWeekSessions || 0}</p></div><div className="h-12 w-12 rounded-lg bg-purple-100 flex items-center justify-center"><Clock className="h-6 w-6 text-purple-600" /></div></div></CardContent></Card>
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">This Month</p><p className="text-2xl font-bold">{stats?.data?.thisMonthSessions || 0}</p></div><div className="h-12 w-12 rounded-lg bg-orange-100 flex items-center justify-center"><Video className="h-6 w-6 text-orange-600" /></div></div></CardContent></Card>
      </div>

      <Tabs defaultValue={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-3">
          {telemedicineTabs.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value} className="gap-2">
              <tab.icon className="h-4 w-4" />
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="all">
          <div className="space-y-4">
            <div className="flex gap-4">
              <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" /><Input placeholder="Search sessions..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" /></div>
              <SelectField options={sessionStatusOptions} value={status} onChange={(e) => setStatus(e.target.value)} placeholder="Status" className="w-full sm:w-36" />
              <SelectField options={sessionTypeOptions} value={sessionType} onChange={(e) => setSessionType(e.target.value)} placeholder="Type" className="w-full sm:w-36" />
            </div>
            <Card><CardContent className="p-0">
              {loading ? (<div className="p-4">{Array.from({ length: 5 }).map((_, i) => (<div key={i} className="flex items-center gap-4 p-4 border-b"><Skeleton className="h-10 w-10 rounded" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div></div>))}</div>) : sessions ? (
                <>
                  <DataTable columns={sessionColumns} data={sessions.data.sessions} keyExtractor={(row) => row.id} isLoading={loading} emptyMessage="No telemedicine sessions found" />
                  <div className="border-t px-4 py-3 flex items-center justify-between"><p className="text-sm text-muted-foreground">Showing {(page - 1) * limit + 1} to {Math.min(page * limit, sessions.data.pagination.total)} of {sessions.data.pagination.total}</p><div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={page >= sessions.data.pagination.totalPages}><ChevronRight className="h-4 w-4" /></Button></div></div>
                </>
              ) : null}
            </CardContent></Card>
        </TabsContent>

        <TabsContent value="today">
          <Card><CardContent className="p-0">
            {loading ? (<div className="p-4">{Array.from({ length: 5 }).map((_, i) => (<div key={i} className="flex items-center gap-4 p-4 border-b"><Skeleton className="h-10 w-10 rounded" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div></div>))}</div>) : sessions ? (
              <>
                <DataTable columns={sessionColumns} data={sessions.data.sessions} keyExtractor={(row) => row.id} isLoading={loading} emptyMessage="No sessions today" />
              </>
            ) : null}
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="upcoming">
          <div className="space-y-4">
            <div className="flex gap-4">
              <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" /><Input placeholder="Search upcoming..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" /></div>
              <SelectField options={sessionStatusOptions} value={status} onChange={(e) => setStatus(e.target.value)} placeholder="Status" className="w-full sm:w-36" />
            </div>
            <Card><CardContent className="p-0">
              {loading ? (<div className="p-4">{Array.from({ length: 5 }).map((_, i) => (<div key={i} className="flex items-center gap-4 p-4 border-b"><Skeleton className="h-10 w-10 rounded" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div></div>))}</div>) : sessions ? (
                <>
                  <DataTable columns={sessionColumns} data={sessions.data.sessions} keyExtractor={(row) => row.id} isLoading={loading} emptyMessage="No upcoming sessions" />
                  <div className="border-t px-4 py-3 flex items-center justify-between"><p className="text-sm text-muted-foreground">Showing {(page - 1) * limit + 1} to {Math.min(page * limit, sessions.data.pagination.total)} of {sessions.data.pagination.total}</p><div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={page >= sessions.data.pagination.totalPages}><ChevronRight className="h-4 w-4" /></Button></div></div>
                </>
              ) : null}
            </CardContent></Card>
        </TabsContent>
      </Tabs>

      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent size="lg">
          <DialogHeader><DialogTitle>Schedule Telemedicine Session</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmit(onCreateSubmit)} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="appointmentId">Appointment *</Label>
                <SelectField
                  id="appointmentId"
                  options={appointments?.data?.appointments?.map((a: any) => ({
                    value: a.id,
                    label: `${a.appointmentId} - ${a.patient?.user?.firstName} ${a.patient?.user?.lastName}`,
                  })) || []}
                  placeholder="Select telemedicine appointment"
                  error={errors.appointmentId?.message}
                  {...register('appointmentId')}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="patientId">Patient *</Label>
                <SelectField
                  id="patientId"
                  options={[]} // Would be populated from appointment
                  placeholder="Select patient"
                  error={errors.patientId?.message}
                  {...register('patientId')}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="providerId">Provider *</Label>
                <SelectField
                  id="providerId"
                  options={doctors?.data?.doctors?.map((d: any) => ({
                    value: d.id,
                    label: `Dr. ${d.user?.firstName} ${d.user?.lastName} - ${d.specialization}`,
                  })) || []}
                  placeholder="Select provider"
                  error={errors.providerId?.message}
                  {...register('providerId')}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="sessionType">Session Type *</Label>
                <SelectField
                  id="sessionType"
                  options={[
                    { value: 'VIDEO', label: 'Video Call' },
                    { value: 'AUDIO', label: 'Audio Call' },
                    { value: 'CHAT', label: 'Chat' },
                  ]}
                  error={errors.sessionType?.message}
                  {...register('sessionType')}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="scheduledAt">Scheduled Date & Time *</Label>
                <Input id="scheduledAt" type="datetime-local" error={errors.scheduledAt?.message} {...register('scheduledAt')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="duration">Duration (minutes) *</Label>
                <Input id="duration" type="number" min="5" max="120" error={errors.duration?.message} {...register('duration', { valueAsNumber: true })} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="meetingUrl">Meeting URL</Label>
              <Input id="meetingUrl" type="url" placeholder="https://meet.example.com/..." {...register('meetingUrl')} />
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="meetingId">Meeting ID</Label>
                <Input id="meetingId" {...register('meetingId')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="meetingPassword">Meeting Password</Label>
                <Input id="meetingPassword" type="password" {...register('meetingPassword')} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="notes">Notes</Label>
              <textarea id="notes" rows={3} className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm" {...register('notes')} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateDialogOpen(false)}>Cancel</Button>
              <Button type="submit">Schedule Session</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

import { ChevronLeft, ChevronRight, Search, Plus, Video, Calendar, Clock, Play, CheckCircle, XCircle, ExternalLink, Video, Monitor, Mic, MessageSquare } from 'lucide-react';
import { useForm, watch, setValue } from 'react-hook_form';