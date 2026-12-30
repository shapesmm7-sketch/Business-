import React, { useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  Check,
  Factory,
  GraduationCap,
  Package,
  Pill,
  ShieldCheck,
  ShoppingBag,
  Store,
  Truck,
  UtensilsCrossed,
  Wrench,
} from 'lucide-react';
import { BusinessProfile, BusinessTypeId } from '../types';
import { BUSINESS_TYPE_LIST, normalizeBusinessTypeId } from '../utils/businessTypeConfig';
import { StorageService } from '../services/storage';

interface OnboardingBusinessTypeScreenProps {
  initialProfile: BusinessProfile;
  onNext: (updatedProfile: BusinessProfile) => void;
}

const renderBusinessTypeIcon = (id: BusinessTypeId, isSelected: boolean) => {
  const iconCls = `w-5 h-5 ${
    isSelected ? 'text-white' : 'text-emerald-700 dark:text-emerald-400'
  }`;
  switch (id) {
    case 'hotels-restaurant':
      return <UtensilsCrossed className={iconCls} />;
    case 'school':
      return <GraduationCap className={iconCls} />;
    case 'wholesale-retail':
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

export const OnboardingBusinessTypeScreen: React.FC<OnboardingBusinessTypeScreenProps> = ({
  initialProfile,
  onNext,
}) => {
  const [selectedType, setSelectedType] = useState<BusinessTypeId | undefined>(
    normalizeBusinessTypeId(initialProfile.businessType)
  );
  const [selectionError, setSelectionError] = useState<string | null>(null);

  const isSelectedValid = Boolean(
    selectedType && BUSINESS_TYPE_LIST.some((item) => item.id === selectedType)
  );

  const handleContinue = () => {
    if (!selectedType || !isSelectedValid) {
      setSelectionError('Please choose your business type before continuing.');
      return;
    }
    setSelectionError(null);
    const updated: BusinessProfile = {
      ...initialProfile,
      businessType: selectedType,
    };
    StorageService.saveProfile(updated);
    StorageService.setInitialBusinessTypeDone(true);
    window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
    onNext(updated);
  };

  return (
    <div className="space-y-5 pb-28 animate-fadeIn max-w-2xl mx-auto">
      {/* Header Banner */}
      <div className="p-5 rounded-3xl bg-gradient-to-br from-emerald-600 via-teal-600 to-emerald-700 text-white shadow-xl space-y-3 relative overflow-hidden border border-emerald-400/30">
        <div className="flex items-center justify-between">
          <span className="px-3 py-1 rounded-full bg-white/20 text-white text-[11px] font-black uppercase tracking-wider backdrop-blur-md border border-white/20">
            Step 1 of 3: Choose Business Type
          </span>
          <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center backdrop-blur-md">
            <Briefcase className="w-4 h-4 text-white" />
          </div>
        </div>

        <h1 className="text-xl sm:text-2xl font-black tracking-tight leading-snug">
          What Type of Business Do You Run?
        </h1>

        <p className="text-xs sm:text-sm text-emerald-100 font-medium leading-relaxed">
          Select your business category so Briivu tailors your stock, sales, QR tools, and workflows automatically.
        </p>

        <div className="pt-2 flex items-center gap-2 text-[11px] text-emerald-200 font-semibold border-t border-white/20">
          <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" />
          <span>Compulsory first step • Select one business type to continue</span>
        </div>
      </div>

      {/* Business Types Grid */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 shadow-md space-y-3">
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
            Select Business Type *
          </span>
          {isSelectedValid ? (
            <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
              <Check className="w-3.5 h-3.5 stroke-[3]" />
              <span>Selected</span>
            </span>
          ) : (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-400">
              Required
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {BUSINESS_TYPE_LIST.map((bt) => {
            const isSelected = selectedType === bt.id;
            return (
              <button
                key={bt.id}
                type="button"
                id={`btn-onboarding-bt-${bt.id}`}
                onClick={() => {
                  setSelectedType(bt.id);
                  setSelectionError(null);
                }}
                className={`w-full text-left p-3.5 rounded-2xl border-2 transition flex items-center gap-3 cursor-pointer active:scale-[0.99] min-h-[64px] ${
                  isSelected
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-600 dark:border-emerald-500 shadow-sm'
                    : 'bg-slate-50/70 dark:bg-slate-800/60 border-slate-200 dark:border-slate-800 hover:border-emerald-400 dark:hover:border-emerald-600'
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition ${
                    isSelected
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-emerald-100/90 dark:bg-emerald-950/80'
                  }`}
                >
                  {renderBusinessTypeIcon(bt.id, isSelected)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs sm:text-sm font-black text-slate-900 dark:text-white leading-tight truncate">
                    {bt.label}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug line-clamp-2 mt-0.5">
                    {bt.shortDesc}
                  </div>
                </div>
                {isSelected && (
                  <div className="w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {selectionError && (
          <p className="text-xs font-bold text-rose-500 px-1 pt-1">{selectionError}</p>
        )}
      </div>

      {/* Continue Button */}
      <button
        id="btn-onboarding-bt-next"
        type="button"
        disabled={!isSelectedValid}
        onClick={handleContinue}
        className={`w-full py-4 rounded-2xl font-black text-base transition flex items-center justify-center gap-2 ${
          isSelectedValid
            ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer shadow-xl active:scale-[0.99] border border-emerald-500/40'
            : 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed opacity-75 border border-slate-300/50 dark:border-slate-700/50'
        }`}
      >
        <span>Next: Business Name &amp; Country</span>
        <ArrowRight className="w-5 h-5 stroke-[2.5]" />
      </button>

      {/* Minimal Legal Links for First-Time Visitors & OAuth Verification */}
      <footer className="pt-1 flex items-center justify-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        <a
          href="https://briivu.com/privacypolicy"
          onClick={(e) => {
            e.preventDefault();
            window.history.pushState({}, '', '/privacypolicy');
            window.dispatchEvent(new PopStateEvent('popstate'));
          }}
          className="font-medium hover:text-emerald-700 dark:hover:text-emerald-400 underline underline-offset-2"
        >
          Privacy Policy
        </a>
        <span aria-hidden="true">&middot;</span>
        <a
          href="https://briivu.com/termsofuse"
          onClick={(e) => {
            e.preventDefault();
            window.history.pushState({}, '', '/termsofuse');
            window.dispatchEvent(new PopStateEvent('popstate'));
          }}
          className="font-medium hover:text-emerald-700 dark:hover:text-emerald-400 underline underline-offset-2"
        >
          Terms of Use
        </a>
      </footer>
    </div>
  );
};
