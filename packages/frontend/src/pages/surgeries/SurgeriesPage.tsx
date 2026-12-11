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
import { surgeryApi, doctorApi, admissionApi, patientApi } from '@/services/api';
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
  Scalpel,
  Play,
  CheckCircle,
  XCircle,
  Calendar,
  Clock,
  AlertTriangle,
} from 'lucide-react';
import { formatDate, formatDateTime, cn } from '@/utils/cn';

const surgeryStatusOptions = [
  { value: '', label: 'All Status' },
  { value: 'SCHEDULED', label: 'Scheduled' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: 'POSTPONED', label: 'Postponed' },
];

const surgeryTabs = [
  { value: 'scheduled', label: 'Scheduled', icon: Calendar },
  { value: 'today', label: 'Today', icon: Clock },
  { value: 'upcoming', label: 'Upcoming', icon: Calendar },
];

const surgeryColumns: Column<any>[] = [
  {
    key: 'surgery',
    header: 'Surgery',
    render: (row) => (
      <div>
        <p className="font-medium">{row.surgeryId}</p>
        <p className="text-sm text-muted-foreground">{row.name}</p>
      </div>
    ),
  },
  {
    key: 'patient',
    header: 'Patient',
    render: (row) => (
      <p className="text-sm">{row.patient?.user?.firstName} {row.patient?.user?.lastName} ({row.patient?.patientId})</p>
    ),
  },
  {
    key: 'surgeon',
    header: 'Surgeon',
    render: (row) => <p className="text-sm">Dr. {row.primarySurgeon?.user?.firstName} {row.primarySurgeon?.user?.lastName}</p>,
  },
  {
    key: 'dateTime',
    header: 'Date & Time',
    render: (row) => <p className="text-sm">{formatDateTime(row.scheduledAt)}</p>,
  },
  {
    key: 'type',
    header: 'Type',
    render: (row) => <Badge variant="outline">{row.type}</Badge>,
  },
  {
    key: 'status',
    header: 'Status',
    render: (row) => {
      const statusColors: Record<string, any> = {
        SCHEDULED: 'default',
        IN_PROGRESS: 'warning',
        COMPLETED: 'success',
        CANCELLED: 'destructive',
        POSTPONED: 'secondary',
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
          <a href={`/surgeries/${row.id}`}>
            <Eye className="h-4 w-4" />
          </a>
        </Button>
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
          <Button variant="ghost" size="icon" onClick={() => handleComplete(row.id)}>
            <CheckCircle className="h-4 w-4 text-green-600" />
          </Button>
        )}
      </div>
    ),
  },
];

let handleStart: (id: string) => void;
let handleComplete: (id: string) => void;
let handleCancel: (id: string) => void;

