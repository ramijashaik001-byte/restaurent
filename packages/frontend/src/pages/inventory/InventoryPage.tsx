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
import { inventoryApi } from '@/services/api';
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
  Package,
  Truck,
  AlertTriangle,
  Clock,
  AlertCircle,
  RotateCcw,
} from 'lucide-react';
import { formatDate, formatCurrency, cn } from '@/utils/cn';
import { InventoryCategory, StockMovementType, OrderStatus } from '@healthcare/shared-constants';

const categoryOptions = [
  { value: '', label: 'All Categories' },
  ...Object.entries(InventoryCategory).map(([key]) => ({ value: key, label: key.replace('_', ' ') })),
];

const movementTypeOptions = [
  { value: '', label: 'All Types' },
  ...Object.entries(StockMovementType).map(([key]) => ({ value: key, label: key.replace('_', ' ') })),
];

const statusOptions = [
  { value: '', label: 'All Status' },
  ...Object.entries(OrderStatus).map(([key]) => ({ value: key, label: key })),
];

const inventoryTabs = [
  { value: 'items', label: 'Items', icon: Package },
  { value: 'movements', label: 'Stock Movements', icon: RotateCcw },
  { value: 'vendors', label: 'Vendors', icon: Truck },
  { value: 'purchase-orders', label: 'Purchase Orders', icon: Truck },
  { value: 'low-stock', label: 'Low Stock', icon: AlertTriangle },
  { value: 'expiring', label: 'Expiring Soon', icon: Clock },
];

const itemColumns: Column<any>[] = [
  { key: 'item', header: 'Item', render: (row) => (
    <div>
      <p className="font-medium">{row.name}</p>
      <p className="text-sm text-muted-foreground">{row.itemId}</p>
    </div>
  )},
  { key: 'category', header: 'Category', render: (row) => <Badge variant="outline">{row.category}</Badge> },
  { key: 'quantity', header: 'Qty', render: (row) => (
    <span className={cn(row.quantity <= 0 ? 'text-red-600' : row.quantity <= row.minimumStock ? 'text-yellow-600' : 'text-green-600', 'font-medium')}>
      {row.quantity} {row.unit}
    </span>
  )},
  { key: 'minStock', header: 'Min', render: (row) => row.minimumStock },
  { key: 'reorderLevel', header: 'Reorder', render: (row) => row.reorderLevel },
  { key: 'unitCost', header: 'Cost', render: (row) => formatCurrency(row.unitCost) },
  { key: 'sellingPrice', header: 'Price', render: (row) => formatCurrency(row.sellingPrice) },
  { key: 'expiry', header: 'Expiry', render: (row) => row.expiryDate ? formatDate(row.expiryDate) : '-' },
  { key: 'status', header: 'Status', render: (row) => (
    row.quantity <= 0 ? <Badge variant="destructive">Out of Stock</Badge> :
    row.quantity <= row.minimumStock ? <Badge variant="warning">Low Stock</Badge> :
    row.expiryDate && new Date(row.expiryDate) <= new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) ? <Badge variant="warning">Expiring Soon</Badge> :
    <Badge variant="success">OK</Badge>
  )},
];

const movementColumns: Column<any>[] = [
  { key: 'date', header: 'Date', render: (row) => formatDateTime(row.createdAt) },
  { key: 'item', header: 'Item', render: (row) => row.item?.name || '-' },
  { key: 'type', header: 'Type', render: (row) => <Badge variant="outline">{row.type}</Badge> },
  { key: 'quantity', header: 'Qty', render: (row) => {
    const isIn = ['PURCHASE', 'TRANSFER_IN', 'RETURN', 'ADJUSTMENT'].includes(row.type);
    return <span className={cn(isIn ? 'text-green-600' : 'text-red-600', 'font-medium')}>
      {isIn ? '+' : '-'}{row.quantity}
    </span>;
  }},
  { key: 'unitCost', header: 'Unit Cost', render: (row) => formatCurrency(row.unitCost) },
  { key: 'totalCost', header: 'Total', render: (row) => formatCurrency(row.totalCost) },
  { key: 'reference', header: 'Reference', render: (row) => row.referenceType ? `${row.referenceType}: ${row.referenceId}` : '-' },
];

const vendorColumns: Column<any>[] = [
  { key: 'vendor', header: 'Vendor', render: (row) => (
    <div>
      <p className="font-medium">{row.name}</p>
      <p className="text-sm text-muted-foreground">{row.vendorId}</p>
    </div>
  )},
  { key: 'contact', header: 'Contact', render: (row) => row.contactPerson || '-' },
  { key: 'phone', header: 'Phone', render: (row) => row.phone || '-' },
  { key: 'email', header: 'Email', render: (row) => row.email || '-' },
  { key: 'city', header: 'City', render: (row) => row.city || '-' },
  { key: 'paymentTerms', header: 'Terms', render: (row) => `${row.paymentTerms} days` },
  { key: 'rating', header: 'Rating', render: (row) => row.rating ? <span className="font-medium">{row.rating.toFixed(1)} ⭐</span> : '-' },
  { key: 'isActive', header: 'Status', render: (row) => row.isActive ? <Badge variant="success">Active</Badge> : <Badge variant="secondary">Inactive</Badge> },
];

