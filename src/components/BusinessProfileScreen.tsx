import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Store,
  Upload,
  Trash2,
  Phone,
  MessageSquare,
  Mail,
  MapPin,
  FileCheck,
  Globe,
  Coins,
  Check,
  CheckCircle2,
  ArrowLeft,
  Image as ImageIcon,
  PenTool,
  RotateCcw,
  Sparkles,
  ChevronDown,
  Search,
  X,
  AlertCircle,
  Briefcase,
  Building2,
  GraduationCap,
  Pill,
  Truck,
  Factory,
  Wrench,
  Package,
  ShoppingBag,
  UtensilsCrossed,
  BedDouble,
  Wine,
} from 'lucide-react';
import { BusinessProfile, BusinessTypeId } from '../types';
import { BUSINESS_TYPE_LIST, getBusinessTypeConfig } from '../utils/businessTypeConfig';
import { HOSPITALITY_VENUES, resolveHospitalityVenueType } from '../utils/guestHelpers';
import { SUPPORTED_CURRENCIES, getCurrencyFlag } from '../utils/currencies';
import { StorageService } from '../services/storage';
import { CloudflareService } from '../services/cloudflareService';
import { AdMobService } from '../services/admobService';
import { LanguageSelectorModal } from './LanguageSelectorModal';
import { PhoneInputField } from './PhoneInputField';
import { getLanguageByCode } from '../data/languages';
import { COUNTRY_CODES, getCurrencyForCountry, CountryCodeItem, getLocalizedCountryName } from '../data/countryCodes';
import { t, formatNumber } from '../utils/i18n';
import { SetDefaultPageButton } from './SetDefaultPageButton';

interface BusinessProfileScreenProps {
  initialProfile: BusinessProfile;
  onSave: (updatedProfile: BusinessProfile) => void;
  onBack: () => void;
  isInitialOnboarding?: boolean;
  onSkipOnboarding?: () => void;
}

