import { Entitlement, PlanTier, UserRole } from '../types/app';

export interface UserPermissions {
  highestTier: PlanTier | 'none';
  tierLabel: string;
  canAccessProgram30: boolean;
  canAccessProgram90: boolean;
  canAccessCommunity: boolean;
  canAccessCommunityPremium: boolean;
  canAccessCoachAI: boolean;
  canAccessFoodJournal: boolean;
  canAccessMealPlanner: boolean;
  canAccessPremiumSpace: boolean;
  canAccessLibraryFull: boolean;
  canModerate: boolean;
  isAdmin: boolean;
}

const TIER_RANK: Record<PlanTier | 'none', number> = {
  none: 0,
  essentiel: 1,
  club: 2,
  transformation: 3,
  premium: 4,
};

export const PLAN_TIER_LABELS: Record<PlanTier, string> = {
  essentiel: 'Essentiel',
  transformation: 'Transformation',
  premium: 'Premium',
  club: 'Shapelift Club',
};

export function inferTierFromEntitlement(ent: Entitlement): PlanTier {
  if (ent.planTier) return ent.planTier;
  return ent.program === 'minceur-maison-90' ? 'transformation' : 'essentiel';
}

export function computeUserPermissions(
  entitlements: Entitlement[],
  isAdmin: boolean,
  role?: UserRole
): UserPermissions {
  const effectiveAdmin = isAdmin || role === 'super_admin' || role === 'admin';
  const effectiveModerator = effectiveAdmin || role === 'moderator';

  const active = entitlements.filter((e) => e.active);
  const has30 = active.some((e) => e.program === 'objectif-forme-30');
  const has90 = active.some((e) => e.program === 'minceur-maison-90');

  let highestTier: PlanTier | 'none' = 'none';
  for (const ent of active) {
    const tier = inferTierFromEntitlement(ent);
    if (TIER_RANK[tier] > TIER_RANK[highestTier]) {
      highestTier = tier;
    }
  }

  if (effectiveAdmin) {
    return {
      highestTier: highestTier === 'none' ? 'premium' : highestTier,
      tierLabel: highestTier === 'none' ? 'Administratrice' : `${PLAN_TIER_LABELS[highestTier]} · Admin`,
      canAccessProgram30: true,
      canAccessProgram90: true,
      canAccessCommunity: true,
      canAccessCommunityPremium: true,
      canAccessCoachAI: true,
      canAccessFoodJournal: true,
      canAccessMealPlanner: true,
      canAccessPremiumSpace: true,
      canAccessLibraryFull: true,
      canModerate: true,
      isAdmin: true,
    };
  }

  const isTransformationOrClub =
    highestTier === 'transformation' || highestTier === 'club' || highestTier === 'premium';
  const isPremium = highestTier === 'premium';
  const isAnyMember = highestTier !== 'none';

  return {
    highestTier,
    tierLabel: highestTier === 'none' ? 'Visiteuse' : PLAN_TIER_LABELS[highestTier],
    canAccessProgram30: has30 || isTransformationOrClub,
    canAccessProgram90: has90 || isTransformationOrClub,
    canAccessCommunity: isTransformationOrClub,
    canAccessCommunityPremium: isPremium,
    canAccessCoachAI: isTransformationOrClub,
    canAccessFoodJournal: isAnyMember,
    canAccessMealPlanner: isAnyMember,
    canAccessPremiumSpace: isPremium,
    canAccessLibraryFull: isTransformationOrClub,
    canModerate: effectiveModerator,
    isAdmin: false,
  };
}

export function canAccessTier(userTier: PlanTier | 'none', required: PlanTier | 'free', isAdmin = false): boolean {
  if (isAdmin || required === 'free') return true;
  if (userTier === 'none') return false;
  if (required === 'essentiel') return true;
  if (required === 'club') return userTier === 'club' || userTier === 'transformation' || userTier === 'premium';
  if (required === 'transformation') return userTier === 'transformation' || userTier === 'premium' || userTier === 'club';
  if (required === 'premium') return userTier === 'premium';
  return false;
}
