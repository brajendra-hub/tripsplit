import type { EngineMember } from "./types";

/**
 * Determines whether a member is eligible to be auto-charged for an expense on `spentOn`.
 * Uses YYYY-MM-DD day granularity so someone joining on Day 4 is charged for Day 4 expenses
 * regardless of exact clock time, while never being auto-charged for Day 1-3 expenses.
 */
export function isEligible(
  member: Pick<EngineMember, "joinedOn" | "leftOn">,
  spentOn: string
): boolean {
  if (spentOn < member.joinedOn) return false;
  if (member.leftOn && spentOn > member.leftOn) return false;
  return true;
}

export function getEligibleMembers<T extends Pick<EngineMember, "id" | "joinedOn" | "leftOn">>(
  members: T[],
  spentOn: string
): T[] {
  return members.filter((m) => isEligible(m, spentOn));
}

export interface ParticipantResolution {
  participantIds: string[];
  forcedIds: string[];
}

/**
 * Validates selected participants against late-joiner / early-leaver rules.
 * - Fixed advance costs (hotel, pre-booked tickets) allow explicit participant lists.
 * - Regular expenses reject ineligible participants unless the actor is an admin explicitly forcing inclusion.
 */
export function resolveExpenseParticipants(params: {
  members: EngineMember[];
  spentOn: string;
  requestedIds: string[];
  actorRole: "admin" | "member";
  isFixed: boolean;
  allowForceInclude?: boolean;
}): ParticipantResolution {
  const { members, spentOn, requestedIds, actorRole, isFixed, allowForceInclude = true } = params;
  const memberMap = new Map(members.map((m) => [m.id, m]));
  const uniqueIds = Array.from(new Set(requestedIds));

  if (uniqueIds.length === 0) {
    throw new Error("NO_PARTICIPANTS");
  }

  const forcedIds: string[] = [];
  for (const id of uniqueIds) {
    const member = memberMap.get(id);
    if (!member) {
      throw new Error(`UNKNOWN_MEMBER:${id}`);
    }
    const eligible = isEligible(member, spentOn);
    if (!eligible) {
      if (!isFixed && (actorRole !== "admin" || !allowForceInclude)) {
        throw new Error(`INELIGIBLE_MEMBER:${member.displayName}`);
      }
      forcedIds.push(id);
    }
  }

  return {
    participantIds: uniqueIds,
    forcedIds,
  };
}
