import React from 'react';
import { SocialPlatformId } from '../types';

interface SocialPlatformIconProps {
  platform: SocialPlatformId;
  className?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

const CONTAINER_CLASSES: Record<SocialPlatformId, string> = {
  whatsapp: 'bg-[#25D366] text-white',
  facebook: 'bg-[#1877F2] text-white',
  instagram: 'bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#515BD4] text-white',
  tiktok: 'bg-black text-white',
  youtube: 'bg-[#FF0000] text-white',
  telegram: 'bg-[#229ED9] text-white',
  threads: 'bg-black dark:bg-zinc-800 text-white',
  linkedin: 'bg-[#0A66C2] text-white',
  pinterest: 'bg-[#E60023] text-white',
  tumblr: 'bg-[#36465D] text-white',
  bluesky: 'bg-[#1185FE] text-white',
  mastodon: 'bg-[#6364FF] text-white',
};

const SIZE_CLASSES: Record<NonNullable<SocialPlatformIconProps['size']>, { box: string; svg: string }> = {
  xs: { box: 'w-4 h-4 rounded-[4px]', svg: 'w-2.5 h-2.5' },
  sm: { box: 'w-6 h-6 rounded-md', svg: 'w-3.5 h-3.5' },
  md: { box: 'w-9 h-9 rounded-lg', svg: 'w-5 h-5' },
  lg: { box: 'w-10 h-10 rounded-xl', svg: 'w-5 h-5' },
};

function renderGlyph(platform: SocialPlatformId, svgClass: string): React.ReactNode {
  switch (platform) {
    case 'whatsapp':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={svgClass} aria-hidden="true">
          <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.49 0 .14 5.35.14 11.92c0 2.1.55 4.15 1.59 5.95L0 24l6.3-1.65a11.87 11.87 0 0 0 5.75 1.47h.01c6.57 0 11.92-5.35 11.92-11.92 0-3.18-1.24-6.17-3.46-8.42ZM12.06 21.8h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.64-.24-.37a9.88 9.88 0 0 1-1.52-5.26c0-5.46 4.44-9.9 9.91-9.9 2.64 0 5.13 1.03 7 2.9a9.83 9.83 0 0 1 2.9 7c0 5.46-4.44 9.88-9.91 9.88Zm5.43-7.42c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.25-.46-2.39-1.47-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.08-.8.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.22 1.36.19 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35Z" />
        </svg>
      );
    case 'facebook':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={svgClass} aria-hidden="true">
          <path d="M13.5 22v-8.8h3l.45-3.45H13.5V7.55c0-1 .28-1.68 1.72-1.68h1.84V2.78C16.74 2.74 15.64 2.65 14.37 2.65c-2.66 0-4.49 1.62-4.49 4.6v2.5H6.86v3.45h3.02V22h3.62Z" />
        </svg>
      );
    case 'instagram':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={svgClass} aria-hidden="true">
          <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" />
          <circle cx="12" cy="12" r="4.25" />
          <circle cx="17.5" cy="6.5" r="1.1" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'tiktok':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={svgClass} aria-hidden="true">
          <path d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5c-1.42 0-2.6-1.16-2.6-2.6 0-1.72 1.66-3.01 3.37-2.48V9.66c-3.45-.46-6.47 2.22-6.47 5.64 0 3.33 2.76 5.7 5.69 5.7 3.14 0 5.69-2.55 5.69-5.7V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3s-1.88.09-3.24-1.48Z" />
        </svg>
      );
    case 'youtube':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={svgClass} aria-hidden="true">
          <path d="M23.5 6.2a3.02 3.02 0 0 0-2.12-2.14C19.5 3.55 12 3.55 12 3.55s-7.5 0-9.38.51A3.02 3.02 0 0 0 .5 6.2 31.3 31.3 0 0 0 0 12a31.3 31.3 0 0 0 .5 5.8 3.02 3.02 0 0 0 2.12 2.14c1.88.51 9.38.51 9.38.51s7.5 0 9.38-.51a3.02 3.02 0 0 0 2.12-2.14A31.3 31.3 0 0 0 24 12a31.3 31.3 0 0 0-.5-5.8ZM9.6 15.6V8.4l6.24 3.6-6.24 3.6Z" />
        </svg>
      );
    case 'telegram':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={svgClass} aria-hidden="true">
          <path d="M21.94 4.31c.24-.97-.33-1.35-.98-1.1L2.64 10.27c-.95.38-.94.92-.17 1.15l4.7 1.47 10.9-6.88c.51-.31.98-.14.6.2l-8.82 7.96-.33 4.86c.48 0 .69-.22.96-.48l2.3-2.23 4.78 3.53c.88.49 1.51.24 1.73-.81l3.25-14.74Z" />
        </svg>
      );
    case 'threads':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={svgClass} aria-hidden="true">
          <path d="M19 12a7 7 0 1 0-7 7c2.1 0 3.7-.6 4.8-1.6" />
          <path d="M15.4 10.2a3.3 3.3 0 1 0-.2 3.9" />
          <path d="M15.4 8.7v5.2c0 1.4.8 2.1 1.9 2.1 1.1 0 1.9-.9 1.9-2.5 0-4.2-2.8-7.5-7.2-7.5" />
        </svg>
      );
    case 'linkedin':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={svgClass} aria-hidden="true">
          <path d="M6.94 8.5H3.56V19.5h3.38V8.5ZM5.25 3.5A1.97 1.97 0 1 0 5.25 7.44 1.97 1.97 0 0 0 5.25 3.5ZM20.44 13.02c0-3.22-1.72-4.72-4.01-4.72-1.85 0-2.68 1.02-3.14 1.73V8.5H9.91c.04.98 0 11 0 11h3.38v-6.14c0-.33.02-.66.12-.89.26-.66.86-1.34 1.86-1.34 1.31 0 1.84 1 1.84 2.47V19.5h3.33v-6.48Z" />
        </svg>
      );
    case 'pinterest':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={svgClass} aria-hidden="true">
          <path d="M12.02 2C6.5 2 3.5 5.95 3.5 9.24c0 1.99.75 3.76 2.37 4.42.26.11.5 0 .58-.29l.25-.94c.08-.3.05-.4-.18-.67-.47-.56-.77-1.28-.77-2.3 0-2.96 2.22-5.61 5.77-5.61 3.15 0 4.88 1.92 4.88 4.49 0 3.38-1.5 6.23-3.71 6.23-1.23 0-2.14-1.01-1.85-2.26.35-1.49 1.04-3.09 1.04-4.17 0-.96-.52-1.76-1.58-1.76-1.26 0-2.27 1.3-2.27 3.04 0 1.11.37 1.86.37 1.86l-1.52 6.45c-.45 1.91-.07 4.25-.04 4.49.02.14.2.17.28.07.12-.15 1.63-2.02 2.14-3.89.15-.53.83-3.26.83-3.26.41.78 1.61 1.47 2.89 1.47 3.8 0 6.38-3.47 6.38-8.11C19.35 5.09 16.36 2 12.02 2Z" />
        </svg>
      );
    case 'tumblr':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={svgClass} aria-hidden="true">
          <path d="M14.56 21c-3.02 0-5.26-1.55-5.26-5.25V9.82H6.56V6.62c3.02-.78 4.28-3.38 4.42-5.62h3.13v5.1h3.65v3.72h-3.65v5.16c0 1.55.78 2.08 2.02 2.08h1.76V21h-3.33Z" />
        </svg>
      );
    case 'bluesky':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={svgClass} aria-hidden="true">
          <path d="M5.73 4.32C8.1 6.1 10.65 9.72 12 12.5c1.35-2.78 3.9-6.4 6.27-8.18 1.72-1.29 4.5-2.29 4.5.89 0 .63-.36 5.31-.58 6.07-.74 2.64-3.44 3.31-5.84 2.9 4.2.72 5.26 3.08 2.95 5.44-4.37 4.47-6.28-1.12-6.77-2.56-.09-.27-.13-.39-.13-.28 0-.11-.04.01-.13.28-.49 1.44-2.4 7.03-6.77 2.56-2.31-2.36-1.25-4.72 2.95-5.44-2.4.41-5.1-.26-5.84-2.9-.22-.76-.58-5.44-.58-6.07 0-3.18 2.78-2.18 4.5-.89Z" />
        </svg>
      );
    case 'mastodon':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={svgClass} aria-hidden="true">
          <path d="M21.33 8.05c0-4.39-2.88-5.68-2.88-5.68-1.45-.67-3.95-.95-6.55-.97h-.06c-2.6.02-5.1.3-6.55.97 0 0-2.88 1.29-2.88 5.68 0 1.01-.02 2.21.01 3.49.1 4.19.77 8.32 4.65 9.35 1.79.47 3.33.57 4.57.5 2.25-.12 3.51-.8 3.51-.8l-.07-1.63s-1.6.5-3.4.44c-1.78-.06-3.66-.19-3.95-2.38-.03-.2-.04-.41-.04-.63 0 0 1.75.43 3.97.53 1.36.06 2.63-.08 3.92-.23 2.48-.3 4.64-1.82 4.91-3.22.43-2.2.39-5.37.39-5.37Zm-3.36 5.54h-2.12V8.42c0-1.09-.46-1.64-1.38-1.64-1.02 0-1.53.66-1.53 1.96v2.84h-2.11V8.74c0-1.3-.51-1.96-1.53-1.96-.92 0-1.38.55-1.38 1.64v5.17H5.79V8.26c0-1.09.28-1.95.84-2.59.58-.64 1.33-.97 2.26-.97 1.08 0 1.9.41 2.44 1.24l.53.88.53-.88c.54-.83 1.36-1.24 2.44-1.24.93 0 1.68.33 2.26.97.56.64.84 1.5.84 2.59v5.33Z" />
        </svg>
      );
  }
}

export const SocialPlatformIcon: React.FC<SocialPlatformIconProps> = ({
  platform,
  className = '',
  size = 'lg',
}) => {
  const s = SIZE_CLASSES[size];
  return (
    <span
      className={`${s.box} ${CONTAINER_CLASSES[platform]} inline-flex items-center justify-center shrink-0 shadow-xs ${className}`}
      aria-hidden="true"
    >
      {renderGlyph(platform, s.svg)}
    </span>
  );
};
