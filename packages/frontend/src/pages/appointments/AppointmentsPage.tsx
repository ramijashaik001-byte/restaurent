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
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { appointmentApi, doctorApi, patientApi } from '@/services/api';
import { toast } from '@/components/ui/toaster';
import {
  Search,
  Plus,
  Filter,
  Calendar,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Edit,
  Eye,
  CheckCircle,
  XCircle,
  Clock,
  UserPlus,
} from 'lucide-react';
import { formatDate, formatDateTime, getInitials, cn } from '@/utils/cn';
import { format } from 'date-fns';

const appointmentStatusOptions = [
  { value: '', label: 'All Status' },
  { value: 'SCHEDULED', label: 'Scheduled' },
  { value: 'CONFIRMED', label: 'Confirmed' },
  { value: 'CHECKED_IN', label: 'Checked In' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: 'NO_SHOW', label: 'No Show' },
  { value: 'RESCHEDULED', label: 'Rescheduled' },
];

const appointmentTypeOptions = [
  { value: '', label: 'All Types' },
  { value: 'CONSULTATION', label: 'Consultation' },
  { value: 'FOLLOW_UP', label: 'Follow-up' },
  { value: 'EMERGENCY', label: 'Emergency' },
  { value: 'TELEMEDICINE', label: 'Telemedicine' },
  { value: 'PROCEDURE', label: 'Procedure' },
  { value: 'SURGERY', label: 'Surgery' },
  { value: 'LAB_TEST', label: 'Lab Test' },
  { value: 'IMAGING', label: 'Imaging' },
  { value: 'VACCINATION', label: 'Vaccination' },
  { value: 'HEALTH_CHECKUP', label: 'Health Checkup' },
];

const createAppointmentSchema = z.object({
  patientId: z.string().uuid('Patient is required'),
  doctorId: z.string().uuid('Doctor is required'),
  type: z.enum(['CONSULTATION', 'FOLLOW_UP', 'EMERGENCY', 'TELEMEDICINE', 'PROCEDURE', 'SURGERY', 'LAB_TEST', 'IMAGING', 'VACCINATION', 'HEALTH_CHECKUP']),
  scheduledAt: z.string().min(1, 'Date and time is required'),
  duration: z.coerce.number().min(5).max(480).default(30),
  chiefComplaint: z.string().optional(),
  notes: z.string().optional(),
});

type CreateAppointmentForm = z.infer<typeof createAppointmentSchema>;

const statusColors: Record<string, 'default' | 'success' | 'warning' | 'destructive' | 'info' | 'secondary'> = {
  SCHEDULED: 'default',
  CONFIRMED: 'info',
  CHECKED_IN: 'warning',
  IN_PROGRESS: 'info',
  COMPLETED: 'success',
  CANCELLED: 'destructive',
  NO_SHOW: 'destructive',
  RESCHEDULED: 'warning',
};

const columns: Column<any>[] = [
  {
    key: 'appointment',
    header: 'Appointment',
    render: (row) => (
      <div>
        <p className="font-medium">{row.appointmentId}</p>
        <p className="text-sm text-muted-foreground">
          {row.patient?.user?.firstName} {row.patient?.user?.lastName} • Dr. {row.doctor?.user?.firstName} {row.doctor?.user?.lastName}
        </p>
      </div>
    ),
  },
  {
    key: 'dateTime',
    header: 'Date & Time',
    render: (row) => (
      <div className="text-sm">
        <p>{formatDateTime(row.scheduledAt)}</p>
        <p className="text-muted-foreground">{row.duration} min</p>
      </div>
    ),
  },
  {
    key: 'type',
    header: 'Type',
    render: (row) => <Badge variant="outline">{row.type}</Badge>,
  },
  {
    key: 'status',
    header: 'Status',
    render: (row) => <Badge variant={statusColors[row.status] || 'default'}>{row.status}</Badge>,
  },
  {
    key: 'actions',
    header: 'Actions',
    render: (row) => (
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" asChild>
          <a href={`/appointments/${row.id}`}>
            <Eye className="h-4 w-4" />
          </a>
        </Button>
        {row.status === 'SCHEDULED' || row.status === 'CONFIRMED' ? (
          <>
            <Button variant="ghost" size="icon" onClick={() => handleCheckIn(row.id)}>
              <CheckCircle className="h-4 w-4 text-green-600" />
            </Button>
            <Button variant="ghost" size="icon" onClick={() => handleCancel(row.id)}>
              <XCircle className="h-4 w-4 text-red-600" />
            </Button>
          </>
        ) : row.status === 'CHECKED_IN' ? (
          <Button variant="ghost" size="icon" onClick={() => handleComplete(row.id)}>
            <CheckCircle className="h-4 w-4 text-green-600" />
          </Button>
        ) : null}
      </div>
    ),
  },
];

