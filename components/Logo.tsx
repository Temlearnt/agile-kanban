import React from 'react';

interface LogoProps {
  className?: string;
  size?: number;
  showText?: boolean;
  showTagline?: boolean;
}

export function FlowBoardIcon({ size = 32, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="FlowBoard Logo Icon"
    >
      {/* Outer subtle shield container */}
      <rect width="32" height="32" rx="8" fill="url(#fb-gradient)" />
      
      {/* Abstract Kanban columns forming monogram 'F' and active flow */}
      {/* Column 1 - Left spine of 'F' */}
      <rect x="6" y="7" width="4.5" height="18" rx="2.25" fill="#FFFFFF" fillOpacity="0.95" />
      
      {/* Column 2 - Upper arm of 'F' / In-flight task card */}
      <rect x="13" y="7" width="13" height="4.5" rx="2.25" fill="#FFFFFF" fillOpacity="0.95" />
      
      {/* Column 2/3 - Middle arm of 'F' / In-progress pulse */}
      <rect x="13" y="14" width="9" height="4.5" rx="2.25" fill="#A5A0FF" />
      
      {/* Column 3 - Done checkmark or progress indicator dot */}
      <circle cx="15.25" cy="22.75" r="2.25" fill="#34D399" />
      <circle cx="22" cy="22.75" r="2.25" fill="#A78BFA" />

      <defs>
        <linearGradient id="fb-gradient" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop stopColor="#5B55EA" />
          <stop offset="1" stopColor="#0F172A" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function Logo({
  className = '',
  size = 32,
  showText = true,
  showTagline = false,
}: LogoProps) {
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <FlowBoardIcon size={size} />
      {showText && (
        <div className="flex flex-col">
          <span className="font-bold text-lg leading-tight tracking-tight text-slate-900 dark:text-white font-sans">
            Flow<span className="text-indigo-600 dark:text-indigo-400">Board</span>
          </span>
          {showTagline && (
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-normal leading-tight">
              Alur kerja terlihat, terkendali
            </span>
          )}
        </div>
      )}
    </div>
  );
}
