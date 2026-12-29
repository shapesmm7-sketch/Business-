import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  KeyRound,
  Loader2,
  MapPin,
  Navigation,
  Route,
  Save,
} from 'lucide-react';
import { StorageService } from '../../services/storage';
import { IntegrationsService } from '../../services/integrationsService';
import { GoogleWorkspaceHeader, GoogleWorkspaceProps } from './GoogleWorkspaceHeader';

export const GoogleMapsWorkspace: React.FC<GoogleWorkspaceProps> = ({
  business,
  connection,
  configuredProviders,
  onBack,
  onRefreshStatus,
  onBanner,
  onOAuthConnect,
  onDisconnect,
  isConnecting,
}) => {
  const initialSummary = connection?.lastSummary || {};
  const [addressInput, setAddressInput] = useState(
    connection?.config?.defaultAddress || initialSummary.formattedAddress || business.address || ''
  );
  const [mapsApiKey, setMapsApiKey] = useState('');
  const [verifiedPin, setVerifiedPin] = useState<any>(
    initialSummary.formattedAddress ? initialSummary : null
  );
  const [destination, setDestination] = useState('');
  const [routeResult, setRouteResult] = useState<any>(null);
  const [isSavingKey, setIsSavingKey] = useState(false);
  const [busyAction, setBusyAction] = useState<'geocode' | 'distance' | null>(null);
  const [savedToProfile, setSavedToProfile] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [errorMsg, setErrorMsgState] = useState('');
  const setErrorMsg = (msg: string) => {
    setErrorMsgState(msg);
    if (msg) onBanner('error', msg);
  };

  const customersWithLocation = useMemo(
    () =>
      StorageService.getCustomers()
        .filter((c) => Boolean(c.location && c.location.trim()))
        .slice(0, 12),
    []
  );

  const hasApiKey = Boolean(connection?.config?.hasMapsApiKey || configuredProviders.googleMapsEnvKey);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingKey(true);
    setErrorMsg('');
    const res = await IntegrationsService.saveGoogleConfig({
      serviceId: 'google-maps',
      defaultAddress: addressInput.trim() || undefined,
      mapsApiKey: mapsApiKey.trim() || undefined,
    });
    setIsSavingKey(false);
    if (res.ok) {
      setMapsApiKey('');
      await onRefreshStatus();
      onBanner('success', 'Google Maps settings saved.');
    } else {
      setErrorMsg(res.error || 'Could not save Google Maps settings.');
    }
  };

  const handleVerifyAddress = async () => {
    if (!addressInput.trim()) {
      setErrorMsg('Enter your shop or business address first.');
      return;
    }
    setBusyAction('geocode');
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-maps', 'geocode', {
      address: addressInput.trim(),
    });
    setBusyAction(null);
    if (res.ok && res.result) {
      setVerifiedPin(res.result);
      await onRefreshStatus();
      onBanner('success', 'Address verified and pinned on Google Maps.');
    } else {
      setErrorMsg(res.error || 'Could not verify address.');
    }
  };

  const handleCalculateDistance = async () => {
    const origin = verifiedPin?.formattedAddress || addressInput.trim();
    if (!origin || !destination.trim()) {
      setErrorMsg('Verify your business address and enter a delivery destination.');
      return;
    }
    setBusyAction('distance');
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-maps', 'distance', {
      origin,
      destination: destination.trim(),
    });
    setBusyAction(null);
    if (res.ok && res.result) {
      setRouteResult(res.result);
    } else {
      setErrorMsg(res.error || 'Could not estimate delivery route.');
    }
  };

  const handleSyncToProfile = () => {
    if (!verifiedPin?.formattedAddress) return;
    const current = StorageService.getProfile();
    StorageService.saveProfile({
      ...current,
      address: verifiedPin.formattedAddress,
    });
    setSavedToProfile(true);
    setTimeout(() => setSavedToProfile(false), 3000);
    onBanner('success', 'Verified address saved to your Briivu Business Profile.');
  };

  const mapsLink =
    verifiedPin?.mapsUrl ||
    (verifiedPin?.lat && verifiedPin?.lng
      ? `https://www.google.com/maps/search/?api=1&query=${verifiedPin.lat},${verifiedPin.lng}`
      : addressInput.trim()
        ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressInput.trim())}`
        : '');

  const embedQuery =
    verifiedPin?.lat && verifiedPin?.lng
      ? `${verifiedPin.lat},${verifiedPin.lng}`
      : verifiedPin?.formattedAddress || addressInput.trim();

  const handleCopyMapsLink = async () => {
    if (!mapsLink) return;
    try {
      await navigator.clipboard.writeText(mapsLink);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      onBanner('error', 'Could not copy link.');
    }
  };

  return (
    <div className="space-y-4">
      <GoogleWorkspaceHeader
        title="Google Maps"
        subtitle="Verify business pin, preview location map & calculate delivery routes"
        icon={MapPin}
        accentBg="bg-teal-600 text-white"
        connection={connection}
        isConnecting={isConnecting}
        onBack={onBack}
        onOAuthConnect={onOAuthConnect}
        onDisconnect={onDisconnect}
      />

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Address Verifier & API Key */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Verify Business Location Pin
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Confirm your exact street address, latitude/longitude, and shareable Google Maps link.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Business Address or Landmark
                </label>
                <input
                  type="text"
                  value={addressInput}
                  onChange={(e) => setAddressInput(e.target.value)}
                  placeholder="e.g. Plot 12 Kampala Road, Kampala, Uganda"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleVerifyAddress}
                  className="flex-1 py-2 px-3.5 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  {busyAction === 'geocode' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MapPin className="w-3.5 h-3.5" />}
                  <span>Verify &amp; Pin Address</span>
                </button>
                {verifiedPin?.formattedAddress && (
                  <button
                    type="button"
                    onClick={handleSyncToProfile}
                    className="py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    {savedToProfile ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Save className="w-3.5 h-3.5" />}
                    <span>{savedToProfile ? 'Saved to Profile' : 'Save to Briivu Profile'}</span>
                  </button>
                )}
              </div>
            </div>

            {verifiedPin && (
              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Verified Address</span>
                </div>
                <div className="text-slate-800 dark:text-slate-200 font-medium">
                  {verifiedPin.formattedAddress}
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  <span>Lat: {Number(verifiedPin.lat || 0).toFixed(6)}</span>
                  <span>Lng: {Number(verifiedPin.lng || 0).toFixed(6)}</span>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleCopyMapsLink}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedLink ? 'Copied' : 'Copy Maps Link'}</span>
                  </button>
                  {mapsLink && (
                    <a
                      href={mapsLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1.5 rounded-lg bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 text-xs font-semibold inline-flex items-center gap-1 hover:underline"
                    >
                      <span>Open in Google Maps</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* API Key Config */}
          <form onSubmit={handleSaveSettings} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-slate-500" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Maps API Key</h3>
              </div>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {hasApiKey
                  ? connection?.config?.mapsApiKeyHint || 'Server key active'
                  : 'Key required for geocoding'}
              </span>
            </div>
            <div className="flex gap-2">
              <input
                type="password"
                value={mapsApiKey}
                onChange={(e) => setMapsApiKey(e.target.value)}
                placeholder={hasApiKey ? 'Saved (enter new key to replace)' : 'Paste Google Maps API key'}
                className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={isSavingKey}
                className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isSavingKey ? 'Saving...' : 'Save Key'}
              </button>
            </div>
          </form>
        </div>

        {/* Right: Map Preview & Delivery Route Estimator */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Map Pin Preview
              </h3>
              {embedQuery && (
                <span className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[260px]">
                  {embedQuery}
                </span>
              )}
            </div>
            {embedQuery ? (
              <div className="rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 h-[260px]">
                <iframe
                  title="Business Location Map"
                  src={`https://maps.google.com/maps?q=${encodeURIComponent(embedQuery)}&z=15&output=embed`}
                  className="w-full h-full border-0"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                />
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 h-[220px] flex flex-col items-center justify-center text-center p-6 text-xs text-slate-500 dark:text-slate-400">
                <MapPin className="w-7 h-7 text-slate-400 mb-2" />
                <p>Enter and verify your business address on the left to preview your pin on Google Maps.</p>
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Route className="w-4 h-4 text-teal-600" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Delivery Distance &amp; Route Estimator
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Measure distance and open turn-by-turn Google Maps directions from your business to a customer.
            </p>

            {customersWithLocation.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">
                  Saved customers:
                </span>
                {customersWithLocation.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setDestination(c.location || '')}
                    className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-teal-500 text-[11px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    {c.name} · {c.location}
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder="Customer delivery address or neighborhood"
                className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleCalculateDistance}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {busyAction === 'distance' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Navigation className="w-3.5 h-3.5" />}
                <span>Calculate Route</span>
              </button>
            </div>

            {routeResult && (
              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="font-bold text-slate-900 dark:text-white tabular-nums">
                    {routeResult.distanceText} · {routeResult.durationText}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {routeResult.originAddress} &rarr; {routeResult.destinationAddress}
                  </div>
                </div>
                {routeResult.directionsUrl && (
                  <a
                    href={routeResult.directionsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <span>Open Directions</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
