/** The time in a version such as "2026.12.26.1436 (ae433eb)", see vite.config.ts */
const time = (version: string) => /^\d{4}\.\d{2}\.\d{2}\.\d{4}(?= |$)/.exec(version)?.[0]

/** False if one of them has no time, as in a build without git ("dev"). */
export function isNewerVersion(version: string, than: string): boolean {
  const [a, b] = [time(version), time(than)]
  return !!a && !!b && a > b
}

/** Without the commit: "2026.12.26.1436" */
export const versionNumber = (version: string): string => time(version) ?? version
