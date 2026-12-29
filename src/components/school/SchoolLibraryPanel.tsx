import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookCheck,
  BookOpen,
  Camera,
  CheckCircle2,
  Clock,
  Edit3,
  FolderPlus,
  Minus,
  Plus,
  RotateCcw,
  Search,
  ShoppingBag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { InventoryProduct, SectorRecord } from '../../types';
import { StorageService } from '../../services/storage';
import { formatCurrency } from '../../utils/currencies';
import { compressImageFile } from '../../utils/imageCompressor';
import { ConfirmActionModal } from '../ConfirmActionModal';
import { PhoneInputField } from '../PhoneInputField';
import {
  SCHOOL_SECTION_KEYS,
  SchoolModuleProps,
  deleteSchoolRecord,
  getSchoolProducts,
  getSchoolRecords,
  getSchoolStaff,
  getSchoolStudents,
  isDatePast,
  makeSchoolRecordId,
  saveSchoolRecord,
  todayIsoDate,
} from './schoolShared';
import {
  SchoolBadge,
  SchoolEmptyState,
  SchoolModal,
  schoolCardCls,
  schoolInputCls,
  schoolLabelCls,
  schoolPrimaryBtnCls,
  schoolSecondaryBtnCls,
} from './SchoolUi';

type LibraryTab = 'books' | 'add_book' | 'history';
type LoanStatusValue = 'Borrowed' | 'Returned' | 'Lost' | 'Damaged';
type HistoryFilter =
  | '__borrowed__'
  | '__borrowers__'
  | '__returned__'
  | '__not_returned__'
  | '__overdue__'
  | '__lost__'
  | '__damaged__'
  | '__all__'
  | string;

interface BorrowCartItem {
  bookId: string;
  title: string;
  author?: string;
  isbn?: string;
  category: string;
  shelf?: string;
  quantity: number;
  maxAvailable: number;
}

interface SchoolLibraryPanelProps extends SchoolModuleProps {
  onSellBook?: (productId: string) => void;
}

