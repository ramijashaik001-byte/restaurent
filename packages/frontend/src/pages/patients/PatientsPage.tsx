import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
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
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { patientApi } from '@/services/api';
import { toast } from '@/components/ui/toaster';
import {
  Search,
  Plus,
  Filter,
  ChevronDown,
  ChevronUp,
  MoreHorizontal,
  Edit,
  Eye,
  Trash2,
  UserPlus,
  Mail,
  Phone,
  Calendar,
  MapPin,
} from 'lucide-react';
import { formatDate, calculateAge, getInitials } from '@/utils/cn';
import { cn } from '@/utils/cn';

const patientStatusOptions = [
  { value: '', label: 'All Status' },
  { value: 'OUTPATIENT', label: 'Outpatient' },
  { value: 'INPATIENT', label: 'Inpatient' },
  { value: 'EMERGENCY', label: 'Emergency' },
  { value: 'DISCHARGED', label: 'Discharged' },
];

const createPatientSchema = z.object({
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  middleName: z.string().optional(),
  email: z.string().email('Invalid email'),
  phone: z.string().min(10, 'Phone number is required'),
  dateOfBirth: z.string().min(1, 'Date of birth is required'),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY']),
  bloodGroup: z.enum(['A_POSITIVE', 'A_NEGATIVE', 'B_POSITIVE', 'B_NEGATIVE', 'AB_POSITIVE', 'AB_NEGATIVE', 'O_POSITIVE', 'O_NEGATIVE']).optional(),
  address: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  postalCode: z.string().optional(),
  emergencyContactName: z.string().optional(),
  emergencyContactPhone: z.string().optional(),
  emergencyContactRelation: z.string().optional(),
});

type CreatePatientForm = z.infer<typeof createPatientSchema>;

const columns: Column<any>[] = [
  {
    key: 'patient',
    header: 'Patient',
    render: (row) => (
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-medium">
          {getInitials(row.user?.firstName || '', row.user?.lastName || '')}
        </div>
        <div>
          <p className="font-medium">{row.user?.firstName} {row.user?.lastName}</p>
          <p className="text-sm text-muted-foreground">{row.patientId} • {row.mrn}</p>
        </div>
      </div>
    ),
  },
  {
    key: 'age',
    header: 'Age',
    render: (row) => row.user?.dateOfBirth ? `${calculateAge(row.user.dateOfBirth)} yrs` : '-',
  },
  {
    key: 'gender',
    header: 'Gender',
    render: (row) => (
      <Badge variant="outline" className="text-xs">
        {row.user?.gender || '-'}
      </Badge>
    ),
  },
  {
    key: 'bloodGroup',
    header: 'Blood Group',
    render: (row) => row.user?.bloodGroup ? (
      <Badge variant="secondary">{row.user.bloodGroup.replace('_', '+')}</Badge>
    ) : '-',
  },
  {
    key: 'phone',
    header: 'Contact',
    render: (row) => (
      <div className="text-sm">
        <p>{row.user?.phone || '-'}</p>
        <p className="text-muted-foreground">{row.user?.email || '-'}</p>
      </div>
    ),
  },
  {
    key: 'status',
    header: 'Status',
    render: (row) => {
      const latestAdmission = row.admissions?.[0];
      const status = latestAdmission?.status || 'OUTPATIENT';
      const statusColors: Record<string, 'default' | 'success' | 'warning' | 'destructive' | 'info'> = {
        OUTPATIENT: 'default',
        INPATIENT: 'info',
        EMERGENCY: 'destructive',
        DISCHARGED: 'success',
        TRANSFERRED: 'warning',
      };
      return <Badge variant={statusColors[status] || 'default'}>{status}</Badge>;
    },
  },
  {
    key: 'actions',
    header: 'Actions',
    render: (row) => (
      <div className="flex items-center gap-2">
        <Link to={`/patients/${row.id}`} className="p-2 text-muted-foreground hover:text-primary">
          <Eye className="h-4 w-4" />
        </Link>
        <Button variant="ghost" size="icon" className="h-8 w-8">
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </div>
    ),
  },
];

