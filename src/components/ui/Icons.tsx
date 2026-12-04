import type { ReactNode, SVGProps } from "react";

export interface IconProps extends SVGProps<SVGSVGElement> {
  size?: number;
}

function SvgIcon({
  size = 20,
  children,
  className = "",
  ...rest
}: IconProps & { children: ReactNode }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={rest["aria-label"] ? undefined : true}
      className={`shrink-0 ${className}`.trim()}
      {...rest}
    >
      {children}
    </svg>
  );
}

/**
 * Campus rice and noodle bowl with chopsticks motif for TanggalTua brand and food directory.
 */
export function BowlIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M4 12h16a8 8 0 0 1-16 0Z" />
      <path d="M8 20h8" />
      <path d="M10 12 18 4" />
      <path d="M13 12 20 7" />
      <path d="M7 6c0 1.2 1 1.8 1 3" />
    </SvgIcon>
  );
}

/**
 * Directory plate and utensils motif for Jelajah navigation.
 */
export function ExploreIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <circle cx="12" cy="12" r="7" />
      <circle cx="12" cy="12" r="3" />
      <path d="M3 5v6" />
      <path d="M3 8h2V5" />
      <path d="M21 5v14" />
    </SvgIcon>
  );
}

/**
 * Location marker for places and Tembalang coordinates.
 */
export function MapPinIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M12 21s-6-5.2-6-10.5a6 6 0 1 1 12 0C18 15.8 12 21 12 21Z" />
      <circle cx="12" cy="10.5" r="2.25" />
    </SvgIcon>
  );
}

/**
 * Folded area map icon for the /peta view.
 */
export function MapFoldIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20V6.5Z" />
      <path d="M9 4v13.5" />
      <path d="M15 6.5V20" />
    </SvgIcon>
  );
}

/**
 * Price tag icon for quick price updates and Rp history.
 */
export function PriceTagIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M4 11V5a1 1 0 0 1 1-1h6l8.5 8.5a1.5 1.5 0 0 1 0 2.1l-4.9 4.9a1.5 1.5 0 0 1-2.1 0L4 11Z" />
      <circle cx="8.25" cy="8.25" r="1" />
    </SvgIcon>
  );
}

/**
 * Crowd density icon paired alongside Sepi / Sedang / Ramai text labels.
 */
export function CrowdIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <circle cx="9" cy="8" r="2.75" />
      <path d="M4 19a5 5 0 0 1 10 0" />
      <circle cx="16.5" cy="9.5" r="2" />
      <path d="M15.5 19h4.5a3.75 3.75 0 0 0-3.5-4" />
    </SvgIcon>
  );
}

/**
 * Analytics bar chart icon for the public /dashboard route.
 */
export function ChartBarIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M4 19.5h16" />
      <path d="M7 16v-5" />
      <path d="M12 16V6" />
      <path d="M17 16V9.5" />
    </SvgIcon>
  );
}

/**
 * Clock icon for quietest hours and relative report timestamps.
 */
export function ClockIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 1.75" />
    </SvgIcon>
  );
}

/**
 * Search magnifier icon.
 */
export function SearchIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.2 4.2" />
    </SvgIcon>
  );
}

/**
 * Filter sliders icon.
 */
export function SlidersIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M4 7h16" />
      <path d="M4 12h16" />
      <path d="M4 17h16" />
      <circle cx="9" cy="7" r="2" fill="currentColor" />
      <circle cx="15" cy="12" r="2" fill="currentColor" />
      <circle cx="10" cy="17" r="2" fill="currentColor" />
    </SvgIcon>
  );
}

/**
 * Anonymous profile user icon.
 */
export function UserIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <circle cx="12" cy="8.25" r="3.5" />
      <path d="M5.5 19.5a6.5 6.5 0 0 1 13 0" />
    </SvgIcon>
  );
}

/**
 * Admin moderation shield icon.
 */
export function ShieldIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M12 3.5 5 6.5v5.5c0 4.2 2.9 7.6 7 8.8 4.1-1.2 7-4.6 7-8.8V6.5l-7-3Z" />
      <path d="m9.25 12 2 2 3.75-3.75" />
    </SvgIcon>
  );
}

/**
 * Plus icon for add actions (+ Usul Tempat, + Update Harga).
 */
export function PlusIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </SvgIcon>
  );
}

/**
 * Checkmark icon for verified/active status paired with text.
 */
export function CheckIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </SvgIcon>
  );
}

/**
 * Warning triangle icon for price anomaly flags, error alerts, and reports.
 */
export function AlertIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M12 4 3.5 19h17L12 4Z" />
      <path d="M12 9.5v4.5" />
      <circle cx="12" cy="16.75" r="0.6" fill="currentColor" />
    </SvgIcon>
  );
}

export const AlertTriangleIcon = AlertIcon;

/**
 * Refresh / retry icon.
 */
export function RefreshIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" />
      <path d="M19.5 4.5v4h-4" />
    </SvgIcon>
  );
}

/**
 * Close X icon for modals, drawers, and popovers.
 */
export function CloseIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M6 6l12 12" />
      <path d="M18 6 6 18" />
    </SvgIcon>
  );
}

/**
 * Menu icon for mobile navigation drawer trigger.
 */
export function MenuIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M4 7h16" />
      <path d="M4 12h16" />
      <path d="M4 17h16" />
    </SvgIcon>
  );
}

/**
 * Sign-out icon.
 */
export function LogOutIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M10 17l5-5-5-5" />
      <path d="M15 12H4" />
      <path d="M15 4h3.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H15" />
    </SvgIcon>
  );
}

/**
 * Chevron-down icon for disclosure/switcher toggles.
 */
export function ChevronDownIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="m6 9 6 6 6-6" />
    </SvgIcon>
  );
}

/**
 * GPS target crosshair icon for opt-in user geolocation controls.
 */
export function LocateIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <circle cx="12" cy="12" r="5" />
      <path d="M12 2.5v3" />
      <path d="M12 18.5v3" />
      <path d="M2.5 12h3" />
      <path d="M18.5 12h3" />
      <circle cx="12" cy="12" r="1.25" fill="currentColor" />
    </SvgIcon>
  );
}
