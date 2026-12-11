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
import { healthcareProviderApi } from '@/services/api';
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
  Building,
  Building2,
  MapPin,
  Globe,
  Clock,
  Stethoscope,
  Pill,
  FlaskConical,
  Scan,
  Home,
  Briefcase,
} from 'lucide-react';
import { formatDate, cn } from '@/utils/cn';

const providerTypeOptions = [
  { value: '', label: 'All Types' },
  { value: 'HOSPITAL', label: 'Hospital' },
  { value: 'CLINIC', label: 'Clinic' },
  { value: 'DIAGNOSTIC_CENTER', label: 'Diagnostic Center' },
  { value: 'PHARMACY', label: 'Pharmacy' },
  { value: 'LABORATORY', label: 'Laboratory' },
  { value: 'IMAGING_CENTER', label: 'Imaging Center' },
  { value: 'REHABILITATION_CENTER', label: 'Rehabilitation Center' },
  { value: 'NURSING_HOME', label: 'Nursing Home' },
  { value: 'HOME_HEALTH_AGENCY', label: 'Home Health Agency' },
  { value: 'OTHER', label: 'Other' },
];

const providerColumns: Column<any>[] = [
  {
    key: 'provider',
    header: 'Provider',
    render: (row) => (
      <div>
        <p className="font-medium">{row.name}</p>
        <p className="text-sm text-muted-foreground">{row.code}</p>
      </div>
    ),
  },
  { key: 'type', header: 'Type', render: (row) => <Badge variant="outline">{row.type.replace(/_/g, ' ')}</Badge> },
  { key: 'city', header: 'City', render: (row) => row.city || '-' },
  { key: 'state', header: 'State', render: (row) => row.state || '-' },
  { key: 'phone', header: 'Phone', render: (row) => row.phone || '-' },
  { key: 'email', header: 'Email', render: (row) => row.email || '-' },
  { key: 'status', header: 'Status', render: (row) => row.isActive ? <Badge variant="success">Active</Badge> : <Badge variant="secondary">Inactive</Badge> },
  { key: 'actions', header: 'Actions', render: (row) => (
    <div className="flex items-center gap-2">
      <Button variant="ghost" size="icon" asChild><a href={`/healthcare-providers/${row.id}`}><Eye className="h-4 w-4" /></a></Button>
    </div>
  )},
];

