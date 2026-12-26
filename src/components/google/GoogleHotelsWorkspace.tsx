import React, { useMemo, useState } from 'react';
import {
  BedDouble,
  Check,
  Copy,
  Download,
  ExternalLink,
  Hotel,
  Loader2,
  RefreshCw,
  Save,
  UploadCloud,
} from 'lucide-react';
import { StorageService } from '../../services/storage';
import { IntegrationsService } from '../../services/integrationsService';
import { BusinessRoom } from '../../types';
import { GoogleWorkspaceHeader, GoogleWorkspaceProps } from './GoogleWorkspaceHeader';

export const GoogleHotelsWorkspace: React.FC<GoogleWorkspaceProps> = ({
  business,
  connection,
  onBack,
  onRefreshStatus,
  onBanner,
  onOAuthConnect,
  onDisconnect,
  isConnecting,
}) => {
  const currency = business.currency || 'UGX';
  const [hotelCenterId, setHotelCenterId] = useState<string>(
    connection?.config?.hotelCenterAccountId || ''
  );
  const [rooms, setRooms] = useState<BusinessRoom[]>(() => StorageService.getBusinessRooms());
  const assignments = useMemo(() => StorageService.getGuestRoomAssignments(), []);
  const facilities = useMemo(() => StorageService.getHotelFacilities(), []);

  const [locations, setLocations] = useState<any[]>(
    Array.isArray(connection?.lastSummary?.locations) ? connection.lastSummary.locations : []
  );
  const [lastSnapshot, setLastSnapshot] = useState<any>(
    connection?.lastSummary?.hotelSnapshot || null
  );
  const [dirtyRates, setDirtyRates] = useState<Record<string, { overnightPrice: number; isAvailable: boolean }>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [copiedFeed, setCopiedFeed] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const availableCount = rooms.filter((r) => r.isAvailable).length;
  const occupiedCount = rooms.length - availableCount;
  const activeReservations = assignments.filter((a) => a.status === 'Reserved' || a.status === 'Occupied').length;

  const rateStats = useMemo(() => {
    const prices = rooms.map((r) => Number(r.overnightPrice || 0)).filter((p) => p > 0);
    return {
      min: prices.length ? Math.min(...prices) : 0,
      max: prices.length ? Math.max(...prices) : 0,
    };
  }, [rooms]);

  const handleSaveHotelAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('save-id');
    setErrorMsg('');
    const res = await IntegrationsService.saveGoogleConfig({
      serviceId: 'google-hotels',
      hotelCenterAccountId: hotelCenterId.trim() || undefined,
    });
    setBusy(null);
    if (res.ok) {
      await onRefreshStatus();
      onBanner('success', 'Hotel Center Account ID saved.');
    } else {
      setErrorMsg(res.error || 'Could not save Hotel Center ID.');
    }
  };

  const handleLoadLocations = async () => {
    setBusy('fetch');
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-hotels', 'fetch');
    setBusy(null);
    if (res.ok && res.result) {
      setLocations(Array.isArray(res.result.locations) ? res.result.locations : []);
      if (res.result.hotelSnapshot) setLastSnapshot(res.result.hotelSnapshot);
      await onRefreshStatus();
      onBanner('success', 'Loaded Google Hotel & Business Profile properties.');
    } else {
      setErrorMsg(res.error || 'Could not load hotel locations.');
    }
  };

  const updateLocalRoom = (room: BusinessRoom, patch: Partial<BusinessRoom>) => {
    const next = { ...room, ...patch };
    setDirtyRates((prev) => ({
      ...prev,
      [room.id]: {
        overnightPrice: Number(next.overnightPrice || 0),
        isAvailable: Boolean(next.isAvailable),
      },
    }));
    setRooms((prev) => prev.map((r) => (r.id === room.id ? next : r)));
  };

  const handleSaveRoomChanges = () => {
    for (const room of rooms) {
      if (dirtyRates[room.id]) {
        StorageService.saveBusinessRoom({
          ...room,
          updatedAt: new Date().toISOString(),
        });
      }
    }
    setDirtyRates({});
    onBanner('success', 'Updated room rates & availability in Briivu.');
  };

  const handleSyncSnapshot = async () => {
    if (Object.keys(dirtyRates).length > 0) {
      handleSaveRoomChanges();
    }
    setBusy('sync');
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-hotels', 'sync_rooms', {
      totalRooms: rooms.length,
      availableRooms: availableCount,
      occupiedRooms: occupiedCount,
      currency,
      minOvernightRate: rateStats.min,
      maxOvernightRate: rateStats.max,
      rooms: rooms.slice(0, 50).map((r) => ({
        roomNumber: r.roomNumber,
        name: r.name,
        roomType: r.roomType,
        overnightPrice: r.overnightPrice,
        shortStayPrice: r.shortStayPrice,
        isAvailable: r.isAvailable,
      })),
    });
    setBusy(null);
    if (res.ok && res.result) {
      setLastSnapshot(res.result.hotelSnapshot);
      await onRefreshStatus();
      onBanner('success', 'Hotel room rates & availability synced to Google integration snapshot.');
    } else {
      setErrorMsg(res.error || 'Could not sync room inventory.');
    }
  };

  const buildHotelFeedJson = () =>
    JSON.stringify(
      {
        property: business.name || 'Hotel',
        address: business.address || '',
        currency,
        hotelCenterAccountId: hotelCenterId || undefined,
        updatedAt: new Date().toISOString(),
        rooms: rooms.map((r) => ({
          roomNumber: r.roomNumber,
          name: r.name,
          type: r.roomType,
          occupancy: r.occupancy,
          overnightRate: r.overnightPrice,
          shortStayRate: r.shortStayPrice,
          available: r.isAvailable,
          amenities: r.amenities,
        })),
      },
      null,
      2
    );

  const handleCopyFeed = async () => {
    try {
      await navigator.clipboard.writeText(buildHotelFeedJson());
      setCopiedFeed(true);
      setTimeout(() => setCopiedFeed(false), 2500);
    } catch {
      onBanner('error', 'Could not copy rate feed.');
    }
  };

  const handleDownloadFeed = () => {
    const blob = new Blob([buildHotelFeedJson()], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(business.name || 'hotel').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-rooms-feed.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <GoogleWorkspaceHeader
        title="Google Hotels"
        subtitle="Manage room nightly rates, availability & linked Google property listings"
        icon={Hotel}
        accentBg="bg-amber-600 text-white"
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

      {/* Summary KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Total Rooms</div>
          <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">{rooms.length}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Available Now</div>
          <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-1">{availableCount}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Active Stays / Facilities</div>
          <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">
            {activeReservations} · {facilities.length}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Overnight Rate Range</div>
          <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-white tabular-nums mt-1.5">
            {rateStats.min.toLocaleString()} – {rateStats.max.toLocaleString()} {currency}
          </div>
        </div>
      </div>

      {/* Hotel Center Config & Google Property Sync */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <form onSubmit={handleSaveHotelAccount} className="space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Hotel Center &amp; Property Linking
            </h3>
            <div className="flex gap-2">
              <input
                type="text"
                value={hotelCenterId}
                onChange={(e) => setHotelCenterId(e.target.value)}
                placeholder="Hotel Center Account ID (optional)"
                className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={busy !== null}
                className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                Save ID
              </button>
            </div>
          </form>

          <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              disabled={busy !== null}
              onClick={handleLoadLocations}
              className="flex-1 py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              {busy === 'fetch' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              <span>Load Google Properties</span>
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={handleSyncSnapshot}
              className="flex-1 py-2 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              {busy === 'sync' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UploadCloud className="w-3.5 h-3.5" />}
              <span>Sync Rates Snapshot</span>
            </button>
          </div>

          {lastSnapshot?.syncedAt && (
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Last room sync: {new Date(lastSnapshot.syncedAt).toLocaleString()} ({lastSnapshot.availableRooms}/{lastSnapshot.totalRooms} available)
            </div>
          )}

          {locations.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Linked Google Locations ({locations.length})
              </div>
              {locations.map((loc) => (
                <div
                  key={loc.name}
                  className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-white truncate">{loc.title}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {loc.primaryCategory || loc.address || loc.name}
                    </div>
                  </div>
                  {loc.mapsUri && (
                    <a
                      href={loc.mapsUri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-amber-600 dark:text-amber-400 font-semibold inline-flex items-center gap-1 shrink-0 hover:underline"
                    >
                      <span>Maps</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Rooms Rate & Availability Editor */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Room Rates &amp; Availability
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Adjust nightly prices and toggle room availability, then save or export your rate feed.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {Object.keys(dirtyRates).length > 0 && (
                <button
                  type="button"
                  onClick={handleSaveRoomChanges}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Changes</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleCopyFeed}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedFeed ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedFeed ? 'Copied Feed' : 'Copy Rate Feed'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadFeed}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export JSON</span>
              </button>
            </div>
          </div>

          {rooms.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
              <BedDouble className="w-7 h-7 text-slate-400 mx-auto mb-2" />
              <p>No hotel rooms configured yet in Briivu. Add rooms under Rooms &amp; Orders to manage rates here.</p>
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800">
                    <th className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-200">Room</th>
                    <th className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-200">Type</th>
                    <th className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-200 text-right">
                      Overnight ({currency})
                    </th>
                    <th className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-200 text-right">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rooms.map((room) => (
                    <tr key={room.id} className="border-b last:border-b-0 border-slate-100 dark:border-slate-800/70">
                      <td className="py-2 px-3 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        {room.roomNumber} · {room.name}
                      </td>
                      <td className="py-2 px-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {room.roomType}
                      </td>
                      <td className="py-2 px-3 text-right">
                        <input
                          type="number"
                          min={0}
                          value={room.overnightPrice}
                          onChange={(e) =>
                            updateLocalRoom(room, { overnightPrice: Math.max(0, Number(e.target.value) || 0) })
                          }
                          className="w-28 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-right text-xs tabular-nums text-slate-900 dark:text-white"
                        />
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => updateLocalRoom(room, { isAvailable: !room.isAvailable })}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                            room.isAvailable
                              ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {room.isAvailable ? 'Available' : 'Unavailable'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
