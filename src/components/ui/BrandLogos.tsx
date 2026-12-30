import { cn } from '@/lib/cn';

export type IntegrationBrandId =
  | 'google'
  | 'google_calendar'
  | 'gmail'
  | 'google_tasks'
  | 'google_sheets'
  | 'microsoft'
  | 'outlook_calendar'
  | 'outlook_mail'
  | 'microsoft_todo'
  | 'notion'
  | 'slack'
  | 'zapier';

export type BankBrandId = 'nubank' | 'sicoob' | 'itau' | 'bradesco' | 'inter' | 'bb';

export function IntegrationBrandLogo({
  brand,
  className,
}: {
  brand: IntegrationBrandId;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xs',
        className,
      )}
      aria-hidden="true"
    >
      {brand === 'google' && (
        <svg viewBox="0 0 24 24" className="h-5 w-5">
          <path
            fill="#4285F4"
            d="M21.8 12.2c0-.7-.1-1.4-.2-2H12v3.9h5.5c-.2 1.3-1 2.4-2.1 3.1v2.6h3.4c2-1.8 3-4.5 3-7.6z"
          />
          <path
            fill="#34A853"
            d="M12 22c2.8 0 5.1-.9 6.8-2.5l-3.4-2.6c-.9.6-2.1 1-3.4 1-2.6 0-4.9-1.8-5.7-4.2H2.8v2.7C4.5 19.8 8 22 12 22z"
          />
          <path
            fill="#FBBC05"
            d="M6.3 13.7c-.2-.6-.3-1.1-.3-1.7s.1-1.2.3-1.7V7.6H2.8C2.1 9 1.8 10.4 1.8 12s.4 3 1 4.4l3.5-2.7z"
          />
          <path
            fill="#EA4335"
            d="M12 6.1c1.5 0 2.9.5 4 1.5l3-3C17.1 2.9 14.8 2 12 2 8 2 4.5 4.2 2.8 7.6l3.5 2.7C7.1 7.9 9.4 6.1 12 6.1z"
          />
        </svg>
      )}

      {brand === 'gmail' && (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none">
          <path
            d="M3 7.5V17.5C3 18.3 3.7 19 4.5 19H6.5V11.3L12 15.2L17.5 11.3V19H19.5C20.3 19 21 18.3 21 17.5V7.5"
            fill="#F1F3F4"
          />
          <path d="M3 7.2V17.5C3 18.3 3.7 19 4.5 19H6.8V11.4L3 8.5V7.2Z" fill="#4285F4" />
          <path d="M21 7.2V17.5C21 18.3 20.3 19 19.5 19H17.2V11.4L21 8.5V7.2Z" fill="#34A853" />
          <path
            d="M17.2 11.4V6.3L20 4.3C20.6 3.9 21 4.3 21 5V8.5L17.2 11.4Z"
            fill="#FBBC05"
          />
          <path
            d="M6.8 11.4V6.3L12 10.2L17.2 6.3V11.4L12 15.2L6.8 11.4Z"
            fill="#EA4335"
          />
          <path
            d="M3 5C3 4.3 3.4 3.9 4 4.3L6.8 6.3V11.4L3 8.5V5Z"
            fill="#C5221F"
          />
        </svg>
      )}

      {brand === 'google_calendar' && (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none">
          <rect x="3" y="4" width="18" height="17" rx="3" fill="#FFFFFF" stroke="#4285F4" strokeWidth="1.6" />
          <path d="M3 8.5H21V7C21 5.3 19.7 4 18 4H6C4.3 4 3 5.3 3 7V8.5Z" fill="#4285F4" />
          <path d="M16.5 21H18C19.7 21 21 19.7 21 18V16.5L16.5 21Z" fill="#EA4335" />
          <rect x="16.5" y="16.5" width="4.5" height="4.5" fill="#FBBC05" fillOpacity="0.18" />
          <path d="M3 16.5V18C3 19.7 4.3 21 6 21H7.5V16.5H3Z" fill="#34A853" />
          <text
            x="12"
            y="16.2"
            textAnchor="middle"
            fill="#1A73E8"
            fontSize="7.5"
            fontWeight="800"
            fontFamily="system-ui, sans-serif"
          >
            31
          </text>
        </svg>
      )}

      {brand === 'google_tasks' && (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none">
          <circle cx="12" cy="12" r="9.5" fill="#4285F4" />
          <path
            d="M8 12.4L10.9 15.3L17.5 8.7"
            stroke="#FFFFFF"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="17.8" cy="15.8" r="2.1" fill="#FBBC05" />
        </svg>
      )}

      {brand === 'google_sheets' && (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none">
          <path
            d="M6 2.5H14.5L19.5 7.5V19.5C19.5 20.6 18.6 21.5 17.5 21.5H6C4.9 21.5 4 20.6 4 19.5V4.5C4 3.4 4.9 2.5 6 2.5Z"
            fill="#0F9D58"
          />
          <path d="M14.5 2.5V7.5H19.5L14.5 2.5Z" fill="#87CEAC" />
          <rect x="7" y="10.5" width="9.5" height="7.5" rx="0.8" stroke="#FFFFFF" strokeWidth="1.3" />
          <line x1="7" y1="14.2" x2="16.5" y2="14.2" stroke="#FFFFFF" strokeWidth="1.2" />
          <line x1="11.2" y1="10.5" x2="11.2" y2="18" stroke="#FFFFFF" strokeWidth="1.2" />
        </svg>
      )}

      {brand === 'microsoft' && (
        <svg viewBox="0 0 24 24" className="h-5 w-5">
          <rect x="3" y="3" width="8.5" height="8.5" rx="1" fill="#F25022" />
          <rect x="12.5" y="3" width="8.5" height="8.5" rx="1" fill="#7FBA00" />
          <rect x="3" y="12.5" width="8.5" height="8.5" rx="1" fill="#00A4EF" />
          <rect x="12.5" y="12.5" width="8.5" height="8.5" rx="1" fill="#FFB900" />
        </svg>
      )}

      {brand === 'outlook_mail' && (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none">
          <rect x="4" y="4.5" width="16" height="15" rx="2.5" fill="#0078D4" />
          <path d="M4.5 7.5L12 13L19.5 7.5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
          <rect x="2.5" y="8" width="8.5" height="8.5" rx="1.8" fill="#0364B8" stroke="#FFFFFF" strokeWidth="1" />
          <circle cx="6.75" cy="12.25" r="2.2" stroke="#FFFFFF" strokeWidth="1.4" />
        </svg>
      )}

      {brand === 'outlook_calendar' && (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none">
          <rect x="3.5" y="4.5" width="17" height="16" rx="2.5" fill="#0078D4" />
          <rect x="3.5" y="8.5" width="17" height="12" rx="1.5" fill="#28A8EA" />
          <rect x="6.5" y="11" width="3" height="2.6" rx="0.5" fill="#FFFFFF" />
          <rect x="10.5" y="11" width="3" height="2.6" rx="0.5" fill="#FFFFFF" />
          <rect x="14.5" y="11" width="3" height="2.6" rx="0.5" fill="#FFFFFF" />
          <rect x="6.5" y="15" width="3" height="2.6" rx="0.5" fill="#FFFFFF" />
          <rect x="10.5" y="15" width="3" height="2.6" rx="0.5" fill="#FFFFFF" />
        </svg>
      )}

      {brand === 'microsoft_todo' && (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none">
          <path
            d="M4.5 12.8L9.2 17.5L19.8 6.9"
            stroke="#2564CF"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M4.5 12.8L9.2 17.5L12 14.7"
            stroke="#50A8F9"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}

      {brand === 'notion' && (
        <svg viewBox="0 0 24 24" className="h-5 w-5 text-[#111827] dark:text-white" fill="none">
          <path
            d="M5 4.8L16.4 3.8C17.4 3.7 18.2 4.1 18.8 4.8L20.1 6.2C20.4 6.5 20.5 6.9 20.5 7.3V18.8C20.5 19.6 19.9 20.2 19.1 20.3L7.2 21C6.5 21 5.9 20.7 5.5 20.1L3.9 18.1C3.6 17.8 3.5 17.4 3.5 17V6.3C3.5 5.5 4.2 4.9 5 4.8Z"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M8.8 16.8V9.4L14.5 16.8H16V9.1"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}

      {brand === 'slack' && (
        <svg viewBox="0 0 24 24" className="h-5 w-5">
          <path
            fill="#E01E5A"
            d="M6.2 14.2a1.8 1.8 0 1 1-1.8-1.8h1.8v1.8zm.9 0a1.8 1.8 0 1 1 3.6 0v4.5a1.8 1.8 0 1 1-3.6 0v-4.5z"
          />
          <path
            fill="#36C5F0"
            d="M9.8 6.2a1.8 1.8 0 1 1 1.8-1.8v1.8H9.8zm0 .9a1.8 1.8 0 1 1 0 3.6H5.3a1.8 1.8 0 1 1 0-3.6h4.5z"
          />
          <path
            fill="#2EB67D"
            d="M17.8 9.8a1.8 1.8 0 1 1 1.8 1.8h-1.8V9.8zm-.9 0a1.8 1.8 0 1 1-3.6 0V5.3a1.8 1.8 0 1 1 3.6 0v4.5z"
          />
          <path
            fill="#ECB22E"
            d="M14.2 17.8a1.8 1.8 0 1 1-1.8 1.8v-1.8h1.8zm0-.9a1.8 1.8 0 1 1 0-3.6h4.5a1.8 1.8 0 1 1 0 3.6h-4.5z"
          />
        </svg>
      )}

      {brand === 'zapier' && (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none">
          <path
            d="M12 3.5V20.5M3.5 12H20.5M6 6L18 18M18 6L6 18"
            stroke="#FF4F00"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <circle cx="12" cy="12" r="2.2" fill="var(--bg-surface)" />
        </svg>
      )}
    </span>
  );
}

export function BankInstitutionLogo({
  bankId,
  className,
}: {
  bankId: BankBrandId;
  className?: string;
}) {
  const styles: Record<BankBrandId, { bg: string; fg: string }> = {
    nubank: { bg: '#820AD1', fg: '#FFFFFF' },
    sicoob: { bg: '#003641', fg: '#FFFFFF' },
    itau: { bg: '#EC7000', fg: '#FFFFFF' },
    bradesco: { bg: '#CC092F', fg: '#FFFFFF' },
    inter: { bg: '#FF7A00', fg: '#FFFFFF' },
    bb: { bg: '#F8D117', fg: '#0038A8' },
  };
  const s = styles[bankId];

  return (
    <span
      className={cn(
        'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-xs ring-1 ring-black/10 dark:ring-white/15',
        className,
      )}
      style={{ backgroundColor: s.bg, color: s.fg }}
      aria-hidden="true"
    >
      {bankId === 'nubank' && (
        <svg viewBox="0 0 28 28" className="h-6 w-6" fill="none">
          <path
            d="M4.5 19V11.8C4.5 9.6 6.2 8 8.3 8C10.4 8 12.1 9.6 12.1 11.8V19"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M15.9 9V16.2C15.9 18.4 17.6 20 19.7 20C21.8 20 23.5 18.4 23.5 16.2V9"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
      )}

      {bankId === 'sicoob' && (
        <svg viewBox="0 0 28 28" className="h-6 w-6" fill="none">
          <path
            d="M14 5L22.5 19.5H5.5L14 5Z"
            stroke="#00AE9D"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          <path d="M14 10.2L18.4 17.6H9.6L14 10.2Z" fill="#7DB61C" />
          <path d="M14 13.4L16.2 17.2H11.8L14 13.4Z" fill="#FFFFFF" />
        </svg>
      )}

      {bankId === 'itau' && (
        <svg viewBox="0 0 28 28" className="h-6 w-6">
          <rect x="2" y="2" width="24" height="24" rx="5" fill="#003399" />
          <text
            x="14"
            y="17.8"
            textAnchor="middle"
            fill="#FFCC00"
            fontSize="9.5"
            fontWeight="900"
            fontFamily="system-ui, sans-serif"
            letterSpacing="-0.3"
          >
            Itaú
          </text>
        </svg>
      )}

      {bankId === 'bradesco' && (
        <svg viewBox="0 0 28 28" className="h-6 w-6" fill="none">
          <path
            d="M5.5 19.5C7.6 12.2 12 8.2 18.2 8.2C20.2 8.2 21.8 8.7 22.8 9.4"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path
            d="M10.5 19.5C12.3 15 15.6 12.6 20.5 12.6"
            stroke="currentColor"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <path d="M13 17.5V21M16.2 18V21" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
        </svg>
      )}

      {bankId === 'inter' && (
        <svg viewBox="0 0 28 28" className="h-6 w-6">
          <text
            x="14"
            y="17.5"
            textAnchor="middle"
            fill="currentColor"
            fontSize="9.2"
            fontWeight="800"
            fontFamily="system-ui, sans-serif"
            letterSpacing="-0.4"
          >
            inter
          </text>
        </svg>
      )}

      {bankId === 'bb' && (
        <svg viewBox="0 0 28 28" className="h-6 w-6" fill="none">
          <path
            d="M14 4.5L22.5 11.2L14 17.9L5.5 11.2L14 4.5Z"
            stroke="currentColor"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          <path
            d="M14 10.1L22.5 16.8L14 23.5L5.5 16.8L14 10.1Z"
            stroke="currentColor"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </span>
  );
}
