import type { ReactNode, SVGProps } from 'react'

/**
 * One icon set, one style (PLAN §8): 24x24, stroke, currentColor, round caps.
 * Drawn here so the app adds no icon dependency and stays small offline.
 * Icons never carry meaning alone — a status is always colour + icon + word.
 */
export const ICON_NAMES = [
  'check',
  'cross',
  'clock',
  'question',
  'alert',
  'info',
  'pill',
  'counter',
  'mapPin',
  'camera',
  'refresh',
  'arrow',
  'search',
  'hospital',
  'radar',
  'home',
  'scan',
  'document',
  'route',
  'language',
] as const

export type IconName = (typeof ICON_NAMES)[number]

const PATHS: Record<IconName, ReactNode> = {
  arrow: <path d="M4 12h15m-6-6 6 6-6 6" />,
  search: <><circle cx="10" cy="10" r="6.5" /><path d="m15 15 6 6" /></>,
  hospital: <><path d="M5 21V4h14v17M3 21h18M10 21v-5h4v5M9 9h6m-3-3v6" /></>,
  radar: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><path d="m12 12 7-8" /></>,
  home: <path d="m3 10 9-7 9 7M5 9v11h5v-6h4v6h5V9" />,
  scan: <><path d="M3 8V4h4m10 0h4v4M3 16v4h4m10 0h4v-4M2 12h20" /><rect x="8" y="7" width="8" height="10" rx="1" /></>,
  document: <><path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h5" /></>,
  route: <><circle cx="5" cy="6" r="2" /><circle cx="19" cy="18" r="2" /><path d="M7 6h8a3 3 0 0 1 0 6H9a3 3 0 0 0 0 6h8" /></>,
  language: <><path d="M2 5h12M8 3v2m3 0c0 5-4 8-8 10m1-7c1 2 3 4 6 6m3 6 4-11 4 11m-6.5-4h5" /></>,
  check: <path d="M20 6 9 17l-5-5" />,
  cross: <path d="M18 6 6 18M6 6l12 12" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  question: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.2a2.5 2.5 0 1 1 3.4 2.3c-.6.3-.9.9-.9 1.5v.5" />
      <path d="M12 17h.01" />
    </>
  ),
  alert: (
    <>
      <path d="M12 3.5 2.8 20h18.4L12 3.5Z" />
      <path d="M12 9.5v4.5" />
      <path d="M12 17h.01" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5" />
      <path d="M12 7.6h.01" />
    </>
  ),
  pill: (
    <>
      <rect x="2" y="8.5" width="20" height="7" rx="3.5" transform="rotate(-45 12 12)" />
      <path d="M12 8.5v7" transform="rotate(-45 12 12)" />
    </>
  ),
  counter: (
    <>
      <path d="M3 9h18l-1.4-4.2A1.5 1.5 0 0 0 18.2 3.8H5.8a1.5 1.5 0 0 0-1.4 1L3 9Z" />
      <path d="M4.5 9v11h15V9" />
      <path d="M9.5 20v-5h5v5" />
    </>
  ),
  mapPin: (
    <>
      <path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11Z" />
      <circle cx="12" cy="10" r="2.5" />
    </>
  ),
  camera: (
    <>
      <path d="M3 8.5h3.6l1.4-2h8l1.4 2H21v11H3Z" />
      <circle cx="12" cy="14" r="3.4" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 12a8 8 0 1 1-2.4-5.7" />
      <path d="M20 4v5h-5" />
    </>
  ),
}

export function Icon({
  name,
  className,
  ...rest
}: { name: IconName } & Omit<SVGProps<SVGSVGElement>, 'name'>) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
      {...rest}
    >
      {PATHS[name]}
    </svg>
  )
}
