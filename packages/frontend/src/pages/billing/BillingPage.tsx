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
import { billingApi } from '@/services/api';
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
  CreditCard,
  DollarSign,
  AlertTriangle,
  CheckCircle,
  FileText,
  Download,
} from 'lucide-react';
import { formatDate, formatCurrency, cn } from '@/utils/cn';
import { BillingStatus, PaymentMethod } from '@healthcare/shared-constants';

const billingStatusOptions = [
  { value: '', label: 'All Status' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'PARTIAL', label: 'Partial' },
  { value: 'PAID', label: 'Paid' },
  { value: 'OVERDUE', label: 'Overdue' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: 'REFUNDED', label: 'Refunded' },
  { value: 'WRITTEN_OFF', label: 'Written Off' },
];

const paymentMethodOptions = [
  { value: 'CASH', label: 'Cash' },
  { value: 'CARD', label: 'Card' },
  { value: 'UPI', label: 'UPI' },
  { value: 'NET_BANKING', label: 'Net Banking' },
  { value: 'INSURANCE', label: 'Insurance' },
  { value: 'WALLET', label: 'Wallet' },
  { value: 'CHEQUE', label: 'Cheque' },
  { value: 'BANK_TRANSFER', label: 'Bank Transfer' },
];

const billingTabs = [
  { value: 'bills', label: 'Bills', icon: FileText },
  { value: 'payments', label: 'Payments', icon: CreditCard },
  { value: 'overdue', label: 'Overdue', icon: AlertTriangle },
];

const billColumns: Column<any>[] = [
  {
    key: 'bill',
    header: 'Bill',
    render: (row) => (
      <div>
        <p className="font-medium">{row.billId}</p>
        <p className="text-sm text-muted-foreground">
          {row.patient?.user?.firstName} {row.patient?.user?.lastName} ({row.patient?.patientId})
        </p>
      </div>
    ),
  },
  { key: 'date', header: 'Date', render: (row) => formatDate(row.generatedAt) },
  { key: 'dueDate', header: 'Due Date', render: (row) => row.dueDate ? formatDate(row.dueDate) : '-' },
  { key: 'total', header: 'Total', render: (row) => <span className="font-medium">{formatCurrency(row.totalAmount)}</span> },
  { key: 'paid', header: 'Paid', render: (row) => formatCurrency(row.paidAmount) },
  { key: 'balance', header: 'Balance', render: (row) => <span className={cn(row.balanceAmount > 0 ? 'text-red-600' : 'text-green-600', 'font-medium')}>{formatCurrency(row.balanceAmount)}</span> },
  { key: 'status', header: 'Status', render: (row) => {
    const statusColors: Record<string, any> = {
      PENDING: 'warning', PARTIAL: 'info', PAID: 'success',
      OVERDUE: 'destructive', CANCELLED: 'secondary', REFUNDED: 'secondary', WRITTEN_OFF: 'secondary',
    };
    return <Badge variant={statusColors[row.status] || 'default'}>{row.status}</Badge>;
  }},
  { key: 'actions', header: 'Actions', render: (row) => (
    <div className="flex items-center gap-2">
      <Button variant="ghost" size="icon" asChild><a href={`/billing/${row.id}`}><Eye className="h-4 w-4" /></a></Button>
      {row.balanceAmount > 0 && <Button variant="ghost" size="icon" onClick={() => setPaymentDialogOpen(row.id)}><DollarSign className="h-4 w-4 text-green-600" /></Button>}
      <Button variant="ghost" size="icon" onClick={() => handlePrint(row.id)}><FileText className="h-4 w-4 text-blue-600" /></Button>
    </div>
  )},
];

const paymentColumns: Column<any>[] = [
  { key: 'date', header: 'Date', render: (row) => formatDateTime(row.paidAt) },
  { key: 'bill', header: 'Bill', render: (row) => row.bill?.billId || '-' },
  { key: 'patient', header: 'Patient', render: (row) => row.patient?.user?.firstName + ' ' + row.patient?.user?.lastName },
  { key: 'amount', header: 'Amount', render: (row) => <span className="font-medium">{formatCurrency(row.amount)}</span> },
  { key: 'method', header: 'Method', render: (row) => <Badge variant="outline">{row.method}</Badge> },
  { key: 'reference', header: 'Reference', render: (row) => row.referenceNumber || row.transactionId || '-' },
];

