import type { DeviceInfo } from '@/types/device'

// The order matters: most browsers also claim to be Chrome or Safari
const BROWSERS: [RegExp, string][] = [
  [/Edg(e|A|iOS)?\//, 'Edge'],
  [/OPR\/|Opera/, 'Opera'],
  [/SamsungBrowser\//, 'Samsung Internet'],
  [/Firefox\/|FxiOS\//, 'Firefox'],
  [/Chrome\/|CriOS\//, 'Chrome'],
  [/Safari\//, 'Safari'],
]
const SYSTEMS: [RegExp, string][] = [
  [/Android/, 'Android'],
  [/iPhone|iPod/, 'iPhone'],
  [/iPad/, 'iPad'],
  [/Windows/, 'Windows'],
  [/CrOS/, 'ChromeOS'],
  [/Macintosh/, 'Mac'],
  [/Linux/, 'Linux'],
]

const match = (list: [RegExp, string][], userAgent: string) =>
  list.find(([pattern]) => pattern.test(userAgent))?.[1] ?? ''

export function parseUserAgent(
  userAgent: string,
  touchPoints = 0,
): Pick<DeviceInfo, 'browser' | 'os'> {
  const os = match(SYSTEMS, userAgent)
  return {
    browser: match(BROWSERS, userAgent),
    // iPads pretend to be Macs, but no Mac has a touch screen
    os: os === 'Mac' && touchPoints > 1 ? 'iPad' : os,
  }
}

type UserAgentData = { getHighEntropyValues?: (hints: string[]) => Promise<{ model?: string }> }

export async function detectDevice(): Promise<DeviceInfo> {
  const info: DeviceInfo = parseUserAgent(navigator.userAgent, navigator.maxTouchPoints)
  try {
    const data = (navigator as { userAgentData?: UserAgentData }).userAgentData
    const model = (await data?.getHighEntropyValues?.(['model']))?.model
    if (model) info.model = model
  } catch {
    // The browser keeps it to itself
  }
  return info
}
