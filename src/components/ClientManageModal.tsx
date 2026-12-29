import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Calendar,
  CreditCard,
  DollarSign,
  History,
  MapPin,
  Package,
  Phone,
  Plus,
  Receipt as ReceiptIcon,
  RotateCcw,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import {
  Customer,
  CustomerPaymentRecord,
  InventoryDebt,
  InventoryProduct,
  PaymentMethod,
  ReturnedItemRecord,
} from '../types';
import { StorageService } from '../services/storage';
import { formatQtyNumber, normalizeProductUnits, roundCurrency } from '../utils/unitConversion';

interface ClientManageModalProps {
  client: Customer;
  currency: string;
  products: InventoryProduct[];
  onClose: () => void;
  onDataChanged: () => void;
  showToast: (msg: string) => void;
}

type ClientManageTab = 'payments' | 'returns' | 'analytics';

const PAYMENT_METHODS: PaymentMethod[] = ['Cash', 'Mobile Money', 'Bank', 'Card', 'Other'];

export const ClientManageModal: React.FC<ClientManageModalProps> = ({
  client,
  currency,
  products,
  onClose,
  onDataChanged,
  showToast,
}) => {
  const [activeTab, setActiveTab] = useState<ClientManageTab>('payments');
  const [reloadTick, setReloadTick] = useState(0);

  // Payment / Balance Form State
  const [showPaymentForm, setShowPaymentForm] = useState(true);
  const [paymentMode, setPaymentMode] = useState<'product' | 'debt' | 'general'>('product');
  const [selectedDebtId, setSelectedDebtId] = useState<string>('');
  const [payProductId, setPayProductId] = useState<string>('');
  const [payUnitName, setPayUnitName] = useState<string>('');
  const [payQuantity, setPayQuantity] = useState<string>('1');
  const [payUnitPrice, setPayUnitPrice] = useState<string>('');
  const [payTotalAmount, setPayTotalAmount] = useState<string>('');
  const [payAmountPaid, setPayAmountPaid] = useState<string>('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('Cash');
  const [payDate, setPayDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [payNotes, setPayNotes] = useState<string>('');
  const [createDebtForRemaining, setCreateDebtForRemaining] = useState<boolean>(true);

  // Add Balance / Debt Directly Form State
  const [showAddDebtForm, setShowAddDebtForm] = useState(false);
  const [debtProductId, setDebtProductId] = useState<string>('');
  const [debtProductLabel, setDebtProductLabel] = useState<string>('');
  const [debtQuantity, setDebtQuantity] = useState<string>('1');
  const [debtAmountInput, setDebtAmountInput] = useState<string>('');
  const [debtPaidInitialInput, setDebtPaidInitialInput] = useState<string>('0');
  const [debtDueDate, setDebtDueDate] = useState<string>('');
  const [debtNotes, setDebtNotes] = useState<string>('');

  // Returned / Damaged / Expired Form State
  const [showReturnForm, setShowReturnForm] = useState(false);
  const [returnFilter, setReturnFilter] = useState<'all' | 'good' | 'damaged' | 'expired'>('all');
  const [retProductId, setRetProductId] = useState<string>('');
  const [retUnitName, setRetUnitName] = useState<string>('');
  const [retConversionToBase, setRetConversionToBase] = useState<number>(1);
  const [retQuantity, setRetQuantity] = useState<string>('1');
  const [retCondition, setRetCondition] = useState<'good' | 'damaged' | 'expired'>('damaged');
  const [retRefundAmount, setRetRefundAmount] = useState<string>('');
  const [retRestock, setRetRestock] = useState<boolean>(false);
  const [retReason, setRetReason] = useState<string>('');
  const [retDate, setRetDate] = useState<string>(() => new Date().toISOString().slice(0, 10));

  const triggerReload = () => {
    setReloadTick((t) => t + 1);
    onDataChanged();
  };

  // Client matching helpers
  const clientNameNorm = client.name.trim().toLowerCase();
  const clientPhoneDigits = client.contact.replace(/[^\d]/g, '');

  const matchesClient = (name?: string, phone?: string, customerId?: string): boolean => {
    if (customerId && customerId === client.id) return true;
    const cleanName = (name || '').trim().toLowerCase();
    if (cleanName && cleanName === clientNameNorm) return true;
    const digits = (phone || '').replace(/[^\d]/g, '');
    if (clientPhoneDigits.length >= 7 && digits.length >= 7) {
      return digits.slice(-7) === clientPhoneDigits.slice(-7);
    }
    return false;
  };

  const {
    clientSales,
    clientReceipts,
    clientDebts,
    outstandingDebts,
    clientPayments,
    clientReturns,
    clientFacilityUsages,
    clientOrders,
    summary,
    topProducts,
    timeline,
  } = useMemo(() => {
    const allSales = StorageService.getInventorySales();
    const allReceipts = StorageService.getReceipts();
    const allDebts = StorageService.getInventoryDebts();
    const allPayments = StorageService.getCustomerPayments();
    const allReturns = StorageService.getReturnedItems();
    const allFacilityUsages = StorageService.getFacilityUsages();
    const allOrders = StorageService.getOrders();

    const cSales = allSales.filter((s) => matchesClient(s.customerName));
    const cReceipts = allReceipts.filter(
      (r) => r.documentType !== 'quotation' && matchesClient(r.customerName, r.customerPhone)
    );
    const cDebts = allDebts.filter((d) => matchesClient(d.customerName, d.phone));
    const cPayments = allPayments.filter(
      (p) => p.customerId === client.id || matchesClient(p.customerName, p.customerPhone)
    );
    const cReturns = allReturns.filter(
      (r) => r.returnType === 'customer_return' && matchesClient(r.partyName)
    );
    const cFacilityUsages = allFacilityUsages.filter((u) =>
      matchesClient(u.customerName, u.customerPhone, u.customerId)
    );
    const cOrders = allOrders.filter(
      (o) => o.status !== 'Cancelled' && matchesClient(o.customerName, o.customerPhone)
    );

    const outDebts = cDebts.filter(
      (d) => d.status !== 'paid' && roundCurrency(Number(d.amount || 0) - Number(d.paidAmount || 0)) > 0
    );

    const salesTotal = roundCurrency(cSales.reduce((sum, s) => sum + (Number(s.totalPrice) || 0), 0));
    const receiptsTotal = roundCurrency(cReceipts.reduce((sum, r) => sum + (Number(r.total) || 0), 0));
    const receiptsPaid = roundCurrency(
      cReceipts.reduce((sum, r) => sum + (Number(r.amountPaid ?? r.total) || 0), 0)
    );
    const receiptsBalance = roundCurrency(
      cReceipts.reduce(
        (sum, r) =>
          sum +
          Math.max(0, Number(r.balance ?? ((Number(r.total) || 0) - (Number(r.amountPaid) || 0))) || 0),
        0
      )
    );

    const debtsTotalAmount = roundCurrency(cDebts.reduce((sum, d) => sum + (Number(d.amount) || 0), 0));
    const debtsPaidAmount = roundCurrency(cDebts.reduce((sum, d) => sum + (Number(d.paidAmount) || 0), 0));
    const debtsRemaining = roundCurrency(
      cDebts.reduce((sum, d) => {
        if (d.status === 'paid') return sum;
        return sum + Math.max(0, Number(d.amount || 0) - Number(d.paidAmount || 0));
      }, 0)
    );

    const paymentsTotal = roundCurrency(cPayments.reduce((sum, p) => sum + (Number(p.amountPaid) || 0), 0));
    const standalonePayments = roundCurrency(
      cPayments.filter((p) => !p.debtId).reduce((sum, p) => sum + (Number(p.amountPaid) || 0), 0)
    );
    const returnsRefundTotal = roundCurrency(
      cReturns.reduce((sum, r) => sum + (Number(r.refundAmount) || 0), 0)
    );

    const facilityPaidTotal = roundCurrency(
      cFacilityUsages
        .filter((u) => u.paymentStatus === 'paid' && !u.salesRecorded)
        .reduce((sum, u) => sum + (Number(u.amountPaid ?? u.totalAmount) || 0), 0)
    );

    const totalPaid = roundCurrency(
      salesTotal + receiptsPaid + standalonePayments + debtsPaidAmount + facilityPaidTotal
    );
    const outstandingBalance = roundCurrency(debtsRemaining + receiptsBalance);
    const totalSpentSupporting = roundCurrency(Math.max(0, totalPaid - returnsRefundTotal));

    // Top products bought/paid for by this client
    const prodAgg = new Map<string, { name: string; count: number; qty: number; amount: number }>();
    const addProdAgg = (pName: string, qty: number, amount: number) => {
      const key = pName.trim().toLowerCase();
      if (!key) return;
      const prev = prodAgg.get(key) || { name: pName.trim(), count: 0, qty: 0, amount: 0 };
      prev.count += 1;
      prev.qty += qty;
      prev.amount = roundCurrency(prev.amount + amount);
      prodAgg.set(key, prev);
    };

    for (const s of cSales) {
      addProdAgg(s.productName, Number(s.quantity) || 1, Number(s.totalPrice) || 0);
    }
    for (const p of cPayments) {
      if (p.productName) {
        addProdAgg(p.productName, Number(p.quantity) || 1, Number(p.amountPaid) || 0);
      }
    }
    for (const r of cReceipts) {
      for (const item of r.items || []) {
        addProdAgg(item.name, Number(item.quantity) || 1, Number(item.subtotal) || 0);
      }
    }
    const topProdList = Array.from(prodAgg.values()).sort((a, b) => b.amount - a.amount);

    // Chronological Activity Timeline
    type TimelineItem = {
      id: string;
      kind: 'sale' | 'payment' | 'debt' | 'receipt' | 'return' | 'facility' | 'order';
      title: string;
      subtitle: string;
      amount: number;
      date: string;
      badge: string;
      tone: 'emerald' | 'sky' | 'amber' | 'rose' | 'purple';
    };

    const events: TimelineItem[] = [];

    for (const s of cSales) {
      events.push({
        id: `sale_${s.id}`,
        kind: 'sale',
        title: s.productName,
        subtitle: `Stock Sale · ${formatQtyNumber(s.quantity)} ${s.unitName || 'unit(s)'}`,
        amount: s.totalPrice,
        date: s.createdAt || s.date,
        badge: 'SALE',
        tone: 'emerald',
      });
    }

    for (const p of cPayments) {
      events.push({
        id: `pay_${p.id}`,
        kind: 'payment',
        title: p.productName || p.notes || 'Customer Payment',
        subtitle: `${p.paymentMethod}${p.balanceRemaining ? ` · Balance: ${currency} ${p.balanceRemaining.toLocaleString()}` : ''}`,
        amount: p.amountPaid,
        date: p.createdAt || p.date,
        badge: 'PAYMENT',
        tone: 'sky',
      });
    }

    for (const d of cDebts) {
      const rem = Math.max(0, (Number(d.amount) || 0) - (Number(d.paidAmount) || 0));
      events.push({
        id: `debt_${d.id}`,
        kind: 'debt',
        title: d.productTaken,
        subtitle: `Status: ${d.status.toUpperCase()} · Paid ${currency} ${(d.paidAmount || 0).toLocaleString()} / ${(d.amount || 0).toLocaleString()}`,
        amount: rem > 0 ? rem : d.amount,
        date: d.createdAt || d.date,
        badge: d.status === 'paid' ? 'DEBT PAID' : 'DEBT',
        tone: d.status === 'paid' ? 'emerald' : 'amber',
      });
    }

    for (const r of cReceipts) {
      events.push({
        id: `rec_${r.id}`,
        kind: 'receipt',
        title: `${r.documentType === 'invoice' ? 'Invoice' : 'Receipt'} ${r.receiptNumber}`,
        subtitle: `${r.items?.length || 0} item(s) · ${r.paymentMethod}`,
        amount: r.total,
        date: r.createdAt,
        badge: r.documentType === 'invoice' ? 'INVOICE' : 'RECEIPT',
        tone: 'sky',
      });
    }

    for (const ret of cReturns) {
      events.push({
        id: `ret_${ret.id}`,
        kind: 'return',
        title: ret.productName,
        subtitle: `${ret.condition.toUpperCase()} · ${formatQtyNumber(ret.quantityInUnit)} ${ret.unitName}${ret.reason ? ` · ${ret.reason}` : ''}`,
        amount: ret.refundAmount || 0,
        date: ret.createdAt || ret.date,
        badge: ret.condition.toUpperCase(),
        tone: ret.condition === 'good' ? 'purple' : 'rose',
      });
    }

    for (const u of cFacilityUsages) {
      events.push({
        id: `fac_${u.id}`,
        kind: 'facility',
        title: u.facilityName,
        subtitle: `Facility Usage (${u.paymentStatus.toUpperCase()})`,
        amount: u.totalAmount,
        date: u.usedAt || u.createdAt,
        badge: 'FACILITY',
        tone: u.paymentStatus === 'paid' ? 'emerald' : 'amber',
      });
    }

    events.sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());

    return {
      clientSales: cSales,
      clientReceipts: cReceipts,
      clientDebts: cDebts,
      outstandingDebts: outDebts,
      clientPayments: cPayments,
      clientReturns: cReturns,
      clientFacilityUsages: cFacilityUsages,
      clientOrders: cOrders,
      summary: {
        salesTotal,
        receiptsTotal,
        receiptsPaid,
        receiptsBalance,
        debtsTotalAmount,
        debtsPaidAmount,
        debtsRemaining,
        paymentsTotal,
        returnsRefundTotal,
        totalPaid,
        outstandingBalance,
        totalSpentSupporting,
        transactionsCount:
          cSales.length + cReceipts.length + cPayments.length + cFacilityUsages.length + cOrders.length,
      },
      topProducts: topProdList,
      timeline: events,
    };
  }, [client.id, client.name, client.contact, currency, reloadTick]);

  const selectedPayProduct = useMemo(
    () => products.find((p) => p.id === payProductId) || null,
    [products, payProductId]
  );

  const selectedPayProductUnits = useMemo(
    () => (selectedPayProduct ? normalizeProductUnits(selectedPayProduct).unitConfigs : []),
    [selectedPayProduct]
  );

  const selectedRetProduct = useMemo(
    () => products.find((p) => p.id === retProductId) || null,
    [products, retProductId]
  );

  const selectedRetProductUnits = useMemo(
    () => (selectedRetProduct ? normalizeProductUnits(selectedRetProduct).unitConfigs : []),
    [selectedRetProduct]
  );

  const handleSelectPayProduct = (prodId: string) => {
    setPayProductId(prodId);
    const prod = products.find((p) => p.id === prodId);
    if (!prod) {
      setPayUnitName('');
      setPayUnitPrice('');
      setPayTotalAmount('');
      return;
    }
    const norm = normalizeProductUnits(prod);
    const baseUnit = norm.unitConfigs.find((u) => u.isBase) || norm.unitConfigs[0];
    const unitPrice = baseUnit ? baseUnit.sellingPrice : prod.sellingPrice;
    const qtyNum = Math.max(0.01, parseFloat(payQuantity) || 1);
    const calcTotal = roundCurrency(unitPrice * qtyNum);

    setPayUnitName(baseUnit?.unitName || prod.baseUnit || prod.unit || 'pcs');
    setPayUnitPrice(String(unitPrice));
    setPayTotalAmount(String(calcTotal));
    if (!payAmountPaid || paymentMode === 'product') {
      setPayAmountPaid(String(calcTotal));
    }
  };

  const handleSelectPayUnit = (uName: string) => {
    setPayUnitName(uName);
    if (!selectedPayProduct) return;
    const u = selectedPayProductUnits.find((cfg) => cfg.unitName === uName);
    if (!u) return;
    const qtyNum = Math.max(0.01, parseFloat(payQuantity) || 1);
    const calcTotal = roundCurrency(u.sellingPrice * qtyNum);
    setPayUnitPrice(String(u.sellingPrice));
    setPayTotalAmount(String(calcTotal));
    setPayAmountPaid(String(calcTotal));
  };

  const handlePayQtyOrPriceChange = (nextQtyStr: string, nextUnitPriceStr: string) => {
    setPayQuantity(nextQtyStr);
    setPayUnitPrice(nextUnitPriceStr);
    const q = parseFloat(nextQtyStr);
    const up = parseFloat(nextUnitPriceStr);
    if (Number.isFinite(q) && q > 0 && Number.isFinite(up) && up >= 0) {
      const tot = roundCurrency(q * up);
      setPayTotalAmount(String(tot));
      setPayAmountPaid(String(tot));
    }
  };

  const handleQuickPayDebt = (debt: InventoryDebt) => {
    const remaining = roundCurrency(Math.max(0, (Number(debt.amount) || 0) - (Number(debt.paidAmount) || 0)));
    setPaymentMode('debt');
    setSelectedDebtId(debt.id);
    setPayProductId('');
    setPayUnitName(debt.unitName || '');
    setPayQuantity(String(debt.quantity || 1));
    setPayTotalAmount(String(remaining));
    setPayAmountPaid(String(remaining));
    setPayNotes(`Payment toward ${debt.productTaken}`);
    setShowPaymentForm(true);
  };

  const handleRecordCustomerPayment = (e: React.FormEvent) => {
    e.preventDefault();
    const amountPaidNum = roundCurrency(Math.max(0, parseFloat(payAmountPaid) || 0));
    const totalExpectedNum = payTotalAmount.trim()
      ? roundCurrency(Math.max(0, parseFloat(payTotalAmount) || 0))
      : amountPaidNum;

    if (paymentMode === 'product' && !selectedPayProduct) {
      showToast('Please pick the product paid for from Stock.');
      return;
    }
    if (paymentMode === 'debt' && !selectedDebtId) {
      showToast('Please select which debt/balance is being paid.');
      return;
    }
    if (amountPaidNum <= 0 && !(paymentMode === 'product' && createDebtForRemaining && totalExpectedNum > 0)) {
      showToast('Please enter the amount paid.');
      return;
    }

    const activeDebt = paymentMode === 'debt' ? clientDebts.find((d) => d.id === selectedDebtId) : undefined;
    const qtyNum = Math.max(0.01, parseFloat(payQuantity) || 1);
    const unitPriceNum = parseFloat(payUnitPrice) || undefined;

    const res = StorageService.recordCustomerPayment({
      customerId: client.id,
      customerName: client.name,
      customerPhone: client.contact,
      productId: selectedPayProduct?.id,
      productName:
        paymentMode === 'product'
          ? selectedPayProduct?.name
          : paymentMode === 'debt'
          ? activeDebt?.productTaken
          : undefined,
      unitName: payUnitName || undefined,
      quantity: paymentMode === 'product' ? qtyNum : activeDebt?.quantity,
      unitPrice: unitPriceNum,
      totalAmount: paymentMode === 'debt' ? totalExpectedNum : Math.max(amountPaidNum, totalExpectedNum),
      amountPaid: amountPaidNum,
      paymentMethod: payMethod,
      debtId: paymentMode === 'debt' ? selectedDebtId : undefined,
      createDebtForBalance: paymentMode !== 'debt' ? createDebtForRemaining : false,
      date: payDate,
      notes: payNotes.trim() || undefined,
    });

    if (!res.success) {
      showToast(res.error || 'Could not save payment.');
      return;
    }

    showToast(
      res.debt && res.payment?.balanceRemaining
        ? `Payment saved & balance of ${currency} ${res.payment.balanceRemaining.toLocaleString()} added to Debts!`
        : `Payment of ${currency} ${amountPaidNum.toLocaleString()} recorded!`
    );

    setPayAmountPaid('');
    setPayTotalAmount('');
    setPayNotes('');
    setSelectedDebtId('');
    setPayProductId('');
    setPayUnitName('');
    setPayUnitPrice('');
    setPayQuantity('1');
    triggerReload();
  };

  const handleSaveNewDebtBalance = (e: React.FormEvent) => {
    e.preventDefault();
    const totalDebt = roundCurrency(Math.max(0, parseFloat(debtAmountInput) || 0));
    const initialPaid = roundCurrency(Math.max(0, parseFloat(debtPaidInitialInput) || 0));
    const chosenProd = products.find((p) => p.id === debtProductId);
    const label = chosenProd ? chosenProd.name : debtProductLabel.trim() || 'Client Balance';

    if (totalDebt <= 0) {
      showToast('Please enter a valid balance / debt amount.');
      return;
    }

    const boundedPaid = Math.min(totalDebt, initialPaid);
    StorageService.recordInventoryDebt({
      customerName: client.name,
      phone: client.contact || 'N/A',
      productTaken: label,
      quantity: Math.max(1, parseFloat(debtQuantity) || 1),
      unitName: chosenProd?.baseUnit || chosenProd?.unit || undefined,
      amount: totalDebt,
      paidAmount: boundedPaid,
      status: boundedPaid >= totalDebt ? 'paid' : boundedPaid > 0 ? 'partial' : 'unpaid',
      payments: boundedPaid > 0 ? [{ amount: boundedPaid, date: new Date().toISOString() }] : [],
      description: debtNotes.trim() || `Client balance added for ${client.name}`,
      date: new Date().toISOString().slice(0, 10),
      dueDate: debtDueDate || undefined,
    });

    showToast(`Balance of ${currency} ${totalDebt.toLocaleString()} saved for ${client.name}!`);
    setDebtProductId('');
    setDebtProductLabel('');
    setDebtQuantity('1');
    setDebtAmountInput('');
    setDebtPaidInitialInput('0');
    setDebtDueDate('');
    setDebtNotes('');
    setShowAddDebtForm(false);
    triggerReload();
  };

  const handleSelectReturnProduct = (prodId: string) => {
    setRetProductId(prodId);
    const prod = products.find((p) => p.id === prodId);
    if (!prod) {
      setRetUnitName('');
      setRetConversionToBase(1);
      return;
    }
    const norm = normalizeProductUnits(prod);
    const baseUnit = norm.unitConfigs.find((u) => u.isBase) || norm.unitConfigs[0];
    setRetUnitName(baseUnit?.unitName || prod.baseUnit || prod.unit || 'pcs');
    setRetConversionToBase(baseUnit?.conversionToBase || 1);
  };

  const handleRecordReturnItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!retProductId) {
      showToast('Please choose the product.');
      return;
    }
    const qty = parseFloat(retQuantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      showToast('Please enter a valid quantity.');
      return;
    }
    const res = StorageService.recordReturnedItem({
      returnType: 'customer_return',
      productId: retProductId,
      unitName: retUnitName || 'pcs',
      quantityInUnit: qty,
      conversionToBase: retConversionToBase,
      partyName: client.name,
      refundAmount: parseFloat(retRefundAmount) || undefined,
      restockInventory: retCondition === 'good' ? retRestock : false,
      condition: retCondition,
      reason: retReason.trim() || undefined,
      date: retDate,
    });
    if (!res.success) {
      showToast(res.error || 'Could not record item return.');
      return;
    }
    showToast(`Recorded ${retCondition} item for ${client.name}!`);
    setRetProductId('');
    setRetUnitName('');
    setRetConversionToBase(1);
    setRetQuantity('1');
    setRetRefundAmount('');
    setRetReason('');
    setShowReturnForm(false);
    triggerReload();
  };

  const canDeleteClientRecords = StorageService.canAdminDelete();

  const handleDeletePayment = (payment: CustomerPaymentRecord) => {
    if (!StorageService.canAdminDelete()) {
      showToast('Permission required to delete records.');
      return;
    }
    StorageService.deleteCustomerPayment(payment.id);
    showToast('Payment record deleted.');
    triggerReload();
  };

  const handleDeleteReturn = (ret: ReturnedItemRecord) => {
    if (!StorageService.canAdminDelete()) {
      showToast('Permission required to delete records.');
      return;
    }
    StorageService.deleteReturnedItem(ret.id);
    showToast('Return record removed.');
    triggerReload();
  };

  const filteredReturns = useMemo(() => {
    if (returnFilter === 'all') return clientReturns;
    return clientReturns.filter((r) => r.condition === returnFilter);
  }, [clientReturns, returnFilter]);

  const parsedExpectedTotal = payTotalAmount.trim() ? parseFloat(payTotalAmount) || 0 : 0;
  const parsedAmountPaid = payAmountPaid.trim() ? parseFloat(payAmountPaid) || 0 : 0;
  const liveBalanceDiff = roundCurrency(Math.max(0, parsedExpectedTotal - parsedAmountPaid));

  const initials =
    client.name
      .split(' ')
      .map((p) => p[0])
      .filter(Boolean)
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'C';

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 w-full max-w-3xl max-h-[94vh] sm:rounded-3xl rounded-t-3xl shadow-2xl border border-sky-100 dark:border-slate-800 flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-[#0B592B] to-[#0E6A33] text-white flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {client.profilePic ? (
              <img
                src={client.profilePic}
                alt={client.name}
                className="w-12 h-12 rounded-2xl object-contain ring-2 ring-white/40 shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-2xl bg-white/15 text-white flex items-center justify-center font-black text-base shrink-0">
                {initials}
              </div>
            )}
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-100">
                Client Management & History
              </div>
              <h3 className="text-base sm:text-lg font-black truncate">{client.name}</h3>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-emerald-50/90 mt-0.5">
                <span className="inline-flex items-center gap-1">
                  <Phone className="w-3 h-3" /> {client.contact}
                </span>
                {client.location && (
                  <span className="inline-flex items-center gap-1 truncate max-w-[200px]">
                    <MapPin className="w-3 h-3" /> {client.location}
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white transition shrink-0"
            aria-label="Close client management"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 sm:p-4 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div className="bg-white dark:bg-slate-900 rounded-xl p-2.5 border border-emerald-100 dark:border-slate-700">
            <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
              Total Spent (Support)
            </div>
            <div className="text-sm font-black font-mono text-emerald-600 dark:text-emerald-400 mt-0.5 truncate">
              {currency} {summary.totalSpentSupporting.toLocaleString()}
            </div>
            <div className="text-[10px] text-slate-400">{summary.transactionsCount} record(s)</div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl p-2.5 border border-sky-100 dark:border-slate-700">
            <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
              Payments Recorded
            </div>
            <div className="text-sm font-black font-mono text-sky-600 dark:text-sky-400 mt-0.5 truncate">
              {currency} {summary.paymentsTotal.toLocaleString()}
            </div>
            <div className="text-[10px] text-slate-400">{clientPayments.length} payment(s)</div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl p-2.5 border border-amber-100 dark:border-slate-700">
            <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
              Balance & Debts Due
            </div>
            <div className="text-sm font-black font-mono text-amber-600 dark:text-amber-400 mt-0.5 truncate">
              {currency} {summary.outstandingBalance.toLocaleString()}
            </div>
            <div className="text-[10px] text-slate-400">{outstandingDebts.length} open debt(s)</div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl p-2.5 border border-rose-100 dark:border-slate-700">
            <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
              Returned / Damaged
            </div>
            <div className="text-sm font-black font-mono text-rose-600 dark:text-rose-400 mt-0.5 truncate">
              {clientReturns.length} item(s)
            </div>
            <div className="text-[10px] text-slate-400">
              Refund: {currency} {summary.returnsRefundTotal.toLocaleString()}
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 px-3 sm:px-4 py-2.5 bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 overflow-x-auto no-scrollbar shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('payments')}
            className={`px-3 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap transition ${
              activeTab === 'payments'
                ? 'bg-[#0E6A33] text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Payments & Balances</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('returns')}
            className={`px-3 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap transition ${
              activeTab === 'returns'
                ? 'bg-rose-600 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Returned, Damaged & Expired ({clientReturns.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('analytics')}
            className={`px-3 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap transition ${
              activeTab === 'analytics'
                ? 'bg-sky-600 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Analytics & History</span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-4">
          {/* ============================================================== */}
          {/* TAB 1: PAYMENTS & BALANCES                                     */}
          {/* ============================================================== */}
          {activeTab === 'payments' && (
            <div className="space-y-4">
              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddDebtForm(false);
                    setShowPaymentForm((prev) => !prev);
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 shadow-xs transition ${
                    showPaymentForm
                      ? 'bg-[#0E6A33] text-white'
                      : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add / Record Payment</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowPaymentForm(false);
                    setShowAddDebtForm((prev) => !prev);
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 shadow-xs transition ${
                    showAddDebtForm
                      ? 'bg-amber-600 text-white'
                      : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                  }`}
                >
                  <Wallet className="w-3.5 h-3.5" />
                  <span>Add Customer Balance / Debt</span>
                </button>
              </div>

              {/* Add / Record Payment Form */}
              {showPaymentForm && (
                <form
                  onSubmit={handleRecordCustomerPayment}
                  className="bg-slate-50/90 dark:bg-slate-800/50 rounded-2xl p-3.5 sm:p-4 border border-emerald-200/80 dark:border-slate-700 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-1.5">
                      <DollarSign className="w-4 h-4 text-emerald-600" />
                      <span>Record Client Payment</span>
                    </h4>
                    <div className="flex items-center gap-1 bg-white dark:bg-slate-900 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700">
                      <button
                        type="button"
                        onClick={() => setPaymentMode('product')}
                        className={`px-2 py-1 rounded-md text-[10px] font-bold transition ${
                          paymentMode === 'product'
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        Stock Product
                      </button>
                      {outstandingDebts.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setPaymentMode('debt')}
                          className={`px-2 py-1 rounded-md text-[10px] font-bold transition ${
                            paymentMode === 'debt'
                              ? 'bg-amber-600 text-white'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          Pay Debt ({outstandingDebts.length})
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setPaymentMode('general')}
                        className={`px-2 py-1 rounded-md text-[10px] font-bold transition ${
                          paymentMode === 'general'
                            ? 'bg-sky-600 text-white'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        General
                      </button>
                    </div>
                  </div>

                  {paymentMode === 'product' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div className="sm:col-span-2">
                        <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                          Pick Product Paid For (from Stock) *
                        </label>
                        <select
                          value={payProductId}
                          onChange={(e) => handleSelectPayProduct(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          required
                        >
                          <option value="">-- Select product from stock --</option>
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({formatQtyNumber(p.quantity || 0)} {p.baseUnit || p.unit || 'pcs'} in stock · {currency} {(p.sellingPrice || 0).toLocaleString()})
                            </option>
                          ))}
                        </select>
                      </div>

                      {selectedPayProduct && (
                        <div>
                          <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                            Unit
                          </label>
                          <select
                            value={payUnitName}
                            onChange={(e) => handleSelectPayUnit(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-semibold"
                          >
                            {selectedPayProductUnits.map((u) => (
                              <option key={u.id || u.unitName} value={u.unitName}>
                                {u.unitName} ({currency} {u.sellingPrice.toLocaleString()})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  )}

                  {paymentMode === 'debt' && (
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                        Select Outstanding Debt / Balance *
                      </label>
                      <select
                        value={selectedDebtId}
                        onChange={(e) => {
                          const d = clientDebts.find((item) => item.id === e.target.value);
                          setSelectedDebtId(e.target.value);
                          if (d) {
                            const rem = roundCurrency(
                              Math.max(0, (Number(d.amount) || 0) - (Number(d.paidAmount) || 0))
                            );
                            setPayTotalAmount(String(rem));
                            setPayAmountPaid(String(rem));
                          }
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-semibold"
                        required
                      >
                        <option value="">-- Choose debt to settle --</option>
                        {outstandingDebts.map((d) => {
                          const rem = roundCurrency(
                            Math.max(0, (Number(d.amount) || 0) - (Number(d.paidAmount) || 0))
                          );
                          return (
                            <option key={d.id} value={d.id}>
                              {d.productTaken} — Remaining: {currency} {rem.toLocaleString()} ({d.date})
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {paymentMode === 'product' && (
                      <>
                        <div>
                          <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                            Qty
                          </label>
                          <input
                            type="number"
                            min="0.01"
                            step="any"
                            value={payQuantity}
                            onChange={(e) => handlePayQtyOrPriceChange(e.target.value, payUnitPrice)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-mono font-bold"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                            Unit Price ({currency})
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={payUnitPrice}
                            onChange={(e) => handlePayQtyOrPriceChange(payQuantity, e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-mono font-bold"
                          />
                        </div>
                      </>
                    )}

                    <div>
                      <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                        Total Bill ({currency})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={payTotalAmount}
                        onChange={(e) => setPayTotalAmount(e.target.value)}
                        placeholder="Optional"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-mono font-bold"
                      />
                    </div>

                    <div className={paymentMode === 'product' ? '' : 'col-span-1 sm:col-span-2'}>
                      <label className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider block mb-1">
                        Amount Paid ({currency}) *
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={payAmountPaid}
                        onChange={(e) => setPayAmountPaid(e.target.value)}
                        placeholder="Enter amount paid"
                        className="w-full px-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-mono font-black focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        required
                      />
                    </div>
                  </div>

                  {paymentMode !== 'debt' && liveBalanceDiff > 0 && (
                    <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 cursor-pointer">
                      <div className="text-[11px] font-bold text-amber-900 dark:text-amber-200">
                        Remaining balance of{' '}
                        <span className="font-mono font-black">
                          {currency} {liveBalanceDiff.toLocaleString()}
                        </span>{' '}
                        will be saved to Client Debts
                      </div>
                      <input
                        type="checkbox"
                        checked={createDebtForRemaining}
                        onChange={(e) => setCreateDebtForRemaining(e.target.checked)}
                        className="w-4 h-4 accent-amber-600"
                      />
                    </label>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                        Payment Method
                      </label>
                      <select
                        value={payMethod}
                        onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-semibold"
                      >
                        {PAYMENT_METHODS.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                        Date
                      </label>
                      <input
                        type="date"
                        value={payDate}
                        onChange={(e) => setPayDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                        Notes (Optional)
                      </label>
                      <input
                        type="text"
                        value={payNotes}
                        onChange={(e) => setPayNotes(e.target.value)}
                        placeholder="Receipt ref or details..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white font-extrabold text-xs uppercase tracking-wider shadow-sm transition"
                  >
                    Save Client Payment
                  </button>
                </form>
              )}

              {/* Add Customer Balance / Debt Form */}
              {showAddDebtForm && (
                <form
                  onSubmit={handleSaveNewDebtBalance}
                  className="bg-amber-50/70 dark:bg-amber-950/20 rounded-2xl p-3.5 sm:p-4 border border-amber-200 dark:border-amber-800/60 space-y-3"
                >
                  <h4 className="text-xs font-black uppercase tracking-wider text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                    <Wallet className="w-4 h-4 text-amber-600" />
                    <span>Add Customer Balance / Debt</span>
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                        Pick Product from Stock (Optional)
                      </label>
                      <select
                        value={debtProductId}
                        onChange={(e) => {
                          setDebtProductId(e.target.value);
                          const prod = products.find((p) => p.id === e.target.value);
                          if (prod) {
                            setDebtProductLabel(prod.name);
                            const q = Math.max(1, parseFloat(debtQuantity) || 1);
                            setDebtAmountInput(String(roundCurrency((prod.sellingPrice || 0) * q)));
                          }
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-semibold"
                      >
                        <option value="">-- Custom / Account Balance --</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({currency} {(p.sellingPrice || 0).toLocaleString()})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                        Item / Balance Description
                      </label>
                      <input
                        type="text"
                        value={debtProductLabel}
                        onChange={(e) => setDebtProductLabel(e.target.value)}
                        placeholder="e.g. Pending invoice balance or product name"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                        Qty
                      </label>
                      <input
                        type="number"
                        min="1"
                        step="any"
                        value={debtQuantity}
                        onChange={(e) => setDebtQuantity(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                        Total Amount ({currency}) *
                      </label>
                      <input
                        type="number"
                        min="1"
                        step="any"
                        value={debtAmountInput}
                        onChange={(e) => setDebtAmountInput(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-mono font-bold"
                        required
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                        Deposit Paid ({currency})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={debtPaidInitialInput}
                        onChange={(e) => setDebtPaidInitialInput(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                        Due Date
                      </label>
                      <input
                        type="date"
                        value={debtDueDate}
                        onChange={(e) => setDebtDueDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs"
                      />
                    </div>
                  </div>

                  <input
                    type="text"
                    value={debtNotes}
                    onChange={(e) => setDebtNotes(e.target.value)}
                    placeholder="Optional notes..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs"
                  />

                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-xs uppercase tracking-wider shadow-sm transition"
                  >
                    Save Balance / Debt
                  </button>
                </form>
              )}

              {/* Client Balances & Debts List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    Customer Balances & Debts ({clientDebts.length + clientReceipts.filter((r) => (r.balance || 0) > 0).length})
                  </h4>
                  <span className="text-[11px] font-extrabold text-amber-600 dark:text-amber-400 font-mono">
                    Total Due: {currency} {summary.outstandingBalance.toLocaleString()}
                  </span>
                </div>

                {clientDebts.length === 0 && clientReceipts.every((r) => !(r.balance && r.balance > 0)) ? (
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 text-center text-xs text-slate-500">
                    No customer balances or debts recorded for {client.name}.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {clientDebts.map((debt) => {
                      const remaining = roundCurrency(
                        Math.max(0, (Number(debt.amount) || 0) - (Number(debt.paidAmount) || 0))
                      );
                      const isPaid = debt.status === 'paid' || remaining <= 0;
                      return (
                        <div
                          key={debt.id}
                          className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                                {debt.productTaken}
                              </span>
                              <span
                                className={`text-[9px] font-black px-2 py-0.5 rounded-full uppercase ${
                                  isPaid
                                    ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                    : debt.status === 'partial'
                                    ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                                    : 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                                }`}
                              >
                                {isPaid ? 'PAID' : debt.status.toUpperCase()}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              Total: <span className="font-mono font-bold">{currency} {(debt.amount || 0).toLocaleString()}</span> ·
                              Paid: <span className="font-mono font-bold text-emerald-600">{currency} {(debt.paidAmount || 0).toLocaleString()}</span> ·
                              Date: {debt.date}
                              {debt.dueDate ? ` · Due ${debt.dueDate}` : ''}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {!isPaid && (
                              <>
                                <span className="text-xs font-black font-mono text-rose-600 dark:text-rose-400">
                                  Bal: {currency} {remaining.toLocaleString()}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleQuickPayDebt(debt)}
                                  className="px-2.5 py-1.5 rounded-lg bg-[#0E6A33] hover:bg-[#0B592B] text-white text-[10px] font-extrabold transition"
                                >
                                  Pay Balance
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    {clientReceipts
                      .filter((r) => (r.balance || 0) > 0)
                      .map((rec) => (
                        <div
                          key={rec.id}
                          className="p-3 rounded-xl bg-amber-50/40 dark:bg-amber-950/10 border border-amber-200/80 dark:border-amber-900/50 flex items-center justify-between gap-2"
                        >
                          <div>
                            <div className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                              <ReceiptIcon className="w-3.5 h-3.5 text-amber-600" />
                              <span>
                                {rec.documentType === 'invoice' ? 'Invoice' : 'Receipt'} {rec.receiptNumber}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              Total: {currency} {(rec.total || 0).toLocaleString()} · Paid: {currency}{' '}
                              {(rec.amountPaid || 0).toLocaleString()}
                            </div>
                          </div>
                          <span className="text-xs font-black font-mono text-amber-700 dark:text-amber-400">
                            Bal: {currency} {(rec.balance || 0).toLocaleString()}
                          </span>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              {/* Payment History */}
              <div className="space-y-2">
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  Recorded Payments ({clientPayments.length})
                </h4>
                {clientPayments.length === 0 ? (
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 text-center text-xs text-slate-500">
                    No direct client payments recorded yet. Use "Add / Record Payment" above.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {clientPayments.map((pay) => (
                      <div
                        key={pay.id}
                        className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                              {pay.productName || pay.notes || 'Client Payment'}
                            </span>
                            <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300">
                              {pay.paymentMethod}
                            </span>
                            {pay.balanceRemaining && pay.balanceRemaining > 0 ? (
                              <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">
                                Bal: {currency} {pay.balanceRemaining.toLocaleString()}
                              </span>
                            ) : (
                              <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                                Settled
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {pay.quantity ? `${formatQtyNumber(pay.quantity)} ${pay.unitName || 'unit(s)'} · ` : ''}
                            {pay.date}
                            {pay.notes && pay.productName ? ` · ${pay.notes}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs font-black font-mono text-emerald-600 dark:text-emerald-400">
                            {currency} {pay.amountPaid.toLocaleString()}
                          </span>
                          {canDeleteClientRecords && (
                            <button
                              type="button"
                              onClick={() => handleDeletePayment(pay)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                              title="Delete payment"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 2: RETURNED, DAMAGED & EXPIRED ITEMS                       */}
          {/* ============================================================== */}
          {activeTab === 'returns' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                  {(['all', 'good', 'damaged', 'expired'] as const).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setReturnFilter(key)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold capitalize transition ${
                        returnFilter === key
                          ? 'bg-rose-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {key === 'all' ? `All (${clientReturns.length})` : key}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setShowReturnForm((prev) => !prev)}
                  className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xs transition"
                >
                  {showReturnForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                  <span>{showReturnForm ? 'Close' : 'Record Returned / Damaged / Expired'}</span>
                </button>
              </div>

              {showReturnForm && (
                <form
                  onSubmit={handleRecordReturnItem}
                  className="bg-rose-50/60 dark:bg-rose-950/20 rounded-2xl p-3.5 sm:p-4 border border-rose-200 dark:border-rose-900/50 space-y-3"
                >
                  <h4 className="text-xs font-black uppercase tracking-wider text-rose-900 dark:text-rose-200 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-rose-600" />
                    <span>Log Client Return / Damaged / Expired Item</span>
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="sm:col-span-2">
                      <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                        Product from Stock *
                      </label>
                      <select
                        value={retProductId}
                        onChange={(e) => handleSelectReturnProduct(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-semibold"
                        required
                      >
                        <option value="">-- Choose product --</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({formatQtyNumber(p.quantity || 0)} {p.baseUnit || p.unit || 'pcs'})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                        Condition *
                      </label>
                      <select
                        value={retCondition}
                        onChange={(e) => {
                          const c = e.target.value as 'good' | 'damaged' | 'expired';
                          setRetCondition(c);
                          if (c !== 'good') setRetRestock(false);
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-semibold"
                      >
                        <option value="damaged">Damaged</option>
                        <option value="expired">Expired</option>
                        <option value="good">Returned (Good)</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {selectedRetProduct && (
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                          Unit
                        </label>
                        <select
                          value={retUnitName}
                          onChange={(e) => {
                            const u = selectedRetProductUnits.find((cfg) => cfg.unitName === e.target.value);
                            setRetUnitName(e.target.value);
                            setRetConversionToBase(u?.conversionToBase || 1);
                          }}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs"
                        >
                          {selectedRetProductUnits.map((u) => (
                            <option key={u.id || u.unitName} value={u.unitName}>
                              {u.unitName}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div>
                      <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                        Quantity *
                      </label>
                      <input
                        type="number"
                        min="0.01"
                        step="any"
                        value={retQuantity}
                        onChange={(e) => setRetQuantity(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-mono font-bold"
                        required
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                        Refund ({currency})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={retRefundAmount}
                        onChange={(e) => setRetRefundAmount(e.target.value)}
                        placeholder="0"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-mono"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                        Date
                      </label>
                      <input
                        type="date"
                        value={retDate}
                        onChange={(e) => setRetDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs"
                      />
                    </div>
                  </div>

                  {retCondition === 'good' && (
                    <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={retRestock}
                        onChange={(e) => setRetRestock(e.target.checked)}
                        className="w-4 h-4 accent-emerald-600"
                      />
                      <span>Restock returned item back into available stock</span>
                    </label>
                  )}

                  <input
                    type="text"
                    value={retReason}
                    onChange={(e) => setRetReason(e.target.value)}
                    placeholder="Reason / notes (e.g. broken seal, expired batch, wrong item)..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs"
                  />

                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs uppercase tracking-wider shadow-sm transition"
                  >
                    Save Item Record
                  </button>
                </form>
              )}

              {filteredReturns.length === 0 ? (
                <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 text-center text-xs text-slate-500">
                  No returned, damaged, or expired items logged for {client.name}.
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredReturns.map((ret) => (
                    <div
                      key={ret.id}
                      className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                            {ret.productName}
                          </span>
                          <span
                            className={`text-[9px] font-black px-2 py-0.5 rounded-full uppercase ${
                              ret.condition === 'good'
                                ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                : ret.condition === 'expired'
                                ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                                : 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {ret.condition}
                          </span>
                          {ret.restockInventory && (
                            <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300">
                              Restocked
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Qty: {formatQtyNumber(ret.quantityInUnit)} {ret.unitName} · Date: {ret.date}
                          {ret.reason ? ` · ${ret.reason}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {ret.refundAmount ? (
                          <span className="text-xs font-black font-mono text-rose-600 dark:text-rose-400">
                            -{currency} {ret.refundAmount.toLocaleString()}
                          </span>
                        ) : null}
                        {canDeleteClientRecords && (
                          <button
                            type="button"
                            onClick={() => handleDeleteReturn(ret)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                            title="Delete return record"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 3: ANALYTICS & HISTORY                                     */}
          {/* ============================================================== */}
          {activeTab === 'analytics' && (
            <div className="space-y-4">
              {/* Support Breakdown */}
              <div className="bg-gradient-to-br from-sky-50 to-emerald-50/70 dark:from-slate-800 dark:to-slate-800/60 rounded-2xl p-4 border border-sky-200/70 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-black uppercase tracking-wider text-sky-700 dark:text-sky-300">
                      Client Lifetime Business Support
                    </div>
                    <div className="text-xl font-black font-mono text-slate-900 dark:text-white mt-0.5">
                      {currency} {summary.totalSpentSupporting.toLocaleString()}
                    </div>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                    <TrendingUp className="w-5 h-5" />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-sky-200/60 dark:border-slate-700 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-500 block">Direct Sales ({clientSales.length})</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white">
                      {currency} {summary.salesTotal.toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">Receipts ({clientReceipts.length})</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white">
                      {currency} {summary.receiptsPaid.toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">Direct Payments ({clientPayments.length})</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white">
                      {currency} {summary.paymentsTotal.toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">Refunds Deducted</span>
                    <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
                      -{currency} {summary.returnsRefundTotal.toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>

              {/* Top Products Purchased */}
              {topProducts.length > 0 && (
                <div className="bg-white dark:bg-slate-900 rounded-2xl p-3.5 border border-slate-200 dark:border-slate-800 space-y-2.5">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <Package className="w-4 h-4 text-emerald-600" />
                    <span>Top Products Bought / Paid For</span>
                  </h4>
                  <div className="space-y-2">
                    {topProducts.slice(0, 8).map((prod) => (
                      <div
                        key={prod.name}
                        className="flex items-center justify-between gap-2 text-xs py-1.5 border-b last:border-b-0 border-slate-100 dark:border-slate-800"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-800 dark:text-slate-100 truncate">
                            {prod.name}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {prod.count} order(s) · Qty {formatQtyNumber(prod.qty)}
                          </div>
                        </div>
                        <div className="font-mono font-extrabold text-emerald-600 dark:text-emerald-400 shrink-0">
                          {currency} {prod.amount.toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Chronological History */}
              <div className="space-y-2">
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <History className="w-4 h-4 text-sky-600" />
                  <span>Full Client Activity History ({timeline.length})</span>
                </h4>

                {timeline.length === 0 ? (
                  <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 text-center text-xs text-slate-500">
                    No transactions, payments, or activity recorded for {client.name} yet.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {timeline.map((ev) => (
                      <div
                        key={ev.id}
                        className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`text-[9px] font-black px-2 py-0.5 rounded-full uppercase ${
                                ev.tone === 'emerald'
                                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                  : ev.tone === 'sky'
                                  ? 'bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300'
                                  : ev.tone === 'amber'
                                  ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                                  : ev.tone === 'purple'
                                  ? 'bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300'
                                  : 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                              }`}
                            >
                              {ev.badge}
                            </span>
                            <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                              {ev.title}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {ev.subtitle}
                          </div>
                          <div className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                            <Calendar className="w-3 h-3" />
                            <span>{String(ev.date || '').slice(0, 10)}</span>
                          </div>
                        </div>

                        <div className="text-xs font-black font-mono text-slate-800 dark:text-slate-100 shrink-0">
                          {ev.kind === 'return' ? '-' : ''}
                          {currency} {(Number(ev.amount) || 0).toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
