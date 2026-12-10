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
import { labApi } from '@/services/api';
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
  FlaskConical,
  CheckCircle,
  XCircle,
  FileText,
  AlertCircle,
} from 'lucide-react';
import { formatDate, formatDateTime, cn } from '@/utils/cn';
import { LabTestStatus } from '@healthcare/shared-constants';

const labTestStatusOptions = [
  { value: '', label: 'All Status' },
  { value: 'ORDERED', label: 'Ordered' },
  { value: 'SAMPLE_COLLECTED', label: 'Sample Collected' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'VERIFIED', label: 'Verified' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: 'REJECTED', label: 'Rejected' },
];

const priorityOptions = [
  { value: '', label: 'All Priorities' },
  { value: 'STAT', label: 'STAT' },
  { value: 'URGENT', label: 'Urgent' },
  { value: 'ROUTINE', label: 'Routine' },
];

const labTabs = [
  { value: 'orders', label: 'Lab Orders', icon: FlaskConical },
  { value: 'tests', label: 'Test Catalog', icon: FileText },
  { value: 'results', label: 'Results', icon: CheckCircle },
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
  { key: 'test', header: 'Test', render: (row) => <p className="font-medium">{row.test?.name}</p> },
  { key: 'doctor', header: 'Ordered By', render: (row) => <p className="text-sm">Dr. {row.doctor?.user?.firstName} {row.doctor?.user?.lastName}</p> },
  { key: 'date', header: 'Ordered', render: (row) => formatDateTime(row.orderedAt) },
  { key: 'priority', header: 'Priority', render: (row) => (
    row.priority === 'STAT' ? <Badge variant="destructive">STAT</Badge> :
    row.priority === 'URGENT' ? <Badge variant="warning">Urgent</Badge> :
    <Badge variant="outline">Routine</Badge>
  )},
  { key: 'status', header: 'Status', render: (row) => {
    const statusColors: Record<string, any> = {
      ORDERED: 'default', SAMPLE_COLLECTED: 'info', IN_PROGRESS: 'warning',
      COMPLETED: 'success', VERIFIED: 'success', CANCELLED: 'destructive', REJECTED: 'destructive',
    };
    return <Badge variant={statusColors[row.status] || 'default'}>{row.status}</Badge>;
  }},
  { key: 'actions', header: 'Actions', render: (row) => (
    <div className="flex items-center gap-2">
      <Button variant="ghost" size="icon" asChild><a href={`/laboratory/orders/${row.id}`}><Eye className="h-4 w-4" /></a></Button>
      {row.status === 'ORDERED' && <Button variant="ghost" size="icon" onClick={() => handleCollectSample(row.id)}><FlaskConical className="h-4 w-4 text-blue-600" /></Button>}
      {row.status === 'SAMPLE_COLLECTED' && <Button variant="ghost" size="icon" onClick={() => handleStartTest(row.id)}><FlaskConical className="h-4 w-4 text-yellow-600" /></Button>}
      {row.status === 'IN_PROGRESS' && <Button variant="ghost" size="icon" onClick={() => handleCompleteTest(row.id)}><CheckCircle className="h-4 w-4 text-green-600" /></Button>}
      {row.status === 'COMPLETED' && <Button variant="ghost" size="icon" onClick={() => handleVerifyTest(row.id)}><FileText className="h-4 w-4 text-blue-600" /></Button>}
    </div>
  )},
];

const testColumns: Column<any>[] = [
  { key: 'testId', header: 'Test ID', render: (row) => <p className="font-medium">{row.testId}</p> },
  { key: 'name', header: 'Name', render: (row) => <p className="font-medium">{row.name}</p> },
  { key: 'code', header: 'Code', render: (row) => <code className="px-2 py-1 bg-muted rounded">{row.code}</code> },
  { key: 'category', header: 'Category', render: (row) => <Badge variant="outline">{row.category}</Badge> },
  { key: 'price', header: 'Price', render: (row) => `₹${row.price.toLocaleString()}` },
  { key: 'turnaround', header: 'TAT (hrs)', render: (row) => row.turnaroundTime || '-' },
  { key: 'isActive', header: 'Status', render: (row) => row.isActive ? <Badge variant="success">Active</Badge> : <Badge variant="secondary">Inactive</Badge> },
];

