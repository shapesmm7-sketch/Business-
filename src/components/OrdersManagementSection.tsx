import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRightLeft,
  BarChart3,
  BedDouble,
  Bell,
  Building2,
  Check,
  ClipboardList,
  Download,
  Eye,
  FileText,
  Layers,
  Lock,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  Users,
  Utensils,
  Volume2,
  VolumeX,
  Waves,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  BusinessBranch,
  BusinessDepartment,
  BusinessOrder,
  BusinessProfile,
  BusinessRoom,
  BusinessWorker,
  Customer,
  GuestVisit,
  HospitalityVenueType,
  InventoryDebt,
  InventoryProduct,
  OrderKind,
  OrderNotificationItem,
  OrderPermissionKey,
  OrderStatus,
  OrderType,
} from '../types';
import { StorageService } from '../services/storage';
import { CloudflareService } from '../services/cloudflareService';
import { OrderService } from '../services/orderService';
import { OrderSyncService, OrderSyncStatusSnapshot } from '../services/orderSyncService';
import { OrderReceiptService } from '../services/orderReceiptService';
import { formatCurrency } from '../utils/currencies';
import { resolveHospitalityVenueType } from '../utils/guestHelpers';
import {
  formatOrderLocationSummary,
  getNextActionLabel,
  getNextRecommendedStatus,
  getOrderSourceLabel,
  getOrderTypeDisplayLabel,
  getVenueOrderCopy,
  getVenueOrderTypeOptions,
  isCustomerOrder,
} from '../utils/orderHelpers';
import { CreateOrderModal } from './CreateOrderModal';
import { OrderDetailModal, ORDER_STATUS_BADGE_MAP } from './OrderDetailModal';
import { ForwardOrderModal } from './ForwardOrderModal';
import { MenuManagementSection } from './MenuManagementSection';
import { RoomManagementSection } from './RoomManagementSection';
import { DepartmentsRoutingSection } from './DepartmentsRoutingSection';
import { WorkerPermissionsPanel } from './WorkerPermissionsPanel';
import { StaffOrderPerformancePanel } from './StaffOrderPerformancePanel';
import { FacilitiesManagementSection } from './FacilitiesManagementSection';
import { ThermalPrinterSetupModal } from './BluetoothPrinterSettings';
import {
  canActorExportNotifications,
  exportNotificationHistoryCsv,
  exportNotificationHistoryPdf,
  fetchExportableNotifications,
} from '../services/notificationExportService';
import {
  formatKampalaTimestamp,
  getKampalaYearMonth,
  getOrderNotificationStatusLabel,
  NotificationExportMeta,
} from '../utils/notificationHelpers';

type WorkspaceSectionTab = 'queue' | 'menu' | 'rooms' | 'facilities' | 'departments' | 'workers' | 'performance' | 'activity';

type OrderTabFilter =
  | 'all'
  | 'customer_orders'
  | 'my_orders'
  | 'assigned_to_me'
  | 'my_department'
  | 'awaiting_verification'
  | 'rooms'
  | 'pending'
  | 'preparing'
  | 'ready'
  | 'completed'
  | 'cancelled';

interface OrdersManagementSectionProps {
  business: BusinessProfile;
  currency: string;
  products: InventoryProduct[];
  customers: Customer[];
  workers: BusinessWorker[];
  onBusinessUpdated: (updated: BusinessProfile) => void;
  onDataChanged: () => void;
  showToast: (msg: string) => void;
  showConfirm?: (title: string, message: string, onConfirm: () => void) => void;
  mode?: 'orders' | 'my-business';
  guestVisits?: GuestVisit[];
  debts?: InventoryDebt[];
  onOpenDebtsTab?: () => void;
  onOpenSalesTab?: () => void;
}

const ACTIVE_ORDER_OPERATOR_KEY = 'brivu_active_order_operator_id_v1';