export function PatientsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [status, setStatus] = useState(searchParams.get('status') || '');
  const [page, setPage] = useState(Number(searchParams.get('page')) || 1);
  const [limit] = useState(20);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const { data, isLoading: loading } = useQuery({
    queryKey: ['patients', page, limit, search, status],
    queryFn: () => patientApi.list({ page, limit, search, status }),
  });

  const createMutation = useMutation({
    mutationFn: (data: CreatePatientForm) => patientApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['patients'] });
      toast({ title: 'Patient created', variant: 'success' });
      setCreateDialogOpen(false);
    },
    onError: (error: any) => {
      toast({ title: 'Failed to create patient', description: error.message, variant: 'destructive' });
    },
  });

  const { register, handleSubmit, formState: { errors }, reset } = useForm<CreatePatientForm>({
    resolver: zodResolver(createPatientSchema),
  });

  const onCreateSubmit = (data: CreatePatientForm) => {
    createMutation.mutate(data);
    reset();
  };

  const handleSearchChange = (value: string) => {
    setSearch(value);
    setPage(1);
  };

  const handleStatusChange = (value: string) => {
    setStatus(value);
    setPage(1);
  };

  const handlePageChange = (newPage: number) => {
    setPage(newPage);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Patients</h1>
          <p className="text-muted-foreground">Manage patient records and information</p>
        </div>
        <Button onClick={() => setCreateDialogOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          New Patient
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
                placeholder="Search patients..."
                value={search}
                onChange={(e) => handleSearchChange(e.target.value)}
                className="pl-10"
              />
            </div>
            <SelectField
              options={patientStatusOptions}
              value={status}
              onChange={handleStatusChange}
              placeholder="Filter by status"
              className="w-full sm:w-48"
            />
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
                data={data.data.patients}
                keyExtractor={(row) => row.id}
                isLoading={loading}
                emptyMessage="No patients found"
                onRowClick={(row) => window.location.href = `/patients/${row.id}`}
                hoverable
              />
              <div className="border-t px-4 py-3 flex items-center justify-between">
                <p className="text-sm text-muted-foreground">
                  Showing {(page - 1) * limit + 1} to {Math.min(page * limit, data.data.pagination.total)} of {data.data.pagination.total} patients
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handlePageChange(page - 1)}
                    disabled={page === 1}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handlePageChange(page + 1)}
                    disabled={page >= data.data.pagination.totalPages}
                  >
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
            <DialogTitle>Add New Patient</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit(onCreateSubmit)} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="firstName">First Name *</Label>
                <Input id="firstName" error={errors.firstName?.message} {...register('firstName')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="lastName">Last Name *</Label>
                <Input id="lastName" error={errors.lastName?.message} {...register('lastName')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="middleName">Middle Name</Label>
                <Input id="middleName" {...register('middleName')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Email *</Label>
                <Input id="email" type="email" error={errors.email?.message} {...register('email')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone">Phone *</Label>
                <Input id="phone" error={errors.phone?.message} {...register('phone')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="dateOfBirth">Date of Birth *</Label>
                <Input id="dateOfBirth" type="date" error={errors.dateOfBirth?.message} {...register('dateOfBirth')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="gender">Gender *</Label>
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
              <div className="space-y-2">
                <Label htmlFor="bloodGroup">Blood Group</Label>
                <SelectField
                  id="bloodGroup"
                  options={[
                    { value: '', label: 'Select' },
                    { value: 'A_POSITIVE', label: 'A+' },
                    { value: 'A_NEGATIVE', label: 'A-' },
                    { value: 'B_POSITIVE', label: 'B+' },
                    { value: 'B_NEGATIVE', label: 'B-' },
                    { value: 'AB_POSITIVE', label: 'AB+' },
                    { value: 'AB_NEGATIVE', label: 'AB-' },
                    { value: 'O_POSITIVE', label: 'O+' },
                    { value: 'O_NEGATIVE', label: 'O-' },
                  ]}
                  {...register('bloodGroup')}
                />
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
            <div className="border-t pt-4">
              <h4 className="font-medium mb-3">Emergency Contact</h4>
              <div className="grid gap-4 md:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="emergencyContactName">Name</Label>
                  <Input id="emergencyContactName" {...register('emergencyContactName')} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="emergencyContactPhone">Phone</Label>
                  <Input id="emergencyContactPhone" {...register('emergencyContactPhone')} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="emergencyContactRelation">Relation</Label>
                  <Input id="emergencyContactRelation" {...register('emergencyContactRelation')} />
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateDialogOpen(false)}>Cancel</Button>
              <Button type="submit" loading={createMutation.isPending}>Create Patient</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

import { ChevronLeft, ChevronRight } from 'lucide-react';