export function HealthcareProvidersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);

  const { data: providers, isLoading: loading } = useQuery({
    queryKey: ['healthcare-providers', page, limit, search, type, city, state],
    queryFn: () => healthcareProviderApi.list({ page, limit, search, type, city, state }),
  });

  const { data: stats } = useQuery({
    queryKey: ['healthcare-provider-stats'],
    queryFn: () => healthcareProviderApi.getStats(),
  });

  const createMutation = useMutation({
    mutationFn: (data: any) => healthcareProviderApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['healthcare-providers'] });
      toast({ title: 'Provider created', variant: 'success' });
      setCreateDialogOpen(false);
    },
    onError: (error: any) => toast({ title: 'Failed to create', description: error.message, variant: 'destructive' }),
  });

  const { register, handleSubmit, formState: { errors }, reset, watch, setValue } = useForm({
    resolver: zodResolver(z.object({
      name: z.string().min(1, 'Name is required'),
      code: z.string().min(1, 'Code is required'),
      type: z.enum(['HOSPITAL', 'CLINIC', 'DIAGNOSTIC_CENTER', 'PHARMACY', 'LABORATORY', 'IMAGING_CENTER', 'REHABILITATION_CENTER', 'NURSING_HOME', 'HOME_HEALTH_AGENCY', 'OTHER']),
      contactPerson: z.string().optional(),
      phone: z.string().optional(),
      email: z.string().email().optional().or(z.literal('')),
      address: z.string().optional(),
      city: z.string().optional(),
      state: z.string().optional(),
      postalCode: z.string().optional(),
      country: z.string().default('India'),
      licenseNumber: z.string().optional(),
      accreditation: z.array(z.string()).default([]),
      services: z.array(z.string()).default([]),
      website: z.string().url().optional().or(z.literal('')),
    })),
  });

  const onCreateSubmit = (data: any) => {
    createMutation.mutate(data);
    reset();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Healthcare Providers</h1>
          <p className="text-muted-foreground">Manage hospitals, clinics, and healthcare facilities</p>
        </div>
        <Button onClick={() => setCreateDialogOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Add Provider
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Total Providers</p><p className="text-2xl font-bold">{stats?.data?.totalProviders || 0}</p></div><div className="h-12 w-12 rounded-lg bg-blue-100 flex items-center justify-center"><Building className="h-6 w-6 text-blue-600" /></div></div></CardContent></Card>
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Active</p><p className="text-2xl font-bold text-green-600">{stats?.data?.activeProviders || 0}</p></div><div className="h-12 w-12 rounded-lg bg-green-100 flex items-center justify-center"><Building2 className="h-6 w-6 text-green-600" /></div></div></CardContent></Card>
      </div>

      <div className="space-y-4">
        <div className="flex gap-4">
          <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" /><Input placeholder="Search providers..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" /></div>
          <SelectField
            options={[
              { value: '', label: 'All Types' },
              { value: 'HOSPITAL', label: 'Hospital' },
              { value: 'CLINIC', label: 'Clinic' },
              { value: 'DIAGNOSTIC_CENTER', label: 'Diagnostic Center' },
              { value: 'PHARMACY', label: 'Pharmacy' },
              { value: 'LABORATORY', label: 'Laboratory' },
              { value: 'IMAGING_CENTER', label: 'Imaging Center' },
              { value: 'REHABILITATION_CENTER', label: 'Rehab Center' },
              { value: 'NURSING_HOME', label: 'Nursing Home' },
              { value: 'HOME_HEALTH_AGENCY', label: 'Home Health' },
              { value: 'OTHER', label: 'Other' },
            ]}
            value={type}
            onChange={(e) => setType(e.target.value)}
            placeholder="Type"
            className="w-full sm:w-40"
          />
          <Input placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} className="w-full sm:w-32" />
          <Input placeholder="State" value={state} onChange={(e) => setState(e.target.value)} className="w-full sm:w-32" />
        </div>
        <Card><CardContent className="p-0">
          {loading ? (<div className="p-4">{Array.from({ length: 5 }).map((_, i) => (<div key={i} className="flex items-center gap-4 p-4 border-b"><Skeleton className="h-10 w-10 rounded" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div></div>))}</div>) : providers ? (
            <>
              <DataTable columns={providerColumns} data={providers.data.providers} keyExtractor={(row) => row.id} isLoading={loading} emptyMessage="No healthcare providers found" />
              <div className="border-t px-4 py-3 flex items-center justify-between"><p className="text-sm text-muted-foreground">Showing {(page - 1) * limit + 1} to {Math.min(page * limit, providers.data.pagination.total)} of {providers.data.pagination.total}</p><div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={page >= providers.data.pagination.totalPages}><ChevronRight className="h-4 w-4" /></Button></div></div>
            </>
          ) : null}
        </CardContent></Card>
      </div>

      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent size="lg">
          <DialogHeader><DialogTitle>Add Healthcare Provider</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmit(onCreateSubmit)} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="name">Name *</Label>
                <Input id="name" error={errors.name?.message} {...register('name')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="code">Code *</Label>
                <Input id="code" error={errors.code?.message} {...register('code')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="type">Type *</Label>
                <SelectField
                  id="type"
                  options={[
                    { value: 'HOSPITAL', label: 'Hospital' },
                    { value: 'CLINIC', label: 'Clinic' },
                    { value: 'DIAGNOSTIC_CENTER', label: 'Diagnostic Center' },
                    { value: 'PHARMACY', label: 'Pharmacy' },
                    { value: 'LABORATORY', label: 'Laboratory' },
                    { value: 'IMAGING_CENTER', label: 'Imaging Center' },
                    { value: 'REHABILITATION_CENTER', label: 'Rehabilitation Center' },
                    { value: 'NURSING_HOME', label: 'Nursing Home' },
                    { value: 'HOME_HEALTH_AGENCY', label: 'Home Health Agency' },
                    { value: 'OTHER', label: 'Other' },
                  ]}
                  error={errors.type?.message}
                  {...register('type')}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="contactPerson">Contact Person</Label>
                <Input id="contactPerson" {...register('contactPerson')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone">Phone</Label>
                <Input id="phone" {...register('phone')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" {...register('email')} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="address">Address</Label>
              <Input id="address" {...register('address')} />
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="city">City</Label>
                <Input id="city" {...register('city')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="state">State</Label>
                <Input id="state" {...register('state')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="postalCode">Postal Code</Label>
                <Input id="postalCode" {...register('postalCode')} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="country">Country</Label>
              <Input id="country" defaultValue="India" {...register('country')} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="licenseNumber">License Number</Label>
              <Input id="licenseNumber" {...register('licenseNumber')} />
            </div>
            <div className="space-y-2">
              <Label>Accreditations</Label>
              <div className="space-y-2">
                {watch('accreditation')?.map((acc: string, index: number) => (
                  <div key={index} className="flex gap-2">
                    <Input
                      value={acc}
                      onChange={(e) => {
                        const accs = watch('accreditation') || [];
                        accs[index] = e.target.value;
                        setValue('accreditation', accs);
                      }}
                      placeholder="e.g., NABH, JCI"
                      className="flex-1"
                    />
                    <Button type="button" variant="ghost" size="icon" onClick={() => {
                      const accs = watch('accreditation') || [];
                      accs.splice(index, 1);
                      setValue('accreditation', accs);
                    }}>
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
                <Button type="button" variant="outline" size="sm" onClick={() => {
                  const accs = watch('accreditation') || [];
                  setValue('accreditation', [...accs, '']);
                }}>
                  <Plus className="mr-2 h-4 w-4" />
                  Add Accreditation
                </Button>
              </div>
            </div>
            <div className="space-y-2">
              <Label>Services</Label>
              <div className="space-y-2">
                {watch('services')?.map((svc: string, index: number) => (
                  <div key={index} className="flex gap-2">
                    <Input
                      value={svc}
                      onChange={(e) => {
                        const svcs = watch('services') || [];
                        svcs[index] = e.target.value;
                        setValue('services', svcs);
                      }}
                      placeholder="e.g., Cardiology, Neurology"
                      className="flex-1"
                    />
                    <Button type="button" variant="ghost" size="icon" onClick={() => {
                      const svcs = watch('services') || [];
                      svcs.splice(index, 1);
                      setValue('services', svcs);
                    }}>
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
                <Button type="button" variant="outline" size="sm" onClick={() => {
                  const svcs = watch('services') || [];
                  setValue('services', [...svcs, '']);
                }}>
                  <Plus className="mr-2 h-4 w-4" />
                  Add Service
                </Button>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="website">Website</Label>
              <Input id="website" type="url" placeholder="https://..." {...register('website')} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateDialogOpen(false)}>Cancel</Button>
              <Button type="submit">Create Provider</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

import { ChevronLeft, ChevronRight, Search, Plus, Building, Building2, MapPin, Globe, X } from 'lucide-react';
import { useForm, watch, setValue } from 'react-hook_form';