const poColumns: Column<any>[] = [
  { key: 'order', header: 'Order', render: (row) => (
    <div>
      <p className="font-medium">{row.orderId}</p>
      <p className="text-sm text-muted-foreground">{row.vendor?.name}</p>
    </div>
  )},
  { key: 'date', header: 'Ordered', render: (row) => formatDate(row.orderedAt) },
  { key: 'expected', header: 'Expected', render: (row) => row.expectedAt ? formatDate(row.expectedAt) : '-' },
  { key: 'status', header: 'Status', render: (row) => {
    const statusColors: Record<string, any> = {
      PENDING: 'warning', APPROVED: 'info', IN_PROGRESS: 'info',
      COMPLETED: 'success', CANCELLED: 'destructive', ON_HOLD: 'secondary',
    };
    return <Badge variant={statusColors[row.status] || 'default'}>{row.status}</Badge>;
  }},
  { key: 'total', header: 'Total', render: (row) => formatCurrency(row.totalAmount) },
];

export function InventoryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('items');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);
  const [limit] = useState(20);

  const { data: items, isLoading: itemsLoading } = useQuery({
    queryKey: ['inventory-items', page, limit, search, category],
    queryFn: () => inventoryApi.getItems({ page, limit, search, category }),
  });

  const { data: movements, isLoading: movLoading } = useQuery({
    queryKey: ['stock-movements', page, limit],
    queryFn: () => inventoryApi.getStockMovements({ page, limit }),
  });

  const { data: vendors, isLoading: vendorsLoading } = useQuery({
    queryKey: ['vendors', page, limit],
    queryFn: () => inventoryApi.getVendors({ page, limit }),
  });

  const { data: pos, isLoading: posLoading } = useQuery({
    queryKey: ['purchase-orders', page, limit],
    queryFn: () => inventoryApi.getPurchaseOrders({ page, limit }),
  });

  const { data: lowStock, isLoading: lowStockLoading } = useQuery({
    queryKey: ['low-stock'],
    queryFn: () => inventoryApi.getLowStock?.() || Promise.resolve({ data: { items: [] } }),
  });

  const { data: expiring, isLoading: expiringLoading } = useQuery({
    queryKey: ['expiring-items'],
    queryFn: () => inventoryApi.getExpiring?.() || Promise.resolve({ data: { items: [] } }),
  });

  const { data: stats } = useQuery({
    queryKey: ['inventory-stats'],
    queryFn: () => inventoryApi.getStats(),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Inventory</h1>
          <p className="text-muted-foreground">Manage inventory items, stock movements, and vendors</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" asChild><a href="/inventory/items/new"><Plus className="mr-2 h-4 w-4" /> Add Item</a></Button>
          <Button asChild><a href="/inventory/purchase-orders/new"><Plus className="mr-2 h-4 w-4" /> New Order</a></Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Total Items</p><p className="text-2xl font-bold">{stats?.data?.totalItems || 0}</p></div><div className="h-12 w-12 rounded-lg bg-blue-100 flex items-center justify-center"><Package className="h-6 w-6 text-blue-600" /></div></div></CardContent></Card>
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Low Stock</p><p className="text-2xl font-bold text-yellow-600">{stats?.data?.lowStockItems || 0}</p></div><div className="h-12 w-12 rounded-lg bg-yellow-100 flex items-center justify-center"><AlertTriangle className="h-6 w-6 text-yellow-600" /></div></div></CardContent></Card>
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Expiring Soon</p><p className="text-2xl font-bold text-red-600">{stats?.data?.expiringItems || 0}</p></div><div className="h-12 w-12 rounded-lg bg-red-100 flex items-center justify-center"><AlertCircle className="h-6 w-6 text-red-600" /></div></div></CardContent></Card>
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Inventory Value</p><p className="text-2xl font-bold text-green-600">{formatCurrency(stats?.data?.totalValue || 0)}</p></div><div className="h-12 w-12 rounded-lg bg-green-100 flex items-center justify-center"><DollarSign className="h-6 w-6 text-green-600" /></div></div></CardContent></Card>
      </div>

      <Tabs defaultValue={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-3 md:grid-cols-6">
          {inventoryTabs.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value} className="gap-2">
              <tab.icon className="h-4 w-4" />
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="items">
          <div className="space-y-4">
            <div className="flex gap-4">
              <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" /><Input placeholder="Search items..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" /></div>
              <SelectField options={categoryOptions} value={category} onChange={setCategory} placeholder="Category" className="w-full sm:w-48" />
            </div>
            <Card><CardContent className="p-0">
              {itemsLoading ? (<div className="p-4">{Array.from({ length: 5 }).map((_, i) => (<div key={i} className="flex items-center gap-4 p-4 border-b"><Skeleton className="h-10 w-10 rounded" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div></div>))}</div>) : items ? (
                <>
                  <DataTable columns={itemColumns} data={items.data.items} keyExtractor={(row) => row.id} isLoading={itemsLoading} emptyMessage="No items found" />
                  <div className="border-t px-4 py-3 flex items-center justify-between"><p className="text-sm text-muted-foreground">Showing {(page - 1) * limit + 1} to {Math.min(page * limit, items.data.pagination.total)} of {items.data.pagination.total}</p><div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={page >= items.data.pagination.totalPages}><ChevronRight className="h-4 w-4" /></Button></div></div>
                </>
              ) : null}
            </CardContent></Card>
        </TabsContent>

        <TabsContent value="movements">
          <Card><CardContent className="p-0">
            {movLoading ? (<div className="p-4">{Array.from({ length: 5 }).map((_, i) => (<div key={i} className="flex items-center gap-4 p-4 border-b"><Skeleton className="h-10 w-10 rounded" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div></div>))}</div>) : movements ? (
              <>
                <DataTable columns={movementColumns} data={movements.data.movements} keyExtractor={(row) => row.id} isLoading={movLoading} emptyMessage="No stock movements found" />
                <div className="border-t px-4 py-3 flex items-center justify-between"><p className="text-sm text-muted-foreground">Showing {(page - 1) * limit + 1} to {Math.min(page * limit, movements.data.pagination.total)} of {movements.data.pagination.total}</p><div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={page >= movements.data.pagination.totalPages}><ChevronRight className="h-4 w-4" /></Button></div></div>
              </>
            ) : null}
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="vendors">
          <Card><CardHeader className="flex flex-row items-center justify-between"><CardTitle>Vendors</CardTitle><Button asChild><a href="/inventory/vendors/new"><Plus className="mr-2 h-4 w-4" /> Add Vendor</a></Button></CardHeader><CardContent>
            {vendorsLoading ? (<div className="p-4">{Array.from({ length: 5 }).map((_, i) => (<div key={i} className="flex items-center gap-4 p-4 border-b"><Skeleton className="h-10 w-10 rounded" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div></div>))}</div>) : vendors ? (
              <>
                <DataTable columns={vendorColumns} data={vendors.data.vendors} keyExtractor={(row) => row.id} isLoading={vendorsLoading} emptyMessage="No vendors found" />
                <div className="border-t px-4 py-3 flex items-center justify-between"><p className="text-sm text-muted-foreground">Showing {(page - 1) * limit + 1} to {Math.min(page * limit, vendors.data.pagination.total)} of {vendors.data.pagination.total}</p><div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={page >= vendors.data.pagination.totalPages}><ChevronRight className="h-4 w-4" /></Button></div></div>
              </>
            ) : null}
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="purchase-orders">
          <Card><CardHeader className="flex flex-row items-center justify-between"><CardTitle>Purchase Orders</CardTitle><Button asChild><a href="/inventory/purchase-orders/new"><Plus className="mr-2 h-4 w-4" /> New Order</a></Button></CardHeader><CardContent>
            {posLoading ? (<div className="p-4">{Array.from({ length: 5 }).map((_, i) => (<div key={i} className="flex items-center gap-4 p-4 border-b"><Skeleton className="h-10 w-10 rounded" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div></div>))}</div>) : pos ? (
              <>
                <DataTable columns={poColumns} data={pos.data.orders} keyExtractor={(row) => row.id} isLoading={posLoading} emptyMessage="No purchase orders found" />
                <div className="border-t px-4 py-3 flex items-center justify-between"><p className="text-sm text-muted-foreground">Showing {(page - 1) * limit + 1} to {Math.min(page * limit, pos.data.pagination.total)} of {pos.data.pagination.total}</p><div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={page >= pos.data.pagination.totalPages}><ChevronRight className="h-4 w-4" /></Button></div></div>
              </>
            ) : null}
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="low-stock">
          <Card><CardContent className="p-0">
            {lowStockLoading ? (<div className="p-4">{Array.from({ length: 5 }).map((_, i) => (<div key={i} className="flex items-center gap-4 p-4 border-b"><Skeleton className="h-10 w-10 rounded" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div></div>))}</div>) : lowStock ? (
              <>
                <DataTable columns={itemColumns} data={lowStock.data.items} keyExtractor={(row) => row.id} isLoading={lowStockLoading} emptyMessage="No low stock items" />
              </>
            ) : null}
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="expiring">
          <Card><CardContent className="p-0">
            {expiringLoading ? (<div className="p-4">{Array.from({ length: 5 }).map((_, i) => (<div key={i} className="flex items-center gap-4 p-4 border-b"><Skeleton className="h-10 w-10 rounded" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div></div>))}</div>) : expiring ? (
              <>
                <DataTable columns={itemColumns} data={expiring.data.items} keyExtractor={(row) => row.id} isLoading={expiringLoading} emptyMessage="No expiring items" />
              </>
            ) : null}
          </CardContent></Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

import { ChevronLeft, ChevronRight, DollarSign } from 'lucide-react';