const resultColumns: Column<any>[] = [
  { key: 'date', header: 'Date', render: (row) => formatDateTime(row.createdAt) },
  { key: 'order', header: 'Order', render: (row) => row.order?.orderId || '-' },
  { key: 'test', header: 'Test', render: (row) => row.test?.name || '-' },
  { key: 'patient', header: 'Patient', render: (row) => row.order?.patient?.user?.firstName + ' ' + row.order?.patient?.user?.lastName },
  { key: 'value', header: 'Value', render: (row) => <code>{row.value} {row.unit || ''}</code> },
  { key: 'flag', header: 'Flag', render: (row) => {
    const flagColors: Record<string, any> = {
      NORMAL: 'success', HIGH: 'warning', LOW: 'warning',
      CRITICAL_HIGH: 'destructive', CRITICAL_LOW: 'destructive', ABNORMAL: 'destructive',
    };
    return row.flag ? <Badge variant={flagColors[row.flag] || 'default'}>{row.flag}</Badge> : '-';
  }},
  { key: 'verified', header: 'Verified', render: (row) => row.verifiedAt ? <Badge variant="success">Yes</Badge> : <Badge variant="outline">Pending</Badge> },
];

let handleCollectSample: (id: string) => void;
let handleStartTest: (id: string) => void;
let handleCompleteTest: (id: string) => void;
let handleVerifyTest: (id: string) => void;

