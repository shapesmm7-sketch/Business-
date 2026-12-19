import React, { useEffect, useRef, useState } from 'react';
import { AfpPublicAdConfig } from '../types';
import { AfpService } from '../services/afpService';

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

interface AfpAdSlotProps {
  ownerEmail?: string;
  pageId?: string;
  className?: string;
}

const VALID_CLIENT_ID = /^ca-pub-\d{10,20}$/;
const VALID_HOST_ID = /^ca-host-pub-\d{10,20}$/;

/**
 * Policy-compliant Google AdSense for Platforms (AFP Transparent) ad slot.
 * Renders nothing unless Google approves Brivu, the creator's AFP sub-account,
 * and the specific public page/site. Never falls back to a standard AdSense tag.
 */
export const AfpAdSlot: React.FC<AfpAdSlotProps> = ({ ownerEmail, pageId, className = '' }) => {
  const [config, setConfig] = useState<AfpPublicAdConfig | null>(null);
  const pushedRef = useRef(false);

  useEffect(() => {
    let active = true;
    pushedRef.current = false;
    setConfig(null);

    if (!ownerEmail) return;

    AfpService.fetchPublicAdConfig(ownerEmail, pageId).then((res) => {
      if (!active) return;
      if (
        res.enabled &&
        res.adClient &&
        res.adHost &&
        VALID_CLIENT_ID.test(res.adClient) &&
        VALID_HOST_ID.test(res.adHost)
      ) {
        setConfig(res);
      }
    });

    return () => {
      active = false;
    };
  }, [ownerEmail, pageId]);

  useEffect(() => {
    if (!config?.enabled || !config.adClient || !config.adHost || pushedRef.current) return;
    if (!VALID_CLIENT_ID.test(config.adClient) || !VALID_HOST_ID.test(config.adHost)) return;

    const scriptId = 'brivu-afp-adsbygoogle-js';
    const expectedSrc = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(
      config.adClient
    )}&host=${encodeURIComponent(config.adHost)}`;

    const pushAd = () => {
      if (pushedRef.current) return;
      try {
        window.adsbygoogle = window.adsbygoogle || [];
        window.adsbygoogle.push({});
        pushedRef.current = true;
      } catch {
        // Ignore ad-blocker or duplicate push exceptions cleanly
      }
    };

    const existing = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (existing) {
      pushAd();
      return;
    }

    const script = document.createElement('script');
    script.id = scriptId;
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.src = expectedSrc;
    script.onload = pushAd;
    document.head.appendChild(script);
  }, [config]);

  if (!config?.enabled || !config.adClient || !config.adHost) {
    return null;
  }

  return (
    <aside
      aria-label="Advertisement"
      className={`rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 p-3 text-center ${className}`}
    >
      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
        Advertisement
      </div>
      <ins
        className="adsbygoogle block"
        data-ad-client={config.adClient}
        data-ad-host={config.adHost}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </aside>
  );
};
