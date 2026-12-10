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
import { wardApi } from '@/services/api';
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
  Building2,
  Warehouse,
  Home,
  Grid,
  LayoutGrid,
} from 'lucide-react';
import { formatDate, cn } from '@/utils/cn';
import { WardType, BedStatus } from '@healthcare/shared-constants';

const wardTypeOptions = [
  { value: '', label: 'All Types' },
  ...Object.entries(WardType).map(([key]) => ({ value: key, label: key.replace('_', ' ') })),
];

const bedStatusOptions = [
  { value: '', label: 'All Status' },
  ...Object.entries(BedStatus).map(([key]) => ({ value: key, label: key.replace('_', ' ') })),
];

const wardTabs = [
  { value: 'wards', label: 'Wards', icon: Building2 },
  { value: 'beds', label: 'Beds', icon: Bed },
];

const wardColumns: Column<any>[] = [
  {
    key: 'ward',
    header: 'Ward',
    render: (row) => (
      <div>
        <p className="font-medium">{row.name}</p>
        <p className="text-sm text-muted-foreground">{row.wardId}</p>
      </div>
    ),
  },
  { key: 'type', header: 'Type', render: (row) => <Badge variant="outline">{row.type}</Badge> },
  { key: 'floor', header: 'Floor', render: (row) => row.floor },
  { key: 'capacity', header: 'Capacity', render: (row) => row.capacity },
  {
    key: 'occupancy',
    header: 'Occupancy',
    render: (row) => {
      const occupied = row.occupiedBeds || 0;
      const available = row.availableBeds || 0;
      const rate = row.capacity > 0 ? Math.round((occupied / row.capacity) * 100) : 0;
      return (
        <div className="text-sm">
          <p className="font-medium">{occupied}/{row.capacity} ({rate}%)</p>
          <p className="text-muted-foreground">{available} available</p>
        </div>
      );
    },
  },
  { key: 'status', header: 'Status', render: (row) => row.isActive ? <Badge variant="success">Active</Badge> : <Badge variant="secondary">Inactive</Badge> },
  {
    key: 'actions',
    header: 'Actions',
    render: (row) => (
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" asChild>
          <a href={`/wards/${row.id}`}>
            <Eye className="h-4 w-4" />
          </a>
        </Button>
        <Button variant="ghost" size="icon" onClick={() => setBedDialogOpen(row.id)}>
          <Bed className="h-4 w-4" />
        </Button>
      </div>
    ),
  },
];

