/** What kind of device and window the app is running in. */

const nav = navigator as Navigator & { standalone?: boolean };

/** iPhone or iPad. iPads call themselves Macs, but Macs have no touch screen. */
export const isAppleTouch: boolean =
  /iPhone|iPad|iPod/.test(nav.userAgent) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);

/** Opened from the Home Screen, or installed on a computer. */
export function isInstalled(): boolean {
  return nav.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
}

/** Major iOS version. Safari reports it as "Version/27.3" since iOS 26 froze the other number. */
export function iosVersion(): number | null {
  if (!isAppleTouch) return null;
  const match = /Version\/(\d+)/.exec(nav.userAgent) ?? /OS (\d+)_/.exec(nav.userAgent);
  return match ? Number(match[1]) : null;
}
