/** An optional notification after some time without a new entry, see utils/reminder.ts. */
import {
  createReminder,
  type ReminderNote,
  type ReminderResult,
  type ReminderText,
} from './reminder'

/** After how many weeks without an entry the reminder can come */
export const REMINDER_WEEKS = [1, 2, 4] as const
export type ReminderWeeks = (typeof REMINDER_WEEKS)[number]

interface WritingNote extends ReminderNote {
  weeks: ReminderWeeks
  lastWrittenAt: number
}

const reminder = createReminder<WritingNote>('writing-reminder')

/** After how many weeks this device reminds, or null if it doesn't. */
export async function getReminderWeeks(): Promise<ReminderWeeks | null> {
  return (await reminder.read())?.weeks ?? null
}

/** Turns the reminder on. Call it from a click, as it asks for permission. */
export function turnOnReminder(weeks: ReminderWeeks, text: ReminderText): Promise<ReminderResult> {
  return reminder.turnOn({ ...text, weeks, lastWrittenAt: Date.now() })
}

export const turnOffReminder = reminder.turnOff

/** Changes how long it waits, or the text after a change of language. */
export const updateReminder = (
  changes: Partial<ReminderText & { weeks: ReminderWeeks }>,
): Promise<void> => reminder.update(changes)

/** Starts the wait anew, and takes back a reminder that is still shown. */
export async function noteWriting(at: number): Promise<void> {
  const note = await reminder.read()
  // Entries can have a date in the future
  if (!note || at > Date.now() || at <= note.lastWrittenAt) return
  await reminder.restart({ lastWrittenAt: at })
}