const statusColors: Record<string, any> = {
  PENDING: 'warning', PARTIAL: 'info', PAID: 'success',
  OVERDUE: 'destructive', CANCELLED: 'secondary', REFUNDED: 'secondary', WRITTEN_OFF: 'secondary',
};

let setPaymentDialogOpen: (id: string) => void;
let handlePrint: (id: string) => void;

export function BillingPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('bills');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [paymentDialogOpen, setPaymentDialogOpenState] = useState(false);
  const [payingBillId, setPayingBillId] = useState<string | null>(null);

  setPaymentDialogOpen = (id: string) => {
    setPayingBillId(id);
    setPaymentDialogOpenState(true);
  };

  handlePrint = (id: string) => {
    window.open(`/billing/${id}/print`, '_blank');
  };

  const { data: bills, isLoading: billsLoading } = useQuery({
    queryKey: ['bills', page, limit, search, status],
    queryFn: () => billingApi.list({ page, limit, search, status }),
  });

  const { data: payments, isLoading: paymentsLoading } = useQuery({
    queryKey: ['payments', page, limit],
    queryFn: () => billingApi.getPayments?.('') || Promise.resolve({ data: { payments: [], pagination: { total: 0 } } }),
  });

  const { data: overdueBills, isLoading: overdueLoading } = useQuery({
    queryKey: ['overdue-bills'],
    queryFn: () => billingApi.getOverdue?.() || Promise.resolve({ data: { bills: [] } }),
  });

  const { data: stats } = useQuery({
    queryKey: ['billing-stats'],
    queryFn: () => billingApi.getStats(),
  });

  const paymentMutation = useMutation({
    mutationFn: ({ billId, data }: { billId: string; data: any }) => billingApi.createPayment(billId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bills'] });
      queryClient.invalidateQueries({ queryKey: ['payments'] });
      toast({ title: 'Payment recorded', variant: 'success' });
      setPaymentDialogOpenState(false);
      setPayingBillId(null);
    },
    onError: (error: any) => toast({ title: 'Payment failed', description: error.message, variant: 'destructive' }),
  });

  const { register, handleSubmit, formState: { errors }, reset, watch } = useForm({
    resolver: zodResolver(z.object({
      amount: z.coerce.number().min(0.01),
      method: z.enum(['CASH', 'CARD', 'UPI', 'NET_BANKING', 'INSURANCE', 'WALLET', 'CHEQUE', 'BANK_TRANSFER']),
      transactionId: z.string().optional(),
      referenceNumber: z.string().optional(),
      notes: z.string().optional(),
    })),
  });

  const onPaymentSubmit = (data: any) => {
    if (payingBillId) {
      paymentMutation.mutate({ billId: payingBillId, data });
      reset();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Billing</h1>
          <p className="text-muted-foreground">Manage bills, payments, and revenue</p>
        </div>
        <Button asChild><a href="/billing/new"><Plus className="mr-2 h-4 w-4" /> New Bill</a></Button>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Total Bills</p><p className="text-2xl font-bold">{stats?.data?.totalBills || 0}</p></div><div className="h-12 w-12 rounded-lg bg-blue-100 flex items-center justify-center"><FileText className="h-6 w-6 text-blue-600" /></div></div></CardContent></Card>
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Pending</p><p className="text-2xl font-bold text-yellow-600">{stats?.data?.pendingBills || 0}</p></div><div className="h-12 w-12 rounded-lg bg-yellow-100 flex items-center justify-center"><AlertTriangle className="h-6 w-6 text-yellow-600" /></div></div></CardContent></Card>
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Overdue</p><p className="text-2xl font-bold text-red-600">{stats?.data?.overdueBills || 0}</p></div><div className="h-12 w-12 rounded-lg bg-red-100 flex items-center justify-center"><AlertCircle className="h-6 w-6 text-red-600" /></div></div></CardContent></Card>
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Monthly Revenue</p><p className="text-2xl font-bold text-green-600">{formatCurrency(stats?.data?.monthlyRevenue || 0)}</p></div><div className="h-12 w-12 rounded-lg bg-green-100 flex items-center justify-center"><DollarSign className="h-6 w-6 text-green-600" /></div></div></CardContent></Card>
      </div>

      <Tabs defaultValue={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-3">
          {billingTabs.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value} className="gap-2">
              <tab.icon className="h-4 w-4" />
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="bills">
          <div className="space-y-4">
            <div className="flex gap-4">
              <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" /><Input placeholder="Search bills..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" /></div>
              <SelectField options={billingStatusOptions} value={status} onChange={(e) => setStatus(e.target.value)} placeholder="Status" className="w-full sm:w-36" />
            </div>
            <Card><CardContent className="p-0">
              {billsLoading ? (<div className="p-4">{Array.from({ length: 5 }).map((_, i) => (<div key={i} className="flex items-center gap-4 p-4 border-b"><Skeleton className="h-10 w-10 rounded" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div></div>))}</div>) : bills ? (
                <>
                  <DataTable columns={billColumns} data={bills.data.bills} keyExtractor={(row) => row.id} isLoading={billsLoading} emptyMessage="No bills found" />
                  <div className="border-t px-4 py-3 flex items-center justify-between"><p className="text-sm text-muted-foreground">Showing {(page - 1) * limit + 1} to {Math.min(page * limit, bills.data.pagination.total)} of {bills.data.pagination.total}</p><div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={page >= bills.data.pagination.totalPages}><ChevronRight className="h-4 w-4" /></Button></div></div>
                </>
              ) : null}
            </CardContent></Card>
        </TabsContent>

        <TabsContent value="payments">
          <Card><CardContent className="p-0">
            {paymentsLoading ? (<div className="p-4">{Array.from({ length: 5 }).map((_, i) => (<div key={i} className="flex items-center gap-4 p-4 border-b"><Skeleton className="h-10 w-10 rounded" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div></div>))}</div>) : payments ? (
              <>
                <DataTable columns={paymentColumns} data={payments.data.payments} keyExtractor={(row) => row.id} isLoading={paymentsLoading} emptyMessage="No payments found" />
                <div className="border-t px-4 py-3 flex items-center justify-between"><p className="text-sm text-muted-foreground">Showing {(page - 1) * limit + 1} to {Math.min(page * limit, payments.data.pagination.total)} of {payments.data.pagination.total}</p><div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={page >= payments.data.pagination.totalPages}><ChevronRight className="h-4 w-4" /></Button></div></div>
              </>
            ) : null}
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="overdue">
          <Card><CardContent className="p-0">
            {overdueLoading ? (<div className="p-4">{Array.from({ length: 5 }).map((_, i) => (<div key={i} className="flex items-center gap-4 p-4 border-b"><Skeleton className="h-10 w-10 rounded" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div></div>))}</div>) : overdueBills ? (
              <>
                <DataTable columns={billColumns} data={overdueBills.data.bills} keyExtractor={(row) => row.id} isLoading={overdueLoading} emptyMessage="No overdue bills" />
              </>
            ) : null}
          </CardContent></Card>
        </TabsContent>
      </Tabs>

      <Dialog open={paymentDialogOpen} onOpenChange={setPaymentDialogOpenState}>
        <DialogContent>
          <DialogHeader><DialogTitle>Record Payment</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmit(onPaymentSubmit)} className="space-y-4">
            <div className="space-y-2"><Label htmlFor="amount">Amount *</Label><Input id="amount" type="number" step="0.01" min="0.01" error={errors.amount?.message} {...register('amount')} /></div>
            <div className="space-y-2"><Label htmlFor="method">Payment Method *</Label><SelectField id="method" options={paymentMethodOptions} placeholder="Select method" error={errors.method?.message} {...register('method')} /></div>
            <div className="space-y-2"><Label htmlFor="transactionId">Transaction ID</Label><Input id="transactionId" {...register('transactionId')} /></div>
            <div className="space-y-2"><Label htmlFor="referenceNumber">Reference Number</Label><Input id="referenceNumber" {...register('referenceNumber')} /></div>
            <div className="space-y-2"><Label htmlFor="notes">Notes</Label><textarea id="notes" rows={3} className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm" {...register('notes')} /></div>
            <DialogFooter><Button type="button" variant="outline" onClick={() => { setPaymentDialogOpenState(false); setPayingBillId(null); }}>Cancel</Button><Button type="submit" loading={paymentMutation.isPending}>Record Payment</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

import { ChevronLeft, ChevronRight, AlertCircle, CheckCircle, DollarSign, FileText, Download } from 'lucide-react';
import { useForm, watch } from 'react-hook-form';