export const SchoolLibraryPanel: React.FC<SchoolLibraryPanelProps> = ({
  currency,
  adminPerms,
  onDataChanged,
  showToast,
  onSellBook,
}) => {
  const [activeTab, setActiveTab] = useState<LibraryTab>('books');
  const [tick, setTick] = useState(0);

  // POS Books state
  const [posSearch, setPosSearch] = useState('');
  const [posCategory, setPosCategory] = useState<string>('__all__');
  const [borrowCart, setBorrowCart] = useState<BorrowCartItem[]>([]);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);

  // Checkout / Borrow basket details
  const [borrowerType, setBorrowerType] = useState<'student' | 'staff' | 'other'>('student');
  const [borrowerSearch, setBorrowerSearch] = useState('');
  const [borrowerId, setBorrowerId] = useState('');
  const [otherBorrowerName, setOtherBorrowerName] = useState('');
  const [otherBorrowerPhone, setOtherBorrowerPhone] = useState('');
  const [otherBorrowerAddress, setOtherBorrowerAddress] = useState('');
  const [borrowCategory, setBorrowCategory] = useState('');
  const [borrowDate, setBorrowDate] = useState(todayIsoDate());
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 10);
  });
  const [borrowNotes, setBorrowNotes] = useState('');

  // Add / Edit Book state
  const [editingBook, setEditingBook] = useState<SectorRecord | null>(null);
  const [bookTitle, setBookTitle] = useState('');
  const [bookAuthor, setBookAuthor] = useState('');
  const [bookIsbn, setBookIsbn] = useState('');
  const [bookCategory, setBookCategory] = useState('');
  const [bookCopies, setBookCopies] = useState('1');
  const [bookShelf, setBookShelf] = useState('');
  const [bookLinkedProductId, setBookLinkedProductId] = useState('');
  const [bookForSale, setBookForSale] = useState(false);
  const [bookSellingPrice, setBookSellingPrice] = useState('');
  const [bookCostPrice, setBookCostPrice] = useState('');
  const [bookPhoto, setBookPhoto] = useState('');
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const bookPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const [bookNotes, setBookNotes] = useState('');
  const [catalogSearch, setCatalogSearch] = useState('');

  // History state
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('__borrowed__');
  const [historySearch, setHistorySearch] = useState('');

  // Custom Category Modal (shared for Book categories & Borrow categories)
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catTarget, setCatTarget] = useState<'books' | 'borrow'>('books');
  const [editingCat, setEditingCat] = useState<SectorRecord | null>(null);
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');

  // Edit Loan Modal (in History)
  const [editingLoan, setEditingLoan] = useState<SectorRecord | null>(null);
  const [editLoanQty, setEditLoanQty] = useState('1');
  const [editLoanStatus, setEditLoanStatus] = useState<'Borrowed' | 'Returned' | 'Lost'>('Borrowed');
  const [editLoanDamaged, setEditLoanDamaged] = useState(false);
  const [editLoanCategory, setEditLoanCategory] = useState('');
  const [editLoanDueDate, setEditLoanDueDate] = useState('');
  const [editLoanNotes, setEditLoanNotes] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    label: string;
    module: string;
  } | null>(null);

  const reload = () => {
    setTick((t) => t + 1);
    onDataChanged();
  };

  const getLoanFlags = (loan: SectorRecord) => {
    const rawStatus = String(loan.status || 'Borrowed');
    const isLost =
      typeof loan.schoolMeta?.isLost === 'boolean'
        ? loan.schoolMeta.isLost
        : rawStatus === 'Lost';
    const isDamaged =
      typeof loan.schoolMeta?.isDamaged === 'boolean'
        ? loan.schoolMeta.isDamaged
        : rawStatus === 'Damaged' || rawStatus === 'Broken';
    const isReturned =
      !isLost &&
      (typeof loan.schoolMeta?.isReturned === 'boolean'
        ? loan.schoolMeta.isReturned
        : rawStatus === 'Returned' || Boolean(loan.schoolMeta?.returnedAt));
    const isOverdue = !isReturned && !isLost && isDatePast(loan.dueOrExpiryDate);
    return { isReturned, isLost, isDamaged, isOverdue };
  };

  const getBorrowerKey = (l: SectorRecord): string => {
    const bType =
      l.schoolMeta?.borrowerType === 'staff'
        ? 'staff'
        : l.schoolMeta?.borrowerType === 'other'
        ? 'other'
        : 'student';
    const bId = String(l.schoolMeta?.borrowerId || '').trim();
    return `${bType}:${bId || (l.partyName || l.id).trim().toLowerCase()}`;
  };

  const bookCategories = useMemo(
    () => getSchoolRecords(SCHOOL_SECTION_KEYS.LIB_CATEGORIES),
    [tick]
  );
  const borrowCategories = useMemo(
    () => getSchoolRecords(SCHOOL_SECTION_KEYS.LIB_BORROW_CATEGORIES),
    [tick]
  );
  const books = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.LIB_BOOKS), [tick]);
  const loans = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.LIB_LOANS), [tick]);
  const students = useMemo(() => getSchoolStudents(), [tick]);
  const staff = useMemo(() => getSchoolStaff(), [tick]);
  const inventoryProducts = useMemo(() => getSchoolProducts(), [tick]);

  // Live active borrowed counts per book (returned books are back in library even if damaged)
  const activeBorrowedByBook = useMemo(() => {
    const map = new Map<string, number>();
    for (const loan of loans) {
      if (getLoanFlags(loan).isReturned) continue;
      const bId = String(loan.schoolMeta?.bookId || '');
      if (!bId) continue;
      map.set(bId, (map.get(bId) || 0) + (Number(loan.quantity) || 1));
    }
    return map;
  }, [loans]);

  const bookPhotoById = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of books) {
      const p = String(b.schoolMeta?.photoUrl || '').trim();
      if (p) map.set(b.id, p);
    }
    return map;
  }, [books]);

  const getEffectiveBookTotal = (b: SectorRecord): number => {
    const rawTotal = Math.max(0, Number(b.quantity) || 0);
    if (b.schoolMeta?.forSale && b.schoolMeta?.autoStockProduct && b.schoolMeta?.inventoryProductId) {
      const linkedProd = inventoryProducts.find((p) => p.id === b.schoolMeta?.inventoryProductId);
      const syncedStock = Number(b.schoolMeta?.syncedStockQty);
      if (linkedProd && Number.isFinite(syncedStock) && Number(linkedProd.quantity) !== syncedStock) {
        const out = activeBorrowedByBook.get(b.id) || 0;
        return Math.max(0, Math.round(Number(linkedProd.quantity) || 0) + out);
      }
    }
    return rawTotal;
  };

  const getBookAvailable = (b: SectorRecord): number => {
    const total = getEffectiveBookTotal(b);
    const out = activeBorrowedByBook.get(b.id) || 0;
    return Math.max(0, total - out);
  };

  const syncOrCreateForSaleProduct = (opts: {
    bookId: string;
    title: string;
    author?: string;
    isbn?: string;
    category?: string;
    shelf?: string;
    photoUrl?: string;
    availableCopies: number;
    sellingPrice: number;
    costPrice: number;
    existingLinkedProductId?: string;
    autoStockProduct?: boolean;
  }): { productId: string; isAutoOwned: boolean } => {
    const allProds = StorageService.getInventoryProducts();
    const preferredId = opts.existingLinkedProductId || `prod-lib-${opts.bookId}`;
    const existingProd =
      allProds.find((p) => p.id === preferredId) ||
      allProds.find((p) => p.id === `prod-lib-${opts.bookId}`);

    const isAutoOwned =
      !existingProd ||
      existingProd.id.startsWith('prod-lib-') ||
      Boolean(opts.autoStockProduct);

    const resolveUniqueItemId = (): string => {
      if (existingProd?.itemId) return existingProd.itemId;
      const baseCandidate =
        (opts.isbn || '').trim() || `BK-${opts.bookId.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase()}`;
      const conflict = allProds.some(
        (p) => p.itemId.trim().toLowerCase() === baseCandidate.toLowerCase()
      );
      if (!conflict) return baseCandidate;
      return `BK-${Date.now().toString().slice(-6)}`;
    };

    const nowIso = new Date().toISOString();
    const productId = existingProd?.id || `prod-lib-${opts.bookId}`;
    const descParts = [
      opts.author ? `Author: ${opts.author}` : '',
      opts.shelf ? `Shelf ${opts.shelf}` : '',
    ].filter(Boolean);

    const productPayload: InventoryProduct = {
      ...(existingProd || {}),
      id: productId,
      itemId: resolveUniqueItemId(),
      barcode: (opts.isbn || '').trim() || existingProd?.barcode || undefined,
      name: opts.title.trim(),
      description: existingProd?.description || descParts.join(' · ') || undefined,
      image: opts.photoUrl || existingProd?.image || undefined,
      quantity: isAutoOwned ? opts.availableCopies : existingProd.quantity,
      unit: existingProd?.unit || 'pcs',
      baseUnit: existingProd?.baseUnit || 'pcs',
      purchaseUnit: existingProd?.purchaseUnit || 'pcs',
      purchaseConversion: existingProd?.purchaseConversion || 1,
      purchaseUnitCost: opts.costPrice,
      costPrice: opts.costPrice,
      sellingPrice: opts.sellingPrice,
      taxPercent: existingProd?.taxPercent ?? 0,
      categoryId: existingProd?.categoryId,
      category: opts.category?.trim() || existingProd?.category || 'Books',
      createdAt: existingProd?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    StorageService.saveInventoryProduct(productPayload);
    return { productId, isAutoOwned };
  };

  const syncBookStockAfterLoanChange = (bookId: string, borrowedDelta: number) => {
    const book = books.find((b) => b.id === bookId);
    if (!book || !book.schoolMeta?.forSale || !book.schoolMeta?.autoStockProduct || !book.schoolMeta?.inventoryProductId) {
      return;
    }
    const prodId = String(book.schoolMeta.inventoryProductId);
    const liveTotal = getEffectiveBookTotal(book);
    const currentOut = activeBorrowedByBook.get(book.id) || 0;
    const nextOut = Math.max(0, currentOut + borrowedDelta);
    const nextAvail = Math.max(0, liveTotal - nextOut);
    StorageService.updateInventoryProductStock(prodId, nextAvail);
    saveSchoolRecord({
      ...book,
      quantity: liveTotal,
      status: nextAvail > 0 ? 'In Stock' : 'Out of Stock',
      schoolMeta: {
        ...book.schoolMeta,
        syncedStockQty: nextAvail,
      },
    });
  };

  // Only available books for the POS Books tab
  const availableBooks = useMemo(
    () => books.filter((b) => getBookAvailable(b) > 0),
    [books, activeBorrowedByBook]
  );

  const availableCategoryNames = useMemo(() => {
    const set = new Set<string>();
    bookCategories.forEach((c) => set.add(c.title.trim()));
    availableBooks.forEach((b) => {
      const cat = (b.category || 'General').trim();
      if (cat) set.add(cat);
    });
    return Array.from(set).filter(Boolean);
  }, [bookCategories, availableBooks]);

  const allBookCategoryOptions = useMemo(() => {
    const set = new Set<string>();
    bookCategories.forEach((c) => set.add(c.title.trim()));
    books.forEach((b) => {
      const cat = (b.category || '').trim();
      if (cat) set.add(cat);
    });
    return Array.from(set).filter(Boolean);
  }, [bookCategories, books]);

  const allBorrowCategoryOptions = useMemo(() => {
    const set = new Set<string>();
    borrowCategories.forEach((c) => set.add(c.title.trim()));
    loans.forEach((l) => {
      const cat = String(l.schoolMeta?.borrowCategory || '').trim();
      if (cat) set.add(cat);
    });
    return Array.from(set).filter(Boolean);
  }, [borrowCategories, loans]);

  const filteredPosBooks = useMemo(() => {
    const q = posSearch.trim().toLowerCase();
    return availableBooks.filter((b) => {
      if (posCategory !== '__all__') {
        if ((b.category || 'General').trim().toLowerCase() !== posCategory.trim().toLowerCase()) {
          return false;
        }
      }
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        (b.subtitle || '').toLowerCase().includes(q) ||
        (b.codeOrRef || '').toLowerCase().includes(q) ||
        (b.category || '').toLowerCase().includes(q) ||
        String(b.schoolMeta?.shelf || '').toLowerCase().includes(q)
      );
    });
  }, [availableBooks, posCategory, posSearch]);

  const filteredBorrowers = useMemo(() => {
    const q = borrowerSearch.trim().toLowerCase();
    if (borrowerType === 'other') return [];
    if (borrowerType === 'student') {
      return students.filter((s) => {
        if (!q) return true;
        return (
          s.title.toLowerCase().includes(q) ||
          (s.subtitle || '').toLowerCase().includes(q) ||
          (s.codeOrRef || '').toLowerCase().includes(q)
        );
      });
    }
    return staff.filter((w) => {
      if (!q) return true;
      return w.name.toLowerCase().includes(q) || (w.role || '').toLowerCase().includes(q);
    });
  }, [borrowerType, borrowerSearch, students, staff]);

  const totalCartCopies = useMemo(
    () => borrowCart.reduce((sum, i) => sum + i.quantity, 0),
    [borrowCart]
  );

  // History stats & lists (orthogonal flags connect Returned, Not Returned, Borrowed, Overdue, Lost, Damaged)
  const historyStats = useMemo(() => {
    let borrowedActive = 0;
    let returned = 0;
    let notReturned = 0;
    let overdue = 0;
    let lost = 0;
    let damaged = 0;
    const borrowerKeys = new Set<string>();

    for (const l of loans) {
      borrowerKeys.add(getBorrowerKey(l));
      const { isReturned, isLost, isDamaged, isOverdue } = getLoanFlags(l);
      if (isDamaged) damaged += 1;
      if (isLost) lost += 1;
      if (isReturned) {
        returned += 1;
      } else {
        notReturned += 1;
        if (!isLost) {
          borrowedActive += 1;
          if (isOverdue) overdue += 1;
        }
      }
    }
    return {
      borrowedActive,
      returned,
      notReturned,
      overdue,
      lost,
      damaged,
      borrowers: borrowerKeys.size,
      total: loans.length,
    };
  }, [loans]);

  const filteredLoans = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    const list = loans.filter((l) => {
      const { isReturned, isLost, isDamaged, isOverdue } = getLoanFlags(l);
      const customCat = String(l.schoolMeta?.borrowCategory || '').trim();

      if (historyFilter === '__borrowed__' && (isReturned || isLost)) return false;
      else if (historyFilter === '__not_returned__' && isReturned) return false;
      else if (historyFilter === '__returned__' && !isReturned) return false;
      else if (historyFilter === '__overdue__' && !isOverdue) return false;
      else if (historyFilter === '__lost__' && !isLost) return false;
      else if (historyFilter === '__damaged__' && !isDamaged) return false;
      else if (
        historyFilter !== '__all__' &&
        historyFilter !== '__borrowed__' &&
        historyFilter !== '__not_returned__' &&
        historyFilter !== '__returned__' &&
        historyFilter !== '__overdue__' &&
        historyFilter !== '__lost__' &&
        historyFilter !== '__damaged__' &&
        historyFilter !== '__borrowers__'
      ) {
        if (customCat.toLowerCase() !== historyFilter.trim().toLowerCase()) return false;
      }

      if (!q) return true;
      const statusText = [
        isReturned ? 'returned' : 'not returned borrowed',
        isLost ? 'lost' : '',
        isDamaged ? 'damaged' : '',
        isOverdue ? 'overdue' : '',
      ]
        .filter(Boolean)
        .join(' ');
      return (
        l.title.toLowerCase().includes(q) ||
        (l.partyName || '').toLowerCase().includes(q) ||
        (l.partyPhone || '').toLowerCase().includes(q) ||
        (l.subtitle || '').toLowerCase().includes(q) ||
        (l.codeOrRef || '').toLowerCase().includes(q) ||
        (l.notes || '').toLowerCase().includes(q) ||
        String(l.schoolMeta?.borrowerAddress || '').toLowerCase().includes(q) ||
        statusText.includes(q) ||
        customCat.toLowerCase().includes(q)
      );
    });

    if (historyFilter === '__not_returned__') {
      return [...list].sort((a, b) => {
        const aO = isDatePast(a.dueOrExpiryDate) ? 0 : 1;
        const bO = isDatePast(b.dueOrExpiryDate) ? 0 : 1;
        if (aO !== bO) return aO - bO;
        return (a.dueOrExpiryDate || '').localeCompare(b.dueOrExpiryDate || '');
      });
    }
    return list;
  }, [loans, historyFilter, historySearch]);

  const borrowersDirectory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    const map = new Map<
      string,
      {
        key: string;
        name: string;
        roleLabel: string;
        phone?: string;
        address?: string;
        totalLoans: number;
        allLoans: SectorRecord[];
        activeLoans: SectorRecord[];
        returnedLoans: SectorRecord[];
        overdueCount: number;
      }
    >();

    for (const l of loans) {
      const bType =
        l.schoolMeta?.borrowerType === 'staff'
          ? 'staff'
          : l.schoolMeta?.borrowerType === 'other'
          ? 'other'
          : 'student';
      const key = getBorrowerKey(l);
      const cur = map.get(key) || {
        key,
        name: l.partyName || 'Unknown Borrower',
        roleLabel:
          l.subtitle ||
          (bType === 'staff' ? 'Staff' : bType === 'other' ? 'Other Borrower' : 'Student'),
        phone: l.partyPhone,
        address: l.schoolMeta?.borrowerAddress ? String(l.schoolMeta.borrowerAddress) : undefined,
        totalLoans: 0,
        allLoans: [],
        activeLoans: [],
        returnedLoans: [],
        overdueCount: 0,
      };
      if (!cur.phone && l.partyPhone) cur.phone = l.partyPhone;
      if (!cur.address && l.schoolMeta?.borrowerAddress) {
        cur.address = String(l.schoolMeta.borrowerAddress);
      }
      cur.totalLoans += 1;
      cur.allLoans.push(l);
      const { isReturned, isOverdue } = getLoanFlags(l);
      if (isReturned) {
        cur.returnedLoans.push(l);
      } else {
        cur.activeLoans.push(l);
        if (isOverdue) cur.overdueCount += 1;
      }
      map.set(key, cur);
    }

    return Array.from(map.values())
      .filter((b) => {
        if (!q) return true;
        return (
          b.name.toLowerCase().includes(q) ||
          b.roleLabel.toLowerCase().includes(q) ||
          (b.phone || '').toLowerCase().includes(q) ||
          (b.address || '').toLowerCase().includes(q) ||
          b.allLoans.some((l) => l.title.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => b.activeLoans.length - a.activeLoans.length || a.name.localeCompare(b.name));
  }, [loans, historySearch]);

  const filteredCatalogBooks = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    if (!q) return books;
    return books.filter(
      (b) =>
        b.title.toLowerCase().includes(q) ||
        (b.subtitle || '').toLowerCase().includes(q) ||
        (b.codeOrRef || '').toLowerCase().includes(q) ||
        (b.category || '').toLowerCase().includes(q)
    );
  }, [books, catalogSearch]);

  // POS Cart Handlers
  const addBookToCart = (b: SectorRecord) => {
    const avail = getBookAvailable(b);
    if (avail <= 0) {
      showToast(`No available copies left for "${b.title}".`);
      return;
    }
    setBorrowCart((prev) => {
      const existing = prev.find((item) => item.bookId === b.id);
      if (existing) {
        if (existing.quantity >= avail) {
          showToast(`Only ${avail} copy/copies of "${b.title}" available.`);
          return prev;
        }
        return prev.map((item) =>
          item.bookId === b.id
            ? { ...item, quantity: item.quantity + 1, maxAvailable: avail }
            : item
        );
      }
      return [
        ...prev,
        {
          bookId: b.id,
          title: b.title,
          author: b.subtitle || undefined,
          isbn: b.codeOrRef || undefined,
          category: b.category || 'General',
          shelf: b.schoolMeta?.shelf ? String(b.schoolMeta.shelf) : undefined,
          quantity: 1,
          maxAvailable: avail,
        },
      ];
    });
  };

  const updateCartQty = (bookId: string, delta: number) => {
    setBorrowCart((prev) =>
      prev
        .map((item) => {
          if (item.bookId !== bookId) return item;
          const nextQty = item.quantity + delta;
          if (nextQty <= 0) return null;
          if (nextQty > item.maxAvailable) {
            showToast(`Only ${item.maxAvailable} copy/copies of "${item.title}" available.`);
            return item;
          }
          return { ...item, quantity: nextQty };
        })
        .filter((x): x is BorrowCartItem => x !== null)
    );
  };

  const handleCompleteBorrow = (e: React.FormEvent) => {
    e.preventDefault();
    if (borrowCart.length === 0) {
      showToast('Tap at least one available book to borrow.');
      return;
    }

    const activeBorrowerId =
      borrowerType === 'other'
        ? ''
        : borrowerId ||
          (borrowerType === 'student'
            ? filteredBorrowers[0]?.id || students[0]?.id || ''
            : filteredBorrowers[0]?.id || staff[0]?.id || '');

    let borrowerName = '';
    let borrowerPhone = '';
    let borrowerMetaLabel = '';
    if (borrowerType === 'student') {
      const stu = students.find((s) => s.id === activeBorrowerId);
      if (!stu) {
        showToast('Select a student borrower.');
        return;
      }
      borrowerName = stu.title;
      borrowerPhone = stu.partyPhone || '';
      borrowerMetaLabel = `Student · ${stu.subtitle || 'Class N/A'}`;
    } else if (borrowerType === 'staff') {
      const st = staff.find((w) => w.id === activeBorrowerId);
      if (!st) {
        showToast('Select a staff borrower.');
        return;
      }
      borrowerName = st.name;
      borrowerPhone = st.phone || '';
      borrowerMetaLabel = `Staff · ${st.role || 'Staff'}`;
    } else {
      if (!otherBorrowerName.trim()) {
        showToast('Enter the borrower name.');
        return;
      }
      borrowerName = otherBorrowerName.trim();
      borrowerPhone = otherBorrowerPhone.trim();
      borrowerMetaLabel = otherBorrowerAddress.trim()
        ? `Other · ${otherBorrowerAddress.trim()}`
        : 'Other Borrower';
    }

    // Validate live availability before committing
    for (const item of borrowCart) {
      const book = books.find((b) => b.id === item.bookId);
      const liveAvail = book ? getBookAvailable(book) : 0;
      if (item.quantity > liveAvail) {
        showToast(`Only ${liveAvail} copy/copies of "${item.title}" currently available.`);
        return;
      }
    }

    for (const item of borrowCart) {
      saveSchoolRecord(
        {
          id: makeSchoolRecordId('loan'),
          sectionKey: SCHOOL_SECTION_KEYS.LIB_LOANS,
          title: item.title,
          subtitle: borrowerMetaLabel,
          codeOrRef: item.isbn,
          category: item.category,
          partyName: borrowerName,
          partyPhone: borrowerPhone || undefined,
          quantity: item.quantity,
          unit: 'copies',
          date: borrowDate,
          dueOrExpiryDate: dueDate,
          status: 'Borrowed',
          notes: borrowNotes.trim() || undefined,
          schoolMeta: {
            bookId: item.bookId,
            borrowerType,
            borrowerId: borrowerType === 'other' ? undefined : activeBorrowerId,
            borrowerAddress:
              borrowerType === 'other' ? otherBorrowerAddress.trim() || undefined : undefined,
            borrowCategory: borrowCategory.trim() || undefined,
          },
        },
        {
          module: 'Library Management',
          action: 'added',
          summary: `Marked "${item.title}" (×${item.quantity}) borrowed by ${borrowerName}`,
        }
      );
    }

    for (const item of borrowCart) {
      syncBookStockAfterLoanChange(item.bookId, item.quantity);
    }

    const totalIssued = borrowCart.reduce((s, x) => s + x.quantity, 0);
    setBorrowCart([]);
    setBorrowNotes('');
    setOtherBorrowerName('');
    setOtherBorrowerPhone('');
    setOtherBorrowerAddress('');
    setMobileCartOpen(false);
    showToast(`Marked ${totalIssued} book${totalIssued === 1 ? '' : 's'} as borrowed by ${borrowerName}.`);
    reload();
  };

  // Add / Edit Book Handlers
  const handleBookPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setIsUploadingPhoto(true);
      const compressed = await compressImageFile(file, {
        maxDimension: 600,
        quality: 0.72,
        mimeType: 'image/webp',
        maxBytes: 90 * 1024,
      });
      setBookPhoto(compressed);
      showToast('Book photo ready!');
    } catch {
      showToast('Could not process photo.');
    } finally {
      setIsUploadingPhoto(false);
      if (bookPhotoInputRef.current) {
        bookPhotoInputRef.current.value = '';
      }
    }
  };

  const resetBookForm = () => {
    setEditingBook(null);
    setBookTitle('');
    setBookAuthor('');
    setBookIsbn('');
    setBookCategory('');
    setBookCopies('1');
    setBookShelf('');
    setBookLinkedProductId('');
    setBookForSale(false);
    setBookSellingPrice('');
    setBookCostPrice('');
    setBookPhoto('');
    setBookNotes('');
  };

  const startEditBook = (b: SectorRecord) => {
    setEditingBook(b);
    setBookTitle(b.title);
    setBookAuthor(b.subtitle || '');
    setBookIsbn(b.codeOrRef || '');
    setBookCategory(b.category || '');
    setBookCopies(String(getEffectiveBookTotal(b)));
    setBookShelf(String(b.schoolMeta?.shelf || ''));
    setBookLinkedProductId(String(b.schoolMeta?.inventoryProductId || ''));
    setBookForSale(Boolean(b.schoolMeta?.forSale));
    setBookSellingPrice(
      b.schoolMeta?.sellingPrice !== undefined && Number(b.schoolMeta.sellingPrice) > 0
        ? String(b.schoolMeta.sellingPrice)
        : ''
    );
    setBookCostPrice(
      b.schoolMeta?.costPrice !== undefined && Number(b.schoolMeta.costPrice) > 0
        ? String(b.schoolMeta.costPrice)
        : ''
    );
    setBookPhoto(String(b.schoolMeta?.photoUrl || ''));
    setBookNotes(b.notes || '');
    setActiveTab('add_book');
  };

  const handleSaveBook = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookTitle.trim()) {
      showToast('Enter a book title.');
      return;
    }
    const sellingVal = Math.max(0, Number(bookSellingPrice) || 0);
    const costVal = Math.max(0, Number(bookCostPrice) || 0);
    if (bookForSale && sellingVal <= 0) {
      showToast('Enter a selling price for books marked For Sale.');
      return;
    }

    const copies = Math.max(0, Math.floor(Number(bookCopies) || 0));
    const bookId = editingBook?.id || makeSchoolRecordId('book');
    const borrowedOut = editingBook ? activeBorrowedByBook.get(editingBook.id) || 0 : 0;
    const availableCopies = Math.max(0, copies - borrowedOut);

    let linkedProdId = bookLinkedProductId || undefined;
    let isAutoStockProduct = Boolean(editingBook?.schoolMeta?.autoStockProduct);

    if (bookForSale) {
      const synced = syncOrCreateForSaleProduct({
        bookId,
        title: bookTitle,
        author: bookAuthor,
        isbn: bookIsbn,
        category: bookCategory,
        shelf: bookShelf,
        photoUrl: bookPhoto,
        availableCopies,
        sellingPrice: sellingVal,
        costPrice: costVal,
        existingLinkedProductId: linkedProdId,
        autoStockProduct: editingBook?.schoolMeta?.autoStockProduct as boolean | undefined,
      });
      linkedProdId = synced.productId;
      isAutoStockProduct = synced.isAutoOwned;
    }

    saveSchoolRecord(
      {
        id: bookId,
        sectionKey: SCHOOL_SECTION_KEYS.LIB_BOOKS,
        title: bookTitle.trim(),
        subtitle: bookAuthor.trim() || undefined,
        codeOrRef: bookIsbn.trim() || undefined,
        category: bookCategory.trim() || 'General',
        quantity: copies,
        unit: 'copies',
        status: copies > 0 ? 'In Stock' : 'Out of Stock',
        notes: bookNotes.trim() || undefined,
        schoolMeta: {
          ...(editingBook?.schoolMeta || {}),
          shelf: bookShelf.trim() || undefined,
          inventoryProductId: linkedProdId,
          forSale: bookForSale,
          sellingPrice: bookForSale ? sellingVal : undefined,
          costPrice: bookForSale ? costVal : undefined,
          autoStockProduct: bookForSale ? isAutoStockProduct : false,
          syncedStockQty: bookForSale && isAutoStockProduct ? availableCopies : undefined,
          photoUrl: bookPhoto || undefined,
        },
        createdAt: editingBook?.createdAt,
      },
      {
        module: 'Library Management',
        action: editingBook ? 'edited' : 'added',
        summary: `${editingBook ? 'Updated' : 'Added'} book "${bookTitle.trim()}" (${copies} copies${bookForSale ? `, For Sale @ ${formatCurrency(sellingVal, currency)}` : ''})`,
      }
    );
    showToast(editingBook ? 'Book updated.' : 'Book added to library.');
    resetBookForm();
    reload();
  };

  const handleSellBook = (b: SectorRecord) => {
    const sellingVal = Math.max(0, Number(b.schoolMeta?.sellingPrice) || 0);
    const costVal = Math.max(0, Number(b.schoolMeta?.costPrice) || 0);
    const avail = getBookAvailable(b);
    const synced = syncOrCreateForSaleProduct({
      bookId: b.id,
      title: b.title,
      author: b.subtitle,
      isbn: b.codeOrRef,
      category: b.category,
      shelf: b.schoolMeta?.shelf ? String(b.schoolMeta.shelf) : undefined,
      photoUrl: b.schoolMeta?.photoUrl ? String(b.schoolMeta.photoUrl) : undefined,
      availableCopies: avail,
      sellingPrice: sellingVal,
      costPrice: costVal,
      existingLinkedProductId: b.schoolMeta?.inventoryProductId
        ? String(b.schoolMeta.inventoryProductId)
        : undefined,
      autoStockProduct: Boolean(b.schoolMeta?.autoStockProduct),
    });

    if (
      b.schoolMeta?.inventoryProductId !== synced.productId ||
      b.schoolMeta?.autoStockProduct !== synced.isAutoOwned
    ) {
      saveSchoolRecord({
        ...b,
        schoolMeta: {
          ...(b.schoolMeta || {}),
          inventoryProductId: synced.productId,
          autoStockProduct: synced.isAutoOwned,
          syncedStockQty: synced.isAutoOwned ? avail : b.schoolMeta?.syncedStockQty,
        },
      });
    }

    onDataChanged();
    if (onSellBook) {
      onSellBook(synced.productId);
    } else {
      showToast(`"${b.title}" synced to Sales & Stock.`);
    }
  };

  // Category Modal Handlers
  const openAddCategory = (target: 'books' | 'borrow') => {
    setCatTarget(target);
    setEditingCat(null);
    setCatName('');
    setCatDesc('');
    setCatModalOpen(true);
  };

  const openEditCategory = (cat: SectorRecord, target: 'books' | 'borrow') => {
    setCatTarget(target);
    setEditingCat(cat);
    setCatName(cat.title);
    setCatDesc(cat.notes || '');
    setCatModalOpen(true);
  };

  const handleSaveCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = catName.trim();
    if (!trimmed) {
      showToast('Enter a category name.');
      return;
    }
    const sectionKey =
      catTarget === 'books'
        ? SCHOOL_SECTION_KEYS.LIB_CATEGORIES
        : SCHOOL_SECTION_KEYS.LIB_BORROW_CATEGORIES;
    saveSchoolRecord(
      {
        id: editingCat?.id || makeSchoolRecordId(catTarget === 'books' ? 'libcat' : 'bcat'),
        sectionKey,
        title: trimmed,
        notes: catDesc.trim() || undefined,
        status: 'Active',
        createdAt: editingCat?.createdAt,
      },
      {
        module: 'Library Management',
        action: editingCat ? 'edited' : 'added',
        summary: `${editingCat ? 'Updated' : 'Added'} ${catTarget === 'books' ? 'book' : 'borrow'} category "${trimmed}"`,
      }
    );
    if (catTarget === 'books' && activeTab === 'add_book') {
      setBookCategory(trimmed);
    }
    if (catTarget === 'borrow' && activeTab === 'history') {
      setHistoryFilter(trimmed);
    }
    setCatModalOpen(false);
    showToast(editingCat ? 'Category updated.' : 'Category added.');
    reload();
  };

  // Loan Status & Edit Handlers
  const handleUpdateLoanStatus = (loan: SectorRecord, nextStatus: LoanStatusValue) => {
    const current = getLoanFlags(loan);
    let nextReturned = current.isReturned;
    let nextLost = current.isLost;
    let nextDamaged = current.isDamaged;

    if (nextStatus === 'Returned') {
      nextReturned = true;
      nextLost = false;
    } else if (nextStatus === 'Damaged') {
      // Preserve whether it was already returned so a returned book stays in Returned AND appears in Damaged
      nextDamaged = true;
      nextLost = false;
    } else if (nextStatus === 'Lost') {
      nextLost = true;
      nextReturned = false;
    } else {
      nextReturned = false;
      nextLost = false;
    }

    const persistedStatus: LoanStatusValue = nextLost
      ? 'Lost'
      : nextReturned
      ? 'Returned'
      : nextDamaged
      ? 'Damaged'
      : 'Borrowed';

    const returnedAt = nextReturned ? loan.schoolMeta?.returnedAt || todayIsoDate() : undefined;
    const conditionUpdatedAt =
      nextStatus === 'Lost' || nextStatus === 'Damaged'
        ? todayIsoDate()
        : loan.schoolMeta?.conditionUpdatedAt;

    const statusLabel = nextLost
      ? 'Lost'
      : nextReturned && nextDamaged
      ? 'Returned & Damaged'
      : nextReturned
      ? 'Returned'
      : nextDamaged
      ? 'Damaged'
      : 'Borrowed';

    saveSchoolRecord(
      {
        ...loan,
        status: persistedStatus,
        schoolMeta: {
          ...(loan.schoolMeta || {}),
          isReturned: nextReturned,
          isLost: nextLost,
          isDamaged: nextDamaged,
          returnedAt,
          conditionUpdatedAt,
        },
      },
      {
        module: 'Library Management',
        action: 'edited',
        summary: `Marked "${loan.title}" as ${statusLabel} (${loan.partyName || 'borrower'})`,
      }
    );
    const wasOut = !current.isReturned;
    const nowOut = !nextReturned;
    const loanQty = Number(loan.quantity) || 1;
    const bookId = String(loan.schoolMeta?.bookId || '');
    if (bookId && wasOut !== nowOut) {
      syncBookStockAfterLoanChange(bookId, nowOut ? loanQty : -loanQty);
    }

    showToast(`"${loan.title}" marked as ${statusLabel}.`);
    reload();
  };

  const openEditLoan = (loan: SectorRecord) => {
    const flags = getLoanFlags(loan);
    setEditingLoan(loan);
    setEditLoanQty(String(loan.quantity || 1));
    setEditLoanStatus(flags.isLost ? 'Lost' : flags.isReturned ? 'Returned' : 'Borrowed');
    setEditLoanDamaged(flags.isDamaged);
    setEditLoanCategory(String(loan.schoolMeta?.borrowCategory || ''));
    setEditLoanDueDate(loan.dueOrExpiryDate || todayIsoDate());
    setEditLoanNotes(loan.notes || '');
  };

  const handleSaveEditedLoan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLoan) return;
    const qty = Math.max(1, Math.floor(Number(editLoanQty) || 1));
    const nextReturned = editLoanStatus === 'Returned';
    const nextLost = editLoanStatus === 'Lost';
    const nextDamaged = nextLost ? false : editLoanDamaged;
    const persistedStatus: LoanStatusValue = nextLost
      ? 'Lost'
      : nextReturned
      ? 'Returned'
      : nextDamaged
      ? 'Damaged'
      : 'Borrowed';
    const statusLabel = nextLost
      ? 'Lost'
      : nextReturned && nextDamaged
      ? 'Returned & Damaged'
      : nextReturned
      ? 'Returned'
      : nextDamaged
      ? 'Damaged'
      : 'Borrowed';

    saveSchoolRecord(
      {
        ...editingLoan,
        status: persistedStatus,
        quantity: qty,
        dueOrExpiryDate: editLoanDueDate,
        notes: editLoanNotes.trim() || undefined,
        schoolMeta: {
          ...(editingLoan.schoolMeta || {}),
          borrowCategory: editLoanCategory.trim() || undefined,
          isReturned: nextReturned,
          isLost: nextLost,
          isDamaged: nextDamaged,
          returnedAt: nextReturned ? editingLoan.schoolMeta?.returnedAt || todayIsoDate() : undefined,
          conditionUpdatedAt:
            nextLost || nextDamaged ? todayIsoDate() : undefined,
        },
      },
      {
        module: 'Library Management',
        action: 'edited',
        summary: `Updated borrow record for "${editingLoan.title}" (${statusLabel})`,
      }
    );
    setEditingLoan(null);
    showToast('Borrow record updated.');
    reload();
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    deleteSchoolRecord(deleteTarget.id, {
      module: deleteTarget.module,
      action: 'deleted',
      summary: `Deleted ${deleteTarget.label}`,
    });
    setBorrowCart((prev) => prev.filter((item) => item.bookId !== deleteTarget.id));
    setDeleteTarget(null);
    showToast('Deleted.');
    reload();
  };

  const resolvedBorrowerId =
    borrowerType === 'other'
      ? ''
      : borrowerId ||
        (borrowerType === 'student'
          ? filteredBorrowers[0]?.id || students[0]?.id || ''
          : filteredBorrowers[0]?.id || staff[0]?.id || '');

  // Shared POS Borrow Checkout Panel (used on Desktop right sidebar + Mobile drawer)
  const renderBorrowCheckoutPanel = (isMobileDrawer = false) => (
    <form
      onSubmit={handleCompleteBorrow}
      className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 space-y-3 ${
        isMobileDrawer ? '' : 'lg:sticky lg:top-4 shadow-xs'
      }`}
    >
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-[#0E6A33] dark:text-emerald-400 flex items-center justify-center">
            <BookCheck className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-black text-slate-900 dark:text-white">Borrow Basket</h4>
            <p className="text-[10px] text-slate-500">
              {totalCartCopies} {totalCartCopies === 1 ? 'book' : 'books'} selected
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {borrowCart.length > 0 && (
            <button
              type="button"
              onClick={() => setBorrowCart([])}
              className="text-[10.5px] font-bold text-rose-600 hover:underline cursor-pointer"
            >
              Clear
            </button>
          )}
          {isMobileDrawer && (
            <button
              type="button"
              onClick={() => setMobileCartOpen(false)}
              className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Selected Books */}
      {borrowCart.length === 0 ? (
        <div className="py-5 px-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-200 dark:border-slate-700 text-center text-[11px] text-slate-500">
          Tap any available book on the left to add it to the borrow basket.
        </div>
      ) : (
        <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
          {borrowCart.map((item) => (
            <div
              key={item.bookId}
              className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60"
            >
              <div className="min-w-0 flex-1">
                <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                  {item.title}
                </div>
                <div className="text-[10px] text-slate-500 truncate">
                  {item.category} · {item.maxAvailable} avail
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => updateCartQty(item.bookId, -1)}
                  className="w-6 h-6 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center cursor-pointer"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="w-5 text-center text-xs font-black text-slate-900 dark:text-white">
                  {item.quantity}
                </span>
                <button
                  type="button"
                  onClick={() => updateCartQty(item.bookId, 1)}
                  className="w-6 h-6 rounded-md bg-[#0E6A33] text-white flex items-center justify-center cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Borrower Selection */}
      <div className="space-y-2 pt-1">
        <div className="grid grid-cols-3 gap-1.5">
          {(['student', 'staff', 'other'] as const).map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => {
                setBorrowerType(type);
                setBorrowerId('');
                setBorrowerSearch('');
              }}
              className={`py-1.5 rounded-xl border text-[11px] font-extrabold cursor-pointer transition ${
                borrowerType === type
                  ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              {type === 'student'
                ? `Student (${students.length})`
                : type === 'staff'
                ? `Staff (${staff.length})`
                : 'Other'}
            </button>
          ))}
        </div>

        {borrowerType === 'other' ? (
          <div className="space-y-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70">
            <div>
              <label className={schoolLabelCls}>Borrower Name *</label>
              <input
                type="text"
                value={otherBorrowerName}
                onChange={(e) => setOtherBorrowerName(e.target.value)}
                placeholder="Full name of borrower"
                className={schoolInputCls}
                required
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Phone Number</label>
              <PhoneInputField
                value={otherBorrowerPhone}
                onChange={setOtherBorrowerPhone}
                placeholder="Phone number"
                compact
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Address</label>
              <input
                type="text"
                value={otherBorrowerAddress}
                onChange={(e) => setOtherBorrowerAddress(e.target.value)}
                placeholder="Home / workplace address (optional)"
                className={schoolInputCls}
              />
            </div>
          </div>
        ) : (
          <div className="space-y-1.5">
            <input
              type="text"
              value={borrowerSearch}
              onChange={(e) => {
                setBorrowerSearch(e.target.value);
                setBorrowerId('');
              }}
              placeholder={`Search ${borrowerType === 'student' ? 'student name or class' : 'staff name'}...`}
              className={schoolInputCls}
            />
            <select
              value={resolvedBorrowerId}
              onChange={(e) => setBorrowerId(e.target.value)}
              className={schoolInputCls}
              required
            >
              <option value="">
                {borrowerType === 'student'
                  ? students.length === 0
                    ? 'No students registered'
                    : 'Select student...'
                  : staff.length === 0
                  ? 'No staff registered'
                  : 'Select staff member...'}
              </option>
              {borrowerType === 'student'
                ? (filteredBorrowers as SectorRecord[]).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title} {s.subtitle ? `· ${s.subtitle}` : ''}
                    </option>
                  ))
                : (filteredBorrowers as ReturnType<typeof getSchoolStaff>).map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} {w.role ? `· ${w.role}` : ''}
                    </option>
                  ))}
            </select>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={schoolLabelCls}>Borrow Date</label>
            <input
              type="date"
              value={borrowDate}
              onChange={(e) => setBorrowDate(e.target.value)}
              className={schoolInputCls}
            />
          </div>
          <div>
            <label className={schoolLabelCls}>Due Date</label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className={schoolInputCls}
            />
          </div>
        </div>

        <div>
          <label className={schoolLabelCls}>Category (optional)</label>
          <input
            type="text"
            list="pos-borrow-cat-list"
            value={borrowCategory}
            onChange={(e) => setBorrowCategory(e.target.value)}
            placeholder="e.g. Term Borrow, Weekend Loan"
            className={schoolInputCls}
          />
          <datalist id="pos-borrow-cat-list">
            {allBorrowCategoryOptions.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>

        <div>
          <input
            type="text"
            value={borrowNotes}
            onChange={(e) => setBorrowNotes(e.target.value)}
            placeholder="Notes (optional)"
            className={schoolInputCls}
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={borrowCart.length === 0 || !adminPerms.add}
        className={`${schoolPrimaryBtnCls} w-full py-2.5`}
      >
        <CheckCircle2 className="w-4 h-4" />
        <span>
          Mark as Borrowed{totalCartCopies > 0 ? ` (${totalCartCopies})` : ''}
        </span>
      </button>
    </form>
  );

  return (
    <div className="space-y-3.5">
      {/* Compact Horizontal 3-Button Navigation Bar (Names Only, No Descriptions) */}
      <div className="grid grid-cols-3 gap-1.5 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-2xl border border-slate-200/80 dark:border-slate-700/70">
        {(
          [
            { key: 'books', label: 'Books' },
            { key: 'add_book', label: 'Add Book' },
            { key: 'history', label: 'History' },
          ] as const
        ).map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`py-2 px-2 rounded-xl text-xs sm:text-sm font-extrabold text-center whitespace-nowrap transition cursor-pointer ${
                isActive
                  ? 'bg-[#0E6A33] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-900/60'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* ==================== 1. BOOKS (POS MODE - AVAILABLE BOOKS ONLY) ==================== */}
      {activeTab === 'books' && (
        <div className="space-y-3 pb-16 lg:pb-0">
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_330px] gap-3.5 items-start">
            {/* Left POS Catalog Side */}
            <div className="space-y-3 min-w-0">
              {/* Search + Available Counter */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={posSearch}
                    onChange={(e) => setPosSearch(e.target.value)}
                    placeholder="Search available books, author, ISBN, shelf..."
                    className={`${schoolInputCls} pl-9`}
                  />
                </div>
                <span className="px-2.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-[#0E6A33] dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-extrabold whitespace-nowrap shrink-0">
                  {availableBooks.length} Available
                </span>
              </div>

              {/* Horizontal Book Category Filter Chips */}
              {availableCategoryNames.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  <button
                    type="button"
                    onClick={() => setPosCategory('__all__')}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold whitespace-nowrap shrink-0 border transition cursor-pointer ${
                      posCategory === '__all__'
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    All ({availableBooks.length})
                  </button>
                  {availableCategoryNames.map((cat) => {
                    const active = posCategory.toLowerCase() === cat.toLowerCase();
                    const count = availableBooks.filter(
                      (b) => (b.category || 'General').trim().toLowerCase() === cat.toLowerCase()
                    ).length;
                    if (count === 0) return null;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setPosCategory(cat)}
                        className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold whitespace-nowrap shrink-0 border transition cursor-pointer ${
                          active
                            ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                            : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        {cat} ({count})
                      </button>
                    );
                  })}
                </div>
              )}

              {/* POS Grid of Available Books */}
              {filteredPosBooks.length === 0 ? (
                <SchoolEmptyState
                  icon={BookOpen}
                  title={availableBooks.length === 0 ? 'No Available Books' : 'No Matching Available Books'}
                  description={
                    books.length === 0
                      ? 'Add books in the Add Book section so they appear here for borrowing.'
                      : 'All copies are currently borrowed out or do not match your search.'
                  }
                  actionLabel={adminPerms.add && books.length === 0 ? 'Go to Add Book' : undefined}
                  onAction={adminPerms.add && books.length === 0 ? () => setActiveTab('add_book') : undefined}
                />
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {filteredPosBooks.map((b) => {
                    const avail = getBookAvailable(b);
                    const cartItem = borrowCart.find((c) => c.bookId === b.id);
                    const inCartQty = cartItem?.quantity || 0;
                    const remainingAfterCart = Math.max(0, avail - inCartQty);
                    const shelf = b.schoolMeta?.shelf ? `Shelf ${b.schoolMeta.shelf}` : '';
                    const photoUrl = String(b.schoolMeta?.photoUrl || '').trim();
                    const isForSale = Boolean(b.schoolMeta?.forSale);
                    const sellingPrice = Math.max(0, Number(b.schoolMeta?.sellingPrice) || 0);

                    return (
                      <div
                        key={b.id}
                        className={`bg-white dark:bg-slate-900 rounded-2xl border overflow-hidden flex flex-col justify-between transition ${
                          inCartQty > 0
                            ? 'border-[#0E6A33] ring-1 ring-[#0E6A33]/30'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => addBookToCart(b)}
                          className="text-left flex-1 flex flex-col cursor-pointer group"
                        >
                          <div className="relative h-24 w-full bg-gradient-to-br from-emerald-50 to-slate-100 dark:from-slate-800 dark:to-slate-900 flex items-center justify-center overflow-hidden">
                            {photoUrl ? (
                              <img
                                src={photoUrl}
                                alt={b.title}
                                className="w-full h-full object-contain group-hover:scale-[1.03] transition-transform duration-200"
                              />
                            ) : (
                              <BookOpen className="w-7 h-7 text-[#0E6A33]/70 dark:text-emerald-400/70 group-hover:scale-105 transition-transform" />
                            )}
                            <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-white/90 dark:bg-slate-900/90 border border-slate-200/70 dark:border-slate-700 text-[9.5px] font-extrabold text-slate-700 dark:text-slate-200 max-w-[65%] truncate">
                              {b.category || 'General'}
                            </span>
                            <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-emerald-100/95 dark:bg-emerald-950/95 text-[#0E6A33] dark:text-emerald-300 text-[9.5px] font-black">
                              {remainingAfterCart} left
                            </span>
                          </div>

                          <div className="p-2.5 flex-1 space-y-1">
                            <h4 className="text-xs font-extrabold text-slate-900 dark:text-white line-clamp-2 leading-snug">
                              {b.title}
                            </h4>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-1">
                              {[b.subtitle, shelf, b.codeOrRef].filter(Boolean).join(' · ') || `${avail} copies available`}
                            </p>
                            {isForSale && sellingPrice > 0 && (
                              <p className="text-[11px] font-black text-[#0E6A33] dark:text-emerald-400 pt-0.5">
                                {formatCurrency(sellingPrice, currency)}
                              </p>
                            )}
                          </div>
                        </button>

                        <div className="px-2.5 pb-2.5">
                          {isForSale ? (
                            <div className="space-y-1.5">
                              {inCartQty > 0 ? (
                                <div className="flex items-center justify-between gap-1 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl p-1">
                                  <button
                                    type="button"
                                    onClick={() => updateCartQty(b.id, -1)}
                                    className="w-7 h-7 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center cursor-pointer"
                                  >
                                    <Minus className="w-3.5 h-3.5" />
                                  </button>
                                  <span className="text-xs font-black text-[#0E6A33] dark:text-emerald-300">
                                    {inCartQty}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => addBookToCart(b)}
                                    className="w-7 h-7 rounded-lg bg-[#0E6A33] text-white flex items-center justify-center hover:bg-[#0B592B] cursor-pointer"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <div className="grid grid-cols-2 gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleSellBook(b)}
                                    className="py-1.5 px-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-[11px] font-extrabold flex items-center justify-center gap-1 transition cursor-pointer"
                                  >
                                    <ShoppingBag className="w-3 h-3 shrink-0" />
                                    <span>Sale</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => addBookToCart(b)}
                                    className="py-1.5 px-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white text-[11px] font-extrabold flex items-center justify-center gap-1 transition cursor-pointer"
                                  >
                                    <Plus className="w-3 h-3 shrink-0" />
                                    <span>Borrow</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          ) : inCartQty > 0 ? (
                            <div className="flex items-center justify-between gap-1 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl p-1">
                              <button
                                type="button"
                                onClick={() => updateCartQty(b.id, -1)}
                                className="w-7 h-7 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="text-xs font-black text-[#0E6A33] dark:text-emerald-300">
                                {inCartQty}
                              </span>
                              <button
                                type="button"
                                onClick={() => addBookToCart(b)}
                                className="w-7 h-7 rounded-lg bg-[#0E6A33] text-white flex items-center justify-center hover:bg-[#0B592B] cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => addBookToCart(b)}
                              className="w-full py-1.5 px-2.5 rounded-xl bg-slate-900 hover:bg-[#0E6A33] dark:bg-slate-800 dark:hover:bg-[#0E6A33] text-white text-[11px] font-extrabold flex items-center justify-center gap-1 transition cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Borrow</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right Desktop Borrow Basket */}
            <div className="hidden lg:block">{renderBorrowCheckoutPanel(false)}</div>
          </div>

          {/* Mobile Sticky Borrow Basket Bar */}
          {borrowCart.length > 0 && (
            <div className="lg:hidden fixed bottom-16 left-3 right-3 z-40">
              <button
                type="button"
                onClick={() => setMobileCartOpen(true)}
                className="w-full py-3 px-4 rounded-2xl bg-[#0E6A33] text-white shadow-xl flex items-center justify-between gap-2 text-xs font-extrabold cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <BookCheck className="w-4 h-4" />
                  <span>
                    {totalCartCopies} Book{totalCartCopies === 1 ? '' : 's'} Selected
                  </span>
                </span>
                <span>Mark Borrowed →</span>
              </button>
            </div>
          )}

          {/* Mobile Borrow Basket Modal */}
          <SchoolModal
            open={mobileCartOpen}
            title="Complete Borrow"
            subtitle="Choose borrower & due date"
            onClose={() => setMobileCartOpen(false)}
          >
            {renderBorrowCheckoutPanel(true)}
          </SchoolModal>
        </div>
      )}

      {/* ==================== 2. ADD BOOK SECTION ==================== */}
      {activeTab === 'add_book' && (
        <div className="space-y-4">
          {/* Add / Edit Book Form */}
          <form onSubmit={handleSaveBook} className={`${schoolCardCls} space-y-3`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                {editingBook ? `Edit Book: ${editingBook.title}` : 'Add New Book'}
              </h3>
              <div className="flex items-center gap-1.5">
                {adminPerms.add && (
                  <button
                    type="button"
                    onClick={() => openAddCategory('books')}
                    className={schoolSecondaryBtnCls}
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    <span>Add Category</span>
                  </button>
                )}
                {editingBook && (
                  <button
                    type="button"
                    onClick={resetBookForm}
                    className={schoolSecondaryBtnCls}
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
            </div>

            <div>
              <label className={schoolLabelCls}>Book Title *</label>
              <input
                type="text"
                value={bookTitle}
                onChange={(e) => setBookTitle(e.target.value)}
                placeholder="e.g. Fountain Primary Mathematics 6"
                className={schoolInputCls}
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className={schoolLabelCls}>Author / Publisher</label>
                <input
                  type="text"
                  value={bookAuthor}
                  onChange={(e) => setBookAuthor(e.target.value)}
                  placeholder="e.g. MK Publishers"
                  className={schoolInputCls}
                />
              </div>
              <div>
                <label className={schoolLabelCls}>ISBN / Ref Code</label>
                <input
                  type="text"
                  value={bookIsbn}
                  onChange={(e) => setBookIsbn(e.target.value)}
                  placeholder="e.g. 978-9970..."
                  className={schoolInputCls}
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className={schoolLabelCls}>Category</label>
                <input
                  type="text"
                  list="add-book-cats"
                  value={bookCategory}
                  onChange={(e) => setBookCategory(e.target.value)}
                  placeholder="General"
                  className={schoolInputCls}
                />
                <datalist id="add-book-cats">
                  {allBookCategoryOptions.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className={schoolLabelCls}>Copies *</label>
                <input
                  type="number"
                  min={0}
                  value={bookCopies}
                  onChange={(e) => setBookCopies(e.target.value)}
                  className={schoolInputCls}
                  required
                />
              </div>
              <div>
                <label className={schoolLabelCls}>Shelf / Rack</label>
                <input
                  type="text"
                  value={bookShelf}
                  onChange={(e) => setBookShelf(e.target.value)}
                  placeholder="e.g. A-2"
                  className={schoolInputCls}
                />
              </div>
            </div>

            {/* For Sale / Not for Sale Toggle + Selling & Cost Prices */}
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 space-y-3">
              <div className="space-y-1.5">
                <label className={schoolLabelCls}>Book Availability</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setBookForSale(false)}
                    className={`py-2 px-3 rounded-xl border text-xs font-extrabold transition cursor-pointer ${
                      !bookForSale
                        ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    Not for Sale (Borrow Only)
                  </button>
                  <button
                    type="button"
                    onClick={() => setBookForSale(true)}
                    className={`py-2 px-3 rounded-xl border text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      bookForSale
                        ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>For Sale (Borrow &amp; Sell)</span>
                  </button>
                </div>
              </div>

              {bookForSale && (
                <div className="space-y-2.5 pt-1 border-t border-slate-200/70 dark:border-slate-700/70">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className={schoolLabelCls}>Selling Price ({currency}) *</label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={bookSellingPrice}
                        onChange={(e) => setBookSellingPrice(e.target.value)}
                        placeholder="0.00"
                        className={schoolInputCls}
                        required={bookForSale}
                      />
                    </div>
                    <div>
                      <label className={schoolLabelCls}>Cost Price ({currency})</label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={bookCostPrice}
                        onChange={(e) => setBookCostPrice(e.target.value)}
                        placeholder="0.00"
                        className={schoolInputCls}
                      />
                    </div>
                  </div>
                  {(Number(bookSellingPrice) > 0 || Number(bookCostPrice) > 0) && (
                    <div className="flex items-center justify-between text-[11px] px-2.5 py-1.5 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200/70 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300 font-bold">
                      <span>Synced to Stock Products &amp; Sales</span>
                      {Number(bookSellingPrice) > 0 && Number(bookCostPrice) > 0 && (
                        <span>
                          Profit:{' '}
                          {formatCurrency(
                            Number(bookSellingPrice) - Number(bookCostPrice),
                            currency
                          )}
                          /copy
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {inventoryProducts.length > 0 && (
              <div>
                <label className={schoolLabelCls}>Link Existing Stock Item (optional)</label>
                <select
                  value={bookLinkedProductId}
                  onChange={(e) => {
                    const pid = e.target.value;
                    setBookLinkedProductId(pid);
                    const prod = inventoryProducts.find((p) => p.id === pid);
                    if (prod) {
                      if (!bookTitle.trim()) setBookTitle(prod.name);
                      if (!bookPhoto && prod.image) setBookPhoto(prod.image);
                      if (prod.sellingPrice > 0 && !bookSellingPrice) {
                        setBookSellingPrice(String(prod.sellingPrice));
                      }
                      if (prod.costPrice > 0 && !bookCostPrice) {
                        setBookCostPrice(String(prod.costPrice));
                      }
                    }
                  }}
                  className={schoolInputCls}
                >
                  <option value="">None (library-only catalog)</option>
                  {inventoryProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.quantity} in stock)
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Book Photo Upload */}
            <div>
              <label className={schoolLabelCls}>Book Photo (optional)</label>
              <input
                ref={bookPhotoInputRef}
                type="file"
                accept="image/*"
                onChange={handleBookPhotoUpload}
                className="hidden"
              />
              <div className="flex items-center gap-3">
                {bookPhoto ? (
                  <div className="relative w-16 h-20 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 shrink-0 bg-slate-100 dark:bg-slate-800">
                    <img src={bookPhoto} alt="Book preview" className="w-full h-full object-contain" />
                    <button
                      type="button"
                      onClick={() => setBookPhoto('')}
                      className="absolute top-1 right-1 w-5 h-5 rounded-full bg-slate-900/80 text-white flex items-center justify-center cursor-pointer"
                      aria-label="Remove book photo"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <div className="w-16 h-20 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-center text-slate-400 shrink-0">
                    <BookOpen className="w-5 h-5" />
                  </div>
                )}
                <div className="space-y-1">
                  <button
                    type="button"
                    disabled={isUploadingPhoto}
                    onClick={() => bookPhotoInputRef.current?.click()}
                    className={schoolSecondaryBtnCls}
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>{isUploadingPhoto ? 'Processing...' : bookPhoto ? 'Change Photo' : 'Upload Book Photo'}</span>
                  </button>
                  <p className="text-[10.5px] text-slate-400">
                    Appears on the Books borrow screen and catalog list.
                  </p>
                </div>
              </div>
            </div>

            <div>
              <label className={schoolLabelCls}>Notes</label>
              <input
                type="text"
                value={bookNotes}
                onChange={(e) => setBookNotes(e.target.value)}
                placeholder="Edition, condition, donor notes..."
                className={schoolInputCls}
              />
            </div>

            <div className="flex justify-end pt-1">
              <button type="submit" disabled={!adminPerms.add && !editingBook} className={schoolPrimaryBtnCls}>
                <Plus className="w-3.5 h-3.5" />
                <span>{editingBook ? 'Save Book Changes' : 'Add Book'}</span>
              </button>
            </div>
          </form>

          {/* Book Categories Chips */}
          {bookCategories.length > 0 && (
            <div className={`${schoolCardCls} space-y-2`}>
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                Book Categories ({bookCategories.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {bookCategories.map((c) => (
                  <div
                    key={c.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200"
                  >
                    <span>{c.title}</span>
                    {adminPerms.edit && (
                      <button
                        type="button"
                        onClick={() => openEditCategory(c, 'books')}
                        className="text-slate-400 hover:text-slate-700 cursor-pointer"
                        aria-label={`Edit ${c.title}`}
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>
                    )}
                    {adminPerms.delete && (
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({ id: c.id, label: `category "${c.title}"`, module: 'Library Management' })
                        }
                        className="text-rose-400 hover:text-rose-600 cursor-pointer"
                        aria-label={`Delete ${c.title}`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Full Catalog Management List (including 0-available books for restocking/editing) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                All Catalog Books ({books.length})
              </h4>
              <div className="relative w-48 sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={catalogSearch}
                  onChange={(e) => setCatalogSearch(e.target.value)}
                  placeholder="Filter catalog..."
                  className={`${schoolInputCls} pl-8 py-1.5`}
                />
              </div>
            </div>

            {filteredCatalogBooks.map((b) => {
              const total = getEffectiveBookTotal(b);
              const avail = getBookAvailable(b);
              const photoUrl = String(b.schoolMeta?.photoUrl || '').trim();
              const isForSale = Boolean(b.schoolMeta?.forSale);
              const sellingPrice = Math.max(0, Number(b.schoolMeta?.sellingPrice) || 0);
              return (
                <div key={b.id} className={`${schoolCardCls} flex items-center justify-between gap-3`}>
                  <div className="flex items-center gap-2.5 min-w-0">
                    {photoUrl ? (
                      <img
                        src={photoUrl}
                        alt={b.title}
                        className="w-10 h-12 rounded-xl object-contain border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 shrink-0">
                        <BookOpen className="w-4 h-4" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                          {b.title}
                        </span>
                        <SchoolBadge label={b.category || 'General'} tone="indigo" />
                        <SchoolBadge
                          label={`${avail}/${total} available`}
                          tone={avail > 0 ? 'emerald' : 'rose'}
                        />
                        {isForSale ? (
                          <SchoolBadge
                            label={`For Sale · ${formatCurrency(sellingPrice, currency)}`}
                            tone="blue"
                          />
                        ) : (
                          <SchoolBadge label="Not for Sale" tone="slate" />
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {[b.subtitle, b.codeOrRef ? `ISBN: ${b.codeOrRef}` : '', b.schoolMeta?.shelf ? `Shelf ${b.schoolMeta.shelf}` : '']
                          .filter(Boolean)
                          .join(' · ') || 'No extra details'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {adminPerms.edit && (
                      <button
                        type="button"
                        onClick={() => startEditBook(b)}
                        className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                        aria-label="Edit book"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {adminPerms.delete && (
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({ id: b.id, label: `book "${b.title}"`, module: 'Library Management' })
                        }
                        className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 cursor-pointer"
                        aria-label="Delete book"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== 3. HISTORY SECTION ==================== */}
      {activeTab === 'history' && (
        <div className="space-y-3">
          {/* Horizontal History Filter Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {(
              [
                { key: '__borrowed__', label: `Borrowed (${historyStats.borrowedActive})` },
                { key: '__borrowers__', label: `Borrowers (${historyStats.borrowers})` },
                { key: '__returned__', label: `Returned (${historyStats.returned})` },
                { key: '__not_returned__', label: `Not Returned (${historyStats.notReturned})` },
                { key: '__overdue__', label: `Overdue (${historyStats.overdue})` },
                { key: '__lost__', label: `Lost (${historyStats.lost})` },
                { key: '__damaged__', label: `Damaged (${historyStats.damaged})` },
                { key: '__all__', label: `All (${historyStats.total})` },
              ] as const
            ).map((f) => {
              const active = historyFilter === f.key;
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setHistoryFilter(f.key)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold whitespace-nowrap shrink-0 border transition cursor-pointer ${
                    active
                      ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}

            {borrowCategories.map((cat) => {
              const active = historyFilter.toLowerCase() === cat.title.trim().toLowerCase();
              const count = loans.filter(
                (l) => String(l.schoolMeta?.borrowCategory || '').trim().toLowerCase() === cat.title.trim().toLowerCase()
              ).length;
              return (
                <div
                  key={cat.id}
                  onClick={() => setHistoryFilter(cat.title)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setHistoryFilter(cat.title);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold whitespace-nowrap shrink-0 border inline-flex items-center gap-1.5 cursor-pointer transition ${
                    active
                      ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <span>
                    {cat.title} ({count})
                  </span>
                  {adminPerms.delete && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteTarget({
                          id: cat.id,
                          label: `borrow category "${cat.title}"`,
                          module: 'Library Management',
                        });
                      }}
                      className={active ? 'text-emerald-100 hover:text-white' : 'text-rose-400 hover:text-rose-600'}
                      aria-label={`Delete ${cat.title}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}

            {adminPerms.add && (
              <button
                type="button"
                onClick={() => openAddCategory('borrow')}
                className="px-2.5 py-1.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-[11px] font-extrabold text-slate-600 dark:text-slate-300 hover:border-[#0E6A33] whitespace-nowrap shrink-0 inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Custom</span>
              </button>
            )}
          </div>

          {/* Search */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder={
                historyFilter === '__borrowers__'
                  ? 'Search borrower name, class, role, or book...'
                  : 'Search book title, borrower, or borrow category...'
              }
              className={`${schoolInputCls} pl-9`}
            />
          </div>

          {/* Borrowers Directory View */}
          {historyFilter === '__borrowers__' ? (
            <div className="space-y-2.5">
              {borrowersDirectory.length === 0 ? (
                <SchoolEmptyState
                  icon={Users}
                  title="No Borrowers Yet"
                  description="Students, staff, and other borrowers will appear here along with the books they borrowed."
                  actionLabel="Go to Books"
                  onAction={() => setActiveTab('books')}
                />
              ) : (
                borrowersDirectory.map((b) => (
                  <div key={b.key} className={`${schoolCardCls} space-y-2`}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">{b.name}</h4>
                          <SchoolBadge label={b.roleLabel} tone="slate" />
                          {b.activeLoans.length > 0 && (
                            <SchoolBadge label={`${b.activeLoans.length} not returned`} tone="blue" />
                          )}
                          {b.overdueCount > 0 && (
                            <SchoolBadge label={`${b.overdueCount} overdue`} tone="rose" />
                          )}
                          {b.activeLoans.length === 0 && b.returnedLoans.length > 0 && (
                            <SchoolBadge label="All returned" tone="emerald" />
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Books borrowed: {b.totalLoans} · Returned: {b.returnedLoans.length}
                          {b.phone ? ` · ${b.phone}` : ''}
                        </p>
                      </div>
                    </div>

                    {b.allLoans.length > 0 && (
                      <div className="space-y-1.5 pt-1.5 border-t border-slate-100 dark:border-slate-800">
                        {b.allLoans.map((loan) => {
                          const { isReturned, isLost, isDamaged, isOverdue } = getLoanFlags(loan);
                          const bookImg = bookPhotoById.get(String(loan.schoolMeta?.bookId || ''));
                          const customBorrowCat = String(loan.schoolMeta?.borrowCategory || '').trim();
                          return (
                            <div
                              key={loan.id}
                              className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs"
                            >
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                {bookImg && (
                                  <img
                                    src={bookImg}
                                    alt={loan.title}
                                    className="w-7 h-9 rounded-lg object-contain border border-slate-200 dark:border-slate-700 shrink-0"
                                  />
                                )}
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-bold text-slate-800 dark:text-slate-100 truncate">
                                      {loan.title} (×{loan.quantity || 1})
                                    </span>
                                    {isReturned ? (
                                      <SchoolBadge label="Returned" tone="emerald" />
                                    ) : isLost ? (
                                      <SchoolBadge label="Lost" tone="rose" />
                                    ) : isOverdue ? (
                                      <SchoolBadge label="Overdue" tone="rose" />
                                    ) : (
                                      <SchoolBadge label="Borrowed" tone="blue" />
                                    )}
                                    {isDamaged && <SchoolBadge label="Damaged" tone="amber" />}
                                    {customBorrowCat && <SchoolBadge label={customBorrowCat} tone="indigo" />}
                                  </div>
                                  <div className="text-[10.5px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2 mt-0.5">
                                    <span>Borrowed: {loan.date || '—'}</span>
                                    <span className={isOverdue ? 'text-rose-600 dark:text-rose-400 font-bold' : ''}>
                                      Due: {loan.dueOrExpiryDate || '—'}
                                    </span>
                                    {isReturned && loan.schoolMeta?.returnedAt && (
                                      <span>Returned: {loan.schoolMeta.returnedAt}</span>
                                    )}
                                  </div>
                                </div>
                              </div>
                              {adminPerms.edit && (
                                <div className="flex flex-wrap items-center gap-1 shrink-0">
                                  {!isReturned && (
                                    <button
                                      type="button"
                                      onClick={() => handleUpdateLoanStatus(loan, 'Returned')}
                                      className="px-2 py-1 rounded-lg bg-[#0E6A33] text-white text-[10px] font-extrabold cursor-pointer"
                                    >
                                      Returned
                                    </button>
                                  )}
                                  {!isLost && !isReturned && (
                                    <button
                                      type="button"
                                      onClick={() => handleUpdateLoanStatus(loan, 'Lost')}
                                      className="px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[10px] font-extrabold cursor-pointer"
                                    >
                                      Lost
                                    </button>
                                  )}
                                  {!isDamaged && !isLost && (
                                    <button
                                      type="button"
                                      onClick={() => handleUpdateLoanStatus(loan, 'Damaged')}
                                      className="px-2 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[10px] font-extrabold cursor-pointer"
                                    >
                                      Damaged
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          ) : (
            /* Loan History Cards */
            <div className="space-y-2.5">
              {filteredLoans.length === 0 ? (
                <SchoolEmptyState
                  icon={RotateCcw}
                  title="No Borrow History"
                  description="Mark books as borrowed from the Books tab to track borrowed, returned, and overdue records."
                  actionLabel="Go to Books"
                  onAction={() => setActiveTab('books')}
                />
              ) : (
                filteredLoans.map((l) => {
                  const { isReturned, isLost, isDamaged, isOverdue } = getLoanFlags(l);
                  const customBorrowCat = String(l.schoolMeta?.borrowCategory || '').trim();
                  const bookImg = bookPhotoById.get(String(l.schoolMeta?.bookId || ''));
                  return (
                    <div
                      key={l.id}
                      className={`${schoolCardCls} space-y-2.5 ${
                        isOverdue || isLost ? 'border-rose-300 dark:border-rose-800' : ''
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="flex items-start gap-2.5 flex-1 min-w-0">
                          {bookImg && (
                            <img
                              src={bookImg}
                              alt={l.title}
                              className="w-10 h-12 rounded-xl object-contain border border-slate-200 dark:border-slate-700 shrink-0"
                            />
                          )}
                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h4 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                                {l.title} (×{l.quantity || 1})
                              </h4>
                              {isReturned ? (
                                <SchoolBadge label="Returned" tone="emerald" />
                              ) : isLost ? (
                                <SchoolBadge label="Lost" tone="rose" />
                              ) : isOverdue ? (
                                <SchoolBadge label="Not Returned · Overdue" tone="rose" />
                              ) : (
                                <SchoolBadge label="Borrowed" tone="blue" />
                              )}
                              {isDamaged && <SchoolBadge label="Damaged" tone="amber" />}
                              {customBorrowCat && <SchoolBadge label={customBorrowCat} tone="indigo" />}
                            </div>
                            <p className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                              {l.partyName} · <span className="font-semibold text-slate-500">{l.subtitle}</span>
                              {l.partyPhone ? (
                                <span className="font-semibold text-slate-500"> · {l.partyPhone}</span>
                              ) : null}
                            </p>
                            {l.notes && (
                              <p className="text-[10.5px] text-slate-500 dark:text-slate-400 italic">
                                Note: {l.notes}
                              </p>
                            )}
                            <p className="text-[10.5px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                Borrowed: {l.date || '—'}
                              </span>
                              <span
                                className={
                                  isOverdue
                                    ? 'text-rose-600 dark:text-rose-400 font-bold inline-flex items-center gap-0.5'
                                    : ''
                                }
                              >
                                {isOverdue && <AlertTriangle className="w-3 h-3" />}
                                Due: {l.dueOrExpiryDate || '—'}
                              </span>
                              {isReturned && l.schoolMeta?.returnedAt && (
                                <span>Returned: {l.schoolMeta.returnedAt}</span>
                              )}
                              {(isDamaged || isLost) && l.schoolMeta?.conditionUpdatedAt && (
                                <span>
                                  {isDamaged ? 'Damaged' : 'Updated'}: {l.schoolMeta.conditionUpdatedAt}
                                </span>
                              )}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {adminPerms.edit && (
                            <button
                              type="button"
                              onClick={() => openEditLoan(l)}
                              className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                              aria-label="Edit loan"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {adminPerms.delete && (
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({
                                  id: l.id,
                                  label: `loan for "${l.title}"`,
                                  module: 'Library Management',
                                })
                              }
                              className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 cursor-pointer"
                              aria-label="Delete loan"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {adminPerms.edit && (!isReturned || (!isDamaged && !isLost)) && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                          <span className="text-[10.5px] font-bold text-slate-400 mr-0.5">Mark as:</span>
                          {!isReturned && (
                            <button
                              type="button"
                              onClick={() => handleUpdateLoanStatus(l, 'Returned')}
                              className="px-2.5 py-1 rounded-lg bg-[#0E6A33] hover:bg-[#0B592B] text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Returned</span>
                            </button>
                          )}
                          {!isLost && !isReturned && (
                            <button
                              type="button"
                              onClick={() => handleUpdateLoanStatus(l, 'Lost')}
                              className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[11px] font-extrabold cursor-pointer"
                            >
                              Lost
                            </button>
                          )}
                          {!isDamaged && !isLost && (
                            <button
                              type="button"
                              onClick={() => handleUpdateLoanStatus(l, 'Damaged')}
                              className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[11px] font-extrabold cursor-pointer"
                            >
                              Damaged
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      )}

      {/* Custom Category Modal */}
      <SchoolModal
        open={catModalOpen}
        title={
          editingCat
            ? `Edit ${catTarget === 'books' ? 'Book' : 'Borrow'} Category`
            : `Add ${catTarget === 'books' ? 'Book' : 'Borrow'} Category`
        }
        onClose={() => setCatModalOpen(false)}
      >
        <form onSubmit={handleSaveCategory} className="space-y-3">
          <div>
            <label className={schoolLabelCls}>Category Name *</label>
            <input
              type="text"
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder={
                catTarget === 'books'
                  ? 'e.g. Textbooks, Science, Novels'
                  : 'e.g. Weekend Loan, Term Borrow, Holiday Package'
              }
              className={schoolInputCls}
              required
            />
          </div>
          <div>
            <label className={schoolLabelCls}>Description (optional)</label>
            <input
              type="text"
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
              placeholder="Optional description"
              className={schoolInputCls}
            />
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setCatModalOpen(false)} className={`${schoolSecondaryBtnCls} flex-1`}>
              Cancel
            </button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>
              Save Category
            </button>
          </div>
        </form>
      </SchoolModal>

      {/* Edit Borrow Record Modal */}
      <SchoolModal
        open={Boolean(editingLoan)}
        title="Edit Borrow Record"
        subtitle={editingLoan ? `${editingLoan.title} · ${editingLoan.partyName || ''}` : undefined}
        onClose={() => setEditingLoan(null)}
      >
        <form onSubmit={handleSaveEditedLoan} className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Return Status</label>
              <select
                value={editLoanStatus}
                onChange={(e) => setEditLoanStatus(e.target.value as 'Borrowed' | 'Returned' | 'Lost')}
                className={schoolInputCls}
              >
                <option value="Borrowed">Borrowed (Not Returned)</option>
                <option value="Returned">Returned</option>
                <option value="Lost">Lost</option>
              </select>
            </div>
            <div>
              <label className={schoolLabelCls}>Book Condition</label>
              <select
                value={editLoanStatus === 'Lost' ? 'Good' : editLoanDamaged ? 'Damaged' : 'Good'}
                disabled={editLoanStatus === 'Lost'}
                onChange={(e) => setEditLoanDamaged(e.target.value === 'Damaged')}
                className={schoolInputCls}
              >
                <option value="Good">Good Condition</option>
                <option value="Damaged">Damaged</option>
              </select>
            </div>
            <div>
              <label className={schoolLabelCls}>Copies</label>
              <input
                type="number"
                min={1}
                value={editLoanQty}
                onChange={(e) => setEditLoanQty(e.target.value)}
                className={schoolInputCls}
                required
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Due Date</label>
              <input
                type="date"
                value={editLoanDueDate}
                onChange={(e) => setEditLoanDueDate(e.target.value)}
                className={schoolInputCls}
              />
            </div>
          </div>
          <div>
            <label className={schoolLabelCls}>Borrow Category</label>
            <input
              type="text"
              list="edit-loan-cats"
              value={editLoanCategory}
              onChange={(e) => setEditLoanCategory(e.target.value)}
              placeholder="e.g. Term Borrow, Weekend Loan"
              className={schoolInputCls}
            />
            <datalist id="edit-loan-cats">
              {allBorrowCategoryOptions.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>
          <div>
            <label className={schoolLabelCls}>Notes</label>
            <input
              type="text"
              value={editLoanNotes}
              onChange={(e) => setEditLoanNotes(e.target.value)}
              placeholder="Remarks..."
              className={schoolInputCls}
            />
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setEditingLoan(null)} className={`${schoolSecondaryBtnCls} flex-1`}>
              Cancel
            </button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>
              Save Changes
            </button>
          </div>
        </form>
      </SchoolModal>

      <ConfirmActionModal
        open={Boolean(deleteTarget)}
        title="Delete Library Record?"
        message={`This will permanently remove ${deleteTarget?.label || 'this record'}.`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
};
