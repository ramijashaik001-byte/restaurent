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
import { familyHistoryApi, patientApi } from '@/services/api';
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
  Users,
  Phone,
  Mail,
  MapPin,
  AlertCircle,
  Heart,
  Cross,
} from 'lucide-react';
import { formatDate, formatDateTime, calculateAge, cn } from '@/utils/cn';
import { Gender } from '@healthcare/shared-constants';

const relationshipOptions = [
  { value: '', label: 'All Relationships' },
  { value: 'Father', label: 'Father' },
  { value: 'Mother', label: 'Mother' },
  { value: 'Sibling', label: 'Sibling' },
  { value: 'Spouse', label: 'Spouse' },
  { value: 'Child', label: 'Child' },
  { value: 'Grandparent', label: 'Grandparent' },
  { value: 'Grandchild', label: 'Grandchild' },
  { value: 'Aunt', label: 'Aunt' },
  { value: 'Uncle', label: 'Uncle' },
  { value: 'Cousin', label: 'Cousin' },
  { value: 'Niece', label: 'Niece' },
  { value: 'Nephew', label: 'Nephew' },
  { value: 'Other', label: 'Other' },
];

const familyColumns: Column<any>[] = [
  {
    key: 'member',
    header: 'Family Member',
    render: (row) => (
      <div>
        <p className="font-medium">{row.firstName} {row.lastName}</p>
        <p className="text-sm text-muted-foreground">{row.relationship}</p>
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
  { key: 'age', header: 'Age', render: (row) => row.dateOfBirth ? `${calculateAge(row.dateOfBirth)} yrs` : '-' },
  { key: 'gender', header: 'Gender', render: (row) => row.gender ? <Badge variant="outline">{row.gender}</Badge> : '-' },
  { key: 'phone', header: 'Phone', render: (row) => row.phone || '-' },
  { key: 'email', header: 'Email', render: (row) => row.email || '-' },
  {
    key: 'conditions',
    header: 'Medical Conditions',
    render: (row) => row.medicalConditions?.length ? (
      <div className="flex flex-wrap gap-1">
        {row.medicalConditions.map((c: string) => <Badge key={c} variant="secondary" className="text-xs">{c}</Badge>)}
      </div>
    ) : '-',
  },
  {
    key: 'status',
    header: 'Status',
    render: (row) => (
      <div className="flex items-center gap-2">
        {row.isEmergencyContact && <Badge variant="secondary">Emergency Contact</Badge>}
        {row.isDeceased && <Badge variant="destructive">Deceased</Badge>}
        {!row.isEmergencyContact && !row.isDeceased && <Badge variant="outline">Active</Badge>}
      </div>
    ),
  },
];

export function FamilyHistoryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [relationship, setRelationship] = useState('');
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);

  const { data: members, isLoading: loading } = useQuery({
    queryKey: ['family-history', page, limit, search, relationship],
    queryFn: () => familyHistoryApi.list({ page, limit, search, relationship }),
  });

  const { data: patients } = useQuery({
    queryKey: ['patients-list'],
    queryFn: () => patientApi.list({ limit: 100 }),
  });

  const { data: stats } = useQuery({
    queryKey: ['family-history-stats'],
    queryFn: () => familyHistoryApi.getStats(),
  });

  const createMutation = useMutation({
    mutationFn: (data: any) => familyHistoryApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['family-history'] });
      toast({ title: 'Family member added', variant: 'success' });
      setCreateDialogOpen(false);
    },
    onError: (error: any) => toast({ title: 'Failed to add', description: error.message, variant: 'destructive' }),
  });

  const { register, handleSubmit, formState: { errors }, reset, watch, setValue } = useForm({
    resolver: zodResolver(z.object({
      patientId: z.string().uuid('Patient is required'),
      firstName: z.string().min(1, 'First name is required'),
      lastName: z.string().min(1, 'Last name is required'),
      relationship: z.string().min(1, 'Relationship is required'),
      dateOfBirth: z.string().optional(),
      gender: z.enum(['MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY']).optional(),
      isEmergencyContact: z.boolean().default(false),
      phone: z.string().optional(),
      email: z.string().email().optional().or(z.literal('')),
      address: z.string().optional(),
      medicalConditions: z.array(z.string()).default([]),
      isDeceased: z.boolean().default(false),
      deceasedDate: z.string().optional(),
      causeOfDeath: z.string().optional(),
    })),
  });

  const onCreateSubmit = (data: any) => {
    createMutation.mutate({
      ...data,
      dateOfBirth: data.dateOfBirth ? new Date(data.dateOfBirth).toISOString() : undefined,
      deceasedDate: data.deceasedDate ? new Date(data.deceasedDate).toISOString() : undefined,
    });
    reset();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Family History</h1>
          <p className="text-muted-foreground">Manage patient family medical history and relationships</p>
        </div>
        <Button onClick={() => setCreateDialogOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Add Family Member
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Total Members</p><p className="text-2xl font-bold">{stats?.data?.totalMembers || 0}</p></div><div className="h-12 w-12 rounded-lg bg-blue-100 flex items-center justify-center"><Users className="h-6 w-6 text-blue-600" /></div></div></CardContent></Card>
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Emergency Contacts</p><p className="text-2xl font-bold text-green-600">{stats?.data?.emergencyContacts || 0}</p></div><div className="h-12 w-12 rounded-lg bg-green-100 flex items-center justify-center"><Heart className="h-6 w-6 text-green-600" /></div></div></CardContent></Card>
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Deceased</p><p className="text-2xl font-bold text-red-600">{stats?.data?.deceased || 0}</p></div><div className="h-12 w-12 rounded-lg bg-red-100 flex items-center justify-center"><Cross className="h-6 w-6 text-red-600" /></div></div></CardContent></Card>
      </div>

      <div className="space-y-4">
        <div className="flex gap-4">
          <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" /><Input placeholder="Search family members..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" /></div>
          <SelectField
            options={relationshipOptions}
            value={relationship}
            onChange={(e) => setRelationship(e.target.value)}
            placeholder="Relationship"
            className="w-full sm:w-48"
          />
        </div>
        <Card><CardContent className="p-0">
          {loading ? (<div className="p-4">{Array.from({ length: 5 }).map((_, i) => (<div key={i} className="flex items-center gap-4 p-4 border-b"><Skeleton className="h-10 w-10 rounded" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div></div>))}</div>) : members ? (
            <>
              <DataTable columns={familyColumns} data={members.data.members} keyExtractor={(row) => row.id} isLoading={loading} emptyMessage="No family members found" />
              <div className="border-t px-4 py-3 flex items-center justify-between"><p className="text-sm text-muted-foreground">Showing {(page - 1) * limit + 1} to {Math.min(page * limit, members.data.pagination.total)} of {members.data.pagination.total}</p><div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={page >= members.data.pagination.totalPages}><ChevronRight className="h-4 w-4" /></Button></div></div>
            </>
          ) : null}
        </CardContent></Card>
      </div>

      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent size="lg">
          <DialogHeader><DialogTitle>Add Family Member</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmit(onCreateSubmit)} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="patientId">Patient *</Label>
                <SelectField
                  id="patientId"
                  options={[]} // Would be populated from context or fetched
                  placeholder="Select patient"
                  error={errors.patientId?.message}
                  {...register('patientId')}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="firstName">First Name *</Label>
                <Input id="firstName" error={errors.firstName?.message} {...register('firstName')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="lastName">Last Name *</Label>
                <Input id="lastName" error={errors.lastName?.message} {...register('lastName')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="relationship">Relationship *</Label>
                <SelectField
                  id="relationship"
                  options={[
                    { value: 'Father', label: 'Father' },
                    { value: 'Mother', label: 'Mother' },
                    { value: 'Sibling', label: 'Sibling' },
                    { value: 'Spouse', label: 'Spouse' },
                    { value: 'Child', label: 'Child' },
                    { value: 'Grandparent', label: 'Grandparent' },
                    { value: 'Grandchild', label: 'Grandchild' },
                    { value: 'Aunt', label: 'Aunt' },
                    { value: 'Uncle', label: 'Uncle' },
                    { value: 'Cousin', label: 'Cousin' },
                    { value: 'Niece', label: 'Niece' },
                    { value: 'Nephew', label: 'Nephew' },
                    { value: 'Other', label: 'Other' },
                  ]}
                  error={errors.relationship?.message}
                  {...register('relationship')}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="dateOfBirth">Date of Birth</Label>
                <Input id="dateOfBirth" type="date" {...register('dateOfBirth')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="gender">Gender</Label>
                <SelectField
                  id="gender"
                  options={[
                    { value: 'MALE', label: 'Male' },
                    { value: 'FEMALE', label: 'Female' },
                    { value: 'OTHER', label: 'Other' },
                    { value: 'PREFER_NOT_TO_SAY', label: 'Prefer not to say' },
                  ]}
                  {...register('gender')}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="phone">Phone</Label>
              <Input id="phone" {...register('phone')} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" {...register('email')} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="address">Address</Label>
              <Input id="address" {...register('address')} />
            </div>
            <div className="space-y-2">
              <Label>Medical Conditions</Label>
              <div className="space-y-2">
                {watch('medicalConditions')?.map((condition: string, index: number) => (
                  <div key={index} className="flex gap-2">
                    <Input
                      value={condition}
                      onChange={(e) => {
                        const conditions = watch('medicalConditions') || [];
                        conditions[index] = e.target.value;
                        setValue('medicalConditions', conditions);
                      }}
                      placeholder="e.g., Diabetes, Hypertension"
                      className="flex-1"
                    />
                    <Button type="button" variant="ghost" size="icon" onClick={() => {
                      const conditions = watch('medicalConditions') || [];
                      conditions.splice(index, 1);
                      setValue('medicalConditions', conditions);
                    }}>
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
                <Button type="button" variant="outline" size="sm" onClick={() => {
                  const conditions = watch('medicalConditions') || [];
                  setValue('medicalConditions', [...conditions, '']);
                }}>
                  <Plus className="mr-2 h-4 w-4" />
                  Add Condition
                </Button>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input type="checkbox" id="isEmergencyContact" {...register('isEmergencyContact')} className="h-4 w-4" />
              <Label htmlFor="isEmergencyContact">Emergency Contact</Label>
            </div>
            <div className="flex items-center gap-2">
              <input type="checkbox" id="isDeceased" {...register('isDeceased')} className="h-4 w-4" />
              <Label htmlFor="isDeceased">Deceased</Label>
            </div>
            <div className="space-y-2" id="deceasedFields" style={{ display: 'none' }}>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="deceasedDate">Date of Death</Label>
                  <Input id="deceasedDate" type="date" {...register('deceasedDate')} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="causeOfDeath">Cause of Death</Label>
                  <Input id="causeOfDeath" {...register('causeOfDeath')} />
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateDialogOpen(false)}>Cancel</Button>
              <Button type="submit">Add Family Member</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

import { ChevronLeft, ChevronRight, Search, Plus, Users, Heart, Cross, X, Phone, Mail, MapPin, AlertCircle } from 'lucide-react';
import { useForm, watch, setValue } from 'react-hook_form';