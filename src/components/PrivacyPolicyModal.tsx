import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  X,
  Lock,
  Cloud,
  FileCheck,
  Check,
  Crown,
  HardDrive,
  FileText,
  Scale,
  Building2,
  Printer,
  QrCode,
  Layers,
  ExternalLink,
  ArrowLeft,
  Share2,
} from 'lucide-react';

export type LegalDocumentTab = 'privacy' | 'terms';

interface ThirdPartyPlatformPolicy {
  name: string;
  category: string;
  privacyUrl: string;
  termsUrl: string;
  note?: string;
}

const THIRD_PARTY_PLATFORM_POLICIES: ThirdPartyPlatformPolicy[] = [
  {
    name: 'Google (Workspace, Ads, Analytics & Cloud APIs)',
    category: 'Drive, Gmail, Sheets, Ads, AdSense, Analytics, Maps, Business Profile, Merchant, Hotels & Classroom',
    privacyUrl: 'https://policies.google.com/privacy',
    termsUrl: 'https://policies.google.com/terms',
  },
  {
    name: 'YouTube',
    category: 'YouTube API Services',
    privacyUrl: 'https://policies.google.com/privacy',
    termsUrl: 'https://www.youtube.com/t/terms',
    note: 'Briivu uses YouTube API Services to display channel stats and publish authorized content.',
  },
  {
    name: 'WhatsApp',
    category: 'WhatsApp Business Cloud API (Meta)',
    privacyUrl: 'https://www.whatsapp.com/legal/privacy-policy',
    termsUrl: 'https://www.whatsapp.com/legal/terms-of-service',
  },
  {
    name: 'Facebook',
    category: 'Meta Graph & Pages API',
    privacyUrl: 'https://www.facebook.com/privacy/policy/',
    termsUrl: 'https://www.facebook.com/terms.php',
  },
  {
    name: 'Instagram',
    category: 'Instagram Platform API (Meta)',
    privacyUrl: 'https://privacycenter.instagram.com/policy/',
    termsUrl: 'https://help.instagram.com/581066165581870',
  },
  {
    name: 'Threads',
    category: 'Threads API (Meta)',
    privacyUrl: 'https://help.instagram.com/515230437301944',
    termsUrl: 'https://help.instagram.com/769983657850450',
  },
  {
    name: 'TikTok',
    category: 'TikTok Login Kit & Content Posting API',
    privacyUrl: 'https://www.tiktok.com/legal/page/row/privacy-policy/en',
    termsUrl: 'https://www.tiktok.com/legal/page/row/terms-of-service/en',
  },
  {
    name: 'Telegram',
    category: 'Telegram Bot API',
    privacyUrl: 'https://telegram.org/privacy',
    termsUrl: 'https://telegram.org/tos',
  },
  {
    name: 'LinkedIn',
    category: 'LinkedIn Marketing & Share API',
    privacyUrl: 'https://www.linkedin.com/legal/privacy-policy',
    termsUrl: 'https://www.linkedin.com/legal/user-agreement',
  },
  {
    name: 'Pinterest',
    category: 'Pinterest API v5',
    privacyUrl: 'https://policy.pinterest.com/en/privacy-policy',
    termsUrl: 'https://policy.pinterest.com/en/terms-of-service',
  },
  {
    name: 'Tumblr',
    category: 'Tumblr API v2',
    privacyUrl: 'https://www.tumblr.com/privacy',
    termsUrl: 'https://www.tumblr.com/policy/en/terms-of-service',
  },
  {
    name: 'Bluesky',
    category: 'AT Protocol OAuth',
    privacyUrl: 'https://bsky.social/about/support/privacy-policy',
    termsUrl: 'https://bsky.social/about/support/tos',
  },
  {
    name: 'Mastodon',
    category: 'Federated ActivityPub Instance API',
    privacyUrl: 'https://joinmastodon.org/privacy-policy',
    termsUrl: 'https://joinmastodon.org/terms',
    note: 'Individual Mastodon servers may also apply their own instance privacy policy and terms.',
  },
];

