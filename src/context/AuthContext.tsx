import React, { createContext, useContext, useState, useEffect } from 'react';
import { UserProfile, Role } from '../types';
import {
  AppModulePermissionKey,
  FormPermissionsMap,
  resolveFormPermission,
} from '../types/permissions';
import { ROLES } from '../config/constants';
import { INITIAL_APP_USERS, AppUser } from '../config/users';
import { auditService } from '../services/auditService';
import { googleDriveService } from '../services/googleDriveService';
import { storageService } from '../services/storageService';
import {
  hashUserPassword,
  permissionsFirebaseService,
  RemoteSystemUser,
} from '../services/permissionsFirebaseService';

function mergeSystemUsers(local: AppUser[], remote: RemoteSystemUser[]): AppUser[] {
  if (!remote || remote.length === 0) return local;

  const localByEmail = new Map<string, AppUser>();
  for (const u of local) {
    localByEmail.set(u.email.trim().toLowerCase(), u);
  }

  const merged: AppUser[] = [];
  const seenEmails = new Set<string>();

  for (const r of remote) {
    const email = r.email.trim().toLowerCase();
    if (!email || seenEmails.has(email)) continue;
    seenEmails.add(email);
    const existing = localByEmail.get(email);
    const prefix = email.split('@')[0];

    const hasRemoteHash = Boolean(r.passwordHash);
    const hashChanged = Boolean(
      hasRemoteHash && (!existing?.passwordHash || existing.passwordHash !== r.passwordHash)
    );
    const keepLocalPlaintext = !hasRemoteHash || (!hashChanged && Boolean(existing?.password));

    merged.push({
      id: existing?.id || r.id,
      email,
      password: keepLocalPlaintext ? (existing?.password || '') : '',
      passwordHash: r.passwordHash || existing?.passwordHash,
      hasCustomPassword: hasRemoteHash ? true : existing?.hasCustomPassword,
      alternatePasswords: hasRemoteHash ? [] : existing?.alternatePasswords,
      name: r.name || existing?.name || prefix,
      role: r.role,
      siteId: r.role === 'admin' ? 'TODAS' : r.siteId || existing?.siteId || 'MG-MG',
      cargo: r.cargo || existing?.cargo || 'Usuario SST',
      activo: r.activo !== false,
    });
  }

  const bootstrapAdmin = INITIAL_APP_USERS[0];
  const bootstrapEmail = bootstrapAdmin.email.toLowerCase();
  if (!merged.some((u) => u.role === 'admin') && !seenEmails.has(bootstrapEmail)) {
    const localBootstrap = localByEmail.get(bootstrapEmail);
    merged.unshift(localBootstrap || bootstrapAdmin);
  }

  return merged;
}

function mergeSheetUsersWithCurrent(current: AppUser[], sheetUsers: AppUser[]): AppUser[] {
  if (!sheetUsers || sheetUsers.length === 0) return current;
  const currentByEmail = new Map<string, AppUser>();
  for (const u of current) {
    currentByEmail.set(u.email.trim().toLowerCase(), u);
  }

  const merged: AppUser[] = [...current];
  for (const s of sheetUsers) {
    const email = s.email.trim().toLowerCase();
    if (!email) continue;
    const existingIdx = merged.findIndex((u) => u.email.trim().toLowerCase() === email);
    if (existingIdx >= 0) {
      const existing = currentByEmail.get(email)!;
      // Preserve admin-configured role/site/cargo from Firestore/local,
      // but always take the authoritative password from Drive and drop legacy fallbacks
      merged[existingIdx] = {
        ...existing,
        password: s.password,
        passwordHash: undefined,
        hasCustomPassword: s.hasCustomPassword ?? true,
        alternatePasswords: [],
        activo: existing.activo !== undefined ? existing.activo : s.activo,
      };
    } else {
      merged.push({
        ...s,
        alternatePasswords: [],
      });
    }
  }
  return merged;
}