export function LaboratoryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('orders');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [page, setPage] = useState(1);
  const [limit] = useState(20);

  const { data: orders, isLoading: ordersLoading } = useQuery({
    queryKey: ['lab-orders', page, limit, search, status, priority],
    queryFn: () => labApi.getOrders({ page, limit, search, status, priority }),
  });

  const { data: tests, isLoading: testsLoading } = useQuery({
    queryKey: ['lab-tests', page, limit, search],
    queryFn: () => labApi.getTests({ page, limit, search }),
  });

  const { data: results, isLoading: resultsLoading } = useQuery({
    queryKey: ['lab-results', page, limit, search],
    queryFn: () => labApi.getResults({ page, limit, search }),
  });

  const { data: stats } = useQuery({
    queryKey: ['lab-stats'],
    queryFn: () => labApi.getStats?.() || Promise.resolve({ data: { totalTests: 0, totalOrders: 0, pendingOrders: 0, completedToday: 0 } }),
  });

  const collectMutation = useMutation({
    mutationFn: (id: string) => labApi.updateOrder(id, { status: LabTestStatus.SAMPLE_COLLECTED }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['lab-orders'] }); toast({ title: 'Sample collected', variant: 'success' }); },
  });

  const startMutation = useMutation({
    mutationFn: (id: string) => labApi.updateOrder(id, { status: LabTestStatus.IN_PROGRESS }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['lab-orders'] }); toast({ title: 'Test started', variant: 'success' }); },
  });

  const completeMutation = useMutation({
    mutationFn: (id: string) => labApi.updateOrder(id, { status: LabTestStatus.COMPLETED }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['lab-orders'] }); toast({ title: 'Test completed', variant: 'success' }); },
  });

  const verifyMutation = useMutation({
    mutationFn: (id: string) => labApi.updateOrder(id, { status: LabTestStatus.VERIFIED }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['lab-orders'] }); toast({ title: 'Result verified', variant: 'success' }); },
  });

  handleCollectSample = (id: string) => collectMutation.mutate(id);
  handleStartTest = (id: string) => startMutation.mutate(id);
  handleCompleteTest = (id: string) => completeMutation.mutate(id);
  handleVerifyTest = (id: string) => verifyMutation.mutate(id);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Laboratory</h1>
          <p className="text-muted-foreground">Manage lab tests, orders, and results</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" asChild><a href="/laboratory/tests/new"><Plus className="mr-2 h-4 w-4" /> Add Test</a></Button>
          <Button asChild><a href="/laboratory/orders/new"><Plus className="mr-2 h-4 w-4" /> New Order</a></Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Total Tests</p><p className="text-2xl font-bold">{stats?.data?.totalTests || 0}</p></div><div className="h-12 w-12 rounded-lg bg-blue-100 flex items-center justify-center"><FlaskConical className="h-6 w-6 text-blue-600" /></div></div></CardContent></Card>
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Total Orders</p><p className="text-2xl font-bold">{stats?.data?.totalOrders || 0}</p></div><div className="h-12 w-12 rounded-lg bg-green-100 flex items-center justify-center"><FlaskConical className="h-6 w-6 text-green-600" /></div></div></CardContent></Card>
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Pending Orders</p><p className="text-2xl font-bold text-yellow-600">{stats?.data?.pendingOrders || 0}</p></div><div className="h-12 w-12 rounded-lg bg-yellow-100 flex items-center justify-center"><AlertTriangle className="h-6 w-6 text-yellow-600" /></div></div></CardContent></Card>
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Completed Today</p><p className="text-2xl font-bold text-green-600">{stats?.data?.completedToday || 0}</p></div><div className="h-12 w-12 rounded-lg bg-green-100 flex items-center justify-center"><CheckCircle className="h-6 w-6 text-green-600" /></div></div></CardContent></Card>
      </div>

      <Tabs defaultValue={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-3">
          {labTabs.map((tab) => (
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
              <SelectField options={labTestStatusOptions} value={status} onChange={(e) => setStatus(e.target.value)} placeholder="Status" className="w-full sm:w-36" />
              <SelectField options={priorityOptions} value={priority} onChange={(e) => setPriority(e.target.value)} placeholder="Priority" className="w-full sm:w-36" />
            </div>
            <Card><CardContent className="p-0">
              {ordersLoading ? (<div className="p-4">{Array.from({ length: 5 }).map((_, i) => (<div key={i} className="flex items-center gap-4 p-4 border-b"><Skeleton className="h-10 w-10 rounded" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div></div>))}</div>) : orders ? (
                <>
                  <DataTable columns={orderColumns} data={orders.data.orders} keyExtractor={(row) => row.id} isLoading={ordersLoading} emptyMessage="No lab orders found" />
                  <div className="border-t px-4 py-3 flex items-center justify-between">
                    <p className="text-sm text-muted-foreground">Showing {(page - 1) * limit + 1} to {Math.min(page * limit, orders.data.pagination.total)} of {orders.data.pagination.total}</p>
                    <div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={page >= orders.data.pagination.totalPages}><ChevronRight className="h-4 w-4" /></Button></div>
                  </div>
                </>
              ) : null}
            </CardContent></Card>
        </TabsContent>

        <TabsContent value="tests">
          <div className="space-y-4">
            <div className="flex gap-4">
              <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" /><Input placeholder="Search tests..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" /></div>
            </div>
            <Card><CardContent className="p-0">
              {testsLoading ? (<div className="p-4">{Array.from({ length: 5 }).map((_, i) => (<div key={i} className="flex items-center gap-4 p-4 border-b"><Skeleton className="h-10 w-10 rounded" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div></div>))}</div>) : tests ? (
                <>
                  <DataTable columns={testColumns} data={tests.data.tests} keyExtractor={(row) => row.id} isLoading={testsLoading} emptyMessage="No lab tests found" />
                  <div className="border-t px-4 py-3 flex items-center justify-between"><p className="text-sm text-muted-foreground">Showing {(page - 1) * limit + 1} to {Math.min(page * limit, tests.data.pagination.total)} of {tests.data.pagination.total}</p><div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={page >= tests.data.pagination.totalPages}><ChevronRight className="h-4 w-4" /></Button></div></div>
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
                  <DataTable columns={resultColumns} data={results.data.results} keyExtractor={(row) => row.id} isLoading={resultsLoading} emptyMessage="No lab results found" />
                  <div className="border-t px-4 py-3 flex items-center justify-between"><p className="text-sm text-muted-foreground">Showing {(page - 1) * limit + 1} to {Math.min(page * limit, results.data.pagination.total)} of {results.data.pagination.total}</p><div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={page >= results.data.pagination.totalPages}><ChevronRight className="h-4 w-4" /></Button></div></div>
                </>
              ) : null}
            </CardContent></Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

import { ChevronLeft, ChevronRight, AlertTriangle, CheckCircle } from 'lucide-react';