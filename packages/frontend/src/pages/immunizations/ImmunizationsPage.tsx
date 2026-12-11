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
import { immunizationApi, patientApi } from '@/services/api';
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
  Shield,
  AlertCircle,
  Clock,
  Calendar,
  Syringe,
} from 'lucide-react';
import { formatDate, formatDateTime, cn } from '@/utils/cn';

const immunizationTabs = [
  { value: 'all', label: 'All', icon: Shield },
  { value: 'due', label: 'Due Soon', icon: Clock },
  { value: 'overdue', label: 'Overdue', icon: AlertCircle },
];

const immunizationColumns: Column<any>[] = [
  {
    key: 'vaccine',
    header: 'Vaccine',
    render: (row) => (
      <div>
        <p className="font-medium">{row.vaccineName}</p>
        {row.vaccineCode && <p className="text-sm text-muted-foreground">{row.vaccineCode}</p>}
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
  { key: 'dose', header: 'Dose', render: (row) => `${row.doseNumber}${row.seriesDoses ? ` of ${row.seriesDoses}` : ''}` },
  { key: 'date', header: 'Administered', render: (row) => formatDate(row.administeredDate) },
  { key: 'lot', header: 'Lot #', render: (row) => row.lotNumber || '-' },
  { key: 'manufacturer', header: 'Manufacturer', render: (row) => row.manufacturer || '-' },
  {
    key: 'nextDue',
    header: 'Next Due',
    render: (row) => {
      if (!row.nextDueDate) return '-';
      const isOverdue = new Date(row.nextDueDate) < new Date();
      const isDueSoon = new Date(row.nextDueDate) <= new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      return (
        <span className={cn(isOverdue ? 'text-red-600' : isDueSoon ? 'text-yellow-600' : 'text-green-600', 'font-medium')}>
          {formatDate(row.nextDueDate)}
          {isOverdue && <AlertCircle className="h-3 w-3 inline ml-1" />}
        </span>
      );
    },
  },
];

export function ImmunizationsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);

  const { data: immunizations, isLoading: loading } = useQuery({
    queryKey: ['immunizations', activeTab, page, limit, search],
    queryFn: () => {
      if (activeTab === 'due') return immunizationApi.getDue({ page, limit, search });
      if (activeTab === 'overdue') return immunizationApi.getOverdue({ page, limit, search });
      return immunizationApi.list({ page, limit, search });
    },
  });

  const { data: patients } = useQuery({
    queryKey: ['patients-list'],
    queryFn: () => patientApi.list({ limit: 100 }),
  });

  const { data: stats } = useQuery({
    queryKey: ['immunization-stats'],
    queryFn: () => immunizationApi.getStats(),
  });

  const createMutation = useMutation({
    mutationFn: (data: any) => immunizationApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['immunizations'] });
      toast({ title: 'Immunization recorded', variant: 'success' });
      setCreateDialogOpen(false);
    },
    onError: (error: any) => toast({ title: 'Failed to record', description: error.message, variant: 'destructive' }),
  });

  const { register, handleSubmit, formState: { errors }, reset, watch, setValue } = useForm({
    resolver: zodResolver(z.object({
      patientId: z.string().uuid('Patient is required'),
      vaccineName: z.string().min(1, 'Vaccine name is required'),
      vaccineCode: z.string().optional(),
      doseNumber: z.coerce.number().min(1, 'Dose number is required'),
      seriesDoses: z.coerce.number().optional(),
      administeredDate: z.string().min(1, 'Date is required'),
      administeredBy: z.string().optional(),
      lotNumber: z.string().optional(),
      expiryDate: z.string().optional(),
      site: z.string().optional(),
      route: z.string().optional(),
      manufacturer: z.string().optional(),
      notes: z.string().optional(),
      nextDueDate: z.string().optional(),
    })),
  });

  const onCreateSubmit = (data: any) => {
    createMutation.mutate({
      ...data,
      administeredDate: new Date(data.administeredDate).toISOString(),
      expiryDate: data.expiryDate ? new Date(data.expiryDate).toISOString() : undefined,
      nextDueDate: data.nextDueDate ? new Date(data.nextDueDate).toISOString() : undefined,
    });
    reset();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Immunizations</h1>
          <p className="text-muted-foreground">Manage patient vaccination records and schedules</p>
        </div>
        <Button onClick={() => setCreateDialogOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Record Vaccination
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Total Records</p><p className="text-2xl font-bold">{stats?.data?.totalImmunizations || 0}</p></div><div className="h-12 w-12 rounded-lg bg-blue-100 flex items-center justify-center"><Shield className="h-6 w-6 text-blue-600" /></div></div></CardContent></Card>
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Due Soon (30 days)</p><p className="text-2xl font-bold text-yellow-600">{stats?.data?.dueSoon || 0}</p></div><div className="h-12 w-12 rounded-lg bg-yellow-100 flex items-center justify-center"><Clock className="h-6 w-6 text-yellow-600" /></div></div></CardContent></Card>
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Overdue</p><p className="text-2xl font-bold text-red-600">{stats?.data?.overdue || 0}</p></div><div className="h-12 w-12 rounded-lg bg-red-100 flex items-center justify-center"><AlertCircle className="h-6 w-6 text-red-600" /></div></div></CardContent></Card>
      </div>

      <Tabs defaultValue={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-3">
          {immunizationTabs.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value} className="gap-2">
              <tab.icon className="h-4 w-4" />
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="all">
          <div className="space-y-4">
            <div className="flex gap-4">
              <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" /><Input placeholder="Search immunizations..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" /></div>
            </div>
            <Card><CardContent className="p-0">
              {loading ? (<div className="p-4">{Array.from({ length: 5 }).map((_, i) => (<div key={i} className="flex items-center gap-4 p-4 border-b"><Skeleton className="h-10 w-10 rounded" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div></div>))}</div>) : immunizations ? (
                <>
                  <DataTable columns={immunizationColumns} data={immunizations.data.immunizations} keyExtractor={(row) => row.id} isLoading={loading} emptyMessage="No immunization records found" />
                  <div className="border-t px-4 py-3 flex items-center justify-between"><p className="text-sm text-muted-foreground">Showing {(page - 1) * limit + 1} to {Math.min(page * limit, immunizations.data.pagination.total)} of {immunizations.data.pagination.total}</p><div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={page >= immunizations.data.pagination.totalPages}><ChevronRight className="h-4 w-4" /></Button></div></div>
                </>
              ) : null}
            </CardContent></Card>
        </TabsContent>

        <TabsContent value="due">
          <Card><CardContent className="p-0">
            {loading ? (<div className="p-4">{Array.from({ length: 5 }).map((_, i) => (<div key={i} className="flex items-center gap-4 p-4 border-b"><Skeleton className="h-10 w-10 rounded" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div></div>))}</div>) : immunizations ? (
              <>
                <DataTable columns={immunizationColumns} data={immunizations.data.immunizations} keyExtractor={(row) => row.id} isLoading={loading} emptyMessage="No immunizations due soon" />
                <div className="border-t px-4 py-3 flex items-center justify-between"><p className="text-sm text-muted-foreground">Showing {(page - 1) * limit + 1} to {Math.min(page * limit, immunizations.data.pagination.total)} of {immunizations.data.pagination.total}</p><div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={page >= immunizations.data.pagination.totalPages}><ChevronRight className="h-4 w-4" /></Button></div></div>
              </>
            ) : null}
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="overdue">
          <Card><CardContent className="p-0">
            {loading ? (<div className="p-4">{Array.from({ length: 5 }).map((_, i) => (<div key={i} className="flex items-center gap-4 p-4 border-b"><Skeleton className="h-10 w-10 rounded" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div></div>))}</div>) : immunizations ? (
              <>
                <DataTable columns={immunizationColumns} data={immunizations.data.immunizations} keyExtractor={(row) => row.id} isLoading={loading} emptyMessage="No overdue immunizations" />
                <div className="border-t px-4 py-3 flex items-center justify-between"><p className="text-sm text-muted-foreground">Showing {(page - 1) * limit + 1} to {Math.min(page * limit, immunizations.data.pagination.total)} of {immunizations.data.pagination.total}</p><div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={page >= immunizations.data.pagination.totalPages}><ChevronRight className="h-4 w-4" /></Button></div></div>
              </>
            ) : null}
          </CardContent></Card>
        </TabsContent>
      </Tabs>

      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent size="lg">
          <DialogHeader><DialogTitle>Record Vaccination</DialogTitle></DialogHeader>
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
                <Label htmlFor="vaccineName">Vaccine Name *</Label>
                <Input id="vaccineName" error={errors.vaccineName?.message} {...register('vaccineName')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="vaccineCode">Vaccine Code</Label>
                <Input id="vaccineCode" {...register('vaccineCode')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="doseNumber">Dose Number *</Label>
                <Input id="doseNumber" type="number" min="1" error={errors.doseNumber?.message} {...register('doseNumber', { valueAsNumber: true })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="seriesDoses">Total Doses in Series</Label>
                <Input id="seriesDoses" type="number" min="1" {...register('seriesDoses', { valueAsNumber: true })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="administeredDate">Date Administered *</Label>
                <Input id="administeredDate" type="date" error={errors.administeredDate?.message} {...register('administeredDate')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="administeredBy">Administered By</Label>
                <Input id="administeredBy" {...register('administeredBy')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="lotNumber">Lot Number</Label>
                <Input id="lotNumber" {...register('lotNumber')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="expiryDate">Expiry Date</Label>
                <Input id="expiryDate" type="date" {...register('expiryDate')} />
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="site">Injection Site</Label>
                <Input id="site" placeholder="e.g., Left Deltoid" {...register('site')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="route">Route</Label>
                <Input id="route" placeholder="e.g., Intramuscular" {...register('route')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="manufacturer">Manufacturer</Label>
                <Input id="manufacturer" {...register('manufacturer')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="nextDueDate">Next Due Date</Label>
                <Input id="nextDueDate" type="date" {...register('nextDueDate')} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="notes">Notes</Label>
              <textarea id="notes" rows={3} className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm" {...register('notes')} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateDialogOpen(false)}>Cancel</Button>
              <Button type="submit">Record Vaccination</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

import { ChevronLeft, ChevronRight, Search, Plus, Shield, Clock, AlertCircle, Syringe } from 'lucide-react';
import { useForm, watch, setValue } from 'react-hook_form';