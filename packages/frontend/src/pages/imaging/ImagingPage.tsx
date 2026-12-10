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
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { imagingApi } from '@/services/api';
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
  Scan,
  CheckCircle,
  XCircle,
  FileText,
  Image,
  AlertCircle,
} from 'lucide-react';
import { formatDate, formatDateTime, cn } from '@/utils/cn';
import { ImagingStatus } from '@healthcare/shared-constants';

const imagingStatusOptions = [
  { value: '', label: 'All Status' },
  { value: 'ORDERED', label: 'Ordered' },
  { value: 'SCHEDULED', label: 'Scheduled' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'REPORTED', label: 'Reported' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

const priorityOptions = [
  { value: '', label: 'All Priorities' },
  { value: 'STAT', label: 'STAT' },
  { value: 'URGENT', label: 'Urgent' },
  { value: 'ROUTINE', label: 'Routine' },
];

const imagingTabs = [
  { value: 'orders', label: 'Imaging Orders', icon: Scan },
  { value: 'modalities', label: 'Modalities', icon: Image },
  { value: 'results', label: 'Results', icon: FileText },
];

const orderColumns: Column<any>[] = [
  {
    key: 'order',
    header: 'Order',
    render: (row) => (
      <div>
        <p className="font-medium">{row.orderId}</p>
        <p className="text-sm text-muted-foreground">
          {row.patient?.user?.firstName} {row.patient?.user?.lastName} ({row.patient?.patientId})
        </p>
      </div>
    ),
  },
  { key: 'modality', header: 'Modality', render: (row) => <p className="font-medium">{row.modality?.name}</p> },
  { key: 'bodyPart', header: 'Body Part', render: (row) => row.bodyPart },
  { key: 'contrast', header: 'Contrast', render: (row) => row.contrastRequired ? <Badge variant="secondary">Yes</Badge> : <Badge variant="outline">No</Badge> },
  { key: 'doctor', header: 'Ordered By', render: (row) => <p className="text-sm">Dr. {row.doctor?.user?.firstName} {row.doctor?.user?.lastName}</p> },
  { key: 'date', header: 'Ordered', render: (row) => formatDateTime(row.orderedAt) },
  { key: 'priority', header: 'Priority', render: (row) => (
    row.priority === 'STAT' ? <Badge variant="destructive">STAT</Badge> :
    row.priority === 'URGENT' ? <Badge variant="warning">Urgent</Badge> :
    <Badge variant="outline">Routine</Badge>
  )},
  { key: 'status', header: 'Status', render: (row) => {
    const statusColors: Record<string, any> = {
      ORDERED: 'default', SCHEDULED: 'info', IN_PROGRESS: 'warning',
      COMPLETED: 'success', REPORTED: 'success', CANCELLED: 'destructive',
    };
    return <Badge variant={statusColors[row.status] || 'default'}>{row.status}</Badge>;
  }},
  { key: 'actions', header: 'Actions', render: (row) => (
    <div className="flex items-center gap-2">
      <Button variant="ghost" size="icon" asChild><a href={`/imaging/orders/${row.id}`}><Eye className="h-4 w-4" /></a></Button>
      {row.status === 'ORDERED' && <Button variant="ghost" size="icon" onClick={() => handleSchedule(row.id)}><Scan className="h-4 w-4 text-blue-600" /></Button>}
      {row.status === 'SCHEDULED' && <Button variant="ghost" size="icon" onClick={() => handleStart(row.id)}><Scan className="h-4 w-4 text-yellow-600" /></Button>}
      {row.status === 'IN_PROGRESS' && <Button variant="ghost" size="icon" onClick={() => handleComplete(row.id)}><CheckCircle className="h-4 w-4 text-green-600" /></Button>}
      {row.status === 'COMPLETED' && <Button variant="ghost" size="icon" onClick={() => handleReport(row.id)}><FileText className="h-4 w-4 text-blue-600" /></Button>}
    </div>
  )},
];

const modalityColumns: Column<any>[] = [
  { key: 'modalityId', header: 'Modality ID', render: (row) => <p className="font-medium">{row.modalityId}</p> },
  { key: 'name', header: 'Name', render: (row) => <p className="font-medium">{row.name}</p> },
  { key: 'code', header: 'Code', render: (row) => <code className="px-2 py-1 bg-muted rounded">{row.code}</code> },
  { key: 'price', header: 'Price', render: (row) => `₹${row.price.toLocaleString()}` },
  { key: 'isActive', header: 'Status', render: (row) => row.isActive ? <Badge variant="success">Active</Badge> : <Badge variant="secondary">Inactive</Badge> },
];

const resultColumns: Column<any>[] = [
  { key: 'date', header: 'Date', render: (row) => formatDateTime(row.createdAt) },
  { key: 'order', header: 'Order', render: (row) => row.order?.orderId || '-' },
  { key: 'modality', header: 'Modality', render: (row) => row.modality?.name || '-' },
  { key: 'patient', header: 'Patient', render: (row) => row.order?.patient?.user?.firstName + ' ' + row.order?.patient?.user?.lastName },
  { key: 'reportStatus', header: 'Report', render: (row) => row.reportStatus === 'REPORTED' ? <Badge variant="success">Reported</Badge> : <Badge variant="warning">Pending</Badge> },
  { key: 'reportedAt', header: 'Reported At', render: (row) => row.reportedAt ? formatDateTime(row.reportedAt) : '-' },
];

let handleSchedule: (id: string) => void;
let handleStart: (id: string) => void;
let handleComplete: (id: string) => void;
let handleReport: (id: string) => void;

export function ImagingPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('orders');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [page, setPage] = useState(1);
  const [limit] = useState(20);

  const { data: orders, isLoading: ordersLoading } = useQuery({
    queryKey: ['imaging-orders', page, limit, search, status, priority],
    queryFn: () => imagingApi.getOrders({ page, limit, search, status, priority }),
  });

  const { data: modalities, isLoading: modLoading } = useQuery({
    queryKey: ['imaging-modalities', page, limit, search],
    queryFn: () => imagingApi.getModalities({ page, limit, search }),
  });

  const { data: results, isLoading: resultsLoading } = useQuery({
    queryKey: ['imaging-results', page, limit, search],
    queryFn: () => imagingApi.getResults({ page, limit, search }),
  );

  const { data: stats } = useQuery({
    queryKey: ['imaging-stats'],
    queryFn: () => imagingApi.getStats?.() || Promise.resolve({ data: { totalModalities: 0, totalOrders: 0, pendingOrders: 0, completedToday: 0 } }),
  });

  const scheduleMutation = useMutation({
    mutationFn: (id: string) => imagingApi.updateOrder(id, { status: ImagingStatus.SCHEDULED }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['imaging-orders'] }); toast({ title: 'Order scheduled', variant: 'success' }); },
  });

  const startMutation = useMutation({
    mutationFn: (id: string) => imagingApi.updateOrder(id, { status: ImagingStatus.IN_PROGRESS }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['imaging-orders'] }); toast({ title: 'Imaging started', variant: 'success' }); },
  });

  const completeMutation = useMutation({
    mutationFn: (id: string) => imagingApi.updateOrder(id, { status: ImagingStatus.COMPLETED }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['imaging-orders'] }); toast({ title: 'Imaging completed', variant: 'success' }); },
  });

  const reportMutation = useMutation({
    mutationFn: (id: string) => imagingApi.updateOrder(id, { status: ImagingStatus.REPORTED }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['imaging-orders'] }); toast({ title: 'Report generated', variant: 'success' }); },
  });

  handleSchedule = (id: string) => scheduleMutation.mutate(id);
  handleStart = (id: string) => startMutation.mutate(id);
  handleComplete = (id: string) => completeMutation.mutate(id);
  handleReport = (id: string) => reportMutation.mutate(id);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Imaging</h1>
          <p className="text-muted-foreground">Manage radiology orders, modalities, and results</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" asChild><a href="/imaging/modalities/new"><Plus className="mr-2 h-4 w-4" /> Add Modality</a></Button>
          <Button asChild><a href="/imaging/orders/new"><Plus className="mr-2 h-4 w-4" /> New Order</a></Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Modalities</p><p className="text-2xl font-bold">{stats?.data?.totalModalities || 0}</p></div><div className="h-12 w-12 rounded-lg bg-blue-100 flex items-center justify-center"><Scan className="h-6 w-6 text-blue-600" /></div></div></CardContent></Card>
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Total Orders</p><p className="text-2xl font-bold">{stats?.data?.totalOrders || 0}</p></div><div className="h-12 w-12 rounded-lg bg-green-100 flex items-center justify-center"><Scan className="h-6 w-6 text-green-600" /></div></div></CardContent></Card>
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Pending Orders</p><p className="text-2xl font-bold text-yellow-600">{stats?.data?.pendingOrders || 0}</p></div><div className="h-12 w-12 rounded-lg bg-yellow-100 flex items-center justify-center"><AlertCircle className="h-6 w-6 text-yellow-600" /></div></div></CardContent></Card>
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Completed Today</p><p className="text-2xl font-bold text-green-600">{stats?.data?.completedToday || 0}</p></div><div className="h-12 w-12 rounded-lg bg-green-100 flex items-center justify-center"><CheckCircle className="h-6 w-6 text-green-600" /></div></div></CardContent></Card>
      </div>

      <Tabs defaultValue={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-3">
          {imagingTabs.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value} className="gap-2">
              <tab.icon className="h-4 w-4" />
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="orders">
          <div className="space-y-4">
            <div className="flex gap-4">
              <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" /><Input placeholder="Search orders..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" /></div>
              <SelectField options={imagingStatusOptions} value={status} onChange={(e) => setStatus(e.target.value)} placeholder="Status" className="w-full sm:w-36" />
              <SelectField options={priorityOptions} value={priority} onChange={(e) => setPriority(e.target.value)} placeholder="Priority" className="w-full sm:w-36" />
            </div>
            <Card><CardContent className="p-0">
              {ordersLoading ? (<div className="p-4">{Array.from({ length: 5 }).map((_, i) => (<div key={i} className="flex items-center gap-4 p-4 border-b"><Skeleton className="h-10 w-10 rounded" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div></div>))}</div>) : orders ? (
                <>
                  <DataTable columns={orderColumns} data={orders.data.orders} keyExtractor={(row) => row.id} isLoading={ordersLoading} emptyMessage="No imaging orders found" />
                  <div className="border-t px-4 py-3 flex items-center justify-between">
                    <p className="text-sm text-muted-foreground">Showing {(page - 1) * limit + 1} to {Math.min(page * limit, orders.data.pagination.total)} of {orders.data.pagination.total}</p>
                    <div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={page >= orders.data.pagination.totalPages}><ChevronRight className="h-4 w-4" /></Button></div>
                  </div>
                </>
              ) : null}
            </CardContent></Card>
        </TabsContent>

        <TabsContent value="modalities">
          <div className="space-y-4">
            <div className="flex gap-4">
              <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" /><Input placeholder="Search modalities..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" /></div>
            </div>
            <Card><CardContent className="p-0">
              {modLoading ? (<div className="p-4">{Array.from({ length: 5 }).map((_, i) => (<div key={i} className="flex items-center gap-4 p-4 border-b"><Skeleton className="h-10 w-10 rounded" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div></div>))}</div>) : modalities ? (
                <>
                  <DataTable columns={modalityColumns} data={modalities.data.modalities} keyExtractor={(row) => row.id} isLoading={modLoading} emptyMessage="No modalities found" />
                  <div className="border-t px-4 py-3 flex items-center justify-between"><p className="text-sm text-muted-foreground">Showing {(page - 1) * limit + 1} to {Math.min(page * limit, modalities.data.pagination.total)} of {modalities.data.pagination.total}</p><div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={page >= modalities.data.pagination.totalPages}><ChevronRight className="h-4 w-4" /></Button></div></div>
                </>
              ) : null}
            </CardContent></Card>
        </TabsContent>

        <TabsContent value="results">
          <div className="space-y-4">
            <div className="flex gap-4">
              <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" /><Input placeholder="Search results..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" /></div>
            </div>
            <Card><CardContent className="p-0">
              {resultsLoading ? (<div className="p-4">{Array.from({ length: 5 }).map((_, i) => (<div key={i} className="flex items-center gap-4 p-4 border-b"><Skeleton className="h-10 w-10 rounded" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div></div>))}</div>) : results ? (
                <>
                  <DataTable columns={resultColumns} data={results.data.results} keyExtractor={(row) => row.id} isLoading={resultsLoading} emptyMessage="No imaging results found" />
                  <div className="border-t px-4 py-3 flex items-center justify-between"><p className="text-sm text-muted-foreground">Showing {(page - 1) * limit + 1} to {Math.min(page * limit, results.data.pagination.total)} of {results.data.pagination.total}</p><div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={page >= results.data.pagination.totalPages}><ChevronRight className="h-4 w-4" /></Button></div></div>
                </>
              ) : null}
            </CardContent></Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

import { ChevronLeft, ChevronRight, AlertCircle, CheckCircle } from 'lucide-react';