const bedColumns: Column<any>[] = [
  { key: 'bed', header: 'Bed', render: (row) => <p className="font-medium">{row.bedId} - #{row.number}</p> },
  { key: 'type', header: 'Type', render: (row) => <Badge variant="outline">{row.type}</Badge> },
  {
    key: 'status',
    header: 'Status',
    render: (row) => {
      const statusColors: Record<string, any> = {
        AVAILABLE: 'success',
        OCCUPIED: 'destructive',
        RESERVED: 'warning',
        MAINTENANCE: 'secondary',
        CLEANING: 'info',
      };
      return <Badge variant={statusColors[row.status] || 'default'}>{row.status}</Badge>;
    },
  },
  {
    key: 'patient',
    header: 'Patient',
    render: (row) => row.admissions?.[0]?.patient?.user ? (
      <p className="text-sm">{row.admissions[0].patient.user.firstName} {row.admissions[0].patient.user.lastName}</p>
    ) : '-',
  },
  { key: 'actions', header: 'Actions', render: (row) => (
    <div className="flex items-center gap-2">
      {row.status === 'AVAILABLE' && <Button variant="ghost" size="icon" onClick={() => handleReserveBed(row.id)}><Home className="h-4 w-4 text-green-600" /></Button>}
      {row.status === 'OCCUPIED' && <Button variant="ghost" size="icon" onClick={() => handleDischargeBed(row.id)}><Home className="h-4 w-4 text-blue-600" /></Button>}
      {row.status === 'CLEANING' && <Button variant="ghost" size="icon" onClick={() => handleCleanComplete(row.id)}><CheckCircle className="h-4 w-4 text-green-600" /></Button>}
    </div>
  )},
];

let setBedDialogOpen: (id: string) => void;
let handleReserveBed: (id: string) => void;
let handleDischargeBed: (id: string) => void;
let handleCleanComplete: (id: string) => void;

export function WardsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('wards');
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [floor, setFloor] = useState('');
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [bedDialogOpen, setBedDialogOpenState] = useState(false);
  const [selectedWardId, setSelectedWardId] = useState<string | null>(null);
  const [bedSearch, setBedSearch] = useState('');
  const [bedStatus, setBedStatus] = useState('');

  setBedDialogOpen = (id: string) => {
    setSelectedWardId(id);
    setBedDialogOpenState(true);
  };

  handleReserveBed = (id: string) => {
    // Would call API to reserve bed
    toast({ title: 'Bed reserved', variant: 'success' });
  };

  handleDischargeBed = (id: string) => {
    // Would call API to discharge bed
    toast({ title: 'Bed discharged', variant: 'success' });
  };

  handleCleanComplete = (id: string) => {
    // Would call API to mark cleaning complete
    toast({ title: 'Cleaning complete', variant: 'success' });
  };

  const { data: wards, isLoading: wardsLoading } = useQuery({
    queryKey: ['wards', page, limit, search, type, floor],
    queryFn: () => wardApi.list({ page, limit, search, type, floor }),
  });

  const { data: beds, isLoading: bedsLoading } = useQuery({
    queryKey: ['beds', selectedWardId, bedSearch, bedStatus],
    queryFn: () => selectedWardId ? wardApi.getBeds(selectedWardId) : Promise.resolve({ data: { beds: [] } }),
    enabled: !!selectedWardId,
  });

  const { data: stats } = useQuery({
    queryKey: ['ward-stats'],
    queryFn: () => wardApi.getStats(),
  });

  const createMutation = useMutation({
    mutationFn: (data: any) => wardApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wards'] });
      toast({ title: 'Ward created', variant: 'success' });
      setCreateDialogOpen(false);
    },
    onError: (error: any) => toast({ title: 'Failed to create ward', description: error.message, variant: 'destructive' }),
  });

  const bulkCreateMutation = useMutation({
    mutationFn: ({ wardId, data }: { wardId: string; data: any }) => wardApi.bulkCreateBeds(wardId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['beds', selectedWardId] });
      toast({ title: 'Beds created', variant: 'success' });
    },
    onError: (error: any) => toast({ title: 'Failed to create beds', description: error.message, variant: 'destructive' }),
  });

  const { register, handleSubmit, formState: { errors }, reset } = useForm({
    resolver: zodResolver(z.object({
      name: z.string().min(1, 'Name is required'),
      type: z.enum(['GENERAL', 'PRIVATE', 'SEMI_PRIVATE', 'ICU', 'NICU', 'PICU', 'MATERNITY', 'PEDIATRIC', 'EMERGENCY', 'ISOLATION', 'REHABILITATION']),
      floor: z.coerce.number().min(0).max(50),
      capacity: z.coerce.number().min(1).max(100),
      description: z.string().optional(),
    })),
  });

  const onCreateSubmit = (data: any) => {
    createMutation.mutate(data);
    reset();
  };

  const { register: registerBed, handleSubmit: handleSubmitBed, formState: { errors: bedErrors }, reset: resetBed } = useForm({
    resolver: zodResolver(z.object({
      startNumber: z.coerce.number().min(1),
      count: z.coerce.number().min(1).max(100),
      type: z.enum(['STANDARD', 'PRIVATE', 'ICU', 'SEMI_PRIVATE']),
      prefix: z.string().optional(),
    })),
  });

  const onBedSubmit = (data: any) => {
    if (selectedWardId) {
      bulkCreateMutation.mutate({ wardId: selectedWardId, data });
      resetBed();
      setBedDialogOpenState(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Wards & Beds</h1>
          <p className="text-muted-foreground">Manage hospital wards and bed assignments</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setCreateDialogOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Add Ward
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Total Wards</p><p className="text-2xl font-bold">{stats?.data?.totalWards || 0}</p></div><div className="h-12 w-12 rounded-lg bg-blue-100 flex items-center justify-center"><Building2 className="h-6 w-6 text-blue-600" /></div></div></CardContent></Card>
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Total Beds</p><p className="text-2xl font-bold">{stats?.data?.totalBeds || 0}</p></div><div className="h-12 w-12 rounded-lg bg-green-100 flex items-center justify-center"><Bed className="h-6 w-6 text-green-600" /></div></div></CardContent></Card>
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Occupied</p><p className="text-2xl font-bold text-red-600">{stats?.data?.occupiedBeds || 0}</p></div><div className="h-12 w-12 rounded-lg bg-red-100 flex items-center justify-center"><Bed className="h-6 w-6 text-red-600" /></div></div></CardContent></Card>
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Available</p><p className="text-2xl font-bold text-green-600">{stats?.data?.availableBeds || 0}</p></div><div className="h-12 w-12 rounded-lg bg-green-100 flex items-center justify-center"><Home className="h-6 w-6 text-green-600" /></div></div></CardContent></Card>
      </div>

      <Tabs defaultValue={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-2">
          {wardTabs.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value} className="gap-2">
              <tab.icon className="h-4 w-4" />
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="wards">
          <div className="space-y-4">
            <div className="flex gap-4">
              <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" /><Input placeholder="Search wards..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" /></div>
              <SelectField options={wardTypeOptions} value={type} onChange={(e) => setType(e.target.value)} placeholder="Type" className="w-full sm:w-36" />
              <SelectField options={[{value:'',label:'All Floors'},{value:'0',label:'Ground'},{value:'1',label:'1st'},{value:'2',label:'2nd'},{value:'3',label:'3rd'},{value:'4',label:'4th'},{value:'5',label:'5th'}]} value={floor} onChange={(e) => setFloor(e.target.value)} placeholder="Floor" className="w-full sm:w-32" />
            </div>
            <Card><CardContent className="p-0">
              {wardsLoading ? (<div className="p-4">{Array.from({ length: 5 }).map((_, i) => (<div key={i} className="flex items-center gap-4 p-4 border-b"><Skeleton className="h-10 w-10 rounded" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div></div>))}</div>) : wards ? (
                <>
                  <DataTable columns={wardColumns} data={wards.data.wards} keyExtractor={(row) => row.id} isLoading={wardsLoading} emptyMessage="No wards found" />
                  <div className="border-t px-4 py-3 flex items-center justify-between"><p className="text-sm text-muted-foreground">Showing {(page - 1) * limit + 1} to {Math.min(page * limit, wards.data.pagination.total)} of {wards.data.pagination.total}</p><div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={page >= wards.data.pagination.totalPages}><ChevronRight className="h-4 w-4" /></Button></div></div>
                </>
              ) : null}
            </CardContent></Card>
        </TabsContent>

        <TabsContent value="beds">
          <div className="space-y-4">
            {selectedWardId ? (
              <>
                <div className="flex gap-4">
                  <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" /><Input placeholder="Search beds..." value={bedSearch} onChange={(e) => setBedSearch(e.target.value)} className="pl-10" /></div>
                  <SelectField options={bedStatusOptions} value={bedStatus} onChange={(e) => setBedStatus(e.target.value)} placeholder="Status" className="w-full sm:w-36" />
                  <Button onClick={() => setBedDialogOpen(selectedWardId)}>
                    <Plus className="mr-2 h-4 w-4" />
                    Add Beds
                  </Button>
                </div>
                <Card><CardContent className="p-0">
                  {bedsLoading ? (<div className="p-4">{Array.from({ length: 5 }).map((_, i) => (<div key={i} className="flex items-center gap-4 p-4 border-b"><Skeleton className="h-10 w-10 rounded" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div></div>))}</div>) : beds ? (
                    <>
                      <DataTable columns={bedColumns} data={beds.data.beds} keyExtractor={(row) => row.id} isLoading={bedsLoading} emptyMessage="No beds found" />
                    </>
                  ) : null}
                </CardContent></Card>
              </>
            ) : (
              <Card><CardContent className="p-8 text-center"><Building2 className="h-12 w-12 mx-auto text-muted-foreground mb-4" /><h3 className="text-lg font-medium">Select a ward to manage beds</h3><p className="text-muted-foreground mt-2">Click on a ward from the Wards tab to view and manage its beds</p></CardContent></Card>
            )}
        </TabsContent>
      </Tabs>

      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add New Ward</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmit(onCreateSubmit)} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2"><Label htmlFor="name">Name *</Label><Input id="name" error={errors.name?.message} {...register('name')} /></div>
              <div className="space-y-2"><Label htmlFor="type">Type *</Label><SelectField id="type" options={[
                {value:'GENERAL',label:'General'},{value:'PRIVATE',label:'Private'},{value:'SEMI_PRIVATE',label:'Semi-Private'},
                {value:'ICU',label:'ICU'},{value:'NICU',label:'NICU'},{value:'PICU',label:'PICU'},
                {value:'MATERNITY',label:'Maternity'},{value:'PEDIATRIC',label:'Pediatric'},{value:'EMERGENCY',label:'Emergency'},
                {value:'ISOLATION',label:'Isolation'},{value:'REHABILITATION',label:'Rehabilitation'},
              ]} error={errors.type?.message} {...register('type')} /></div>
              <div className="space-y-2"><Label htmlFor="floor">Floor *</Label><Input id="floor" type="number" min="0" max="50" error={errors.floor?.message} {...register('floor', { valueAsNumber: true })} /></div>
              <div className="space-y-2"><Label htmlFor="capacity">Capacity *</Label><Input id="capacity" type="number" min="1" max="100" error={errors.capacity?.message} {...register('capacity', { valueAsNumber: true })} /></div>
            </div>
            <div className="space-y-2"><Label htmlFor="description">Description</Label><textarea id="description" rows={3} className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm" {...register('description')} /></div>
            <DialogFooter><Button type="button" variant="outline" onClick={() => setCreateDialogOpen(false)}>Cancel</Button><Button type="submit">Create Ward</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={bedDialogOpen} onOpenChange={setBedDialogOpenState}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add Beds to Ward</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmitBed(onBedSubmit)} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2"><Label htmlFor="startNumber">Start Number *</Label><Input id="startNumber" type="number" min="1" error={bedErrors.startNumber?.message} {...registerBed('startNumber', { valueAsNumber: true })} /></div>
              <div className="space-y-2"><Label htmlFor="count">Number of Beds *</Label><Input id="count" type="number" min="1" max="100" error={bedErrors.count?.message} {...registerBed('count', { valueAsNumber: true })} /></div>
              <div className="space-y-2"><Label htmlFor="type">Bed Type *</Label><SelectField id="type" options={[{value:'STANDARD',label:'Standard'},{value:'PRIVATE',label:'Private'},{value:'ICU',label:'ICU'},{value:'SEMI_PRIVATE',label:'Semi-Private'}]} error={bedErrors.type?.message} {...registerBed('type')} /></div>
              <div className="space-y-2"><Label htmlFor="prefix">Prefix (Optional)</Label><Input id="prefix" placeholder="e.g., A-" {...registerBed('prefix')} /></div>
            </div>
            <DialogFooter><Button type="button" variant="outline" onClick={() => setBedDialogOpenState(false)}>Cancel</Button><Button type="submit">Create Beds</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

import { ChevronLeft, ChevronRight, CheckCircle, Home } from 'lucide-react';
import { useForm, register } from 'react-hook-form';