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
import { medicalRecordsApi, patientApi } from '@/services/api';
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
  FileText,
  Download,
  Upload,
  AlertCircle,
} from 'lucide-react';
import { formatDate, formatDateTime, cn } from '@/utils/cn';

const recordTypeOptions = [
  { value: '', label: 'All Types' },
  { value: 'DISCHARGE_SUMMARY', label: 'Discharge Summary' },
  { value: 'REFERRAL', label: 'Referral' },
  { value: 'CONSULTATION_REPORT', label: 'Consultation Report' },
  { value: 'OPERATIVE_REPORT', label: 'Operative Report' },
  { value: 'PATHOLOGY_REPORT', label: 'Pathology Report' },
  { value: 'RADIOLOGY_REPORT', label: 'Radiology Report' },
  { value: 'LAB_REPORT', label: 'Lab Report' },
  { value: 'EMERGENCY_RECORD', label: 'Emergency Record' },
  { value: 'OUTPATIENT_VISIT', label: 'Outpatient Visit' },
  { value: 'INPATIENT_SUMMARY', label: 'Inpatient Summary' },
  { value: 'VACCINATION_RECORD', label: 'Vaccination Record' },
  { value: 'ALLERGY_RECORD', label: 'Allergy Record' },
  { value: 'MEDICATION_RECONCILIATION', label: 'Medication Reconciliation' },
  { value: 'ADVANCE_DIRECTIVE', label: 'Advance Directive' },
  { value: 'CONSENT_FORM', label: 'Consent Form' },
  { value: 'OTHER', label: 'Other' },
];

const recordColumns: Column<any>[] = [
  {
    key: 'record',
    header: 'Record',
    render: (row) => (
      <div>
        <p className="font-medium">{row.title}</p>
        <p className="text-sm text-muted-foreground line-clamp-1">{row.description}</p>
      </div>
    ),
  },
  { key: 'type', header: 'Type', render: (row) => <Badge variant="outline">{row.recordType.replace(/_/g, ' ')}</Badge> },
  {
    key: 'patient',
    header: 'Patient',
    render: (row) => (
      <p className="text-sm">{row.patient?.user?.firstName} {row.patient?.user?.lastName} ({row.patient?.patientId})</p>
    ),
  },
  {
    key: 'date',
    header: 'Encounter Date',
    render: (row) => formatDate(row.encounterDate),
  },
  {
    key: 'confidential',
    header: 'Confidential',
    render: (row) => row.isConfidential ? <AlertCircle className="h-4 w-4 text-red-600" /> : '-',
  },
  {
    key: 'actions',
    header: 'Actions',
    render: (row) => (
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" asChild>
          <a href={`/medical-records/${row.id}`}>
            <Eye className="h-4 w-4" />
          </a>
        </Button>
        {row.documentUrl && (
          <Button variant="ghost" size="icon" asChild>
            <a href={row.documentUrl} target="_blank" rel="noopener noreferrer">
              <Download className="h-4 w-4" />
            </a>
          </Button>
        )}
      </div>
    ),
  },
];