let handleCheckIn: (id: string) => void;
let handleCancel: (id: string) => void;
let handleComplete: (id: string) => void;

export function AppointmentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [status, setStatus] = useState(searchParams.get('status') || '');
  const [type, setType] = useState(searchParams.get('type') || '');
  const [dateRange, setDateRange] = useState({ start: searchParams.get('startDate') || '', end: searchParams.get('endDate') || '' });
  const [page, setPage] = useState(Number(searchParams.get('page')) || 1);
  const [limit] = useState(20);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState(new Date());

  const { data, isLoading: loading } = useQuery({
    queryKey: ['appointments', page, limit, search, status, type, dateRange.start, dateRange.end],
    queryFn: () => appointmentApi.list({ page, limit, search, status, type, startDate: dateRange.start, endDate: dateRange.end }),
  });

  const { data: doctors } = useQuery({
    queryKey: ['doctors-list'],
    queryFn: () => doctorApi.list({ limit: 100, isAvailable: true }),
  });

  const { data: patients } = useQuery({
    queryKey: ['patients-list'],
    queryFn: () => patientApi.list({ limit: 100 }),
  });

  const checkInMutation = useMutation({
    mutationFn: (id: string) => appointmentApi.checkIn(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['appointments'] });
      toast({ title: 'Patient checked in', variant: 'success' });
    },
    onError: (error: any) => toast({ title: 'Check-in failed', description: error.message, variant: 'destructive' }),
  });

  const cancelMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => appointmentApi.cancel(id, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['appointments'] });
      toast({ title: 'Appointment cancelled', variant: 'success' });
    },
    onError: (error: any) => toast({ title: 'Cancellation failed', description: error.message, variant: 'destructive' }),
  });

  const completeMutation = useMutation({
    mutationFn: (id: string) => appointmentApi.complete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['appointments'] });
      toast({ title: 'Appointment completed', variant: 'success' });
    },
    onError: (error: any) => toast({ title: 'Completion failed', description: error.message, variant: 'destructive' }),
  });

  handleCheckIn = (id: string) => checkInMutation.mutate(id);
  handleCancel = (id: string) => {
    const reason = prompt('Cancellation reason:');
    if (reason) cancelMutation.mutate({ id, reason });
  };
  handleComplete = (id: string) => completeMutation.mutate(id);

  const { register, handleSubmit, formState: { errors }, reset, watch, setValue } = useForm<CreateAppointmentForm>({
    resolver: zodResolver(createAppointmentSchema),
    defaultValues: { type: 'CONSULTATION', duration: 30, scheduledAt: format(new Date(), "yyyy-MM-dd'T'HH:mm") },
  });

  const onCreateSubmit = (data: CreateAppointmentForm) => {
    // Would call API here
    console.log('Create appointment:', data);
    setCreateDialogOpen(false);
    reset();
  };

  const handleSearchChange = (value: string) => { setSearch(value); setPage(1); };
  const handleStatusChange = (value: string) => { setStatus(value); setPage(1); };
  const handleTypeChange = (value: string) => { setType(value); setPage(1); };
  const handleDateRangeChange = (start: string, end: string) => { setDateRange({ start, end }); setPage(1); };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Appointments</h1>
          <p className="text-muted-foreground">Manage patient appointments and schedules</p>
        </div>
        <Button onClick={() => setCreateDialogOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          New Appointment
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Filters</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search appointments..."
                value={search}
                onChange={(e) => handleSearchChange(e.target.value)}
                className="pl-10"
              />
            </div>
            <SelectField options={appointmentStatusOptions} value={status} onChange={handleStatusChange} placeholder="Status" className="w-full sm:w-36" />
            <SelectField options={appointmentTypeOptions} value={type} onChange={handleTypeChange} placeholder="Type" className="w-full sm:w-40" />
            <div className="flex gap-2">
              <Input type="date" value={dateRange.start} onChange={(e) => handleDateRangeChange(e.target.value, dateRange.end)} placeholder="From" className="w-full sm:w-36" />
              <Input type="date" value={dateRange.end} onChange={(e) => handleDateRangeChange(dateRange.start, e.target.value)} placeholder="To" className="w-full sm:w-36" />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex items-center gap-4 p-4 border-b">
                  <Skeleton className="h-10 w-10 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : data ? (
            <>
              <DataTable
                columns={columns}
                data={data.data.appointments}
                keyExtractor={(row) => row.id}
                isLoading={loading}
                emptyMessage="No appointments found"
                hoverable
              />
              <div className="border-t px-4 py-3 flex items-center justify-between">
                <p className="text-sm text-muted-foreground">
                  Showing {(page - 1) * limit + 1} to {Math.min(page * limit, data.data.pagination.total)} of {data.data.pagination.total} appointments
                </p>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page === 1}>
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={page >= data.data.pagination.totalPages}>
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          ) : null}
        </CardContent>
      </Card>

      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>Schedule New Appointment</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit(onCreateSubmit)} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="patientId">Patient *</Label>
                <SelectField
                  id="patientId"
                  options={patients?.data?.patients?.map((p: any) => ({
                    value: p.id,
                    label: `${p.user?.firstName} ${p.user?.lastName} (${p.patientId})`,
                  })) || []}
                  placeholder="Select patient"
                  error={errors.patientId?.message}
                  {...register('patientId')}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="doctorId">Doctor *</Label>
                <SelectField
                  id="doctorId"
                  options={doctors?.data?.doctors?.map((d: any) => ({
                    value: d.id,
                    label: `Dr. ${d.user?.firstName} ${d.user?.lastName} - ${d.specialization}`,
                  })) || []}
                  placeholder="Select doctor"
                  error={errors.doctorId?.message}
                  {...register('doctorId')}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="type">Appointment Type *</Label>
                <SelectField
                  id="type"
                  options={[
                    { value: 'CONSULTATION', label: 'Consultation' },
                    { value: 'FOLLOW_UP', label: 'Follow-up' },
                    { value: 'EMERGENCY', label: 'Emergency' },
                    { value: 'TELEMEDICINE', label: 'Telemedicine' },
                    { value: 'PROCEDURE', label: 'Procedure' },
                    { value: 'SURGERY', label: 'Surgery' },
                    { value: 'LAB_TEST', label: 'Lab Test' },
                    { value: 'IMAGING', label: 'Imaging' },
                    { value: 'VACCINATION', label: 'Vaccination' },
                    { value: 'HEALTH_CHECKUP', label: 'Health Checkup' },
                  ]}
                  error={errors.type?.message}
                  {...register('type')}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="duration">Duration (minutes) *</Label>
                <Input id="duration" type="number" min="5" max="480" error={errors.duration?.message} {...register('duration', { valueAsNumber: true })} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="scheduledAt">Date & Time *</Label>
              <Input id="scheduledAt" type="datetime-local" error={errors.scheduledAt?.message} {...register('scheduledAt')} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="chiefComplaint">Chief Complaint</Label>
              <Input id="chiefComplaint" {...register('chiefComplaint')} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="notes">Notes</Label>
              <textarea id="notes" rows={3} className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm" {...register('notes')} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateDialogOpen(false)}>Cancel</Button>
              <Button type="submit">Schedule Appointment</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}