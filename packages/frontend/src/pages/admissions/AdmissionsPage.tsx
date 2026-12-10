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
import { useForm } from 'react-hook_form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { admissionApi, patientApi, doctorApi, wardApi } from '@/services/api';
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
  Bed,
  UserPlus,
  ArrowRight,
  Home,
} from 'lucide-react';
import { formatDate, formatDateTime, getInitials, cn } from '@/utils/cn';

const admissionStatusOptions = [
  { value: '', label: 'All Status' },
  { value: 'INPATIENT', label: 'Inpatient' },
  { value: 'DISCHARGED', label: 'Discharged' },
  { value: 'TRANSFERRED', label: 'Transferred' },
  { value: 'DECEASED', label: 'Deceased' },
];

const admissionTypeOptions = [
  { value: '', label: 'All Types' },
  { value: 'PLANNED', label: 'Planned' },
  { value: 'EMERGENCY', label: 'Emergency' },
  { value: 'TRANSFER', label: 'Transfer' },
];

const createAdmissionSchema = z.object({
  patientId: z.string().uuid('Patient is required'),
  doctorId: z.string().uuid('Doctor is required'),
  wardId: z.string().uuid('Ward is required'),
  bedId: z.string().uuid().optional(),
  type: z.enum(['PLANNED', 'EMERGENCY', 'TRANSFER']).default('PLANNED'),
  diagnosis: z.string().optional(),
  icd10Codes: z.array(z.string()).default([]),
});

type CreateAdmissionForm = z.infer<typeof createAdmissionSchema>;

const dischargeSchema = z.object({
  dischargeSummary: z.string().optional(),
  dischargeType: z.enum(['HOME', 'TRANSFER', 'DECEASED', 'AGAINST_MEDICAL_ADVICE']).default('HOME'),
  followUpDate: z.string().optional(),
  followUpNotes: z.string().optional(),
});

type DischargeForm = z.infer<typeof dischargeSchema>;

const statusColors: Record<string, 'default' | 'success' | 'warning' | 'destructive' | 'info' | 'secondary'> = {
  INPATIENT: 'info',
  DISCHARGED: 'success',
  TRANSFERRED: 'warning',
  DECEASED: 'destructive',
};

const columns: Column<any>[] = [
  {
    key: 'admission',
    header: 'Admission',
    render: (row) => (
      <div>
        <p className="font-medium">{row.admissionId}</p>
        <p className="text-sm text-muted-foreground">
          {row.patient?.user?.firstName} {row.patient?.user?.lastName} ({row.patient?.patientId})
        </p>
      </div>
    ),
  },
  {
    key: 'dates',
    header: 'Dates',
    render: (row) => (
      <div className="text-sm">
        <p>Admitted: {formatDateTime(row.admittedAt)}</p>
        {row.dischargedAt ? <p className="text-muted-foreground">Discharged: {formatDateTime(row.dischargedAt)}</p> : <p className="text-green-600 text-muted-foreground">Currently admitted</p>}
      </div>
    ),
  },
  {
    key: 'ward',
    header: 'Ward / Bed',
    render: (row) => (
      <div className="text-sm">
        <p>{row.ward?.name} - Bed {row.bed?.number || 'Unassigned'}</p>
        <p className="text-muted-foreground">{row.ward?.type}</p>
      </div>
    ),
  },
  {
    key: 'doctor',
    header: 'Attending Doctor',
    render: (row) => (
      <p className="text-sm">Dr. {row.doctor?.user?.firstName} {row.doctor?.user?.lastName}</p>
    ),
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
          <a href={`/admissions/${row.id}`}>
            <Eye className="h-4 w-4" />
          </a>
        </Button>
        {row.status === 'INPATIENT' && (
          <Button variant="ghost" size="icon" onClick={() => setDischargeDialogOpen(row.id)}>
            <Home className="h-4 w-4 text-green-600" />
          </Button>
        )}
      </div>
    ),
  },
];

let setDischargeDialogOpen: (id: string) => void;