export const OrdersManagementSection: React.FC<OrdersManagementSectionProps> = ({
  business,
  currency,
  products,
  customers,
  workers,
  onDataChanged,
  showToast,
  showConfirm,
  mode = 'orders',
  guestVisits = [],
  debts = [],
  onOpenDebtsTab,
  onOpenSalesTab,
}) => {
  const venueType: HospitalityVenueType = useMemo(() => resolveHospitalityVenueType(business), [business]);
  const venueCopy = useMemo(() => getVenueOrderCopy(venueType), [venueType]);
  const venueOrderTypes = useMemo(() => getVenueOrderTypeOptions(venueType), [venueType]);

  const actorCtx = StorageService.getActiveActorContext();

  const [orders, setOrders] = useState<BusinessOrder[]>(() => StorageService.getOrders());
  const [departments, setDepartments] = useState<BusinessDepartment[]>(() => StorageService.getDepartments());
  const [branches, setBranches] = useState<BusinessBranch[]>(() => StorageService.getBranches());
  const [notifications, setNotifications] = useState<OrderNotificationItem[]>(() =>
    StorageService.getOrderNotifications()
  );

  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceSectionTab>(() => {
    try {
      const target = sessionStorage.getItem('brivu_orders_target_workspace_tab');
      if (target) {
        sessionStorage.removeItem('brivu_orders_target_workspace_tab');
        if (mode === 'my-business') {
          if (target === 'rooms' || target === 'menu' || target === 'facilities' || target === 'departments' || target === 'workers' || target === 'performance' || target === 'activity') {
            return target;
          }
        } else if (target === 'queue' || target === 'facilities') {
          return target;
        }
      }
    } catch {}
    return mode === 'my-business' ? 'menu' : 'queue';
  });
  const [activeTab, setActiveTab] = useState<OrderTabFilter>('all');
  const [orderTypeFilter, setOrderTypeFilter] = useState<OrderType | 'all'>('all');
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [syncStatus, setSyncStatus] = useState<OrderSyncStatusSnapshot>(() => OrderSyncService.getStatus());
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('brivu_order_sound_enabled') !== 'false';
    } catch {
      return true;
    }
  });
  const [showNotificationsDrawer, setShowNotificationsDrawer] = useState(false);

  // Notification History Export Modal State
  const kampalaToday = useMemo(() => getKampalaYearMonth(), []);
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportFromDate, setExportFromDate] = useState<string>(
    () => `${kampalaToday.monthKey}-01`
  );
  const [exportToDate, setExportToDate] = useState<string>(() => kampalaToday.dateStr);
  const [exportBranchId, setExportBranchId] = useState<string>('all');
  const [exportLoading, setExportLoading] = useState(false);
  const [exportDownloading, setExportDownloading] = useState<'csv' | 'pdf' | null>(null);
  const [exportPreviewRecords, setExportPreviewRecords] = useState<OrderNotificationItem[]>([]);
  const [exportPreviewMeta, setExportPreviewMeta] = useState<NotificationExportMeta | null>(null);
  const [exportPreviewError, setExportPreviewError] = useState<string | null>(null);

  const [activeOperatorId, setActiveOperatorId] = useState<string>(() => {
    if (!actorCtx.isOwner) return actorCtx.actorId;
    try {
      return localStorage.getItem(ACTIVE_ORDER_OPERATOR_KEY) || 'owner';
    } catch {
      return 'owner';
    }
  });

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createOrderKind, setCreateOrderKind] = useState<OrderKind>('menu');
  const [bookingRoom, setBookingRoom] = useState<BusinessRoom | null>(null);
  const [editingOrder, setEditingOrder] = useState<BusinessOrder | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<BusinessOrder | null>(null);
  const [forwardingOrder, setForwardingOrder] = useState<BusinessOrder | null>(null);
  const [printerSetupModal, setPrinterSetupModal] = useState<{
    open: boolean;
    error?: string;
    retryAction?: () => Promise<{ success: boolean; message: string; needsPrinterSetup?: boolean }>;
  }>({ open: false });

  const refreshAll = () => {
    const fresh = StorageService.getOrders();
    setOrders(fresh);
    setDepartments(StorageService.getDepartments());
    setBranches(StorageService.getBranches());
    setNotifications(StorageService.getOrderNotifications());
    if (selectedOrder) {
      const updatedSel = fresh.find((o) => o.id === selectedOrder.id);
      if (updatedSel) setSelectedOrder(updatedSel);
    }
    onDataChanged();
  };

  useEffect(() => {
    const syncState = () => {
      setOrders(StorageService.getOrders());
      setDepartments(StorageService.getDepartments());
      setBranches(StorageService.getBranches());
      setNotifications(StorageService.getOrderNotifications());
    };
    const handleOpenCreateOrder = () => {
      const latestCtx = StorageService.getActiveActorContext();
      const canCreate = latestCtx.isOwner
        ? true
        : StorageService.hasCurrentActorPermission('createOrders');
      if (!canCreate) {
        showToast('Permission required: Create Orders');
        return;
      }
      setWorkspaceTab('queue');
      setEditingOrder(null);
      setBookingRoom(null);
      setCreateOrderKind('menu');
      setShowCreateModal(true);
    };
    const handleOpenOrdersRooms = () => {
      try {
        sessionStorage.removeItem('brivu_orders_target_workspace_tab');
      } catch {}
      setWorkspaceTab('rooms');
    };
    const runAutoCheckout = async () => {
      try {
        const res = await OrderService.processExpiredRoomCheckouts();
        if (res.checkedOutOrderIds.length > 0 || res.checkedOutVisitIds.length > 0) {
          syncState();
        }
      } catch {}
    };
    void runAutoCheckout();
    const autoCheckoutTimer = window.setInterval(() => {
      void runAutoCheckout();
    }, 15000);
    const unsubSync = OrderSyncService.subscribeStatus(setSyncStatus);
    window.addEventListener('brivu_orders_changed', syncState);
    window.addEventListener('brivu_data_refreshed', syncState);
    window.addEventListener('brivu_auth_changed', syncState);
    window.addEventListener('brivu_inventory_changed', syncState);
    window.addEventListener('brivu_order_notification', syncState);
    window.addEventListener('brivu_open_create_order', handleOpenCreateOrder);
    window.addEventListener('brivu_open_orders_rooms', handleOpenOrdersRooms);
    return () => {
      unsubSync();
      window.clearInterval(autoCheckoutTimer);
      window.removeEventListener('brivu_orders_changed', syncState);
      window.removeEventListener('brivu_data_refreshed', syncState);
      window.removeEventListener('brivu_auth_changed', syncState);
      window.removeEventListener('brivu_inventory_changed', syncState);
      window.removeEventListener('brivu_order_notification', syncState);
      window.removeEventListener('brivu_open_create_order', handleOpenCreateOrder);
      window.removeEventListener('brivu_open_orders_rooms', handleOpenOrdersRooms);
    };
  }, []);

  // Locked operator when logged in as Worker Mode; selectable when Owner
  const activeOperator: BusinessWorker | null = useMemo(() => {
    if (!actorCtx.isOwner) {
      return actorCtx.worker || workers.find((w) => w.id === actorCtx.actorId) || null;
    }
    if (!activeOperatorId || activeOperatorId === 'owner') return null;
    return workers.find((w) => w.id === activeOperatorId) || null;
  }, [actorCtx.isOwner, actorCtx.worker, actorCtx.actorId, activeOperatorId, workers]);

  const effectiveIsOwner = actorCtx.isOwner && !activeOperator;

  const actor = useMemo(
    () => ({
      staffId: activeOperator?.id || (actorCtx.isOwner ? undefined : actorCtx.actorId),
      staffName: activeOperator?.name || actorCtx.actorName || 'Owner / Admin',
    }),
    [activeOperator, actorCtx.isOwner, actorCtx.actorId, actorCtx.actorName]
  );

  const canDo = (perm: OrderPermissionKey) => {
    if (effectiveIsOwner) return true;
    if (!actorCtx.isOwner) {
      if (activeOperator) {
        return StorageService.hasWorkerOrderPermission(activeOperator, perm);
      }
      return Boolean(actorCtx.permissions[perm]);
    }
    return StorageService.hasWorkerOrderPermission(activeOperator, perm);
  };

  const canAccessOrdersAtAll =
    effectiveIsOwner ||
    canDo('viewOrders') ||
    canDo('viewAllOrders') ||
    canDo('viewOwnOrders') ||
    canDo('viewAssignedOrders') ||
    canDo('viewDepartmentOrders') ||
    canDo('createOrders');

  const handleOperatorChange = (id: string) => {
    if (!actorCtx.isOwner) return;
    setActiveOperatorId(id);
    try {
      localStorage.setItem(ACTIVE_ORDER_OPERATOR_KEY, id);
    } catch {}
  };

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    try {
      localStorage.setItem('brivu_order_sound_enabled', next ? 'true' : 'false');
    } catch {}
    showToast(next ? 'Order sound alerts ON' : 'Order sound alerts muted');
  };

  // Visibility-scoped orders (respects branch and worker role scope)
  const visibleOrders = useMemo(() => {
    const opId = activeOperator?.id || actorCtx.actorId;
    const opDepts = new Set(activeOperator?.departmentIds || actorCtx.departmentIds || []);
    const opBranch = activeOperator?.branchId || actorCtx.branchId;

    return orders.filter((o) => {
      if (!effectiveIsOwner) {
        if (opBranch && opBranch !== 'all' && o.branchId && o.branchId !== opBranch) {
          return false;
        }
        if (canDo('viewOrders') || canDo('viewAllOrders')) return true;
        const isCreator = o.createdByWorkerId === opId || o.staffId === opId;
        const isAssigned = o.assignedAttendantId === opId || o.claimedByWorkerId === opId;
        const inDept = (o.departmentTasks || []).some((t) => opDepts.has(t.departmentId));
        if (canDo('viewOwnOrders') && isCreator) return true;
        if (canDo('viewAssignedOrders') && isAssigned) return true;
        if (canDo('viewDepartmentOrders') && inDept) return true;
        return false;
      }
      if (branchFilter !== 'all' && o.branchId !== branchFilter) return false;
      return true;
    });
  }, [orders, effectiveIsOwner, activeOperator, actorCtx, branchFilter]);

  const canExportNotifications = useMemo(() => {
    const perms = effectiveIsOwner ? undefined : activeOperator?.orderPermissions || actorCtx.permissions;
    return canActorExportNotifications(effectiveIsOwner, perms);
  }, [effectiveIsOwner, activeOperator, actorCtx.permissions]);

  const visibleNotifications = useMemo(() => {
    const opId = effectiveIsOwner ? 'owner' : activeOperator?.id || actorCtx.actorId;
    const opBranch = effectiveIsOwner ? branchFilter : activeOperator?.branchId || actorCtx.branchId;
    const opDepts = new Set(activeOperator?.departmentIds || actorCtx.departmentIds || []);
    const byOrder = new Map<string, OrderNotificationItem>();

    for (const n of notifications) {
      if (!n || !n.orderId) continue;
      if (opBranch && opBranch !== 'all' && n.branchId && n.branchId !== opBranch) continue;

      const targeted =
        effectiveIsOwner
          ? n.recipientId === 'owner' || n.targetOwner || !n.recipientId
          : n.recipientId === opId ||
            (!n.recipientId &&
              ((n.targetWorkerIds || []).includes(opId) ||
                (n.targetDepartmentIds || []).some((d) => opDepts.has(d)) ||
                canDo('viewAllOrders')));
      if (!targeted) continue;

      const prev = byOrder.get(n.orderId);
      const nTs = String(n.updatedAt || n.createdAt || '');
      const prevTs = prev ? String(prev.updatedAt || prev.createdAt || '') : '';
      if (!prev || nTs >= prevTs) {
        byOrder.set(n.orderId, n);
      }
    }

    return Array.from(byOrder.values()).sort((a, b) =>
      String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''))
    );
  }, [notifications, effectiveIsOwner, activeOperator, actorCtx, branchFilter]);

  const unreadNotifications = useMemo(() => {
    const me = effectiveIsOwner ? 'owner' : activeOperator?.id || actorCtx.actorId || 'owner';
    return visibleNotifications.filter((n) => {
      if (Array.isArray(n.readByActorIds) && n.readByActorIds.includes(me)) return false;
      if (n.recipientId === me && n.isRead === true) return false;
      return true;
    });
  }, [visibleNotifications, effectiveIsOwner, activeOperator, actorCtx.actorId]);

  const handleMarkNotificationsRead = async (ids: string[]) => {
    if (ids.length === 0) return;
    const me = effectiveIsOwner ? 'owner' : activeOperator?.id || actorCtx.actorId || 'owner';
    StorageService.markOrderNotificationsRead(ids, me);
    setNotifications(StorageService.getOrderNotifications());
    if (StorageService.getAuthSession()?.sessionToken) {
      await CloudflareService.markNotificationsReadInD1(ids).catch(() => {});
    }
  };

  useEffect(() => {
    if (!showExportModal || !canExportNotifications) return;
    let cancelled = false;
    setExportLoading(true);
    setExportPreviewError(null);
    const perms = effectiveIsOwner ? undefined : activeOperator?.orderPermissions || actorCtx.permissions;
    const actorBranch = effectiveIsOwner ? undefined : activeOperator?.branchId || actorCtx.branchId;
    void fetchExportableNotifications({
      fromDate: exportFromDate,
      toDate: exportToDate,
      branchId: effectiveIsOwner ? exportBranchId : actorBranch,
      effectiveIsOwner,
      actorBranchId: actorBranch,
      actorName: actor.staffName,
      permissions: perms,
    }).then((res) => {
      if (cancelled) return;
      setExportLoading(false);
      if (!res.success) {
        setExportPreviewRecords([]);
        setExportPreviewError(res.error || 'Could not load notifications.');
      } else {
        setExportPreviewRecords(res.records);
        setExportPreviewMeta(res.meta);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [
    showExportModal,
    canExportNotifications,
    exportFromDate,
    exportToDate,
    exportBranchId,
    effectiveIsOwner,
    activeOperator,
    actorCtx.permissions,
    actorCtx.branchId,
    actor.staffName,
  ]);

  const handleDownloadExport = async (format: 'csv' | 'pdf') => {
    if (!canExportNotifications || exportDownloading) return;
    setExportDownloading(format);
    try {
      const perms = effectiveIsOwner ? undefined : activeOperator?.orderPermissions || actorCtx.permissions;
      const actorBranch = effectiveIsOwner ? undefined : activeOperator?.branchId || actorCtx.branchId;
      const res = await fetchExportableNotifications({
        fromDate: exportFromDate,
        toDate: exportToDate,
        branchId: effectiveIsOwner ? exportBranchId : actorBranch,
        effectiveIsOwner,
        actorBranchId: actorBranch,
        actorName: actor.staffName,
        permissions: perms,
      });
      if (!res.success) {
        showToast(res.error || 'Export permission denied.');
        return;
      }
      const saveRes =
        format === 'csv'
          ? await exportNotificationHistoryCsv(res.records, res.meta)
          : await exportNotificationHistoryPdf(res.records, res.meta);
      showToast(
        saveRes.success
          ? `Exported ${res.records.length} notification record(s) as ${format.toUpperCase()}.`
          : saveRes.message || `Could not save ${format.toUpperCase()} export.`
      );
    } finally {
      setExportDownloading(null);
    }
  };

  // Counts per workflow bucket
  const counts = useMemo(() => {
    const opId = activeOperator?.id || actorCtx.actorId;
    const opDepts = new Set(activeOperator?.departmentIds || actorCtx.departmentIds || []);
    let customerOrders = 0;
    let myOrders = 0;
    let assignedToMe = 0;
    let myDept = 0;
    let awaitingVerification = 0;
    let roomsCount = 0;
    let pending = 0;
    let preparing = 0;
    let ready = 0;
    let completed = 0;
    let cancelled = 0;
    const todayStr = new Date().toISOString().slice(0, 10);
    let completedTodayRevenue = 0;
    let openBillTotal = 0;

    for (const o of visibleOrders) {
      if (isCustomerOrder(o)) customerOrders++;
      if (o.createdByWorkerId === opId || o.staffId === opId) myOrders++;
      if (o.assignedAttendantId === opId || o.claimedByWorkerId === opId) assignedToMe++;
      if ((o.departmentTasks || []).some((t) => opDepts.has(t.departmentId) || t.status === 'Pending')) myDept++;
      if (o.status === 'Awaiting Payment Confirmation') awaitingVerification++;
      if (o.orderKind === 'room' || o.orderType === 'room_booking') roomsCount++;

      if (['Pending', 'New', 'Assigned', 'Accepted', 'Reserved'].includes(o.status)) pending++;
      else if (o.status === 'Preparing' || o.status === 'Checked In') preparing++;
      else if (o.status === 'Ready' || o.status === 'Served' || o.status === 'Awaiting Payment Confirmation') ready++;
      else if (o.status === 'Completed' || o.status === 'Checked Out') completed++;
      else if (o.status === 'Cancelled' || o.status === 'No Show') cancelled++;

      if (o.status === 'Completed' || o.salesRecorded) {
        if ((o.completedAt || o.updatedAt || o.createdAt || '').slice(0, 10) === todayStr) {
          completedTodayRevenue += Number(o.totalAmount) || 0;
        }
      } else if (o.status !== 'Cancelled' && o.status !== 'No Show') {
        openBillTotal += Number(o.totalAmount) || 0;
      }
    }

    return {
      all: visibleOrders.length,
      customerOrders,
      myOrders,
      assignedToMe,
      myDept,
      awaitingVerification,
      roomsCount,
      pending,
      preparing,
      ready,
      completed,
      cancelled,
      activeCount: pending + preparing + ready,
      completedTodayRevenue,
      openBillTotal,
    };
  }, [visibleOrders, activeOperator, actorCtx]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const opId = activeOperator?.id || actorCtx.actorId;
    const opDepts = new Set(activeOperator?.departmentIds || actorCtx.departmentIds || []);

    return [...visibleOrders]
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .filter((o) => {
        if (activeTab === 'customer_orders' && !isCustomerOrder(o)) return false;
        if (activeTab === 'my_orders' && o.createdByWorkerId !== opId && o.staffId !== opId) return false;
        if (
          activeTab === 'assigned_to_me' &&
          o.assignedAttendantId !== opId &&
          o.claimedByWorkerId !== opId
        )
          return false;
        if (
          activeTab === 'my_department' &&
          !(o.departmentTasks || []).some((t) => opDepts.has(t.departmentId) || t.status === 'Pending')
        )
          return false;
        if (activeTab === 'awaiting_verification' && o.status !== 'Awaiting Payment Confirmation') return false;
        if (activeTab === 'rooms' && o.orderKind !== 'room' && o.orderType !== 'room_booking') return false;
        if (
          activeTab === 'pending' &&
          !['Pending', 'New', 'Assigned', 'Accepted', 'Reserved'].includes(o.status)
        )
          return false;
        if (activeTab === 'preparing' && o.status !== 'Preparing' && o.status !== 'Checked In') return false;
        if (
          activeTab === 'ready' &&
          !['Ready', 'Served', 'Awaiting Payment Confirmation'].includes(o.status)
        )
          return false;
        if (activeTab === 'completed' && o.status !== 'Completed' && o.status !== 'Checked Out') return false;
        if (activeTab === 'cancelled' && o.status !== 'Cancelled' && o.status !== 'No Show') return false;

        if (orderTypeFilter !== 'all') {
          if (orderTypeFilter === 'dine_in') {
            if (o.orderType !== 'dine_in' && o.orderType !== 'room_service') return false;
          } else if (o.orderType !== orderTypeFilter) {
            return false;
          }
        }

        if (q) {
          const itemNames = (o.items || []).map((i) => i.itemName.toLowerCase()).join(' ');
          const match =
            o.orderNumber.toLowerCase().includes(q) ||
            (o.customerName && o.customerName.toLowerCase().includes(q)) ||
            (o.customerPhone && o.customerPhone.toLowerCase().includes(q)) ||
            (o.tableNumber && o.tableNumber.toLowerCase().includes(q)) ||
            (o.roomNumber && o.roomNumber.toLowerCase().includes(q)) ||
            (o.assignedAttendantName && o.assignedAttendantName.toLowerCase().includes(q)) ||
            (o.deliveryAddress && o.deliveryAddress.toLowerCase().includes(q)) ||
            itemNames.includes(q);
          if (!match) return false;
        }
        return true;
      });
  }, [visibleOrders, activeTab, orderTypeFilter, searchQuery, activeOperator, actorCtx]);

  const consolidatedActivityFeed = useMemo(() => {
    const entries: {
      id: string;
      at: string;
      orderNumber: string;
      orderId: string;
      summary: string;
      actorName?: string;
      previousStatus?: string;
      newStatus?: string;
    }[] = [];
    for (const o of visibleOrders) {
      if (Array.isArray(o.activityHistory) && o.activityHistory.length > 0) {
        for (const act of o.activityHistory) {
          entries.push({
            id: act.id,
            at: act.at,
            orderNumber: o.orderNumber,
            orderId: o.id,
            summary: act.summary,
            actorName: act.actorName,
            previousStatus: act.previousStatus,
            newStatus: act.newStatus,
          });
        }
      } else if (Array.isArray(o.statusHistory)) {
        for (const sh of o.statusHistory) {
          entries.push({
            id: `${o.id}-${sh.status}-${sh.at}`,
            at: sh.at,
            orderNumber: o.orderNumber,
            orderId: o.id,
            summary: `${sh.status}${sh.staffName ? ` · ${sh.staffName}` : ''}`,
            actorName: sh.staffName,
            newStatus: sh.status,
          });
        }
      }
    }
    return entries.sort((a, b) => (b.at || '').localeCompare(a.at || '')).slice(0, 150);
  }, [visibleOrders]);

  const handleQuickAdvance = async (order: BusinessOrder, e: React.MouseEvent) => {
    e.stopPropagation();
    const nextStatus = getNextRecommendedStatus(order.status, order.orderKind);
    if (!nextStatus) return;

    if (nextStatus === 'Completed') {
      if (!canDo('completePayments') && !canDo('confirmPaymentVerification')) {
        showToast('Permission required: Complete or Verify Payments');
        return;
      }
      setSelectedOrder(order);
      return;
    }

    const permNeeded: OrderPermissionKey =
      nextStatus === 'Accepted'
        ? 'acceptOrders'
        : nextStatus === 'Awaiting Payment Confirmation'
        ? 'recordPayments'
        : 'updateOrderStatus';
    if (!canDo(permNeeded) && !(nextStatus === 'Preparing' && canDo('prepareItems'))) {
      showToast(`Permission required for action`);
      return;
    }

    const executeAdvance = async () => {
      const res = await OrderService.transitionOrderStatus(order.id, nextStatus, actor);
      if (!res.success || !res.order) {
        showToast(res.error || 'Could not update order status.');
        return;
      }
      showToast(`Order #${res.order.orderNumber} -> ${res.order.status}`);
      refreshAll();
    };

    if (showConfirm) {
      showConfirm(
        'Confirm Order Status Change',
        `Are you sure you want to change this order to ${nextStatus}?`,
        () => {
          void executeAdvance();
        }
      );
    } else {
      await executeAdvance();
    }
  };

  const handleQuickClaimTask = async (orderId: string, taskId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const res = await OrderService.claimDepartmentTask(orderId, taskId);
    if (!res.success) {
      showToast(res.error || 'Task could not be claimed.');
      return;
    }
    showToast('Task claimed');
    refreshAll();
  };

  if (!canAccessOrdersAtAll) {
    return (
      <div className="space-y-4">
        {actorCtx.isOwner && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Previewing As Staff:</span>
            </div>
            <select
              aria-label="Select Active Staff Operator"
              value={activeOperatorId}
              onChange={(e) => handleOperatorChange(e.target.value)}
              className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
            >
              <option value="owner">Owner / Admin (Full Access)</option>
              {workers.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}{w.role ? ` (${w.role})` : ''}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center space-y-2">
          <ClipboardList className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-bold text-slate-900 dark:text-white">Orders View Restricted</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {activeOperator?.name || 'This staff profile'} does not have permission to view orders.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-8 animate-fadeIn">
      {/* Venue Header, Live Sync, Notifications & Action CTAs */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                {venueCopy.stationLabel}
              </h2>
              <span className="px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-[10px] font-extrabold text-[#0E6A33] dark:text-emerald-300 uppercase">
                {venueType}
              </span>
              {/* Sync Indicator */}
              <button
                type="button"
                onClick={() => void OrderSyncService.syncOnce()}
                title="Click to sync live orders"
                className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold flex items-center gap-1 cursor-pointer ${
                  syncStatus.state === 'offline_queued'
                    ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 text-amber-700 dark:text-amber-300'
                    : syncStatus.state === 'syncing'
                    ? 'bg-sky-50 dark:bg-sky-950/50 border-sky-200 text-sky-700 dark:text-sky-300'
                    : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {syncStatus.state === 'offline_queued' ? (
                  <>
                    <WifiOff className="w-3 h-3" />
                    <span>Offline ({syncStatus.pendingCount})</span>
                  </>
                ) : syncStatus.state === 'syncing' ? (
                  <>
                    <RefreshCw className="w-3 h-3 animate-spin" />
                    <span>Syncing...</span>
                  </>
                ) : (
                  <>
                    <Wifi className="w-3 h-3" />
                    <span>Live</span>
                  </>
                )}
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{venueCopy.subtitle}</p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={toggleSound}
              aria-label="Toggle order alert sound"
              className="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 text-[#0E6A33]" /> : <VolumeX className="w-4 h-4" />}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowNotificationsDrawer((v) => !v)}
                aria-label="Order notifications"
                className="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer relative"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifications.length > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center tabular-nums">
                    {unreadNotifications.length > 9 ? '9+' : unreadNotifications.length}
                  </span>
                )}
              </button>

              {showNotificationsDrawer && (
                <div className="absolute left-0 sm:right-0 sm:left-auto mt-2 w-80 sm:w-96 max-w-[calc(100vw-2rem)] bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl z-40 overflow-hidden">
                  <div className="px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-800 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                        Order Alerts ({unreadNotifications.length} unread)
                      </span>
                      <div className="flex items-center gap-2.5">
                        {unreadNotifications.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleMarkNotificationsRead(unreadNotifications.map((n) => n.id))
                            }
                            className="text-[11px] font-bold text-[#0E6A33] hover:underline cursor-pointer"
                          >
                            Mark all read
                          </button>
                        )}
                        {canExportNotifications && (
                          <button
                            type="button"
                            onClick={() => {
                              setShowNotificationsDrawer(false);
                              setShowExportModal(true);
                            }}
                            className="text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:text-[#0E6A33] flex items-center gap-1 cursor-pointer"
                          >
                            <Download className="w-3 h-3" />
                            <span>Export History</span>
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-[10px] text-slate-400">
                      1 live alert per order · Auto-cleaned 1st of each month
                    </p>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {visibleNotifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-400">No order notifications yet.</div>
                    ) : (
                      visibleNotifications.slice(0, 30).map((n) => {
                        const me = effectiveIsOwner ? 'owner' : activeOperator?.id || actorCtx.actorId || 'owner';
                        const isUnread =
                          !(n.readByActorIds || []).includes(me) &&
                          !(n.recipientId === me && n.isRead === true);
                        const statusLabel = getOrderNotificationStatusLabel(n.orderStatus || n.eventType);
                        return (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              void handleMarkNotificationsRead([n.id]);
                              const target = orders.find((o) => o.id === n.orderId);
                              if (target) setSelectedOrder(target);
                              setShowNotificationsDrawer(false);
                            }}
                            className={`w-full text-left px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer ${
                              isUnread ? 'bg-emerald-50/40 dark:bg-emerald-950/20' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                #{n.orderNumber}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-700 dark:text-slate-200 shrink-0">
                                {statusLabel}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate mt-0.5">
                              {n.message}
                            </div>
                            <div className="text-[10px] text-slate-400 tabular-nums mt-0.5">
                              Updated {formatKampalaTimestamp(n.updatedAt || n.createdAt)}
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            {mode !== 'my-business' && canDo('createOrders') && (venueType === 'hotel' || venueType === 'lodge') && (
              <button
                type="button"
                onClick={() => {
                  setEditingOrder(null);
                  setBookingRoom(null);
                  setCreateOrderKind('room');
                  setShowCreateModal(true);
                }}
                className="min-h-[40px] px-3 py-2 rounded-xl border border-[#0E6A33] text-[#0E6A33] dark:text-emerald-400 dark:border-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                <BedDouble className="w-4 h-4" />
                <span>Book Room</span>
              </button>
            )}

            {mode !== 'my-business' && (
              <button
                type="button"
                disabled={!canDo('createOrders')}
                onClick={() => {
                  if (!canDo('createOrders')) {
                    showToast('Permission required: Create Orders');
                    return;
                  }
                  setEditingOrder(null);
                  setBookingRoom(null);
                  setCreateOrderKind('menu');
                  setShowCreateModal(true);
                }}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] disabled:opacity-50 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Add New Order</span>
              </button>
            )}
          </div>
        </div>

        {/* Active Operator / Worker Mode & Branch Strip */}
        <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          {!actorCtx.isOwner ? (
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">
              <Lock className="w-3.5 h-3.5" />
              <span>
                Worker Mode: {actorCtx.actorName} ({actorCtx.actorRole})
                {actorCtx.branchName ? ` · ${actorCtx.branchName}` : ''}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2 flex-wrap">
              {mode !== 'my-business' && branches.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-slate-400" />
                  <select
                    aria-label="Filter by Branch"
                    value={branchFilter}
                    onChange={(e) => setBranchFilter(e.target.value)}
                    className="min-h-[34px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-bold"
                  >
                    <option value="all">All Branches</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="flex items-center gap-2 ml-auto">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  Operator:
                </span>
                <select
                  aria-label="Active Orders Operator"
                  value={activeOperatorId}
                  onChange={(e) => handleOperatorChange(e.target.value)}
                  className="min-h-[34px] px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-bold text-slate-900 dark:text-white"
                >
                  <option value="owner">Owner / Admin</option>
                  {workers.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}{w.role ? ` (${w.role})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Workspace Navigation Sub-Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {mode === 'orders' ? (
          <>
            <button
              type="button"
              onClick={() => setWorkspaceTab('queue')}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                workspaceTab === 'queue'
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800'
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5" />
              <span>Orders Queue</span>
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceTab('facilities')}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                workspaceTab === 'facilities'
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800'
              }`}
            >
              <Waves className="w-3.5 h-3.5" />
              <span>Facilities &amp; Services</span>
            </button>
          </>
        ) : (
          <>
            {(effectiveIsOwner || canDo('manageMenus') || canDo('createOrders')) && (
              <button
                type="button"
                onClick={() => setWorkspaceTab('menu')}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  workspaceTab === 'menu'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800'
                }`}
              >
                <Utensils className="w-3.5 h-3.5" />
                <span>Menu</span>
              </button>
            )}

            {(effectiveIsOwner || canDo('manageRooms') || canDo('createOrders') || venueType === 'hotel' || venueType === 'lodge') && (
              <button
                type="button"
                onClick={() => setWorkspaceTab('rooms')}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  workspaceTab === 'rooms'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800'
                }`}
              >
                <BedDouble className="w-3.5 h-3.5" />
                <span>Rooms</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setWorkspaceTab('facilities')}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                workspaceTab === 'facilities'
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800'
              }`}
            >
              <Waves className="w-3.5 h-3.5" />
              <span>Facilities &amp; Services</span>
            </button>

            {(effectiveIsOwner || canDo('viewDepartments') || canDo('manageDepartments')) && (
              <button
                type="button"
                onClick={() => setWorkspaceTab('departments')}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  workspaceTab === 'departments'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Departments</span>
              </button>
            )}

            {(effectiveIsOwner || canDo('viewWorkers') || canDo('manageWorkers')) && (
              <button
                type="button"
                onClick={() => setWorkspaceTab('workers')}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  workspaceTab === 'workers'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Workers & Assign</span>
              </button>
            )}

            {(effectiveIsOwner || canDo('viewPerformance') || canDo('viewReports')) && (
              <button
                type="button"
                onClick={() => setWorkspaceTab('performance')}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  workspaceTab === 'performance'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Performance</span>
              </button>
            )}

            {(effectiveIsOwner || canDo('viewActivityLog') || canDo('viewReports') || canDo('viewAllOrders') || canDo('manageDepartments') || canDo('manageWorkers')) && (
              <button
                type="button"
                onClick={() => setWorkspaceTab('activity')}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  workspaceTab === 'activity'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800'
                }`}
              >
                <Activity className="w-3.5 h-3.5" />
                <span>Activity Log</span>
              </button>
            )}
          </>
        )}
      </div>

      {/* Sub-Section Renderers */}
      {workspaceTab === 'menu' && (
        <MenuManagementSection
          currency={currency}
          products={products}
          canManageMenus={effectiveIsOwner || canDo('manageMenus')}
          onDataChanged={refreshAll}
          showToast={showToast}
          showConfirm={showConfirm}
        />
      )}

      {workspaceTab === 'rooms' && (
        <RoomManagementSection
          currency={currency}
          orders={orders}
          canManageRooms={effectiveIsOwner || canDo('manageRooms')}
          canCreateOrders={canDo('createOrders')}
          canUpdateStatus={canDo('updateOrderStatus')}
          actor={actor}
          onBookRoom={(room) => {
            setEditingOrder(null);
            setBookingRoom(room);
            setCreateOrderKind('room');
            setShowCreateModal(true);
          }}
          onDataChanged={refreshAll}
          showToast={showToast}
        />
      )}

      {workspaceTab === 'facilities' && (
        <FacilitiesManagementSection
          currency={currency}
          workers={workers}
          customers={customers}
          guestVisits={guestVisits}
          debts={debts}
          onDataChanged={refreshAll}
          onOpenDebtsTab={onOpenDebtsTab}
          onOpenSalesTab={onOpenSalesTab}
          notify={(_, msg) => showToast(msg)}
          analyticsOnly={mode === 'orders'}
          facilitiesOnly={mode === 'my-business'}
        />
      )}

      {workspaceTab === 'departments' && (effectiveIsOwner || canDo('viewDepartments') || canDo('manageDepartments')) && (
        <DepartmentsRoutingSection
          workers={workers}
          orders={orders}
          canManageDepartments={effectiveIsOwner || canDo('manageDepartments')}
          onDataChanged={refreshAll}
          showToast={showToast}
        />
      )}

      {workspaceTab === 'workers' && (effectiveIsOwner || canDo('viewWorkers') || canDo('manageWorkers')) && (
        <WorkerPermissionsPanel
          workers={workers}
          canManageWorkers={effectiveIsOwner || canDo('manageWorkers')}
          onDataChanged={refreshAll}
          showToast={showToast}
        />
      )}

      {workspaceTab === 'performance' && (effectiveIsOwner || canDo('viewPerformance') || canDo('viewReports')) && (
        <StaffOrderPerformancePanel currency={currency} orders={orders} workers={workers} />
      )}

      {workspaceTab === 'activity' && (effectiveIsOwner || canDo('viewActivityLog') || canDo('viewReports') || canDo('viewAllOrders') || canDo('manageDepartments') || canDo('manageWorkers')) && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#0E6A33]" />
              <span>Consolidated Order & Dispatch Activity Log</span>
            </div>
            {canExportNotifications && (
              <button
                type="button"
                onClick={() => setShowExportModal(true)}
                className="min-h-[34px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#0E6A33]" />
                <span>Export Notification History</span>
              </button>
            )}
          </div>
          {consolidatedActivityFeed.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-6">No order activity recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {consolidatedActivityFeed.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => {
                    const ord = orders.find((o) => o.id === ev.orderId);
                    if (ord) setSelectedOrder(ord);
                  }}
                  className="w-full py-2.5 text-left flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/40 px-2 rounded-lg cursor-pointer"
                >
                  <div className="min-w-0 text-xs space-y-0.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-black text-[#0E6A33] dark:text-emerald-400 tabular-nums">
                        #{ev.orderNumber}
                      </span>
                      {ev.previousStatus && ev.newStatus && ev.previousStatus !== ev.newStatus ? (
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                          {ev.previousStatus} → {ev.newStatus}
                        </span>
                      ) : ev.newStatus ? (
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                          {ev.newStatus}
                        </span>
                      ) : null}
                      <span className="text-slate-700 dark:text-slate-200">{ev.summary}</span>
                    </div>
                  </div>
                  <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                    {formatKampalaTimestamp(ev.at)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Orders Queue View */}
      {workspaceTab === 'queue' && (
        <>
          {/* Summary KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Active Queue</div>
              <div className="text-lg font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                {counts.activeCount}
              </div>
              <div className="text-[10px] text-slate-400 tabular-nums">
                {counts.pending} new · {counts.preparing} prep/in
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Ready / Awaiting Verify</div>
              <div className="text-lg font-black text-teal-700 dark:text-teal-400 tabular-nums mt-0.5">
                {counts.ready}
              </div>
              <div className="text-[10px] text-slate-400 tabular-nums">
                {counts.awaitingVerification} awaiting confirmation
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Open Orders Total</div>
              <div className="text-sm sm:text-base font-black text-slate-900 dark:text-white tabular-nums mt-0.5 truncate">
                {formatCurrency(counts.openBillTotal, currency)}
              </div>
              <div className="text-[10px] text-slate-400">Unbilled active tabs</div>
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Completed Today</div>
              <div className="text-sm sm:text-base font-black text-[#0E6A33] dark:text-emerald-400 tabular-nums mt-0.5 truncate">
                {formatCurrency(counts.completedTodayRevenue, currency)}
              </div>
              <div className="text-[10px] text-slate-400 tabular-nums">{counts.completed} total completed</div>
            </div>
          </div>

          {/* Filter Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {(
              [
                { id: 'all', label: 'All Orders', count: counts.all },
                { id: 'customer_orders', label: 'Customer Orders', count: counts.customerOrders },
                { id: 'my_orders', label: 'My Orders', count: counts.myOrders },
                { id: 'assigned_to_me', label: 'Assigned to Me', count: counts.assignedToMe },
                { id: 'my_department', label: 'Dept Queue', count: counts.myDept },
                { id: 'awaiting_verification', label: 'Awaiting Verify', count: counts.awaitingVerification },
                { id: 'rooms', label: 'Room Orders', count: counts.roomsCount },
                { id: 'pending', label: 'New / Accepted', count: counts.pending },
                { id: 'preparing', label: 'Preparing', count: counts.preparing },
                { id: 'ready', label: 'Ready / Served', count: counts.ready },
                { id: 'completed', label: 'Completed', count: counts.completed },
                { id: 'cancelled', label: 'Cancelled', count: counts.cancelled },
              ] as { id: OrderTabFilter; label: string; count: number }[]
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition cursor-pointer ${
                    active
                      ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-emerald-300'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold tabular-nums ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search & Venue Order Type Filter */}
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search order #, guest, attendant, table, room or item..."
                className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <select
              aria-label="Filter by Order Type"
              value={orderTypeFilter}
              onChange={(e) => setOrderTypeFilter(e.target.value as OrderType | 'all')}
              className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white"
            >
              <option value="all">All Order Types</option>
              {venueOrderTypes.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Orders List */}
          {filteredOrders.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center space-y-2">
              <ClipboardList className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                {orders.length === 0 ? `No ${venueCopy.stationLabel} Yet` : 'No Orders Match Your Filters'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                {orders.length === 0
                  ? 'Create your first menu order or room booking with automatic department routing.'
                  : 'Try clearing the search bar or switching order status tabs.'}
              </p>
              {orders.length === 0 && canDo('createOrders') && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingOrder(null);
                      setBookingRoom(null);
                      setCreateOrderKind('menu');
                      setShowCreateModal(true);
                    }}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0E6A33] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add First Order</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredOrders.map((order) => {
                const nextStatus = getNextRecommendedStatus(order.status, order.orderKind);
                const nextLabel = getNextActionLabel(order.status, order.orderKind);
                const itemsSummary = (order.items || [])
                  .slice(0, 3)
                  .map((it) => `${it.quantity}${it.unitName ? ` ${it.unitName}` : 'x'} ${it.itemName}`)
                  .join(', ');
                const moreCount = Math.max(0, (order.items || []).length - 3);
                const unclaimedTasks = (order.departmentTasks || []).filter(
                  (t) => !t.claimedByWorkerId && t.status === 'Pending'
                );

                return (
                  <div
                    key={order.id}
                    onClick={() => setSelectedOrder(order)}
                    className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-700 p-3.5 space-y-2.5 transition cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-sm font-black text-slate-900 dark:text-white tabular-nums">
                            #{order.orderNumber}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold ${
                              ORDER_STATUS_BADGE_MAP[order.status] || ORDER_STATUS_BADGE_MAP.Pending
                            }`}
                          >
                            {order.status}
                          </span>
                          <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] font-bold">
                            {getOrderTypeDisplayLabel(order)}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-lg text-[10px] font-black tracking-wide ${
                              isCustomerOrder(order)
                                ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {getOrderSourceLabel(order)}
                          </span>
                          {order.branchName && (
                            <span className="px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                              {order.branchName}
                            </span>
                          )}
                          {(order.status === 'Served' || order.status === 'Checked Out') &&
                            !order.salesRecorded && (
                              <span className="px-2 py-0.5 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-bold tabular-nums">
                                {order.paymentStatus === 'partial'
                                  ? `Partial · Bal ${formatCurrency(order.balanceDue, currency)}`
                                  : 'Unpaid · Verify Payment'}
                              </span>
                            )}
                          {order.syncState === 'pending_offline' && (
                            <span className="px-2 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-700 text-[10px] font-bold">
                              Queued Offline
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 mt-1 truncate">
                          {formatOrderLocationSummary(order)}
                          {order.customerName ? ` · ${order.customerName}` : ''}
                          {order.assignedAttendantName
                            ? ` · Attendant: ${order.assignedAttendantName}`
                            : order.staffName
                            ? ` · ${order.staffName}`
                            : ''}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-sm font-black text-slate-900 dark:text-white tabular-nums">
                          {formatCurrency(order.totalAmount, currency)}
                        </div>
                        <div className="text-[10px] text-slate-400 tabular-nums">
                          {new Date(order.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="text-xs text-slate-600 dark:text-slate-300 truncate">
                      {itemsSummary}
                      {moreCount > 0 ? ` +${moreCount} more` : ''}
                    </div>

                    {/* Department Task Chips */}
                    {Array.isArray(order.departmentTasks) && order.departmentTasks.length > 0 && (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {order.departmentTasks.map((t) => (
                          <span
                            key={t.id}
                            className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-700 dark:text-slate-300"
                          >
                            {t.departmentName}: {t.status}
                            {t.claimedByWorkerName ? ` (${t.claimedByWorkerName})` : ''}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Compact Action Strip */}
                    <div
                      className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          disabled={!canDo('printTicketsAndReceipts')}
                          onClick={async () => {
                            const runPrint = () => OrderReceiptService.printKitchenTicket(order);
                            const res = await runPrint();
                            if (res.needsPrinterSetup || !res.success) {
                              setPrinterSetupModal({ open: true, error: res.message, retryAction: runPrint });
                              return;
                            }
                            showToast(res.message);
                          }}
                          title="Print Kitchen/Bar Ticket"
                          className="min-h-[34px] px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                        >
                          <ClipboardList className="w-3.5 h-3.5 text-[#0E6A33] dark:text-emerald-400" />
                          <span>Ticket</span>
                        </button>
                        <button
                          type="button"
                          disabled={!canDo('printTicketsAndReceipts')}
                          onClick={async () => {
                            const runPrint = () => OrderReceiptService.printCustomerReceipt(order);
                            const res = await runPrint();
                            if (res.needsPrinterSetup || !res.success) {
                              setPrinterSetupModal({ open: true, error: res.message, retryAction: runPrint });
                              return;
                            }
                            showToast(res.message);
                          }}
                          title="Print Receipt"
                          className="w-8 h-8 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={!canDo('printTicketsAndReceipts')}
                          onClick={async () => {
                            const res = await OrderReceiptService.downloadOrderReceiptPdf(order);
                            showToast(res.message);
                          }}
                          title="Download PDF Receipt"
                          className="w-8 h-8 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={!canDo('printTicketsAndReceipts')}
                          onClick={async () => {
                            const res = await OrderReceiptService.shareOrderReceipt(order);
                            if (res.message) showToast(res.message);
                          }}
                          title="Share Receipt"
                          className="w-8 h-8 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        {unclaimedTasks.length > 0 &&
                          !['Completed', 'Checked Out', 'Served', 'Cancelled', 'No Show'].includes(order.status) &&
                          !order.salesRecorded &&
                          (canDo('acceptOrders') || canDo('prepareItems')) && (
                            <button
                              type="button"
                              onClick={(e) => void handleQuickClaimTask(order.id, unclaimedTasks[0].id, e)}
                              className="min-h-[34px] px-2.5 py-1 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold cursor-pointer"
                            >
                              Claim {unclaimedTasks[0].departmentName}
                            </button>
                          )}
                        {canDo('forwardOrders') &&
                          !['Completed', 'Cancelled', 'Checked Out', 'Served', 'No Show'].includes(order.status) &&
                          !order.salesRecorded && (
                            <button
                              type="button"
                              onClick={() => setForwardingOrder(order)}
                              className="min-h-[34px] px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer"
                            >
                              <ArrowRightLeft className="w-3 h-3" />
                              <span>Forward</span>
                            </button>
                          )}
                        <button
                          type="button"
                          onClick={() => setSelectedOrder(order)}
                          className="min-h-[34px] px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Details</span>
                        </button>
                        {nextStatus &&
                          nextLabel &&
                          !['Completed', 'Cancelled', 'Checked Out', 'No Show'].includes(order.status) &&
                          !order.salesRecorded && (
                            <button
                              type="button"
                              onClick={(e) => void handleQuickAdvance(order, e)}
                              className="min-h-[34px] px-3 py-1 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>{nextLabel}</span>
                            </button>
                          )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      <CreateOrderModal
        isOpen={showCreateModal}
        venueType={venueType}
        currency={currency}
        customers={customers}
        products={products}
        editingOrder={editingOrder}
        initialOrderKind={createOrderKind}
        initialRoom={bookingRoom}
        actor={actor}
        onClose={() => {
          setShowCreateModal(false);
          setEditingOrder(null);
          setBookingRoom(null);
        }}
        onSaved={() => {
          refreshAll();
        }}
        showToast={showToast}
      />

      <OrderDetailModal
        order={selectedOrder}
        currency={currency}
        activeOperator={activeOperator}
        actor={actor}
        workers={workers}
        departments={departments}
        allOrders={orders}
        showConfirm={showConfirm}
        onClose={() => setSelectedOrder(null)}
        onOrderUpdated={(updated) => {
          setSelectedOrder(updated);
          refreshAll();
        }}
        onOrderDeleted={() => {
          setSelectedOrder(null);
          refreshAll();
        }}
        onRequestEdit={(ord) => {
          setSelectedOrder(null);
          setEditingOrder(ord);
          setShowCreateModal(true);
        }}
        showToast={showToast}
      />

      <ForwardOrderModal
        isOpen={Boolean(forwardingOrder)}
        order={forwardingOrder}
        workers={workers}
        departments={departments}
        allOrders={orders}
        onClose={() => setForwardingOrder(null)}
        onForwarded={() => {
          refreshAll();
        }}
        showToast={showToast}
      />

      <ThermalPrinterSetupModal
        isOpen={printerSetupModal.open}
        initialError={printerSetupModal.error}
        onClose={() => setPrinterSetupModal({ open: false })}
        onPrinterConnected={async () => {
          const retry = printerSetupModal.retryAction;
          setPrinterSetupModal({ open: false });
          if (retry) {
            const res = await retry();
            showToast(res.message);
          }
        }}
      />

      {showExportModal && canExportNotifications && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Export Notification History"
        >
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Download className="w-4 h-4 text-[#0E6A33]" />
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  Export Notification History
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowExportModal(false)}
                aria-label="Close export dialog"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3.5">
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Download available order notification records before monthly cleanup. Exporting never modifies or deletes records.
              </p>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    From Date
                  </label>
                  <input
                    type="date"
                    value={exportFromDate}
                    onChange={(e) => setExportFromDate(e.target.value)}
                    className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    To Date
                  </label>
                  <input
                    type="date"
                    value={exportToDate}
                    onChange={(e) => setExportToDate(e.target.value)}
                    className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {effectiveIsOwner && branches.length > 0 && (
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Branch Filter
                  </label>
                  <select
                    value={exportBranchId}
                    onChange={(e) => setExportBranchId(e.target.value)}
                    className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white"
                  >
                    <option value="all">All Branches</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 px-3 py-2.5 text-xs">
                {exportLoading ? (
                  <span className="text-slate-500">Checking available notification records...</span>
                ) : exportPreviewError ? (
                  <span className="text-rose-600 font-semibold">{exportPreviewError}</span>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-600 dark:text-slate-300">
                      Available records: <strong className="text-slate-900 dark:text-white tabular-nums">{exportPreviewRecords.length}</strong>
                    </span>
                    {exportPreviewMeta && (
                      <span className="text-[11px] text-slate-400 truncate max-w-[180px]">
                        {exportPreviewMeta.branchName}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={Boolean(exportDownloading)}
                  onClick={() => void handleDownloadExport('csv')}
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-extrabold text-slate-800 dark:text-slate-100 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <FileText className="w-4 h-4 text-[#0E6A33]" />
                  <span>{exportDownloading === 'csv' ? 'Exporting...' : 'Export CSV'}</span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(exportDownloading)}
                  onClick={() => void handleDownloadExport('pdf')}
                  className="min-h-[42px] px-3 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B572A] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  <span>{exportDownloading === 'pdf' ? 'Exporting...' : 'Export PDF'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