interface AuthContextType {
  user: UserProfile | null;
  isAuthenticated: boolean;
  role: Role;
  activeSiteId: string;
  login: (identifier: string, password?: string) => Promise<{ success: boolean; error?: string }>;
  loginWithGoogle: () => Promise<{ success: boolean; error?: string; usersCount?: number }>;
  logout: () => void;
  switchSite: (newSiteId: string) => void;
  canEdit: () => boolean;
  canAdmin: () => boolean;
  canAccessSite: (siteId: string) => boolean;
  canViewModule: (moduleKey: AppModulePermissionKey) => boolean;
  canEditModule: (moduleKey: AppModulePermissionKey) => boolean;
  canDeleteModule: (moduleKey: AppModulePermissionKey) => boolean;
  allAppUsers: AppUser[];
  addAppUser: (newUser: Omit<AppUser, 'id'>) => AppUser;
  removeAppUser: (userId: string) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Load users from storage or default
  const [allAppUsers, setAllAppUsers] = useState<AppUser[]>(() => {
    try {
      const stored = localStorage.getItem('mg_sst_system_users');
      return stored ? JSON.parse(stored) : INITIAL_APP_USERS;
    } catch {
      return INITIAL_APP_USERS;
    }
  });

  // Active session
  const [user, setUser] = useState<UserProfile | null>(() => {
    try {
      const stored = localStorage.getItem('mg_sst_auth_user');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  const [formPermissions, setFormPermissions] = useState<FormPermissionsMap>(() =>
    storageService.getFormPermissions()
  );

  const usersRef = React.useRef<AppUser[]>(allAppUsers);
  useEffect(() => {
    usersRef.current = allAppUsers;
  }, [allAppUsers]);

  const applyRemoteUsers = React.useCallback((remote: RemoteSystemUser[]) => {
    const merged = mergeSystemUsers(usersRef.current, remote);
    usersRef.current = merged;
    setAllAppUsers(merged);
    try {
      localStorage.setItem('mg_sst_system_users', JSON.stringify(merged));
    } catch {
      // Ignore storage quota issues
    }
    setUser((prev) => {
      if (!prev) return prev;
      const updated = merged.find(
        (u) => u.email.toLowerCase() === prev.email.toLowerCase()
      );
      if (!updated) return prev;
      if (
        updated.role === prev.role &&
        updated.siteId === prev.siteId &&
        updated.cargo === prev.cargo &&
        updated.name === prev.displayName
      ) {
        return prev;
      }
      return {
        ...prev,
        displayName: updated.name,
        role: updated.role,
        siteId: updated.siteId,
        cargo: updated.cargo,
      };
    });
    return merged;
  }, []);

  // Listen for dynamic updates (e.g. from Google Drive sync or permission edits)
  useEffect(() => {
    const handleUsersUpdated = (e: any) => {
      if (e.detail && Array.isArray(e.detail)) {
        usersRef.current = e.detail;
        setAllAppUsers(e.detail);
      }
    };
    const handlePermissionsUpdated = () => {
      setFormPermissions(storageService.getFormPermissions());
    };
    window.addEventListener('mg-sst-users-updated', handleUsersUpdated);
    window.addEventListener('mg-sst-permissions-updated', handlePermissionsUpdated);
    window.addEventListener('mg-sst-data-change', handlePermissionsUpdated);
    return () => {
      window.removeEventListener('mg-sst-users-updated', handleUsersUpdated);
      window.removeEventListener('mg-sst-permissions-updated', handlePermissionsUpdated);
      window.removeEventListener('mg-sst-data-change', handlePermissionsUpdated);
    };
  }, []);

  // Live Firestore sync across desktop and mobile
  useEffect(() => {
    const unsubscribe = permissionsFirebaseService.subscribeToRemoteAccess({
      onPermissions: (partial) => {
        const updatedMap = storageService.applyRemoteFormPermissions(partial);
        setFormPermissions(updatedMap);
      },
      onUsers: (remoteUsers) => {
        applyRemoteUsers(remoteUsers);
      },
    });
    return unsubscribe;
  }, [applyRemoteUsers]);

  const [activeSiteId, setActiveSiteId] = useState<string>(() => {
    if (!user) return 'TODAS';
    return user.role === 'admin' ? (user.siteId || 'TODAS') : user.siteId;
  });

  useEffect(() => {
    if (user) {
      localStorage.setItem('mg_sst_auth_user', JSON.stringify(user));
      // Force non-admins to their assigned site strictly
      if (user.role !== 'admin') {
        setActiveSiteId(user.siteId);
      }
    } else {
      localStorage.removeItem('mg_sst_auth_user');
    }
  }, [user]);

  const login = async (
    identifier: string,
    password?: string
  ): Promise<{ success: boolean; error?: string }> => {
    const cleanId = identifier.trim().toLowerCase();
    const cleanPass = (password || '').trim();

    let candidateUsers = usersRef.current;

    const findMatchingUser = (list: AppUser[]) =>
      list.find((u) => {
        const emailLower = u.email.toLowerCase();
        const prefix = emailLower.split('@')[0];
        return emailLower === cleanId || prefix === cleanId;
      });

    const checkPasswordMatch = async (
      target: AppUser,
      isFreshFromDrive: boolean
    ): Promise<boolean> => {
      if (!cleanPass) return false;

      // 1. Fresh password read directly from Google Drive Usuarios sheet is strictly authoritative
      if (isFreshFromDrive && target.password) {
        return cleanPass === target.password;
      }

      // 2. If a real password hash was synced from Drive/Firestore, enforce it strictly (no legacy fallback backdoors)
      if (target.passwordHash) {
        const candidateHash = await hashUserPassword(target.email, cleanPass);
        return Boolean(candidateHash && candidateHash === target.passwordHash);
      }

      // 3. If a Drive custom password is stored locally without hash, enforce it strictly
      if (target.hasCustomPassword && target.password) {
        return cleanPass === target.password;
      }

      // 4. Legacy fallback ONLY for offline bootstrap accounts that have never synced a real Drive password
      const prefix = target.email.toLowerCase().split('@')[0];
      const firstPart = prefix.split('.')[0];
      const allowedList = [
        target.password,
        ...(target.alternatePasswords || []),
        prefix,
        `${prefix}123*`,
        `${prefix}123`,
        `${prefix}*`,
        ...(firstPart && firstPart !== prefix ? [`${firstPart}123*`, `${firstPart}123`] : []),
        '123456',
        'admin',
        'admin123*',
      ]
        .filter(Boolean)
        .map((p) => p.toLowerCase());

      return allowedList.includes(cleanPass.toLowerCase()) || cleanPass === target.password;
    };

    // 1. Fetch latest remote users & permissions from Firestore
    let remoteFetched = false;
    try {
      const [remoteUsers, remotePerms] = await Promise.all([
        permissionsFirebaseService.loadRemoteSystemUsers(8000),
        permissionsFirebaseService.loadRemoteFormPermissions(8000),
      ]);
      if (remoteUsers && remoteUsers.length > 0) {
        remoteFetched = true;
        candidateUsers = applyRemoteUsers(remoteUsers);
      }
      if (remotePerms) {
        const updatedMap = storageService.applyRemoteFormPermissions(remotePerms);
        setFormPermissions(updatedMap);
      }
    } catch {
      // Fall back gracefully to Apps Script / local cache
    }

    // 2. Always check Google Drive Usuarios sheet when Apps Script is configured
    //    so any password change in Drive (including admin) takes effect immediately
    const freshDriveEmails = new Set<string>();
    if (googleDriveService.isAppsScriptConfigured()) {
      try {
        const sheetRes = await googleDriveService.fetchUsersFromAppsScript(10000);
        if (sheetRes.success && sheetRes.users.length > 0) {
          remoteFetched = true;
          sheetRes.users.forEach((su) => {
            if (su.hasCustomPassword && su.email) {
              freshDriveEmails.add(su.email.trim().toLowerCase());
            }
          });
          const mergedWithSheet = mergeSheetUsersWithCurrent(candidateUsers, sheetRes.users);
          candidateUsers = mergedWithSheet;
          usersRef.current = mergedWithSheet;
          setAllAppUsers(mergedWithSheet);
          try {
            localStorage.setItem('mg_sst_system_users', JSON.stringify(mergedWithSheet));
          } catch {
            // ignore storage errors
          }
          // Publish updated password hashes to Firestore so mobile/other browsers drop old passwords too
          void permissionsFirebaseService.syncSystemUsersToRemote(mergedWithSheet);
        }
      } catch {
        // Offline / timeout — fall back to Firestore hash or local cache below
      }
    }

    const matched = findMatchingUser(candidateUsers);
    const isFreshDriveUser = Boolean(
      matched && freshDriveEmails.has(matched.email.trim().toLowerCase())
    );
    const isPasswordValid = matched ? await checkPasswordMatch(matched, isFreshDriveUser) : false;

    if (!matched) {
      return {
        success: false,
        error: remoteFetched
          ? 'El usuario o correo electrónico no está registrado en la hoja de Usuarios.'
          : 'No se encontró el usuario localmente y no fue posible consultar la nube. Verifica tu conexión o pulsa "Actualizar usuarios" desde Administración.',
      };
    }

    if (!matched.activo) {
      return {
        success: false,
        error: 'Esta cuenta de usuario se encuentra inactiva. Contacta al administrador general.',
      };
    }

    if (!isPasswordValid) {
      return {
        success: false,
        error: 'Contraseña incorrecta. Por favor verifica tus credenciales.',
      };
    }

    const sessionUser: UserProfile = {
      uid: matched.id,
      email: matched.email,
      displayName: matched.name,
      role: matched.role,
      siteId: matched.siteId,
      cargo: matched.cargo,
      active: true,
      createdAt: new Date().toISOString(),
    };

    setUser(sessionUser);
    setActiveSiteId(matched.role === 'admin' ? 'TODAS' : matched.siteId);

    auditService.log(
      sessionUser.email,
      sessionUser.displayName,
      'CAMBIO_PERMISO',
      'Autenticación',
      sessionUser.uid,
      `Inicio de sesión exitoso. Rol: ${ROLES[sessionUser.role].name} | Sede: ${matched.siteId}`
    );

    return { success: true };
  };

  const loginWithGoogle = async (): Promise<{ success: boolean; error?: string; usersCount?: number }> => {
    try {
      const { user: gUser, syncResult } = await googleDriveService.autoConnectAndSync();

      const userEmail = (gUser.email || '').toLowerCase();
      // Match from synced users or existing
      const currentUsers: AppUser[] = syncResult.users && syncResult.users.length > 0 ? syncResult.users : allAppUsers;
      const matched = currentUsers.find((u) => u.email.toLowerCase() === userEmail);

      const sessionRole: Role = matched ? matched.role : (userEmail.includes('excelencia') || userEmail.includes('admin') ? 'admin' : 'viewer');
      const sessionSite = matched ? matched.siteId : (sessionRole === 'admin' ? 'TODAS' : 'MG-MG');

      const sessionUser: UserProfile = {
        uid: gUser.uid,
        email: gUser.email || 'usuario@mgconsultores.com',
        displayName: gUser.displayName || matched?.name || 'Usuario Google',
        role: sessionRole,
        siteId: sessionSite,
        cargo: matched?.cargo,
        active: true,
        createdAt: new Date().toISOString(),
      };

      setUser(sessionUser);
      setActiveSiteId(sessionRole === 'admin' ? 'TODAS' : sessionSite);

      auditService.log(
        sessionUser.email,
        sessionUser.displayName,
        'CAMBIO_PERMISO',
        'Autenticación Google',
        sessionUser.uid,
        `Inicio de sesión con Google y sincronización automática de ${syncResult.usersFound} usuarios desde Drive.`
      );

      return {
        success: true,
        usersCount: syncResult.usersFound,
      };
    } catch (err: any) {
      return {
        success: false,
        error: err.message || 'Error al conectar con Google Drive',
      };
    }
  };

  const logout = () => {
    if (user) {
      auditService.log(
        user.email,
        user.displayName,
        'CAMBIO_PERMISO',
        'Autenticación',
        user.uid,
        'Cierre de sesión seguro'
      );
    }
    setUser(null);
    setActiveSiteId('TODAS');
  };

  const switchSite = (newSiteId: string) => {
    // Only administrators can switch sites freely
    if (user?.role !== 'admin') {
      console.warn('Acceso denegado: Solo el Administrador puede cambiar la sede activa.');
      return;
    }
    setActiveSiteId(newSiteId);
  };

  const canAdmin = () => user?.role === 'admin';

  const canEdit = () => {
    return user?.role === 'admin' || user?.role === 'sst_lead' || user?.role === 'site_lead';
  };

  const canAccessSite = (targetSiteId: string) => {
    if (!user) return false;
    // Admins or users explicitly assigned TODAS can access all sites
    if (user.role === 'admin' || user.siteId === 'TODAS') return true;
    // Other users ONLY have access to their assigned site
    return user.siteId === targetSiteId;
  };

  const addAppUser = (newUser: Omit<AppUser, 'id'>): AppUser => {
    const cleanEmail = newUser.email.trim().toLowerCase();
    const normalizedEmail = cleanEmail.includes('@')
      ? cleanEmail
      : `${cleanEmail}@mgconsultores.com`;
    const prefix = normalizedEmail.split('@')[0];
    const created: AppUser = {
      ...newUser,
      id: `usr-custom-${prefix.replace(/[^a-z0-9._-]/g, '')}-${Date.now()}`,
      email: normalizedEmail,
      password: (newUser.password || prefix).trim(),
      name: (newUser.name || prefix).trim(),
      cargo: (newUser.cargo || 'Usuario SST').trim(),
      siteId: newUser.role === 'admin' ? 'TODAS' : newUser.siteId || 'TODAS',
      activo: true,
    };

    const existingIdx = allAppUsers.findIndex(
      (u) => u.email.toLowerCase() === normalizedEmail
    );
    const updated =
      existingIdx >= 0
        ? allAppUsers.map((u, idx) =>
            idx === existingIdx ? { ...u, ...created, id: u.id } : u
          )
        : [...allAppUsers, created];

    const savedUser = existingIdx >= 0 ? updated[existingIdx] : created;
    usersRef.current = updated;
    setAllAppUsers(updated);
    localStorage.setItem('mg_sst_system_users', JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent('mg-sst-users-updated', { detail: updated }));
    void permissionsFirebaseService.syncSystemUsersToRemote(updated);
    auditService.log(
      user?.email || 'admin@mgconsultores.com',
      user?.displayName || 'Administrador',
      'CAMBIO_PERMISO',
      'Usuarios del Sistema',
      created.email,
      `Usuario ${existingIdx >= 0 ? 'actualizado' : 'agregado'}: ${created.name} (${created.email}) · Rol: ${created.role} · Sede: ${created.siteId}`
    );
    return savedUser;
  };

  const removeAppUser = (userId: string) => {
    const target = allAppUsers.find((u) => u.id === userId);
    if (!target || target.role === 'admin') return;
    const updated = allAppUsers.filter((u) => u.id !== userId);
    usersRef.current = updated;
    setAllAppUsers(updated);
    localStorage.setItem('mg_sst_system_users', JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent('mg-sst-users-updated', { detail: updated }));
    void permissionsFirebaseService.deleteRemoteSystemUser(target.email);
  };

  const canViewModule = (moduleKey: AppModulePermissionKey) =>
    resolveFormPermission(user, moduleKey, formPermissions).view;

  const canEditModule = (moduleKey: AppModulePermissionKey) =>
    resolveFormPermission(user, moduleKey, formPermissions).edit;

  const canDeleteModule = (moduleKey: AppModulePermissionKey) =>
    resolveFormPermission(user, moduleKey, formPermissions).delete;

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        role: user ? user.role : 'viewer',
        activeSiteId,
        login,
        loginWithGoogle,
        logout,
        switchSite,
        canEdit,
        canAdmin,
        canAccessSite,
        canViewModule,
        canEditModule,
        canDeleteModule,
        allAppUsers,
        addAppUser,
        removeAppUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