export function SurgeriesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('scheduled');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [completeDialogOpen, setCompleteDialogOpen] = useState(false);
  const [completingSurgeryId, setCompletingSurgeryId] = useState<string | null>(null);

  const { data: surgeries, isLoading: loading } = useQuery({
    queryKey: ['surgeries', activeTab, page, limit, search, status],
    queryFn: () => {
      if (activeTab === 'today') return surgeryApi.getToday({ page, limit, search, status });
      if (activeTab === 'upcoming') return surgeryApi.getUpcoming({ page, limit, search, status, days: 30 });
      return surgeryApi.list({ page, limit, search, status });
    },
  });

  const { data: doctors } = useQuery({
    queryKey: ['doctors-list'],
    queryFn: () => doctorApi.list({ limit: 100, isAvailable: true }),
  });

  const { data: patients } = useQuery({
    queryKey: ['patients-list'],
    queryFn: () => patientApi.list({ limit: 100 }),
  });

  const { data: admissions } = useQuery({
    queryKey: ['admissions-list'],
    queryFn: () => admissionApi.list({ limit: 100, status: 'INPATIENT' }),
  });

  const startMutation = useMutation({
    mutationFn: (id: string) => surgeryApi.start(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['surgeries'] });
      toast({ title: 'Surgery started', variant: 'success' });
    },
    onError: (error: any) => toast({ title: 'Failed to start', description: error.message, variant: 'destructive' }),
  });

  const completeMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => surgeryApi.complete(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['surgeries'] });
      toast({ title: 'Surgery completed', variant: 'success' });
      setCompleteDialogOpen(false);
      setCompletingSurgeryId(null);
    },
    onError: (error: any) => toast({ title: 'Failed to complete', description: error.message, variant: 'destructive' }),
  });

  const cancelMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => surgeryApi.cancel(id, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['surgeries'] });
      toast({ title: 'Surgery cancelled', variant: 'success' });
    },
    onError: (error: any) => toast({ title: 'Cancellation failed', description: error.message, variant: 'destructive' }),
  });

  const createMutation = useMutation({
    mutationFn: (data: any) => surgeryApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['surgeries'] });
      toast({ title: 'Surgery scheduled', variant: 'success' });
      setCreateDialogOpen(false);
    },
    onError: (error: any) => toast({ title: 'Failed to schedule', description: error.message, variant: 'destructive' }),
  });

  handleStart = (id: string) => startMutation.mutate(id);
  handleComplete = (id: string) => {
    setCompletingSurgeryId(id);
    setCompleteDialogOpen(true);
  };
  handleCancel = (id: string) => {
    const reason = prompt('Cancellation reason:');
    if (reason) cancelMutation.mutate({ id, reason });
  };

  const { register, handleSubmit, formState: { errors }, reset, watch, setValue } = useForm({
    resolver: zodResolver(z.object({
      admissionId: z.string().uuid('Admission is required'),
      patientId: z.string().uuid('Patient is required'),
      primarySurgeonId: z.string().uuid('Primary surgeon is required'),
      assistantSurgeonId: z.string().uuid().optional(),
      anesthesiologistId: z.string().uuid().optional(),
      name: z.string().min(1, 'Surgery name is required'),
      type: z.string().min(1, 'Type is required'),
      description: z.string().optional(),
      scheduledAt: z.string().min(1, 'Date and time is required'),
      preoperativeDiagnosis: z.string().optional(),
      icd10Codes: z.array(z.string()).default([]),
    })),
  });

  const onCreateSubmit = (data: any) => {
    createMutation.mutate(data);
    reset();
  };

  const { register: registerComplete, handleSubmit: handleSubmitComplete, formState: { errors: completeErrors }, reset: resetComplete } = useForm({
    resolver: zodResolver(z.object({
      postoperativeDiagnosis: z.string().optional(),
      procedureNotes: z.string().optional(),
      complications: z.string().optional(),
      icd10Codes: z.array(z.string()).default([]),
    })),
  });

  const onCompleteSubmit = (data: any) => {
    if (completingSurgeryId) {
      completeMutation.mutate({ id: completingSurgeryId, data: { ...data, endedAt: new Date().toISOString() } });
      resetComplete();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Surgeries</h1>
          <p className="text-muted-foreground">Manage surgical procedures and operating room schedules</p>
        </div>
        <Button onClick={() => setCreateDialogOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Schedule Surgery
        </Button>
      </div>

      <Tabs defaultValue={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-3">
          {surgeryTabs.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value} className="gap-2">
              <tab.icon className="h-4 w-4" />
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="scheduled">
          <div className="space-y-4">
            <div className="flex gap-4">
              <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" /><Input placeholder="Search surgeries..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" /></div>
              <SelectField options={surgeryStatusOptions} value={status} onChange={(e) => setStatus(e.target.value)} placeholder="Status" className="w-full sm:w-36" />
            </div>
            <Card><CardContent className="p-0">
              {loading ? (<div className="p-4">{Array.from({ length: 5 }).map((_, i) => (<div key={i} className="flex items-center gap-4 p-4 border-b"><Skeleton className="h-10 w-10 rounded" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div></div>))}</div>) : surgeries ? (
                <>
                  <DataTable columns={surgeryColumns} data={surgeries.data.surgeries} keyExtractor={(row) => row.id} isLoading={loading} emptyMessage="No surgeries found" />
                  <div className="border-t px-4 py-3 flex items-center justify-between"><p className="text-sm text-muted-foreground">Showing {(page - 1) * limit + 1} to {Math.min(page * limit, surgeries.data.pagination.total)} of {surgeries.data.pagination.total}</p><div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={page >= surgeries.data.pagination.totalPages}><ChevronRight className="h-4 w-4" /></Button></div></div>
                </>
              ) : null}
            </CardContent></Card>
        </TabsContent>

        <TabsContent value="today">
          <Card><CardContent className="p-0">
            {loading ? (<div className="p-4">{Array.from({ length: 5 }).map((_, i) => (<div key={i} className="flex items-center gap-4 p-4 border-b"><Skeleton className="h-10 w-10 rounded" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div></div>))}</div>) : surgeries ? (
              <>
                <DataTable columns={surgeryColumns} data={surgeries.data.surgeries} keyExtractor={(row) => row.id} isLoading={loading} emptyMessage="No surgeries scheduled for today" />
              </>
            ) : null}
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="upcoming">
          <div className="space-y-4">
            <div className="flex gap-4">
              <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" /><Input placeholder="Search upcoming..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" /></div>
              <SelectField options={surgeryStatusOptions} value={status} onChange={(e) => setStatus(e.target.value)} placeholder="Status" className="w-full sm:w-36" />
            </div>
            <Card><CardContent className="p-0">
              {loading ? (<div className="p-4">{Array.from({ length: 5 }).map((_, i) => (<div key={i} className="flex items-center gap-4 p-4 border-b"><Skeleton className="h-10 w-10 rounded" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div></div>))}</div>) : surgeries ? (
                <>
                  <DataTable columns={surgeryColumns} data={surgeries.data.surgeries} keyExtractor={(row) => row.id} isLoading={loading} emptyMessage="No upcoming surgeries" />
                  <div className="border-t px-4 py-3 flex items-center justify-between"><p className="text-sm text-muted-foreground">Showing {(page - 1) * limit + 1} to {Math.min(page * limit, surgeries.data.pagination.total)} of {surgeries.data.pagination.total}</p><div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={page >= surgeries.data.pagination.totalPages}><ChevronRight className="h-4 w-4" /></Button></div></div>
                </>
              ) : null}
            </CardContent></Card>
        </TabsContent>
      </Tabs>

      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent size="lg">
          <DialogHeader><DialogTitle>Schedule New Surgery</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmit(onCreateSubmit)} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="admissionId">Admission *</Label>
                <SelectField
                  id="admissionId"
                  options={admissions?.data?.admissions?.map((a: any) => ({
                    value: a.id,
                    label: `${a.admissionId} - ${a.patient?.user?.firstName} ${a.patient?.user?.lastName}`,
                  })) || []}
                  placeholder="Select admission"
                  error={errors.admissionId?.message}
                  {...register('admissionId')}
                />
              </div>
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
                <Label htmlFor="primarySurgeonId">Primary Surgeon *</Label>
                <SelectField
                  id="primarySurgeonId"
                  options={doctors?.data?.doctors?.map((d: any) => ({
                    value: d.id,
                    label: `Dr. ${d.user?.firstName} ${d.user?.lastName} - ${d.specialization}`,
                  })) || []}
                  placeholder="Select surgeon"
                  error={errors.primarySurgeonId?.message}
                  {...register('primarySurgeonId')}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="assistantSurgeonId">Assistant Surgeon</Label>
                <SelectField
                  id="assistantSurgeonId"
                  options={doctors?.data?.doctors?.map((d: any) => ({
                    value: d.id,
                    label: `Dr. ${d.user?.firstName} ${d.user?.lastName} - ${d.specialization}`,
                  })) || []}
                  placeholder="Select assistant"
                  {...register('assistantSurgeonId')}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="anesthesiologistId">Anesthesiologist</Label>
                <SelectField
                  id="anesthesiologistId"
                  options={doctors?.data?.doctors?.map((d: any) => ({
                    value: d.id,
                    label: `Dr. ${d.user?.firstName} ${d.user?.lastName} - ${d.specialization}`,
                  })) || []}
                  placeholder="Select anesthesiologist"
                  {...register('anesthesiologistId')}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="name">Surgery Name *</Label>
                <Input id="name" error={errors.name?.message} {...register('name')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="type">Type *</Label>
                <Input id="type" placeholder="e.g., Laparoscopic Cholecystectomy" error={errors.type?.message} {...register('type')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="scheduledAt">Scheduled Date & Time *</Label>
                <Input id="scheduledAt" type="datetime-local" error={errors.scheduledAt?.message} {...register('scheduledAt')} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <textarea id="description" rows={3} className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm" {...register('description')} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="preoperativeDiagnosis">Preoperative Diagnosis</Label>
              <Input id="preoperativeDiagnosis" {...register('preoperativeDiagnosis')} />
            </div>
            <div className="space-y-2">
              <Label>ICD-10 Codes</Label>
              <div className="space-y-2">
                {watch('icd10Codes')?.map((code: string, index: number) => (
                  <div key={index} className="flex gap-2">
                    <Input
                      value={code}
                      onChange={(e) => {
                        const codes = watch('icd10Codes') || [];
                        codes[index] = e.target.value;
                        setValue('icd10Codes', codes);
                      }}
                      placeholder="e.g., K80.0"
                      className="flex-1"
                    />
                    <Button type="button" variant="ghost" size="icon" onClick={() => {
                      const codes = watch('icd10Codes') || [];
                      codes.splice(index, 1);
                      setValue('icd10Codes', codes);
                    }}>
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
                <Button type="button" variant="outline" size="sm" onClick={() => {
                  const codes = watch('icd10Codes') || [];
                  setValue('icd10Codes', [...codes, '']);
                }}>
                  <Plus className="mr-2 h-4 w-4" />
                  Add ICD-10 Code
                </Button>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateDialogOpen(false)}>Cancel</Button>
              <Button type="submit">Schedule Surgery</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={completeDialogOpen} onOpenChange={setCompleteDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Complete Surgery</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmitComplete(onCompleteSubmit)} className="space-y-4">
            <div className="space-y-2"><Label htmlFor="postoperativeDiagnosis">Postoperative Diagnosis</Label><Input id="postoperativeDiagnosis" {...registerComplete('postoperativeDiagnosis')} /></div>
            <div className="space-y-2"><Label htmlFor="procedureNotes">Procedure Notes</Label><textarea id="procedureNotes" rows={4} className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm" {...registerComplete('procedureNotes')} /></div>
            <div className="space-y-2"><Label htmlFor="complications">Complications</Label><textarea id="complications" rows={3} className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm" {...registerComplete('complications')} /></div>
            <div className="space-y-2"><Label>ICD-10 Codes</Label><div className="space-y-2">{watch('icd10Codes', { exact: true })?.map((code: string, index: number) => (<div key={index} className="flex gap-2"><Input value={code} onChange={(e) => { const codes = watch('icd10Codes', { exact: true }) || []; codes[index] = e.target.value; setValue('icd10Codes', codes, { exact: true }); }} placeholder="e.g., K80.0" className="flex-1" /><Button type="button" variant="ghost" size="icon" onClick={() => { const codes = watch('icd10Codes', { exact: true }) || []; codes.splice(index, 1); setValue('icd10Codes', codes, { exact: true }); }}><X className="h-4 w-4" /></Button></div>))}<Button type="button" variant="outline" size="sm" onClick={() => { const codes = watch('icd10Codes', { exact: true }) || []; setValue('icd10Codes', [...codes, ''], { exact: true }); }}><Plus className="mr-2 h-4 w-4" /> Add ICD-10 Code</Button></div></div>
            <DialogFooter><Button type="button" variant="outline" onClick={() => { setCompleteDialogOpen(false); setCompletingSurgeryId(null); }}>Cancel</Button><Button type="submit">Complete Surgery</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

import { ChevronLeft, ChevronRight, Play, CheckCircle, XCircle, X } from 'lucide-react';
import { useForm, watch, setValue } from 'react-hook-form';