/** A backup in format v2, from when backups had a password of their own. */
export const OLD_BACKUP_PASSWORD = 'backup password 123'

export const oldBackup = () =>
  new Blob([
    Uint8Array.from(
      atob(
        'R0RCS1VQMDIAAADgeyJmb3JtYXQiOiJnZWRhbmtlbmJ1Y2gtYmFja3VwIiwidiI6Miwia2RmIjp7Im5h' +
        'bWUiOiJQQktERjItU0hBMjU2Iiwic2FsdCI6Im1idm9MZk44ek9XYUtLaU5tdVNFN1E9PSIsIml0ZXJh' +
        'dGlvbnMiOjEwMDB9LCJpZCI6IlMzNG9uVzgzS3JqdXd5bjRYUStrekE9PSIsImFwcCI6IjIwMjYuMTIu' +
        'MzAuMTkxMCAoYzdhMjczYikiLCJjcmVhdGVkIjoiMjAyNi0xMi0zMFQxOToxMzoxMC41MTdaIn0AAADw' +
        'nkXgrQhJimUmi47xQT2rD6FeM7gY0wtmX577Xo8x15URxYFtPv9Y3XAzCeTmeS9j85BdywfSuo4d2mJg' +
        'XymYPCZvjHSQANVwaqxx2sShd8espwa6a84gPhSi96t/E5p1fdPxUMEpw3ByRWTqrMqxuiR2iuE0Ugpk' +
        'lisrG7y2rsKvyGYOCps5d+dEHc1daiGNi4P4k1V1V8hbDdscQnxIZKfUjBfGeem6s35SA/YxuUeodYLD' +
        'QI4DYP2xG58Xv6Asr3S2JggiDqDbXgGvmvgKWq7lYFWnEJ+aaLWlXYf+My+jNEy+ad7pSqlcDJ+GaGWG' +
        'AAAAIBpmvnec3dgdV6vkuSDM8wRxvjVIIEXq518F5rq5UJsNAAAAKtnyP8wS3Jyv7rCPt4BrEjfu4VBH' +
        'Mi87iYe4G+ccKF9xfatNQxtlPHpIbQ==',
      ),
      (c) => c.charCodeAt(0),
    ),
  ])
