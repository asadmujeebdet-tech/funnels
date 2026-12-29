export const EVENT_MODES = ["offline", "online", "second"] as const;
export const SECOND_SESSION_SUFFIX = "_ss";

export type JourneyStep = {
  eventName: string;
  alternateEventName?: string;
  additionalAlternateEventNames?: string[];
};

// Resolve names only for reporting. Keep the first position when a funnel lists both aliases.
export function journeySteps(
  events: ReadonlyArray<{ eventName: string }>,
  mode: typeof EVENT_MODES[number],
): JourneyStep[] {
  if (mode === "online") {
    // Offline-tagged events may be explicitly saved as funnel steps. Never include
    // those steps in Online mode; the three offline suffix/prefix conventions are reserved.
    return events
      .filter(({ eventName }) =>
        !eventName.startsWith("off_") &&
        !eventName.endsWith("_off") &&
        !eventName.endsWith("_offline"),
      )
      .map(({ eventName }) => ({ eventName }));
  }

  const steps = new Map<string, JourneyStep>();
  for (const { eventName } of events) {
    if (mode === "second") {
      // Match GA4's case-insensitive lookup and keep the first configured spelling.
      const name = eventName.toLowerCase().endsWith(SECOND_SESSION_SUFFIX)
        ? eventName : eventName + SECOND_SESSION_SUFFIX;
      const key = name.toLowerCase();
      if (!steps.has(key)) steps.set(key, { eventName: name });
      continue;
    }
    const prefixed = eventName.startsWith("off_");
    const offlineSuffixed = eventName.endsWith("_offline");
    const suffixed = eventName.endsWith("_off");
    const base = prefixed
      ? eventName.slice(4)
      : offlineSuffixed
        ? eventName.slice(0, -8)
        : suffixed
          ? eventName.slice(0, -4)
          : eventName;
    const suffix = base + "_off";
    const prefix = "off_" + base;
    const offlineSuffix = base + "_offline";
    // Accept all three Firebase event-name conventions while querying every alias.
    steps.set(suffix, {
      eventName: suffix,
      alternateEventName: prefix,
      additionalAlternateEventNames: [offlineSuffix],
    });
  }
  return [...steps.values()];
}

export type EventPopulation = JourneyStep & {
  activeUsers: number;
  eventCount: number;
};

export type JourneyPoint = EventPopulation & {
  position: number;
  dropPercentage: number | null;
};

export function buildJourney(
  orderedEventNames: string[],
  populations: Map<string, EventPopulation>,
): JourneyPoint[] {
  let previousActiveUsers = 0;
  return orderedEventNames.map((eventName, position) => {
    const current = populations.get(eventName) ?? { eventName, activeUsers: 0, eventCount: 0 };
    const dropPercentage = position > 0 && previousActiveUsers > 0
      ? ((previousActiveUsers - current.activeUsers) / previousActiveUsers) * 100
      : null;
    previousActiveUsers = current.activeUsers;
    return { ...current, position, dropPercentage };
  });
}
