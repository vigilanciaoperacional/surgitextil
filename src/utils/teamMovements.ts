import type { TeamMovementEventType, TeamMovementMember, TeamMovementRecord } from '../types';

export interface ConsolidatedTeamTrail {
  teamKey: string;
  latestTimestamp: string;
  firstTimestamp: string;
  latestEventType: TeamMovementEventType;
  pathCodes: string[];
  pathLabel: string;
  latestTransferredQty?: number;
  latestReason: string;
  teamSummary: string;
  members: TeamMovementMember[];
  steps: TeamMovementRecord[];
}

export function getTeamKeyFromMembers(members: TeamMovementMember[]): string {
  const colIds = members
    .filter((m) => m.slotLabel.toLowerCase().includes('colador') && Boolean(m.operatorId))
    .map((m) => m.operatorId)
    .sort();
  const arrIds = members
    .filter((m) => m.slotLabel.toLowerCase().includes('arremate') && Boolean(m.operatorId))
    .map((m) => m.operatorId)
    .sort();

  if (colIds.length === 0 && arrIds.length === 0) return '';
  return `col:${colIds.join(',')}|arr:${arrIds.join(',')}`;
}

export function getTeamKeyFromMovement(mov: TeamMovementRecord): string {
  if (mov.teamKey) return mov.teamKey;
  const fromMembers = getTeamKeyFromMembers(mov.members || []);
  return fromMembers || mov.teamSummary || mov.id;
}

export function consolidateTeamMovements(movements: TeamMovementRecord[]): ConsolidatedTeamTrail[] {
  if (!Array.isArray(movements) || movements.length === 0) return [];

  // Process oldest to newest so path sequence is exact
  const chronological = [...movements].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );

  const grouped = new Map<string, TeamMovementRecord[]>();
  for (const mov of chronological) {
    const key = getTeamKeyFromMovement(mov);
    const list = grouped.get(key) || [];
    list.push(mov);
    grouped.set(key, list);
  }

  const trails: ConsolidatedTeamTrail[] = [];
  for (const [teamKey, steps] of grouped.entries()) {
    const pathCodes: string[] = [];
    for (const step of steps) {
      const fromCode = step.fromMachineCode;
      const toCode = step.toMachineCode;

      if (pathCodes.length === 0) {
        if (fromCode) pathCodes.push(fromCode);
        if (toCode && toCode !== fromCode) pathCodes.push(toCode);
      } else {
        const last = pathCodes[pathCodes.length - 1];
        if (fromCode && toCode && fromCode === toCode) {
          if (toCode !== last) pathCodes.push(toCode);
        } else {
          if (fromCode && fromCode !== last) {
            pathCodes.push(fromCode);
          }
          const updatedLast = pathCodes[pathCodes.length - 1];
          if (toCode && toCode !== updatedLast) {
            pathCodes.push(toCode);
          }
        }
      }
    }

    const first = steps[0];
    const latest = steps[steps.length - 1];

    trails.push({
      teamKey,
      latestTimestamp: latest.timestamp,
      firstTimestamp: first.timestamp,
      latestEventType: latest.eventType,
      pathCodes,
      pathLabel: pathCodes.join(' → '),
      latestTransferredQty: latest.transferredQty,
      latestReason: latest.reason,
      teamSummary: latest.teamSummary,
      members: latest.members,
      steps,
    });
  }

  return trails.sort(
    (a, b) => new Date(b.latestTimestamp).getTime() - new Date(a.latestTimestamp).getTime()
  );
}