interface PrivacyPolicyModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: LegalDocumentTab;
  standalonePage?: boolean;
}

export const PrivacyPolicyModal: React.FC<PrivacyPolicyModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'privacy',
  standalonePage = false,
}) => {
  const [activeTab, setActiveTab] = useState<LegalDocumentTab>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, isOpen]);

  if (!isOpen) return null;

  const switchTab = (tab: LegalDocumentTab) => {
    setActiveTab(tab);
    if (standalonePage && typeof window !== 'undefined' && window.history?.pushState) {
      const targetPath = tab === 'terms' ? '/termsofuse' : '/privacypolicy';
      if (window.location.pathname.toLowerCase() !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
      document.title = tab === 'terms' ? 'Terms of Use | Briivu' : 'Privacy Policy | Briivu';
    }
  };

  const renderPlatformDirectory = (mode: 'privacy' | 'terms') => (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 overflow-hidden bg-white dark:bg-slate-900/60">
      <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700/80 flex items-center gap-1.5">
        <Share2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
        <span className="font-bold text-[11px] text-slate-800 dark:text-slate-100">
          {mode === 'privacy'
            ? 'Official Privacy Policies & Terms of Connected Platforms'
            : 'Connected Platform Terms of Service & Privacy Policies'}
        </span>
      </div>
      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {THIRD_PARTY_PLATFORM_POLICIES.map((platform) => (
          <div
            key={platform.name}
            className="px-3 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 text-[11px]"
          >
            <div className="min-w-0">
              <div className="font-semibold text-slate-800 dark:text-slate-100">{platform.name}</div>
              <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                {platform.category}
                {platform.note ? ` — ${platform.note}` : ''}
              </div>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <a
                href={platform.privacyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
              >
                <span>Privacy Policy</span>
                <ExternalLink className="w-2.5 h-2.5" />
              </a>
              <a
                href={platform.termsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-sky-600 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
              >
                <span>Terms of Use</span>
                <ExternalLink className="w-2.5 h-2.5" />
              </a>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  const content = (
    <div
      className={
        standalonePage
          ? 'w-full max-w-4xl mx-auto flex flex-col rounded-3xl bg-white dark:bg-slate-900 shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden'
          : 'w-full max-w-2xl max-h-[92vh] flex flex-col rounded-3xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden animate-scaleUp'
      }
    >
      {/* Header */}
      <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-800/70 shrink-0 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 shadow-xs">
              {activeTab === 'privacy' ? (
                <ShieldCheck className="w-5 h-5" />
              ) : (
                <Scale className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                <span>{activeTab === 'privacy' ? 'Privacy Policy' : 'Terms of Use'}</span>
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300">
                  Briivu (briivu.com)
                </span>
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Effective Date: December 2026 •{' '}
                {activeTab === 'privacy'
                  ? 'https://briivu.com/privacypolicy'
                  : 'https://briivu.com/termsofuse'}
              </p>
            </div>
          </div>

          {standalonePage ? (
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 transition active:scale-95 shrink-0 cursor-pointer shadow-xs"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Open Briivu App</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-slate-200/70 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 flex items-center justify-center transition active:scale-95 cursor-pointer shrink-0"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Document Tabs */}
        <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-200/70 dark:bg-slate-900/80">
          <button
            type="button"
            onClick={() => switchTab('privacy')}
            className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              activeTab === 'privacy'
                ? 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Privacy Policy</span>
          </button>
          <button
            type="button"
            onClick={() => switchTab('terms')}
            className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              activeTab === 'terms'
                ? 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Terms of Use</span>
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div
        className={`p-4 sm:p-6 space-y-5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed ${
          standalonePage ? '' : 'overflow-y-auto custom-scrollbar'
        }`}
      >
        {activeTab === 'privacy' ? (
          <>
            {/* Local vs Subscribed Cloud Notice */}
            <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/10 via-orange-500/10 to-emerald-500/10 border border-amber-200/80 dark:border-amber-800/60 space-y-2">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <HardDrive className="w-4 h-4" />
                </div>
                <h3 className="font-bold text-slate-900 dark:text-white text-xs">
                  Data Storage Overview: Local Offline Mode vs. Briivu Cloud Storage
                </h3>
              </div>
              <p className="text-[11.5px] text-slate-700 dark:text-slate-200 leading-relaxed">
                By default on free local mode, business records stay strictly inside your device&apos;s local storage sandbox. When you sign in and subscribe to any paid Briivu plan (<strong>Basic, Growth, or Enterprise</strong>), Briivu automatically stores and synchronizes your business workspace data—including POS sales, inventory &amp; product variants, supplier records, branches, customer ledgers, receipts/invoices/quotations, hospitality/sector tools, and More Features records—in encrypted Briivu Cloud Storage so nothing is lost when you switch devices or log out.
              </p>
            </div>

            {/* Highlights */}
            <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 space-y-2">
              <h3 className="font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5 text-xs">
                <FileCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Core Privacy Commitments</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-emerald-950 dark:text-emerald-200">
                <div className="flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Full ownership of your business records</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Zero advertising data brokers</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Shared account cloud storage quota across branches</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Google Drive &amp; social connections strictly optional</span>
                </div>
              </div>
            </div>

            {/* Section 1 */}
            <div className="space-y-2">
              <h3 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider flex items-center gap-2">
                <span className="w-5 h-5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 inline-flex items-center justify-center text-[10px] font-bold">1</span>
                <span>Scope &amp; Services Covered</span>
              </h3>
              <p>
                This Privacy Policy applies to all applications, web services, hosted QR customer portals, and features operated under <strong>Briivu</strong> (<strong>https://briivu.com</strong>), including retail &amp; wholesale Point of Sale (POS), inventory &amp; multi-variant product tracking, supplier payables management, receipt/invoice/quotation creation, multi-branch operations, hospitality &amp; guest management, school &amp; transport sector workspaces, staff/worker &amp; assigned admin permissions, optional social media &amp; Google API integrations, and QR code hosting (digital menus, rooms, events, websites, and social hubs).
              </p>
            </div>

            {/* Section 2 */}
            <div className="space-y-2">
              <h3 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider flex items-center gap-2">
                <span className="w-5 h-5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 inline-flex items-center justify-center text-[10px] font-bold">2</span>
                <span>Information You Provide &amp; Process in Briivu</span>
              </h3>
              <ul className="list-disc list-inside space-y-1 pl-1 text-[11px]">
                <li><strong>Account &amp; Business Profile:</strong> Business name, email address, phone numbers (with international country codes), locations, currencies, logos, stamps, and tax/payment instructions.</li>
                <li><strong>POS, Sales &amp; Financial Documents:</strong> Receipts, invoices, quotations, payment methods, discounts, credit/debt ledgers, expenses, cash-in/cash-out records, and payroll entries.</li>
                <li><strong>Inventory, Variants &amp; Suppliers:</strong> Product details, photos, SKUs, barcodes, multi-variant pricing and stock quantities, batch/expiry records, supplier catalogs, supplier payments, and purchase orders.</li>
                <li><strong>Multi-Branch &amp; More Features Workspaces:</strong> Branch configurations, isolated branch inventories/records, assets, loyalty programs, gift cards, recurring invoices, budgets, tax rates, and reminders.</li>
                <li><strong>Team, Sector &amp; Guest Records:</strong> Worker/staff profiles, assigned admin roles, customer/parent directories, student/transport logs, hospitality bookings, and guest check-in details.</li>
                <li><strong>Public QR Hosting Content:</strong> Menus, room listings, event details, website links, social links, and storefront photos explicitly published by you for customer viewing on <strong>briivu.com</strong>.</li>
                <li><strong>Connected Social &amp; Google Account Data:</strong> When you voluntarily link a third-party platform (such as YouTube, Facebook, Instagram, WhatsApp, Threads, TikTok, Telegram, LinkedIn, Pinterest, Tumblr, Bluesky, Mastodon, or Google APIs), Briivu processes only the authorized profile identifiers, account handles, page/channel IDs, encrypted OAuth tokens, content you choose to publish, and engagement metrics returned by that platform&apos;s official API.</li>
                <li><strong>Device Security &amp; Preferences:</strong> App Lock PIN hashes, recovery phrases, dark mode, thermal printer pairing settings, and default startup page choices.</li>
              </ul>
            </div>

            {/* Section 3 */}
            <div className="space-y-2">
              <h3 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider flex items-center gap-2">
                <span className="w-5 h-5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 inline-flex items-center justify-center text-[10px] font-bold">3</span>
                <span>Briivu Cloud Storage, Multi-Branch Quotas &amp; Optional Google Drive</span>
              </h3>
              <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-300/70 dark:border-amber-800/70 space-y-2">
                <div className="flex items-center gap-2">
                  <Crown className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span className="font-bold text-amber-900 dark:text-amber-200 text-[11px]">
                    Automatic Cloud Sync Across Plans &amp; Branches
                  </span>
                </div>
                <ul className="list-disc list-inside space-y-1 pl-1 text-[11px] text-slate-700 dark:text-slate-300">
                  <li><strong>Subscribed Plans (Basic, Growth, Enterprise):</strong> Active subscribers receive automated cloud synchronization to Briivu&apos;s encrypted cloud databases and media storage (e.g., 200 MB on Basic, 1 GB on Growth, and 30 GB on Enterprise).</li>
                  <li><strong>Shared Account Storage Across Branches:</strong> All business branches created under an account (Main Branch and additional branches) operate with logically isolated branch records while sharing the single cloud storage limit assigned to your account&apos;s subscription plan.</li>
                  <li><strong>Optional Google Drive Backup:</strong> Uploading product, variant, staff, client, or agent photos never forces a Google Drive connection. Google Drive sync remains an optional extra export/restore tool accessible from Settings or the Apps menu if you choose to store copies in your personal Drive.</li>
                </ul>
              </div>
            </div>

            {/* Section 4 */}
            <div className="space-y-2">
              <h3 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider flex items-center gap-2">
                <span className="w-5 h-5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 inline-flex items-center justify-center text-[10px] font-bold">4</span>
                <span>Hardware Permissions, Thermal Printing &amp; Customer Sharing</span>
              </h3>
              <ul className="list-disc list-inside space-y-1 pl-1 text-[11px]">
                <li><strong>Camera &amp; Media Library:</strong> Used strictly when you scan barcodes/QR codes or upload product, variant, staff, client, or business photos.</li>
                <li><strong>Bluetooth, USB &amp; Local Network (LAN/Wi-Fi):</strong> Used exclusively to connect to and send ESC/POS print commands directly to your paired thermal receipt printers.</li>
                <li><strong>Public QR Views &amp; Messaging:</strong> Content you publish to hosted QR links or dispatch via WhatsApp, email, or your device share sheet becomes visible to recipients and scanning customers.</li>
                <li><strong>No Sale of Data:</strong> Briivu does not sell, rent, or broker your sales history, supplier pricing, connected social account data, or customer contact lists to advertisers or third parties.</li>
              </ul>
            </div>

            {/* Section 5 */}
            <div className="space-y-2.5">
              <h3 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider flex items-center gap-2">
                <span className="w-5 h-5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 inline-flex items-center justify-center text-[10px] font-bold">5</span>
                <span>Third-Party Social Media &amp; Google API Integrations</span>
              </h3>
              <p className="text-[11px]">
                Briivu lets business owners optionally connect social media channels and Google APIs to publish product updates, schedule posts, synchronize catalog details, send authorized messages, and view business analytics inside one dashboard. Access tokens and API credentials are stored securely server-side over HTTPS/TLS and are never sold or shared with unrelated third parties.
              </p>
              <ul className="list-disc list-inside space-y-1 pl-1 text-[11px]">
                <li>
                  <strong>Google API Services Limited Use:</strong> Briivu&apos;s use and transfer to any other app of information received from Google APIs (including Google Sign-In, Drive, Gmail, Sheets, Ads, AdSense, Analytics, Maps, Business Profile, Merchant Center, Hotels, Classroom, and YouTube) will adhere to the{' '}
                  <a
                    href="https://developers.google.com/terms/api-services-user-data-policy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-emerald-600 dark:text-emerald-400 underline"
                  >
                    Google API Services User Data Policy
                  </a>
                  , including the Limited Use requirements.
                </li>
                <li>
                  <strong>Revoking Access &amp; Deleting Connected Data:</strong> You can disconnect any social or Google account at any time inside Briivu (<strong>Integrations → Disconnect</strong>), which deletes the stored token from our server. For Google/YouTube connections, you can also revoke Briivu&apos;s access directly via{' '}
                  <a
                    href="https://security.google.com/settings/security/permissions"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-emerald-600 dark:text-emerald-400 underline"
                  >
                    Google Security Settings
                  </a>
                  . Disconnecting removes stored tokens and stops future API calls; to request full deletion of any synced records, contact Briivu Support at <strong>briivu.com</strong>.
                </li>
                <li>
                  <strong>Third-Party Data Practices:</strong> When you connect or publish to any platform below, that platform processes your data under its own independent privacy policy and terms:
                </li>
              </ul>
              {renderPlatformDirectory('privacy')}
            </div>

            {/* Section 6 */}
            <div className="space-y-2">
              <h3 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider flex items-center gap-2">
                <span className="w-5 h-5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 inline-flex items-center justify-center text-[10px] font-bold">6</span>
                <span>Security, Worker Access &amp; Your Data Rights</span>
              </h3>
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700">
                <Lock className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <p className="text-[11px]">
                  All cloud transmissions use HTTPS/TLS encryption. Business owners control role-based permissions for cashiers, staff, and assigned admins, and may enable App PIN Lock at any time. You can export JSON backups, modify records, switch or delete branches, disconnect third-party accounts, or purge stored account data at your discretion. Briivu is intended for commercial operators and does not knowingly collect data from children under 13.
                </p>
              </div>
            </div>

            {/* Section 7 */}
            <div className="space-y-1.5">
              <h3 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider flex items-center gap-2">
                <span className="w-5 h-5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 inline-flex items-center justify-center text-[10px] font-bold">7</span>
                <span>Official Policy URL &amp; Contact</span>
              </h3>
              <p className="text-[11px]">
                The current version of this Privacy Policy is always published at{' '}
                <a
                  href="https://briivu.com/privacypolicy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-emerald-600 dark:text-emerald-400 underline inline-flex items-center gap-1"
                >
                  https://briivu.com/privacypolicy
                  <ExternalLink className="w-3 h-3" />
                </a>
                . For privacy inquiries or data deletion assistance, please contact Briivu Support through the official channels listed on briivu.com.
              </p>
            </div>
          </>
        ) : (
          <>
            {/* Terms Overview Banner */}
            <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-500/10 via-sky-500/10 to-indigo-500/10 border border-emerald-200/80 dark:border-emerald-800/60 space-y-2">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Scale className="w-4 h-4" />
                </div>
                <h3 className="font-bold text-slate-900 dark:text-white text-xs">
                  Agreement to Briivu Terms of Use
                </h3>
              </div>
              <p className="text-[11.5px] text-slate-700 dark:text-slate-200 leading-relaxed">
                By accessing or using the <strong>Briivu</strong> application, web platform (<strong>https://briivu.com</strong>), POS system, inventory tools, or hosted QR portals, you agree to be bound by these Terms of Use and our Privacy Policy (<strong>https://briivu.com/privacypolicy</strong>). If you operate Briivu on behalf of a business or organization, you confirm that you have authority to bind that entity.
              </p>
            </div>

            {/* Section 1: License & Business Operations */}
            <div className="space-y-2">
              <h3 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider flex items-center gap-2">
                <span className="w-5 h-5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 inline-flex items-center justify-center text-[10px] font-bold">1</span>
                <span>Platform License &amp; Permitted Commercial Use</span>
              </h3>
              <p>
                Briivu grants you a non-exclusive, non-transferable, revocable license to use our software tools for lawful commercial operations, including:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 flex items-start gap-2">
                  <Layers className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>POS checkout, receipts, invoices, quotations, stock &amp; product variants, and supplier payment ledgers.</span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 flex items-start gap-2">
                  <Building2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Multi-branch switching, hotel/hospitality guest tools, school &amp; transport sector management, and More Features modules.</span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 flex items-start gap-2">
                  <QrCode className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Hosted customer QR pages for menus, rooms, event tickets, websites, and social media hubs under briivu.com.</span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 flex items-start gap-2">
                  <Printer className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Direct thermal printing via Bluetooth, USB, or Wi-Fi/LAN and PDF export/sharing workflows.</span>
                </div>
              </div>
            </div>

            {/* Section 2: Subscriptions, Storage Quotas & Multi-Branch Limits */}
            <div className="space-y-2">
              <h3 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider flex items-center gap-2">
                <span className="w-5 h-5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 inline-flex items-center justify-center text-[10px] font-bold">2</span>
                <span>Subscriptions, Cloud Storage &amp; Branch Quotas</span>
              </h3>
              <ul className="list-disc list-inside space-y-1 pl-1 text-[11px]">
                <li><strong>Plans &amp; Billing:</strong> Paid features (including automated Briivu Cloud backup, extended branch capacity, QR customer order hosting, and expanded cloud storage) require an active Basic, Growth, or Enterprise subscription billed via supported payment providers (such as Google Play Billing).</li>
                <li><strong>Shared Cloud Storage Pool:</strong> Your subscription&apos;s cloud storage allowance (e.g., 200 MB Basic, 1 GB Growth, 30 GB Enterprise) applies across your entire account, meaning your Main Branch and all additional branches share the same unified storage limit.</li>
                <li><strong>Trial &amp; Expiration:</strong> If a trial or subscription expires without renewal, live public QR hosting may be paused and automated cloud sync may stop until renewed, though you retain access to local records stored on your device.</li>
              </ul>
            </div>

            {/* Section 3: Accounts, Workers & Assigned Admins */}
            <div className="space-y-2">
              <h3 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider flex items-center gap-2">
                <span className="w-5 h-5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 inline-flex items-center justify-center text-[10px] font-bold">3</span>
                <span>Account Security, Workers &amp; Permissions</span>
              </h3>
              <p className="text-[11px]">
                You are responsible for safeguarding your login credentials, App Lock PIN, recovery phrase, and worker/admin access codes. When you invite staff, cashiers, or assigned admins into your workspace, all actions performed under those accounts (including POS sales, variant stock deductions, refunds, and supplier payments) are your business&apos;s responsibility.
              </p>
            </div>

            {/* Section 4: Content Responsibility & Acceptable Use */}
            <div className="space-y-2">
              <h3 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider flex items-center gap-2">
                <span className="w-5 h-5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 inline-flex items-center justify-center text-[10px] font-bold">4</span>
                <span>Acceptable Use &amp; Merchant Responsibility</span>
              </h3>
              <ul className="list-disc list-inside space-y-1 pl-1 text-[11px]">
                <li><strong>Lawful Business Content:</strong> You may not use Briivu or briivu.com hosted QR links to publish illegal, fraudulent, infringing, deceptive, or harmful content or impersonate other businesses.</li>
                <li><strong>Tax, Accounting &amp; Regulatory Compliance:</strong> You are solely responsible for ensuring that receipts, invoices, tax rates, pricing, and financial reports generated with Briivu comply with the tax and commerce laws of your jurisdiction.</li>
                <li><strong>No Reverse Engineering or Abuse:</strong> You agree not to probe, disrupt, scrape, overload, or bypass Briivu&apos;s cloud storage quotas, authentication, or API endpoints.</li>
              </ul>
            </div>

            {/* Section 5: Connected Social Media & Third-Party Platform Terms */}
            <div className="space-y-2.5">
              <h3 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider flex items-center gap-2">
                <span className="w-5 h-5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 inline-flex items-center justify-center text-[10px] font-bold">5</span>
                <span>Connected Social Media &amp; Third-Party Platform Terms</span>
              </h3>
              <p className="text-[11px]">
                When you choose to link any social media, messaging, or Google service inside Briivu, your use of that integration is governed both by these Terms of Use and by the respective third-party platform&apos;s own Terms of Service, Developer Policies, and Community Guidelines. Briivu is not responsible for policy changes, account suspensions, rate limits, or API outages initiated by third-party platforms.
              </p>
              <ul className="list-disc list-inside space-y-1 pl-1 text-[11px]">
                <li>
                  <strong>YouTube API Services:</strong> By connecting your YouTube account through Briivu, you agree to be bound by the{' '}
                  <a
                    href="https://www.youtube.com/t/terms"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-sky-600 dark:text-sky-400 underline"
                  >
                    YouTube Terms of Service
                  </a>{' '}
                  and acknowledge the{' '}
                  <a
                    href="https://policies.google.com/privacy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-emerald-600 dark:text-emerald-400 underline"
                  >
                    Google Privacy Policy
                  </a>
                  .
                </li>
                <li>
                  <strong>Content &amp; Messaging Compliance:</strong> You warrant that you own or hold permission for all media, captions, product listings, and recipient contacts published or messaged through Facebook, Instagram, WhatsApp, Threads, TikTok, Telegram, LinkedIn, Pinterest, Tumblr, Bluesky, Mastodon, or Google services, and that you will not send spam or prohibited content.
                </li>
                <li>
                  <strong>Revocation:</strong> You may disconnect any linked account at any time under <strong>Integrations → Disconnect</strong>, or revoke permissions directly inside that platform&apos;s security settings.
                </li>
              </ul>
              {renderPlatformDirectory('terms')}
            </div>

            {/* Section 6: Disclaimers, Liability & Backups */}
            <div className="space-y-2">
              <h3 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider flex items-center gap-2">
                <span className="w-5 h-5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 inline-flex items-center justify-center text-[10px] font-bold">6</span>
                <span>Service Availability, Backups &amp; Limitation of Liability</span>
              </h3>
              <p className="text-[11px]">
                Briivu is provided on an &quot;as is&quot; and &quot;as available&quot; basis. While we maintain automated cloud backups for active subscribers and local JSON export tools (plus optional Google Drive export), Briivu does not guarantee uninterrupted third-party network, Bluetooth/USB hardware, social platform API, or carrier availability. To the fullest extent permitted by law, Briivu is not liable for indirect, incidental, or consequential damages, lost profits, or data loss resulting from device failure, unsubscribed local cache clearing, or misuse.
              </p>
            </div>

            {/* Section 7: Termination & Updates */}
            <div className="space-y-1.5">
              <h3 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider flex items-center gap-2">
                <span className="w-5 h-5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 inline-flex items-center justify-center text-[10px] font-bold">7</span>
                <span>Updates &amp; Official URL</span>
              </h3>
              <p className="text-[11px]">
                We may update these Terms of Use as new features are released. Continued use of Briivu after updates constitutes acceptance. These Terms of Use are permanently accessible at{' '}
                <a
                  href="https://briivu.com/termsofuse"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-emerald-600 dark:text-emerald-400 underline inline-flex items-center gap-1"
                >
                  https://briivu.com/termsofuse
                  <ExternalLink className="w-3 h-3" />
                </a>
                .
              </p>
            </div>
          </>
        )}
      </div>

      {/* Footer */}
      <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-800/80 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
          <Cloud className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          <span>briivu.com/privacypolicy &bull; briivu.com/termsofuse</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-bold transition active:scale-95 cursor-pointer shadow-xs"
        >
          {standalonePage ? 'Continue to Briivu App' : 'I Understand & Agree'}
        </button>
      </div>
    </div>
  );

  if (standalonePage) {
    return (
      <div className="min-h-screen bg-[#F7F9F7] dark:bg-slate-950 p-3 sm:p-6 md:p-10">
        {content}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-4 backdrop-blur-xs animate-fadeIn">
      {content}
    </div>
  );
};
