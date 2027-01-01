/** An optional notification when a backup is due that needs the user, see utils/reminder.ts. */
import { createReminder, type ReminderNote, type ReminderText } from './reminder'

interface BackupNote extends ReminderNote {
  /** From when on it may come. Missing while there is nothing new to back up. */
  dueAt?: number
}

const reminder = createReminder<BackupNote>('backup-reminder')

export const isBackupReminderOn = async (): Promise<boolean> => !!(await reminder.read())
/** Call it from a click, as it asks for permission. */
export const turnOnBackupReminder = (text: ReminderText) => reminder.turnOn({ ...text })
export const turnOffBackupReminder = reminder.turnOff
/** For a change of language */
export const updateBackupReminder = (text: ReminderText) => reminder.update(text)

/** Says from when on a backup is due, or that none is. */
export async function noteBackupDue(dueAt: number | undefined): Promise<void> {
  if ((await reminder.read())?.dueAt !== dueAt) await reminder.restart({ dueAt })
}