export const BusinessProfileScreen: React.FC<BusinessProfileScreenProps> = ({
  initialProfile,
  onSave,
  onBack,
  isInitialOnboarding = false,
  onSkipOnboarding,
}) => {
  const [profile, setProfile] = useState<BusinessProfile>(initialProfile);
  const [savedToast, setSavedToast] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const sigFileInputRef = useRef<HTMLInputElement>(null);

  // Signature drawing state
  const [isDrawingOpen, setIsDrawingOpen] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawingRef = useRef(false);

  // Country modal & search state
  const [isCountryModalOpen, setIsCountryModalOpen] = useState(false);
  const [countrySearchQuery, setCountrySearchQuery] = useState('');
  const [currencyAutoNotice, setCurrencyAutoNotice] = useState<string | null>(null);

  // Currency modal & search state
  const [isCurrencyModalOpen, setIsCurrencyModalOpen] = useState(false);
  const [currencySearchQuery, setCurrencySearchQuery] = useState('');

  // Language modal state
  const [isLanguageModalOpen, setIsLanguageModalOpen] = useState(false);

  // Business Type modal state
  const [isBusinessTypeModalOpen, setIsBusinessTypeModalOpen] = useState(false);

  const renderBusinessTypeIcon = (id: BusinessTypeId, isSelected = false) => {
    const iconCls = `w-4 h-4 ${
      isSelected ? 'text-white' : 'text-[#0E6A33] dark:text-emerald-400'
    }`;
    switch (id) {
      case 'hotels-restaurant':
        return <UtensilsCrossed className={iconCls} />;
      case 'school':
        return <GraduationCap className={iconCls} />;
      case 'wholesale':
        return <Package className={iconCls} />;
      case 'retail':
        return <ShoppingBag className={iconCls} />;
      case 'supermarkets':
        return <Store className={iconCls} />;
      case 'pharmacy-drug-shop':
        return <Pill className={iconCls} />;
      case 'manufacturing-industrial':
        return <Factory className={iconCls} />;
      case 'services':
        return <Wrench className={iconCls} />;
      case 'transport-logistics':
        return <Truck className={iconCls} />;
      case 'others':
      default:
        return <Briefcase className={iconCls} />;
    }
  };

  const selectedCountryObj =
    COUNTRY_CODES.find(
      (c) =>
        c.name.toLowerCase() === (profile.country || '').toLowerCase() ||
        c.code.toLowerCase() === (profile.country || '').toLowerCase()
    ) || COUNTRY_CODES[0];

  const selectedCurrencyObj = SUPPORTED_CURRENCIES.find((c) => c.code === (profile.currency || 'UGX')) || SUPPORTED_CURRENCIES[0];
  const selectedLanguageObj = getLanguageByCode(profile.language || 'en');

  const filteredCountries = COUNTRY_CODES.filter((c) => {
    const q = countrySearchQuery.trim().toLowerCase();
    if (!q) return true;
    const locName = getLocalizedCountryName(c, profile.language).toLowerCase();
    const dialLoc = formatNumber(c.dialCode, profile.language).toLowerCase();
    return (
      locName.includes(q) ||
      c.name.toLowerCase().includes(q) ||
      c.code.toLowerCase().includes(q) ||
      c.dialCode.toLowerCase().includes(q) ||
      dialLoc.includes(q) ||
      (c.flag && c.flag.includes(q))
    );
  });

  const filteredCurrencies = SUPPORTED_CURRENCIES.filter((c) => {
    const q = currencySearchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      c.code.toLowerCase().includes(q) ||
      c.name.toLowerCase().includes(q) ||
      c.symbol.toLowerCase().includes(q) ||
      (c.flag && c.flag.includes(q))
    );
  });

  const handleSelectCountry = (countryItem: CountryCodeItem) => {
    const autoCurrCode = getCurrencyForCountry(countryItem.code) || getCurrencyForCountry(countryItem.name);
    setProfile((prev) => {
      const updated = {
        ...prev,
        country: countryItem.name,
        countryCode: countryItem.code,
        dialCode: countryItem.dialCode,
      };
      if (autoCurrCode && SUPPORTED_CURRENCIES.some((curr) => curr.code === autoCurrCode)) {
        updated.currency = autoCurrCode;
      }
      return updated;
    });

    if (countryItem.dialCode) {
      StorageService.setDefaultDialCode(countryItem.dialCode);
    }

    setCurrencyAutoNotice(
      `Selected ${countryItem.name}: Currency set to ${autoCurrCode || profile.currency} & country code set to ${countryItem.dialCode} by default`
    );
    setTimeout(() => setCurrencyAutoNotice(null), 5000);
    setIsCountryModalOpen(false);
    setCountrySearchQuery('');
  };

  const handleChange = (field: keyof BusinessProfile, value: string) => {
    setProfile((prev) => ({ ...prev, [field]: value }));
  };

  // Setup canvas when drawing pad is opened
  useEffect(() => {
    if (!isDrawingOpen || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Retina display scaling
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    ctx.strokeStyle = '#0f172a'; // dark navy / ink black
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Clear background (transparent PNG)
    ctx.clearRect(0, 0, rect.width, rect.height);
    setHasDrawn(false);
  }, [isDrawingOpen]);

  // Coordinate helper for both touch and mouse
  const getCanvasPos = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    if ('touches' in e && e.touches.length > 0) {
      return {
        x: e.touches[0].clientX - rect.left,
        y: e.touches[0].clientY - rect.top,
      };
    } else if ('clientX' in e) {
      return {
        x: (e as React.MouseEvent).clientX - rect.left,
        y: (e as React.MouseEvent).clientY - rect.top,
      };
    }
    return { x: 0, y: 0 };
  };

  const handleStartDraw = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    if ('touches' in e) {
      e.stopPropagation();
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    isDrawingRef.current = true;
    setHasDrawn(true);
    const { x, y } = getCanvasPos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const handleDraw = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    if (!isDrawingRef.current) return;
    if ('touches' in e) {
      e.stopPropagation();
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { x, y } = getCanvasPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handleStopDraw = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
  };

  const handleClearSignatureCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);
    setHasDrawn(false);
  };

  const handleSaveDrawnSignature = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasDrawn) return;
    const dataUrl = canvas.toDataURL('image/png');
    handleChange('signature', dataUrl);
    setIsDrawingOpen(false);
  };

  const handleSignatureUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        const maxW = 400;
        const maxH = 160;
        let w = img.width;
        let h = img.height;
        if (w > maxW || h > maxH) {
          const ratio = Math.min(maxW / w, maxH / h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = c.toDataURL('image/png');
          handleChange('signature', dataUrl);
        }
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveSignature = () => {
    setProfile((prev) => ({ ...prev, signature: undefined }));
    if (sigFileInputRef.current) {
      sigFileInputRef.current.value = '';
    }
    StorageService.saveProfile({ ...profile, signature: undefined });
  };

  // Image upload and client-side compression to avoid storage limits
  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        // Canvas compression to max 300x300
        const canvas = document.createElement('canvas');
        const maxDim = 300;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > maxDim) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          }
        } else {
          if (height > maxDim) {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
          handleChange('logo', dataUrl);
          // Upload to Cloudflare R2 first
          CloudflareService.uploadFile({
            data: dataUrl,
            filename: `logo_${Date.now()}.jpg`,
            mimeType: 'image/jpeg',
            folder: 'photos',
          }).then((res) => {
            if (res.success && res.url) {
              handleChange('logo', res.url);
            }
          }).catch(() => {});
        }
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveLogo = () => {
    const prevLogo = profile.logo;
    setProfile((prev) => ({ ...prev, logo: undefined }));
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    if (prevLogo) {
      CloudflareService.deleteFile(prevLogo).catch(() => {});
    }
    const userEmail = StorageService.getAuthenticatedEmail();
    if (userEmail) {
      CloudflareService.deleteFile(`users/${userEmail}/photos/logo.webp`).catch(() => {});
      CloudflareService.deleteFile(`users/${encodeURIComponent(userEmail)}/photos/logo.webp`).catch(() => {});
    }
    StorageService.saveProfile({ ...profile, logo: undefined });
    CloudflareService.syncAllToCloudflare().catch(() => {});
  };

  const [validationError, setValidationError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async () => {
    if (!profile.name || !profile.name.trim()) {
      setValidationError('Please enter your Business / Shop Name before saving.');
      const nameInput = document.getElementById('input-profile-name');
      if (nameInput) {
        nameInput.focus();
        nameInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return;
    }
    setValidationError(null);
    setIsSaving(true);
    try {
      const cleanedProfile = { ...profile } as BusinessProfile & Record<string, unknown>;
      delete cleanedProfile.accentColor;
      delete cleanedProfile.headerBgColor;
      delete cleanedProfile.headerTextColor;
      delete cleanedProfile.totalBgColor;
      delete cleanedProfile.totalTextColor;
      delete cleanedProfile.paperBgColor;
      delete cleanedProfile.receiptTextColor;
      delete cleanedProfile.metaTextColor;
      delete cleanedProfile.paymentTextColor;
      delete cleanedProfile.footerTextColor;

      StorageService.setInitialProfileSetupDone(true);
      StorageService.saveProfile(cleanedProfile);
      onSave(cleanedProfile);
      setSavedToast(true);
      AdMobService.showInterstitial('profile_saved');
      setTimeout(() => {
        setSavedToast(false);
        if (isInitialOnboarding && onSkipOnboarding) {
          onSkipOnboarding();
        } else if (onBack) {
          onBack();
        }
      }, 1000);
    } catch (err) {
      console.error('Error saving business profile:', err);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-4 pb-28 animate-fadeIn max-w-2xl mx-auto">
      {/* Toast Alert */}
      {savedToast && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 pointer-events-none z-[99999] flex items-center justify-center p-4">
          <div className="pointer-events-auto max-w-sm sm:max-w-md w-auto px-5 py-3.5 rounded-2xl bg-slate-900/95 dark:bg-slate-950/95 text-white text-xs sm:text-sm font-bold shadow-2xl border border-emerald-500/40 flex items-center gap-3 backdrop-blur-md animate-bounce">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/30">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <span className="leading-snug">Your business profile has been saved successfully!</span>
          </div>
        </div>,
        document.body
      )}

      {/* Validation Error Alert */}
      {validationError && (
        <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2.5 shadow-xs animate-shake">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
          <span>{validationError}</span>
        </div>
      )}

      {/* Onboarding Welcome Card */}
      {isInitialOnboarding && (
        <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 text-white shadow-md space-y-2.5 animate-fadeIn border border-emerald-400/30">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-white/20 backdrop-blur-md flex items-center justify-center shrink-0">
                <Store className="w-5 h-5 text-white" />
              </div>
              <div>
                <h2 className="text-sm font-black tracking-wide">{t('welcome_to_brivu', profile.language) || 'Welcome to Brivu!'}</h2>
                <p className="text-[11px] text-emerald-100 font-medium">{t('setup_business_details', profile.language) || 'Set Up Your Business Details'}</p>
              </div>
            </div>
            {onSkipOnboarding && (
              <button
                type="button"
                id="btn-skip-onboarding-top"
                onClick={onSkipOnboarding}
                className="px-3 py-1.5 rounded-xl bg-white/20 hover:bg-white/30 text-white text-xs font-bold backdrop-blur-md transition active:scale-95 flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <span>{t('skip_for_now', profile.language) || 'Skip for Now'}</span>
              </button>
            )}
          </div>
          <p className="text-[11px] text-emerald-50 leading-relaxed pt-2 border-t border-white/20">
            {t('onboarding_desc', profile.language) || 'Please enter your business details below (Business Name, Phone, Address, Logo, Currency). These details will be printed on all your receipts, invoices, and hosted QR pages.'}
          </p>
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between">
        <button
          id="btn-profile-back"
          onClick={() => {
            if (isInitialOnboarding && onSkipOnboarding) {
              onSkipOnboarding();
            } else {
              onBack();
            }
          }}
          className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white p-1 rounded-lg cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{isInitialOnboarding ? (t('skip_for_now', profile.language) || 'Skip for Now') : (t('back', profile.language) || 'Back')}</span>
        </button>

        <h1 className="text-base font-bold text-slate-900 dark:text-white truncate">
          {t('business_profile', profile.language) || 'Business Profile'}
        </h1>

        <div className="flex items-center gap-1.5 shrink-0">
          {!isInitialOnboarding && (
            <SetDefaultPageButton
              compact
              config={{
                screen: 'profile',
                label: 'Business Profile',
              }}
            />
          )}
          <button
            id="btn-profile-save-top"
            onClick={handleSave}
            className="px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 active:scale-95 transition cursor-pointer"
          >
            {isInitialOnboarding ? (t('save_and_continue', profile.language) || 'Save & Continue') : (t('save', profile.language) || 'Save')}
          </button>
        </div>
      </div>

      {/* Main Profile Form Card */}
      <div className="bg-white dark:bg-slate-800/90 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
        {/* Business Logo Upload */}
        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
            {t('business_logo_label', profile.language) || 'Business Logo (Appears on all receipts & PDFs)'}
          </label>

          <div className="flex items-center gap-4">
            <div className="w-20 h-20 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 flex items-center justify-center overflow-hidden shrink-0 relative">
              {profile.logo ? (
                <img
                  src={profile.logo}
                  alt="Business Logo"
                  className="w-full h-full object-contain"
                />
              ) : (
                <ImageIcon className="w-7 h-7 text-slate-400" />
              )}
            </div>

            <div className="space-y-1.5 flex-1">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleLogoUpload}
                className="hidden"
                id="upload-business-logo"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 transition active:scale-95"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{profile.logo ? (t('change_logo', profile.language) || 'Change Logo') : (t('upload_logo', profile.language) || 'Upload Logo')}</span>
                </button>

                {profile.logo && (
                  <button
                    type="button"
                    onClick={handleRemoveLogo}
                    className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl transition"
                    title="Remove Logo"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
              <p className="text-[11px] text-slate-400">
                Recommended: Square image (PNG or JPG). Resized automatically.
              </p>
            </div>
          </div>
        </div>

        {/* Business Signature Section (Automatic on PDF) */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-700/60">
          <div className="flex items-center justify-between mb-2">
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
              <PenTool className="w-3.5 h-3.5 text-emerald-500" />
              <span>{t('authorized_signature_label', profile.language) || 'Authorized Signature (Auto-added to Receipt PDFs)'}</span>
            </label>
            {profile.signature && !isDrawingOpen && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 rounded-full border border-emerald-200/50 dark:border-emerald-800/50">
                <Sparkles className="w-3 h-3" />
                {t('active_on_receipts', profile.language) || 'Active on Receipts'}
              </span>
            )}
          </div>

          <input
            ref={sigFileInputRef}
            type="file"
            accept="image/*"
            onChange={handleSignatureUpload}
            className="hidden"
            id="upload-business-signature"
          />

          {/* If drawing mode is OPEN: Interactive Canvas Pad */}
          {isDrawingOpen ? (
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-emerald-500/50 dark:border-emerald-500/40 shadow-inner space-y-2.5 animate-fadeIn">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <PenTool className="w-3.5 h-3.5 text-emerald-500" />
                  Draw Signature with Finger or Mouse
                </span>
                <span className="text-[10px] text-slate-400">Smooth ink • Transparent background</span>
              </div>

              {/* Drawing Surface */}
              <div className="relative w-full h-36 bg-white rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden shadow-xs cursor-crosshair touch-none select-none">
                {/* Subtle Signature Baseline Guide */}
                <div className="absolute bottom-7 left-6 right-6 border-b border-dashed border-slate-300 pointer-events-none flex justify-between items-end pb-0.5">
                  <span className="text-[9px] text-slate-300 font-sans tracking-wide">Sign above line</span>
                  <span className="text-[9px] text-slate-300 font-sans">✕</span>
                </div>

                <canvas
                  ref={canvasRef}
                  onMouseDown={handleStartDraw}
                  onMouseMove={handleDraw}
                  onMouseUp={handleStopDraw}
                  onMouseLeave={handleStopDraw}
                  onTouchStart={handleStartDraw}
                  onTouchMove={handleDraw}
                  onTouchEnd={handleStopDraw}
                  onTouchCancel={handleStopDraw}
                  className="w-full h-full block"
                />
              </div>

              {/* Action Toolbar */}
              <div className="flex items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleClearSignatureCanvas}
                    className="px-3 py-1.5 rounded-xl bg-slate-200/80 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold flex items-center gap-1.5 transition active:scale-95"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Clear</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsDrawingOpen(false)}
                    className="px-3 py-1.5 rounded-xl text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 text-xs font-semibold transition"
                  >
                    Cancel
                  </button>
                </div>

                <button
                  type="button"
                  id="btn-save-drawn-signature"
                  disabled={!hasDrawn}
                  onClick={handleSaveDrawnSignature}
                  className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:pointer-events-none text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition active:scale-95"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Use This Signature</span>
                </button>
              </div>
            </div>
          ) : profile.signature ? (
            /* If signature EXISTS: Show Saved Preview & Controls */
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700/80 flex flex-col sm:flex-row items-center gap-4">
              <div className="w-full sm:w-56 h-20 bg-white rounded-xl border border-slate-200 dark:border-slate-700 p-2 flex flex-col items-center justify-center relative shadow-xs">
                <img
                  src={profile.signature}
                  alt="Saved Signature"
                  className="max-h-12 w-auto max-w-full object-contain"
                />
                <div className="w-28 border-b border-slate-300 my-0.5" />
                <span className="text-[8px] font-sans text-slate-400 font-semibold uppercase tracking-wider">
                  Authorized Sign
                </span>
              </div>

              <div className="flex-1 space-y-2 text-center sm:text-left w-full">
                <div className="text-[11px] text-slate-500">
                  This signature will be automatically placed on every receipt PDF and print layout.
                </div>
                <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
                  <button
                    type="button"
                    id="btn-profile-redraw-sig"
                    onClick={() => setIsDrawingOpen(true)}
                    className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 border border-emerald-200 dark:border-emerald-800/50 text-xs font-bold flex items-center gap-1.5 transition active:scale-95"
                  >
                    <PenTool className="w-3.5 h-3.5" />
                    <span>Redraw Signature</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => sigFileInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition active:scale-95"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Image</span>
                  </button>

                  <button
                    type="button"
                    id="btn-profile-remove-sig"
                    onClick={handleRemoveSignature}
                    className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl transition"
                    title="Remove Signature"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* If NO signature yet: Prominent Call-to-action */
            <div className="p-4 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <PenTool className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    No Signature Saved Yet
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Draw your signature once to have it automatically stamped on all receipt PDFs.
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  id="btn-profile-open-sig-pad"
                  onClick={() => setIsDrawingOpen(true)}
                  className="flex-1 sm:flex-initial px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition active:scale-95"
                >
                  <PenTool className="w-3.5 h-3.5" />
                  <span>Draw Signature</span>
                </button>

                <button
                  type="button"
                  onClick={() => sigFileInputRef.current?.click()}
                  className="px-3 py-2 rounded-xl bg-slate-200/80 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition active:scale-95"
                  title="Upload transparent PNG / JPEG of your signature"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Business Type Selector (Opens list on click) */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-700/60">
          <button
            id="btn-open-business-type-modal"
            type="button"
            onClick={() => setIsBusinessTypeModalOpen(true)}
            className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-emerald-500 transition flex items-center justify-between gap-2 cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 flex items-center justify-center shrink-0">
                {profile.businessType ? (
                  renderBusinessTypeIcon(profile.businessType, false)
                ) : (
                  <Building2 className="w-4 h-4 text-[#0E6A33] dark:text-emerald-400" />
                )}
              </div>
              <div className="text-left min-w-0">
                <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Business Type
                </div>
                {profile.businessType && (
                  <div className="text-[11px] font-bold text-[#0E6A33] dark:text-emerald-400 truncate">
                    {getBusinessTypeConfig(profile.businessType).label}
                  </div>
                )}
              </div>
            </div>
            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
          </button>

          {profile.businessType === 'hotels-restaurant' && (
            <div className="mt-2.5 p-3 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-800/60 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 uppercase tracking-wider">
                  Hospitality Venue Focus
                </span>
                <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                  Customizes Guests module
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {HOSPITALITY_VENUES.map((venue) => {
                  const activeVenue = resolveHospitalityVenueType(profile);
                  const isActive = activeVenue === venue.id;
                  return (
                    <button
                      key={venue.id}
                      type="button"
                      onClick={() =>
                        setProfile((prev) => ({
                          ...prev,
                          hospitalityVenueType: venue.id,
                        }))
                      }
                      className={`px-2.5 py-2 rounded-xl border text-left transition flex items-center gap-1.5 cursor-pointer ${
                        isActive
                          ? 'bg-[#0E6A33] border-[#0E6A33] text-white shadow-xs'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-400'
                      }`}
                    >
                      {venue.id === 'hotel' ? (
                        <BedDouble className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-white' : 'text-emerald-600 dark:text-emerald-400'}`} />
                      ) : venue.id === 'restaurant' ? (
                        <UtensilsCrossed className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-white' : 'text-amber-600 dark:text-amber-400'}`} />
                      ) : (
                        <Wine className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-white' : 'text-violet-600 dark:text-violet-400'}`} />
                      )}
                      <span className="text-[11px] font-bold truncate">{venue.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Business Name (Shown on regular profile screen, hidden during step 2 onboarding as it was set in step 1) */}
        {!isInitialOnboarding && (
          <div>
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              <Store className="w-3.5 h-3.5 text-slate-400" />
              <span>{t('business_shop_name', profile.language) || 'Business / Shop Name *'}</span>
            </label>
            <input
              id="input-profile-name"
              type="text"
              value={profile.name}
              onChange={(e) => handleChange('name', e.target.value)}
              placeholder="e.g. Kampala Fresh Mart, Elite Boutique"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
            />
          </div>
        )}

        {/* Business Description / What We Deal In */}
        <div>
          <label className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
            <span className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
              <span>{t('business_details_desc', profile.language) || 'Business Details & Description / What We Deal In'}</span>
            </span>
            <span className="text-[10px] text-slate-400 font-normal">Appears on receipts & PDFs</span>
          </label>
          <textarea
            id="input-profile-description"
            rows={2}
            value={profile.description || ''}
            onChange={(e) => handleChange('description', e.target.value)}
            placeholder="e.g. We deal in all types of clothes, footwear, textiles & fashion accessories"
            className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden resize-none leading-relaxed"
          />
          <p className="text-[11px] text-slate-400 mt-1">
            State your specialties or products (e.g. "Dealers in all types of men & women clothes", "Wholesale & Retail General Merchandise", "Phone repair & electronics").
          </p>
        </div>

        {/* Phone & WhatsApp */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <PhoneInputField
            id="input-profile-phone"
            label={t('phone_number', profile.language) || 'Phone Number'}
            required
            value={profile.phone}
            defaultCountryCode={selectedCountryObj?.dialCode || profile.dialCode || StorageService.getDefaultDialCode()}
            onChange={(val) => handleChange('phone', val)}
            placeholder="700 123 456"
          />

          <PhoneInputField
            id="input-profile-whatsapp"
            label={t('whatsapp_number', profile.language) || 'WhatsApp Number'}
            icon={MessageSquare}
            value={profile.whatsapp || ''}
            defaultCountryCode={selectedCountryObj?.dialCode || profile.dialCode || StorageService.getDefaultDialCode()}
            onChange={(val) => handleChange('whatsapp', val)}
            placeholder="700 123 456"
          />
        </div>

        {/* Email */}
        <div>
          <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
            <Mail className="w-3.5 h-3.5 text-slate-400" />
            <span>{t('email_address', profile.language) || 'Email Address'}</span>
          </label>
          <input
            id="input-profile-email"
            type="email"
            value={profile.email || ''}
            onChange={(e) => handleChange('email', e.target.value)}
            placeholder="e.g. contact@yourbusiness.com"
            className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
          />
        </div>

        {/* Physical Address */}
        <div>
          <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
            <MapPin className="w-3.5 h-3.5 text-slate-400" />
            <span>{t('physical_address', profile.language) || 'Physical Address *'}</span>
          </label>
          <input
            id="input-profile-address"
            type="text"
            value={profile.address}
            onChange={(e) => handleChange('address', e.target.value)}
            placeholder="e.g. Plot 14 Kampala Road, Shop #3"
            className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
          />
        </div>

        {/* Tax / VAT Number & Website */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              <FileCheck className="w-3.5 h-3.5 text-slate-400" />
              <span>{t('tax_tin_vat_number', profile.language) || 'Tax / TIN / VAT Number (Optional)'}</span>
            </label>
            <input
              id="input-profile-tax"
              type="text"
              value={profile.taxNumber || ''}
              onChange={(e) => handleChange('taxNumber', e.target.value)}
              placeholder="e.g. TIN-10492837"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
            />
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              <Globe className="w-3.5 h-3.5 text-slate-400" />
              <span>{t('website_social', profile.language) || 'Website / Social (Optional)'}</span>
            </label>
            <input
              id="input-profile-website"
              type="text"
              value={profile.website || ''}
              onChange={(e) => handleChange('website', e.target.value)}
              placeholder="e.g. www.mybusiness.ug"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
            />
          </div>
        </div>

        {/* Hide Country, Currency, and Language during initial onboarding step 2 (as they are chosen in step 1), but keep them on regular Business Profile page */}
        {!isInitialOnboarding && (
          <>
            {/* Business Country Selection */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-700/60">
              <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                <Globe className="w-3.5 h-3.5 text-emerald-500" />
                <span>{t('country_select', profile.language) || 'Business Country'}</span>
              </label>
              <button
                id="btn-open-country-modal"
                type="button"
                onClick={() => setIsCountryModalOpen(true)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white hover:border-emerald-500 transition flex items-center justify-between gap-2 cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-xl leading-none shrink-0" aria-hidden="true">
                    {selectedCountryObj.flag}
                  </span>
                  <span className="truncate font-extrabold text-slate-900 dark:text-white">
                    {profile.country || selectedCountryObj.name}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono text-[10px] shrink-0">
                    {selectedCountryObj.dialCode}
                  </span>
                </div>
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
              <p className="text-[11px] text-slate-400 mt-1">
                {t('country_desc', profile.language) || 'Selecting your country automatically configures your default currency.'}
              </p>
              {currencyAutoNotice && (
                <div className="mt-2 p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5 animate-fadeIn">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>{currencyAutoNotice}</span>
                </div>
              )}
            </div>

            {/* Default Currency */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-700/60">
              <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                <Coins className="w-3.5 h-3.5 text-amber-500" />
                <span>Default Currency</span>
              </label>
              <button
                id="btn-open-currency-modal"
                type="button"
                onClick={() => setIsCurrencyModalOpen(true)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white hover:border-emerald-500 transition flex items-center justify-between gap-2 cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-xl leading-none shrink-0" aria-hidden="true">
                    {selectedCurrencyObj.flag || getCurrencyFlag(selectedCurrencyObj.code)}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 font-mono font-extrabold text-[11px] shrink-0">
                    {selectedCurrencyObj.code}
                  </span>
                  <span className="truncate">
                    {selectedCurrencyObj.name} ({selectedCurrencyObj.symbol})
                  </span>
                </div>
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
              <p className="text-[11px] text-slate-400 mt-1">
                All prices and totals on receipts and PDFs will be formatted in this currency.
              </p>
            </div>

            {/* App & Business Language */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-700/60">
              <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                <Globe className="w-3.5 h-3.5 text-indigo-500" />
                <span>Business & App Language</span>
              </label>
              <button
                id="btn-open-language-modal"
                type="button"
                onClick={() => setIsLanguageModalOpen(true)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white hover:border-indigo-500 transition flex items-center justify-between gap-2 cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-xl leading-none shrink-0">{selectedLanguageObj.flag}</span>
                  <div className="flex items-center gap-1.5 min-w-0 truncate">
                    <span className="font-extrabold text-slate-900 dark:text-white">{selectedLanguageObj.name}</span>
                    <span className="text-[11px] font-semibold text-slate-400 truncate">({selectedLanguageObj.nativeName})</span>
                  </div>
                </div>
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
              <p className="text-[11px] text-slate-400 mt-1">
                Select your preferred international language for receipts, business details and menus.
              </p>
            </div>
          </>
        )}
      </div>

      {/* Save Button */}
      <button
        id="btn-profile-save-bottom"
        type="button"
        onClick={handleSave}
        className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md active:scale-[0.99] transition flex items-center justify-center gap-2 cursor-pointer"
      >
        <Check className="w-4 h-4" />
        <span>{isInitialOnboarding ? 'Save & Continue to App' : t('save_business_profile', profile.language)}</span>
      </button>

      {/* Skip for Now Button (Onboarding) */}
      {isInitialOnboarding && onSkipOnboarding && (
        <button
          id="btn-skip-onboarding-bottom"
          type="button"
          onClick={onSkipOnboarding}
          className="w-full py-3.5 rounded-2xl bg-slate-200/90 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs shadow-xs active:scale-[0.99] transition flex items-center justify-center gap-2 border border-slate-300/70 dark:border-slate-700 cursor-pointer"
        >
          <span>Skip for Now & Continue to App</span>
        </button>
      )}

      {/* Compact Country Picker Modal */}
      {isCountryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full h-[88vh] max-h-[88vh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            {/* Modal Header */}
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <Globe className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-extrabold text-slate-900 dark:text-white uppercase tracking-wider">
                    {t('select_country_modal_title', profile.language) || 'Select Business Country'}
                  </h3>
                  <span className="text-[11px] text-slate-400 font-medium">
                    Currency will update automatically according to your country
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsCountryModalOpen(false);
                  setCountrySearchQuery('');
                }}
                className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center hover:bg-slate-200 dark:hover:bg-slate-700 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Search Bar */}
            <div className="p-3 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-950/40 shrink-0">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder={t('search_country_placeholder', profile.language) || 'Search country by name, code or flag...'}
                  value={countrySearchQuery}
                  onChange={(e) => setCountrySearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                  autoFocus
                />
              </div>
            </div>

            {/* Scrollable Country Options */}
            <div className="p-2 flex-1 overflow-y-auto space-y-1">
              {filteredCountries.map((c) => {
                const isSelected = (profile.country || 'Uganda').toLowerCase() === c.name.toLowerCase() || (profile.country || '').toLowerCase() === c.code.toLowerCase();
                const matchedCurrency = getCurrencyForCountry(c.code) || getCurrencyForCountry(c.name);

                return (
                  <button
                    key={c.code + c.name}
                    type="button"
                    onClick={() => handleSelectCountry(c)}
                    className={`w-full text-left p-2.5 rounded-xl transition flex items-center justify-between gap-2.5 text-xs ${
                      isSelected
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 font-bold'
                        : 'hover:bg-slate-100 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300 font-medium'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-2xl leading-none shrink-0" aria-hidden="true">
                        {c.flag}
                      </span>
                      <div className="min-w-0 truncate">
                        <div className="truncate text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <span>{getLocalizedCountryName(c, profile.language)}</span>
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          {formatNumber(c.dialCode, profile.language)} • Auto Currency: {matchedCurrency || 'UGX'}
                        </div>
                      </div>
                    </div>

                    {isSelected && (
                      <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    )}
                  </button>
                );
              })}

              {filteredCountries.length === 0 && (
                <div className="py-6 text-center text-xs text-slate-400 italic">
                  No country matching "{countrySearchQuery}"
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Compact Currency Picker Modal */}
      {isCurrencyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full h-[88vh] max-h-[88vh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            {/* Modal Header */}
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <Coins className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-extrabold text-slate-900 dark:text-white uppercase tracking-wider">
                    Select Currency
                  </h3>
                  <span className="text-[11px] text-slate-400 font-medium">
                    Search and pick your business currency
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsCurrencyModalOpen(false);
                  setCurrencySearchQuery('');
                }}
                className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center hover:bg-slate-200 dark:hover:bg-slate-700 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Search Bar */}
            <div className="p-3 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-950/40 shrink-0">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search code, e.g. USD, EUR, UGX..."
                  value={currencySearchQuery}
                  onChange={(e) => setCurrencySearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                  autoFocus
                />
              </div>
            </div>

            {/* Scrollable Currency Options (Tall List) */}
            <div className="p-2 flex-1 overflow-y-auto space-y-1">
              {filteredCurrencies.map((c) => {
                const isSelected = profile.currency === c.code;
                return (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => {
                      handleChange('currency', c.code);
                      setIsCurrencyModalOpen(false);
                      setCurrencySearchQuery('');
                    }}
                    className={`w-full text-left p-2 rounded-xl transition flex items-center justify-between gap-2.5 text-xs ${
                      isSelected
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 font-bold'
                        : 'hover:bg-slate-100 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300 font-medium'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-xl leading-none shrink-0" aria-hidden="true">
                        {c.flag || getCurrencyFlag(c.code)}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-200/60 dark:bg-slate-800 font-mono font-bold text-[10px] text-slate-700 dark:text-slate-300 shrink-0">
                        {c.code}
                      </span>
                      <span className="truncate text-xs">
                        {c.name}
                      </span>
                      <span className="text-slate-400 dark:text-slate-500 font-mono text-xs shrink-0">
                        ({c.symbol})
                      </span>
                    </div>

                    {isSelected && (
                      <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    )}
                  </button>
                );
              })}

              {filteredCurrencies.length === 0 && (
                <div className="py-6 text-center text-xs text-slate-400 italic">
                  No currency matching "{currencySearchQuery}"
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Business Type Picker Modal */}
      {isBusinessTypeModalOpen && typeof document !== 'undefined' && createPortal(
        <div
          onClick={() => setIsBusinessTypeModalOpen(false)}
          className="fixed inset-0 z-[9990] flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full max-h-[85vh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden"
          >
            {/* Modal Header */}
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-[#0E6A33] dark:text-emerald-400 flex items-center justify-center">
                  <Building2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-extrabold text-slate-900 dark:text-white uppercase tracking-wider">
                    Business Type
                  </h3>
                  <span className="text-[11px] text-slate-400 font-medium">
                    Choose your business type to customize the app
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsBusinessTypeModalOpen(false)}
                className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Business Type Options */}
            <div className="p-3 flex-1 overflow-y-auto space-y-2">
              {BUSINESS_TYPE_LIST.map((bt) => {
                const isSelected = profile.businessType === bt.id;
                return (
                  <button
                    key={bt.id}
                    id={`btn-business-type-${bt.id}`}
                    type="button"
                    onClick={() => {
                      handleChange('businessType', bt.id);
                      setIsBusinessTypeModalOpen(false);
                    }}
                    className={`w-full text-left p-3 rounded-xl border transition flex items-center justify-between gap-2.5 min-h-[56px] cursor-pointer active:scale-[0.99] ${
                      isSelected
                        ? 'bg-[#EAF6EC] dark:bg-emerald-950/70 border-[#0E6A33] dark:border-emerald-500 shadow-2xs'
                        : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700/80 hover:border-emerald-400 dark:hover:border-emerald-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                          isSelected
                            ? 'bg-[#0E6A33] text-white'
                            : 'bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700'
                        }`}
                      >
                        {renderBusinessTypeIcon(bt.id, isSelected)}
                      </div>
                      <div className="min-w-0">
                        <div
                          className={`text-xs font-extrabold truncate ${
                            isSelected
                              ? 'text-[#0B592B] dark:text-emerald-200'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {bt.label}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {bt.shortDesc}
                        </div>
                      </div>
                    </div>
                    {isSelected && (
                      <div className="w-5 h-5 rounded-full bg-[#0E6A33] text-white flex items-center justify-center shrink-0">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Language Selector Modal */}
      <LanguageSelectorModal
        isOpen={isLanguageModalOpen}
        currentLanguageCode={profile.language || 'en'}
        onSelectLanguage={(lang) => {
          const updated = { ...profile, language: lang.code };
          setProfile(updated);
          StorageService.saveProfile(updated);
          onSave(updated);
          window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
          setIsLanguageModalOpen(false);
        }}
        onClose={() => setIsLanguageModalOpen(false)}
      />
    </div>
  );
};
