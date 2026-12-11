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
import { Textarea } from '@/components/ui/textarea';
import { useForm } from 'react-hook_form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { referralApi, doctorApi, patientApi } from '@/services/api';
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
  ArrowRight,
  CheckCircle,
  XCircle,
  Clock,
  AlertCircle,
  Send,
} from 'lucide-react';
import { formatDate, formatDateTime, cn } from '@/utils/cn';

const referralStatusOptions = [
  { value: '', label: 'All Status' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'ACCEPTED', label: 'Accepted' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: 'EXPIRED', label: 'Expired' },
];

const urgencyOptions = [
  { value: '', label: 'All Urgency' },
  { value: 'ROUTINE', label: 'Routine' },
  { value: 'URGENT', label: 'Urgent' },
  { value: 'EMERGENCY', label: 'Emergency' },
];

const referralTabs = [
  { value: 'all', label: 'All', icon: Send },
  { value: 'pending', label: 'Pending', icon: Clock },
  { value: 'sent', label: 'Sent', icon: ArrowRight },
  { value: 'received', label: 'Received', icon: AlertCircle },
];

const referralColumns: Column<any>[] = [
  {
    key: 'referral',
    header: 'Referral',
    render: (row) => (
      <div>
        <p className="font-medium">{row.reason}</p>
        <p className="text-sm text-muted-foreground">{row.patient?.user?.firstName} {row.patient?.user?.lastName}</p>
      </div>
    ),
  },
  {
    key: 'fromDoctor',
    header: 'From',
    render: (row) => <p className="text-sm">Dr. {row.fromDoctor?.user?.firstName} {row.fromDoctor?.user?.lastName}</p>,
  },
  {
    key: 'toDoctor',
    header: 'To',
    render: (row) => <p className="text-sm">Dr. {row.toDoctor?.user?.firstName} {row.toDoctor?.user?.lastName}</p>,
  },
  { key: 'urgency', header: 'Urgency', render: (row) => {
    const colors: Record<string, any> = { ROUTINE: 'outline', URGENT: 'warning', EMERGENCY: 'destructive' };
    return <Badge variant={colors[row.urgency] || 'default'}>{row.urgency}</Badge>;
  }},
  { key: 'status', header: 'Status', render: (row) => {
    const colors: Record<string, any> = {
      PENDING: 'warning', ACCEPTED: 'info', REJECTED: 'destructive',
      COMPLETED: 'success', CANCELLED: 'secondary', EXPIRED: 'secondary',
    };
    return <Badge variant={colors[row.status] || 'default'}>{row.status}</Badge>;
  }},
  { key: 'date', header: 'Created', render: (row) => formatDateTime(row.createdAt) },
  { key: 'actions', header: 'Actions', render: (row) => (
    <div className="flex items-center gap-2">
      <Button variant="ghost" size="icon" asChild><a href={`/referrals/${row.id}`}><Eye className="h-4 w-4" /></a></Button>
      {row.status === 'PENDING' && row.toDoctor?.user?.id === 'current' && (
        <>
          <Button variant="ghost" size="icon" onClick={() => handleAccept(row.id)}><CheckCircle className="h-4 w-4 text-green-600" /></Button>
          <Button variant="ghost" size="icon" onClick={() => handleReject(row.id)}><XCircle className="h-4 w-4 text-red-600" /></Button>
        </>
      )}
    </div>
  )},
];

let handleAccept: (id: string) => void;
let handleReject: (id: string) => void;

