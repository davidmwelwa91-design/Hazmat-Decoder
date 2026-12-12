import { UserProfile, UserRole } from '../types/fitting';

export interface UserCapabilities {
  role: UserRole;
  roleLabel: string;
  isActive: boolean;
  /** Full system & backend access, user/role management, settings, rules */
  isMainAdmin: boolean;
  /** Upload/download catalogue data, edit catalogue records, view fast movers & prices */
  isCatalogueAdmin: boolean;
  canManageUsersAndBackend: boolean;
  canManageSettingsAndRules: boolean;
  canRunSystemSyncs: boolean;
  canUploadCatalogue: boolean;
  canDownloadFullCatalogue: boolean;
  canEditCatalogue: boolean;
  canViewFastMovers: boolean;
  canViewInventoryAnalytics: boolean;
  canViewPrices: boolean;
  canAccessWorkbench: boolean;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  main_admin: 'Main Admin',
  admin: 'Admin',
  user: 'Standard User',
};

export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  main_admin:
    'Full access to the entire app, including the Workbench, backend code & security rules diagnostics, user roles, settings, Fast Mover thresholds, Inventory Analytics, pricing, and catalogue uploads/downloads.',
  admin:
    'Can upload and download catalogue & stock data, manage catalogue records, and view Fast Movers, Inventory Analytics, and item prices. No access to edit backend code, rules, or user roles.',
  user:
    'Can search/decode fittings, browse the catalogue, and view the Reference Guide. No access to Fast Movers, Inventory Analytics, item prices, or data uploads.',
};

export function getRoleDisplayName(role?: UserRole): string {
  if (!role) return ROLE_LABELS.user;
  return ROLE_LABELS[role] ?? ROLE_LABELS.user;
}

export function getUserCapabilities(profile: UserProfile | null): UserCapabilities {
  const isActive = profile?.status === 'active';
  const role: UserRole = profile?.role || 'user';
  const isMainAdmin = isActive && role === 'main_admin';
  const isCatalogueAdmin = isActive && (role === 'main_admin' || role === 'admin');

  return {
    role,
    roleLabel: getRoleDisplayName(role),
    isActive,
    isMainAdmin,
    isCatalogueAdmin,
    canManageUsersAndBackend: isMainAdmin,
    canManageSettingsAndRules: isMainAdmin,
    canRunSystemSyncs: isMainAdmin,
    canUploadCatalogue: isCatalogueAdmin,
    canDownloadFullCatalogue: isCatalogueAdmin,
    canEditCatalogue: isCatalogueAdmin,
    canViewFastMovers: isCatalogueAdmin,
    canViewInventoryAnalytics: isCatalogueAdmin,
    canViewPrices: isCatalogueAdmin,
    canAccessWorkbench: isMainAdmin,
  };
}
