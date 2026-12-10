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
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { doctorApi } from '@/services/api';
import { toast } from '@/components/ui/toaster';
import {
  Search,
  Plus,
  Filter,
  MoreHorizontal,
  Edit,
  Eye,
  Calendar,
  UserPlus,
  Stethoscope,
} from 'lucide-react';
import { formatDate, getInitials, cn } from '@/utils/cn';

const doctorStatusOptions = [
  { value: '', label: 'All Status' },
  { value: 'true', label: 'Available' },
  { value: 'false', label: 'Unavailable' },
];

const createDoctorSchema = z.object({
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  email: z.string().email('Invalid email'),
  phone: z.string().min(10, 'Phone number is required'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  licenseNumber: z.string().min(1, 'License number is required'),
  specialization: z.string().min(1, 'Specialization is required'),
  subSpecialization: z.string().optional(),
  qualification: z.array(z.string()).min(1, 'At least one qualification is required'),
  experienceYears: z.coerce.number().min(0),
  consultationFee: z.coerce.number().min(0),
  bio: z.string().optional(),
  languages: z.array(z.string()).default([]),
});

type CreateDoctorForm = z.infer<typeof createDoctorSchema>;

const columns: Column<any>[] = [
  {
    key: 'doctor',
    header: 'Doctor',
    render: (row) => (
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-medium">
          {getInitials(row.user?.firstName || '', row.user?.lastName || '')}
        </div>
        <div>
          <p className="font-medium">Dr. {row.user?.firstName} {row.user?.lastName}</p>
          <p className="text-sm text-muted-foreground">{row.employeeId} • {row.licenseNumber}</p>
        </div>
      </div>
    ),
  },
  {
    key: 'specialization',
    header: 'Specialization',
    render: (row) => (
      <div>
        <p className="font-medium">{row.specialization}</p>
        {row.subSpecialization && <p className="text-sm text-muted-foreground">{row.subSpecialization}</p>}
      </div>
    ),
  },
  {
    key: 'experience',
    header: 'Experience',
    render: (row) => `${row.experienceYears} years`,
  },
  {
    key: 'fee',
    header: 'Consultation Fee',
    render: (row) => `₹${row.consultationFee.toLocaleString()}`,
  },
  {
    key: 'availability',
    header: 'Status',
    render: (row) => (
      <Badge variant={row.isAvailable ? 'success' : 'secondary'}>
        {row.isAvailable ? 'Available' : 'Unavailable'}
      </Badge>
    ),
  },
  {
    key: 'rating',
    header: 'Rating',
    render: (row) => (
      <div className="flex items-center gap-1">
        <span className="font-medium">{row.rating.toFixed(1)}</span>
        <span className="text-muted-foreground text-sm">({row.reviewCount} reviews)</span>
      </div>
    ),
  },
  {
    key: 'actions',
    header: 'Actions',
    render: (row) => (
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" asChild>
          <a href={`/doctors/${row.id}`}>
            <Eye className="h-4 w-4" />
          </a>
        </Button>
        <Button variant="ghost" size="icon">
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </div>
    ),
  },
];

export function DoctorsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [specialization, setSpecialization] = useState(searchParams.get('specialization') || '');
  const [isAvailable, setIsAvailable] = useState(searchParams.get('isAvailable') || '');
  const [page, setPage] = useState(Number(searchParams.get('page')) || 1);
  const [limit] = useState(20);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);

  const { data, isLoading: loading } = useQuery({
    queryKey: ['doctors', page, limit, search, specialization, isAvailable],
    queryFn: () => doctorApi.list({ page, limit, search, specialization, isAvailable }),
  });

  const createMutation = useMutation({
    mutationFn: (data: CreateDoctorForm) => doctorApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['doctors'] });
      toast({ title: 'Doctor created', variant: 'success' });
      setCreateDialogOpen(false);
    },
    onError: (error: any) => {
      toast({ title: 'Failed to create doctor', description: error.message, variant: 'destructive' });
    },
  });

  const { register, handleSubmit, formState: { errors }, reset, watch, setValue } = useForm<CreateDoctorForm>({
    resolver: zodResolver(createDoctorSchema),
    defaultValues: { qualification: [''], languages: [''] },
  });

  const qualifications = watch('qualification');
  const languages = watch('language');

  const onCreateSubmit = (data: CreateDoctorForm) => {
    createMutation.mutate({
      ...data,
      qualification: data.qualification.filter(q => q.trim()),
      languages: data.languages.filter(l => l.trim()),
    });
    reset();
  };

  const handleSearchChange = (value: string) => {
    setSearch(value);
    setPage(1);
  };

  const handleSpecializationChange = (value: string) => {
    setSpecialization(value);
    setPage(1);
  };

  const handleAvailabilityChange = (value: string) => {
    setIsAvailable(value);
    setPage(1);
  };

  const addQualification = () => setValue('qualification', [...qualifications, '']);
  const removeQualification = (index: number) => setValue('qualification', qualifications.filter((_, i) => i !== index));
  const addLanguage = () => setValue('languages', [...languages, '']);
  const removeLanguage = (index: number) => setValue('languages', languages.filter((_, i) => i !== index));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Doctors</h1>
          <p className="text-muted-foreground">Manage doctor profiles and schedules</p>
        </div>
        <Button onClick={() => setCreateDialogOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Add Doctor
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
                placeholder="Search doctors..."
                value={search}
                onChange={(e) => handleSearchChange(e.target.value)}
                className="pl-10"
              />
            </div>
            <Input
              placeholder="Filter by specialization"
              value={specialization}
              onChange={(e) => handleSpecializationChange(e.target.value)}
              className="w-full sm:w-48"
            />
            <SelectField
              options={doctorStatusOptions}
              value={isAvailable}
              onChange={handleAvailabilityChange}
              placeholder="Availability"
              className="w-full sm:w-40"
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
                data={data.data.doctors}
                keyExtractor={(row) => row.id}
                isLoading={loading}
                emptyMessage="No doctors found"
                hoverable
              />
              <div className="border-t px-4 py-3 flex items-center justify-between">
                <p className="text-sm text-muted-foreground">
                  Showing {(page - 1) * limit + 1} to {Math.min(page * limit, data.data.pagination.total)} of {data.data.pagination.total} doctors
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage(page - 1)}
                    disabled={page === 1}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage(page + 1)}
                    disabled={page >= data.data.pagination.totalPages}
                  >
                    Next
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
            <DialogTitle>Add New Doctor</DialogTitle>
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
                <Label htmlFor="email">Email *</Label>
                <Input id="email" type="email" error={errors.email?.message} {...register('email')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone">Phone *</Label>
                <Input id="phone" error={errors.phone?.message} {...register('phone')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Password *</Label>
                <Input id="password" type="password" error={errors.password?.message} {...register('password')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="licenseNumber">License Number *</Label>
                <Input id="licenseNumber" error={errors.licenseNumber?.message} {...register('licenseNumber')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="specialization">Specialization *</Label>
                <Input id="specialization" error={errors.specialization?.message} {...register('specialization')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="subSpecialization">Sub-Specialization</Label>
                <Input id="subSpecialization" {...register('subSpecialization')} />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Qualifications *</Label>
              <div className="space-y-2">
                {qualifications.map((qual, index) => (
                  <div key={index} className="flex gap-2">
                    <Input
                      value={qual}
                      onChange={(e) => {
                        const newQuals = [...qualifications];
                        newQuals[index] = e.target.value;
                        setValue('qualification', newQuals);
                      }}
                      placeholder="e.g., MBBS, MD (Cardiology)"
                      className="flex-1"
                    />
                    {qualifications.length > 1 && (
                      <Button type="button" variant="ghost" size="icon" onClick={() => removeQualification(index)}>
                        <X className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                ))}
                <Button type="button" variant="outline" size="sm" onClick={addQualification}>
                  <Plus className="mr-2 h-4 w-4" />
                  Add Qualification
                </Button>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="experienceYears">Experience (Years) *</Label>
                <Input id="experienceYears" type="number" min="0" error={errors.experienceYears?.message} {...register('experienceYears', { valueAsNumber: true })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="consultationFee">Consultation Fee (₹) *</Label>
                <Input id="consultationFee" type="number" min="0" error={errors.consultationFee?.message} {...register('consultationFee', { valueAsNumber: true })} />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="bio">Bio</Label>
              <textarea
                id="bio"
                rows={3}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                {...register('bio')}
              />
            </div>

            <div className="space-y-2">
              <Label>Languages</Label>
              <div className="space-y-2">
                {languages.map((lang, index) => (
                  <div key={index} className="flex gap-2">
                    <Input
                      value={lang}
                      onChange={(e) => {
                        const newLangs = [...languages];
                        newLangs[index] = e.target.value;
                        setValue('languages', newLangs);
                      }}
                      placeholder="e.g., English, Hindi"
                      className="flex-1"
                    />
                    {languages.length > 1 && (
                      <Button type="button" variant="ghost" size="icon" onClick={() => removeLanguage(index)}>
                        <X className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                ))}
                <Button type="button" variant="outline" size="sm" onClick={addLanguage}>
                  <Plus className="mr-2 h-4 w-4" />
                  Add Language
                </Button>
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateDialogOpen(false)}>Cancel</Button>
              <Button type="submit" loading={createMutation.isPending}>Create Doctor</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

import { X } from 'lucide-react';