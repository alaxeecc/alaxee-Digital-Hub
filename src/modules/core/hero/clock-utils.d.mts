export type HeroClockDisplay = {
  timeLabel: string
  dateLabel: string
  greeting: string
}

export function getHeroClockDisplay(now: Date): HeroClockDisplay
export function getDelayUntilNextMinute(nowMs?: number): number