export function MedicalRecordsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [recordType, setRecordType] = useState('');
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);

  const { data: records, isLoading: loading } = useQuery({
    queryKey: ['medical-records', page, limit, search, recordType],
    queryFn: () => medicalRecordsApi.list({ page, limit, search, recordType }),
  });

  const { data: patients } = useQuery({
    queryKey: ['patients-list'],
    queryFn: () => patientApi.list({ limit: 100 }),
  });

  const createMutation = useMutation({
    mutationFn: (data: any) => medicalRecordsApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['medical-records'] });
      toast({ title: 'Record created', variant: 'success' });
      setCreateDialogOpen(false);
    },
    onError: (error: any) => toast({ title: 'Failed to create record', description: error.message, variant: 'destructive' }),
  });

  const { register, handleSubmit, formState: { errors }, reset } = useForm({
    resolver: zodResolver(z.object({
      patientId: z.string().uuid('Patient is required'),
      recordType: z.enum([
        'DISCHARGE_SUMMARY', 'REFERRAL', 'CONSULTATION_REPORT', 'OPERATIVE_REPORT',
        'PATHOLOGY_REPORT', 'RADIOLOGY_REPORT', 'LAB_REPORT', 'EMERGENCY_RECORD',
        'OUTPATIENT_VISIT', 'INPATIENT_SUMMARY', 'VACCINATION_RECORD', 'ALLERGY_RECORD',
        'MEDICATION_RECONCILIATION', 'ADVANCE_DIRECTIVE', 'CONSENT_FORM', 'OTHER'
      ]),
      title: z.string().min(1, 'Title is required'),
      description: z.string().optional(),
      documentUrl: z.string().url().optional().or(z.literal('')),
      documentType: z.string().optional(),
      encounterDate: z.string().min(1, 'Encounter date is required'),
      providerId: z.string().uuid().optional(),
      facilityName: z.string().optional(),
      isConfidential: z.boolean().default(false),
      tags: z.array(z.string()).default([]),
    })),
  });

  const onCreateSubmit = (data: any) => {
    createMutation.mutate({
      ...data,
      documentUrl: data.documentUrl || undefined,
    });
    reset();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Medical Records</h1>
          <p className="text-muted-foreground">Manage patient medical records and documents</p>
        </div>
        <Button onClick={() => setCreateDialogOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          New Record
        </Button>
      </div>

      <div className="space-y-4">
        <div className="flex gap-4">
          <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" /><Input placeholder="Search records..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" /></div>
          <SelectField options={recordTypeOptions} value={recordType} onChange={(e) => setRecordType(e.target.value)} placeholder="Record Type" className="w-full sm:w-48" />
        </div>
        <Card><CardContent className="p-0">
          {loading ? (<div className="p-4">{Array.from({ length: 5 }).map((_, i) => (<div key={i} className="flex items-center gap-4 p-4 border-b"><Skeleton className="h-10 w-10 rounded" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div></div>))}</div>) : records ? (
            <>
              <DataTable columns={recordColumns} data={records.data.records} keyExtractor={(row) => row.id} isLoading={loading} emptyMessage="No medical records found" />
              <div className="border-t px-4 py-3 flex items-center justify-between"><p className="text-sm text-muted-foreground">Showing {(page - 1) * limit + 1} to {Math.min(page * limit, records.data.pagination.total)} of {records.data.pagination.total}</p><div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={page >= records.data.pagination.totalPages}><ChevronRight className="h-4 w-4" /></Button></div></div>
            </>
          ) : null}
        </CardContent></Card>
      </div>

      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent size="lg">
          <DialogHeader><DialogTitle>Create Medical Record</DialogTitle></DialogHeader>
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
                <Label htmlFor="recordType">Record Type *</Label>
                <SelectField
                  id="recordType"
                  options={[
                    { value: 'DISCHARGE_SUMMARY', label: 'Discharge Summary' },
                    { value: 'REFERRAL', label: 'Referral' },
                    { value: 'CONSULTATION_REPORT', label: 'Consultation Report' },
                    { value: 'OPERATIVE_REPORT', label: 'Operative Report' },
                    { value: 'PATHOLOGY_REPORT', label: 'Pathology Report' },
                    { value: 'RADIOLOGY_REPORT', label: 'Radiology Report' },
                    { value: 'LAB_REPORT', label: 'Lab Report' },
                    { value: 'EMERGENCY_RECORD', label: 'Emergency Record' },
                    { value: 'OUTPATIENT_VISIT', label: 'Outpatient Visit' },
                    { value: 'INPATIENT_SUMMARY', label: 'Inpatient Summary' },
                    { value: 'VACCINATION_RECORD', label: 'Vaccination Record' },
                    { value: 'ALLERGY_RECORD', label: 'Allergy Record' },
                    { value: 'MEDICATION_RECONCILIATION', label: 'Medication Reconciliation' },
                    { value: 'ADVANCE_DIRECTIVE', label: 'Advance Directive' },
                    { value: 'CONSENT_FORM', label: 'Consent Form' },
                    { value: 'OTHER', label: 'Other' },
                  ]}
                  error={errors.recordType?.message}
                  {...register('recordType')}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="title">Title *</Label>
                <Input id="title" error={errors.title?.message} {...register('title')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="encounterDate">Encounter Date *</Label>
                <Input id="encounterDate" type="datetime-local" error={errors.encounterDate?.message} {...register('encounterDate')} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <textarea id="description" rows={3} className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm" {...register('description')} />
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="documentUrl">Document URL</Label>
                <Input id="documentUrl" type="url" placeholder="https://..." {...register('documentUrl')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="documentType">Document Type</Label>
                <Input id="documentType" placeholder="PDF, DOC, etc." {...register('documentType')} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="providerId">Provider ID</Label>
              <Input id="providerId" placeholder="Provider UUID" {...register('providerId')} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="facilityName">Facility Name</Label>
              <Input id="facilityName" {...register('facilityName')} />
            </div>
            <div className="flex items-center gap-2">
              <input type="checkbox" id="isConfidential" {...register('isConfidential')} className="h-4 w-4" />
              <Label htmlFor="isConfidential">Confidential Record</Label>
            </div>
            <div className="space-y-2">
              <Label>Tags</Label>
              <div className="space-y-2">
                {watch('tags')?.map((tag: string, index: number) => (
                  <div key={index} className="flex gap-2">
                    <Input
                      value={tag}
                      onChange={(e) => {
                        const tags = watch('tags') || [];
                        tags[index] = e.target.value;
                        setValue('tags', tags);
                      }}
                      placeholder="e.g., follow-up, urgent"
                      className="flex-1"
                    />
                    <Button type="button" variant="ghost" size="icon" onClick={() => {
                      const tags = watch('tags') || [];
                      tags.splice(index, 1);
                      setValue('tags', tags);
                    }}>
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
                <Button type="button" variant="outline" size="sm" onClick={() => {
                  const tags = watch('tags') || [];
                  setValue('tags', [...tags, '']);
                }}>
                  <Plus className="mr-2 h-4 w-4" />
                  Add Tag
                </Button>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateDialogOpen(false)}>Cancel</Button>
              <Button type="submit">Create Record</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

import { ChevronLeft, ChevronRight, X, AlertCircle } from 'lucide-react';
import { useForm, watch, setValue } from 'react-hook_form';