export function AdmissionsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [status, setStatus] = useState(searchParams.get('status') || '');
  const [type, setType] = useState(searchParams.get('type') || '');
  const [page, setPage] = useState(Number(searchParams.get('page')) || 1);
  const [limit] = useState(20);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [dischargeDialogOpen, setDischargeDialogOpenState] = useState(false);
  const [dischargingAdmissionId, setDischargingAdmissionId] = useState<string | null>(null);

  setDischargeDialogOpen = (id: string) => {
    setDischargingAdmissionId(id);
    setDischargeDialogOpenState(true);
  };

  const { data, isLoading: loading } = useQuery({
    queryKey: ['admissions', page, limit, search, status, type],
    queryFn: () => admissionApi.list({ page, limit, search, status, type }),
  });

  const { data: patients } = useQuery({
    queryKey: ['patients-list'],
    queryFn: () => patientApi.list({ limit: 100 }),
  });

  const { data: doctors } = useQuery({
    queryKey: ['doctors-list'],
    queryFn: () => doctorApi.list({ limit: 100, isAvailable: true }),
  });

  const { data: wards } = useQuery({
    queryKey: ['wards-list'],
    queryFn: () => admissionApi.getBedAvailability().then((res: any) => res.data.wards || []),
  });

  const createMutation = useMutation({
    mutationFn: (data: CreateAdmissionForm) => admissionApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admissions'] });
      toast({ title: 'Patient admitted', variant: 'success' });
      setCreateDialogOpen(false);
    },
    onError: (error: any) => toast({ title: 'Admission failed', description: error.message, variant: 'destructive' }),
  });

  const dischargeMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: DischargeForm }) => admissionApi.discharge(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admissions'] });
      toast({ title: 'Patient discharged', variant: 'success' });
      setDischargeDialogOpenState(false);
      setDischargingAdmissionId(null);
    },
    onError: (error: any) => toast({ title: 'Discharge failed', description: error.message, variant: 'destructive' }),
  });

  const { register, handleSubmit, formState: { errors }, reset, watch, setValue } = useForm<CreateAdmissionForm>({
    resolver: zodResolver(createAdmissionSchema),
  });

  const onCreateSubmit = (data: CreateAdmissionForm) => {
    createMutation.mutate(data);
    reset();
  };

  const { register: registerDischarge, handleSubmit: handleSubmitDischarge, formState: { errors: dischargeErrors }, reset: resetDischarge } = useForm<DischargeForm>({
    resolver: zodResolver(dischargeSchema),
  });

  const onDischargeSubmit = (data: DischargeForm) => {
    if (dischargingAdmissionId) {
      dischargeMutation.mutate({ id: dischargingAdmissionId, data });
      resetDischarge();
    }
  };

  const handleSearchChange = (value: string) => { setSearch(value); setPage(1); };
  const handleStatusChange = (value: string) => { setStatus(value); setPage(1); };
  const handleTypeChange = (value: string) => { setType(value); setPage(1); };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Admissions</h1>
          <p className="text-muted-foreground">Manage patient admissions and bed assignments</p>
        </div>
        <Button onClick={() => setCreateDialogOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Admit Patient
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
                placeholder="Search admissions..."
                value={search}
                onChange={(e) => handleSearchChange(e.target.value)}
                className="pl-10"
              />
            </div>
            <SelectField options={admissionStatusOptions} value={status} onChange={handleStatusChange} placeholder="Status" className="w-full sm:w-36" />
            <SelectField options={admissionTypeOptions} value={type} onChange={handleTypeChange} placeholder="Type" className="w-full sm:w-36" />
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
                data={data.data.admissions}
                keyExtractor={(row) => row.id}
                isLoading={loading}
                emptyMessage="No admissions found"
                hoverable
              />
              <div className="border-t px-4 py-3 flex items-center justify-between">
                <p className="text-sm text-muted-foreground">
                  Showing {(page - 1) * limit + 1} to {Math.min(page * limit, data.data.pagination.total)} of {data.data.pagination.total} admissions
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
            <DialogTitle>Admit New Patient</DialogTitle>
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
                <Label htmlFor="doctorId">Attending Doctor *</Label>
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
                <Label htmlFor="wardId">Ward *</Label>
                <SelectField
                  id="wardId"
                  options={wards?.map((w: any) => ({
                    value: w.id,
                    label: `${w.name} (${w.type}) - ${w.beds?.filter((b: any) => b.status === 'AVAILABLE' || b.status === 'CLEANING').length || 0} beds available`,
                  })) || []}
                  placeholder="Select ward"
                  error={errors.wardId?.message}
                  {...register('wardId')}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="bedId">Bed (Optional)</Label>
                <SelectField
                  id="bedId"
                  options={[]} // Would be populated based on ward selection
                  placeholder="Auto-assign if empty"
                  {...register('bedId')}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="type">Admission Type *</Label>
              <SelectField
                id="type"
                options={[
                  { value: 'PLANNED', label: 'Planned' },
                  { value: 'EMERGENCY', label: 'Emergency' },
                  { value: 'TRANSFER', label: 'Transfer' },
                ]}
                error={errors.type?.message}
                {...register('type')}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="diagnosis">Primary Diagnosis</Label>
              <Input id="diagnosis" {...register('diagnosis')} />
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
                      placeholder="e.g., I10, E11.9"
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
              <Button type="submit">Admit Patient</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={dischargeDialogOpen} onOpenChange={setDischargeDialogOpenState}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>Discharge Patient</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmitDischarge(onDischargeSubmit)} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="dischargeSummary">Discharge Summary</Label>
              <textarea
                id="dischargeSummary"
                rows={4}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                {...registerDischarge('dischargeSummary')}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="dischargeType">Discharge Type *</Label>
              <SelectField
                id="dischargeType"
                options={[
                  { value: 'HOME', label: 'Home' },
                  { value: 'TRANSFER', label: 'Transfer to Another Facility' },
                  { value: 'DECEASED', label: 'Deceased' },
                  { value: 'AGAINST_MEDICAL_ADVICE', label: 'Against Medical Advice' },
                ]}
                error={dischargeErrors.dischargeType?.message}
                {...registerDischarge('dischargeType')}
              />
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="followUpDate">Follow-up Date</Label>
                <Input id="followUpDate" type="date" {...registerDischarge('followUpDate')} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="followUpNotes">Follow-up Notes</Label>
              <textarea
                id="followUpNotes"
                rows={3}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                {...registerDischarge('followUpNotes')}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => { setDischargeDialogOpenState(false); setDischargingAdmissionId(null); }}>Cancel</Button>
              <Button type="submit" loading={dischargeMutation.isPending}>Discharge Patient</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

import { X } from 'lucide-react';
import { useForm, watch } from 'react-hook-form';