export function ReferralsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('all');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [urgency, setUrgency] = useState('');
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
  const [rejectingReferralId, setRejectingReferralId] = useState<string | null>(null);

  const { data: referrals, isLoading: loading } = useQuery({
    queryKey: ['referrals', activeTab, page, limit, search, status, urgency],
    queryFn: () => referralApi.list({ page, limit, search, status, urgency }),
  });

  const { data: doctors } = useQuery({
    queryKey: ['doctors-list'],
    queryFn: () => doctorApi.list({ limit: 100 }),
  });

  const { data: patients } = useQuery({
    queryKey: ['patients-list'],
    queryFn: () => patientApi.list({ limit: 100 }),
  });

  const { data: stats } = useQuery({
    queryKey: ['referral-stats'],
    queryFn: () => referralApi.getStats(),
  });

  const createMutation = useMutation({
    mutationFn: (data: any) => referralApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['referrals'] });
      toast({ title: 'Referral created', variant: 'success' });
      setCreateDialogOpen(false);
    },
    onError: (error: any) => toast({ title: 'Failed to create', description: error.message, variant: 'destructive' }),
  });

  const acceptMutation = useMutation({
    mutationFn: (id: string) => referralApi.accept(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['referrals'] });
      toast({ title: 'Referral accepted', variant: 'success' });
    },
    onError: (error: any) => toast({ title: 'Failed to accept', description: error.message, variant: 'destructive' }),
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, responseNotes }: { id: string; responseNotes: string }) => referralApi.reject(id, responseNotes),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['referrals'] });
      toast({ title: 'Referral rejected', variant: 'success' });
      setRejectDialogOpen(false);
      setRejectingReferralId(null);
    },
    onError: (error: any) => toast({ title: 'Failed to reject', description: error.message, variant: 'destructive' }),
  });

  handleAccept = (id: string) => acceptMutation.mutate(id);
  handleReject = (id: string) => {
    setRejectingReferralId(id);
    setRejectDialogOpen(true);
  };

  const { register, handleSubmit, formState: { errors }, reset, watch, setValue } = useForm({
    resolver: zodResolver(z.object({
      patientId: z.string().uuid('Patient is required'),
      fromDoctorId: z.string().uuid().optional(),
      toDoctorId: z.string().uuid('Receiving doctor is required'),
      reason: z.string().min(1, 'Reason is required'),
      urgency: z.enum(['ROUTINE', 'URGENT', 'EMERGENCY']).default('ROUTINE'),
      notes: z.string().optional(),
      validUntil: z.string().optional(),
    })),
  });

  const onCreateSubmit = (data: any) => {
    createMutation.mutate(data);
    reset();
  };

  const { register: registerReject, handleSubmit: handleSubmitReject, formState: { errors: rejectErrors }, reset: resetReject } = useForm({
    resolver: zodResolver(z.object({ responseNotes: z.string().min(1, 'Reason is required') })),
  });

  const onRejectSubmit = (data: any) => {
    if (rejectingReferralId) {
      rejectMutation.mutate({ id: rejectingReferralId, responseNotes: data.responseNotes });
      resetReject();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Referrals</h1>
          <p className="text-muted-foreground">Manage patient referrals between providers</p>
        </div>
        <Button onClick={() => setCreateDialogOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          New Referral
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Total Referrals</p><p className="text-2xl font-bold">{stats?.data?.totalReferrals || 0}</p></div><div className="h-12 w-12 rounded-lg bg-blue-100 flex items-center justify-center"><Send className="h-6 w-6 text-blue-600" /></div></div></CardContent></Card>
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Pending</p><p className="text-2xl font-bold text-yellow-600">{stats?.data?.pending || 0}</p></div><div className="h-12 w-12 rounded-lg bg-yellow-100 flex items-center justify-center"><Clock className="h-6 w-6 text-yellow-600" /></div></div></CardContent></Card>
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Accepted</p><p className="text-2xl font-bold text-green-600">{stats?.data?.accepted || 0}</p></div><div className="h-12 w-12 rounded-lg bg-green-100 flex items-center justify-center"><CheckCircle className="h-6 w-6 text-green-600" /></div></div></CardContent></Card>
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Completed</p><p className="text-2xl font-bold text-green-600">{stats?.data?.completed || 0}</p></div><div className="h-12 w-12 rounded-lg bg-green-100 flex items-center justify-center"><CheckCircle className="h-6 w-6 text-green-600" /></div></div></CardContent></Card>
      </div>

      <Tabs defaultValue={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-4">
          {referralTabs.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value} className="gap-2">
              <tab.icon className="h-4 w-4" />
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="all">
          <div className="space-y-4">
            <div className="flex gap-4">
              <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" /><Input placeholder="Search referrals..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" /></div>
              <SelectField options={referralStatusOptions} value={status} onChange={(e) => setStatus(e.target.value)} placeholder="Status" className="w-full sm:w-36" />
              <SelectField options={urgencyOptions} value={urgency} onChange={(e) => setUrgency(e.target.value)} placeholder="Urgency" className="w-full sm:w-36" />
            </div>
            <Card><CardContent className="p-0">
              {loading ? (<div className="p-4">{Array.from({ length: 5 }).map((_, i) => (<div key={i} className="flex items-center gap-4 p-4 border-b"><Skeleton className="h-10 w-10 rounded" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div></div>))}</div>) : referrals ? (
                <>
                  <DataTable columns={referralColumns} data={referrals.data.referrals} keyExtractor={(row) => row.id} isLoading={loading} emptyMessage="No referrals found" />
                  <div className="border-t px-4 py-3 flex items-center justify-between"><p className="text-sm text-muted-foreground">Showing {(page - 1) * limit + 1} to {Math.min(page * limit, referrals.data.pagination.total)} of {referrals.data.pagination.total}</p><div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={page >= referrals.data.pagination.totalPages}><ChevronRight className="h-4 w-4" /></Button></div></div>
                </>
              ) : null}
            </CardContent></Card>
        </TabsContent>

        <TabsContent value="pending">
          <Card><CardContent className="p-0">
            {loading ? (<div className="p-4">{Array.from({ length: 5 }).map((_, i) => (<div key={i} className="flex items-center gap-4 p-4 border-b"><Skeleton className="h-10 w-10 rounded" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div></div>))}</div>) : referrals ? (
              <>
                <DataTable columns={referralColumns} data={referrals.data.referrals} keyExtractor={(row) => row.id} isLoading={loading} emptyMessage="No pending referrals" />
                <div className="border-t px-4 py-3 flex items-center justify-between"><p className="text-sm text-muted-foreground">Showing {(page - 1) * limit + 1} to {Math.min(page * limit, referrals.data.pagination.total)} of {referrals.data.pagination.total}</p><div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={page >= referrals.data.pagination.totalPages}><ChevronRight className="h-4 w-4" /></Button></div></div>
              </>
            ) : null}
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="sent">
          <Card><CardContent className="p-6"><p className="text-center text-muted-foreground">Sent referrals view - coming soon</p></CardContent></Card>
        </TabsContent>

        <TabsContent value="received">
          <Card><CardContent className="p-6"><p className="text-center text-muted-foreground">Received referrals view - coming soon</p></CardContent></Card>
        </TabsContent>
      </Tabs>

      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent size="lg">
          <DialogHeader><DialogTitle>Create Referral</DialogTitle></DialogHeader>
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
                <Label htmlFor="toDoctorId">To Doctor *</Label>
                <SelectField
                  id="toDoctorId"
                  options={doctors?.data?.doctors?.map((d: any) => ({
                    value: d.id,
                    label: `Dr. ${d.user?.firstName} ${d.user?.lastName} - ${d.specialization}`,
                  })) || []}
                  placeholder="Select receiving doctor"
                  error={errors.toDoctorId?.message}
                  {...register('toDoctorId')}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="reason">Reason for Referral *</Label>
                <Textarea id="reason" rows={3} error={errors.reason?.message} {...register('reason')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="urgency">Urgency *</Label>
                <SelectField
                  id="urgency"
                  options={[
                    { value: 'ROUTINE', label: 'Routine' },
                    { value: 'URGENT', label: 'Urgent' },
                    { value: 'EMERGENCY', label: 'Emergency' },
                  ]}
                  error={errors.urgency?.message}
                  {...register('urgency')}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="notes">Clinical Notes</Label>
              <Textarea id="notes" rows={4} {...register('notes')} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="validUntil">Valid Until</Label>
              <Input id="validUntil" type="datetime-local" {...register('validUntil')} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateDialogOpen(false)}>Cancel</Button>
              <Button type="submit">Create Referral</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={rejectDialogOpen} onOpenChange={setRejectDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Reject Referral</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmitReject(onRejectSubmit)} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="responseNotes">Reason for Rejection *</Label>
              <Textarea id="responseNotes" rows={4} error={rejectErrors.responseNotes?.message} {...registerReject('responseNotes')} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => { setRejectDialogOpen(false); setRejectingReferralId(null); }}>Cancel</Button>
              <Button type="submit" variant="destructive">Reject Referral</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

import { ChevronLeft, ChevronRight, Search, Plus, Send, Clock, AlertCircle, CheckCircle, XCircle, ArrowRight } from 'lucide-react';
import { useForm, watch, setValue } from 'react-hook_form';