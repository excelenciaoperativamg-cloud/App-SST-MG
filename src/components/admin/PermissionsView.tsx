import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  ChevronRight,
  Lock,
  UserPlus,
  Search,
  X,
  Check,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { INITIAL_SEDES, ROLES, formatSedeShort } from '../../config/constants';
import { AppUser } from '../../config/users';
import { Role } from '../../types';
import {
  APP_PERMISSION_MODULES,
  AllowedPersonEntry,
  AppModulePermissionKey,
  FormPermissionsMap,
  getUsernamePrefix,
  normalizePermText,
  resolveFormPermission,
} from '../../types/permissions';
import { storageService } from '../../services/storageService';
import { googleDriveService, TARGET_DRIVE_FOLDER } from '../../services/googleDriveService';
import { permissionsFirebaseService } from '../../services/permissionsFirebaseService';

function appUserToEntry(u: AppUser): AllowedPersonEntry {
  const prefix = getUsernamePrefix(u.email);
  return {
    id: prefix || u.email,
    nombre: u.name || prefix,
    cargo: u.cargo || undefined,
    sede: u.siteId === 'TODAS' ? 'TODAS' : formatSedeShort(u.siteId) || undefined,
    source: 'usuario',
  };
}

function appUserToProfile(u: AppUser) {
  return {
    uid: u.id,
    email: u.email,
    displayName: u.name,
    role: u.role,
    siteId: u.siteId,
    cargo: u.cargo,
    active: u.activo,
    createdAt: '',
  };
}

export const PermissionsView: React.FC = () => {
  const { user, allAppUsers, addAppUser, removeAppUser } = useAuth();

  const [permissionsMap, setPermissionsMap] = useState<FormPermissionsMap>(() =>
    storageService.getFormPermissions()
  );
  const [selectedUserId, setSelectedUserId] = useState<string>(
    () => allAppUsers.find((u) => u.role !== 'admin')?.id || allAppUsers[0]?.id || ''
  );

  // Sync / refresh users state
  const [isSyncingUsers, setIsSyncingUsers] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Add user inline form state
  const [showAddUser, setShowAddUser] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newUserFullName, setNewUserFullName] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserCargo, setNewUserCargo] = useState('');
  const [newUserSite, setNewUserSite] = useState('TODAS');
  const [newUserRole, setNewUserRole] = useState<Role>('viewer');
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);

  // Search & notice
  const [userSearch, setUserSearch] = useState('');
  const [statusNotice, setStatusNotice] = useState<{ text: string; tone: 'ok' | 'warn' } | null>(null);

  const reload = useCallback(() => {
    setPermissionsMap(storageService.getFormPermissions());
  }, []);

  useEffect(() => {
    window.addEventListener('mg-sst-permissions-updated', reload);
    window.addEventListener('mg-sst-data-change', reload);
    return () => {
      window.removeEventListener('mg-sst-permissions-updated', reload);
      window.removeEventListener('mg-sst-data-change', reload);
    };
  }, [reload]);

  useEffect(() => {
    if (!allAppUsers.some((u) => u.id === selectedUserId) && allAppUsers.length > 0) {
      setSelectedUserId(
        allAppUsers.find((u) => u.role !== 'admin')?.id || allAppUsers[0].id
      );
    }
  }, [allAppUsers, selectedUserId]);

  const sedeOptions = useMemo(() => {
    const seen = new Set<string>();
    const codes: string[] = [];
    INITIAL_SEDES.forEach((s) => {
      const short = formatSedeShort(s.codigo || s.id);
      if (short && short !== 'TODAS' && !seen.has(short)) {
        seen.add(short);
        codes.push(short);
      }
    });
    return codes;
  }, []);

  const filteredUsers = useMemo(() => {
    const q = normalizePermText(userSearch);
    const list = [...allAppUsers].sort((a, b) => {
      if (a.role === 'admin' && b.role !== 'admin') return -1;
      if (a.role !== 'admin' && b.role === 'admin') return 1;
      return (a.name || a.email).localeCompare(b.name || b.email, 'es');
    });
    if (!q) return list;
    return list.filter(
      (u) =>
        normalizePermText(u.email).includes(q) ||
        normalizePermText(u.name).includes(q) ||
        normalizePermText(u.cargo).includes(q) ||
        normalizePermText(u.siteId).includes(q)
    );
  }, [allAppUsers, userSearch]);

  const selectedUser = useMemo(
    () => allAppUsers.find((u) => u.id === selectedUserId) || null,
    [allAppUsers, selectedUserId]
  );

  const getEnabledModuleKeysForUser = useCallback(
    (u: AppUser): AppModulePermissionKey[] => {
      if (u.role === 'admin') {
        return APP_PERMISSION_MODULES.map((m) => m.key);
      }
      const profile = appUserToProfile(u);
      return APP_PERMISSION_MODULES.filter(
        (m) => resolveFormPermission(profile, m.key, permissionsMap).view
      ).map((m) => m.key);
    },
    [permissionsMap]
  );

  const groupedModules = useMemo(() => {
    const groups = new Map<string, typeof APP_PERMISSION_MODULES>();
    APP_PERMISSION_MODULES.forEach((m) => {
      const list = groups.get(m.group) || [];
      list.push(m);
      groups.set(m.group, list);
    });
    return Array.from(groups.entries());
  }, []);

  const auditUser = useMemo(
    () => ({
      email: user?.email || 'admin@mgconsultores.com',
      name: user?.displayName || 'Administrador',
    }),
    [user]
  );

  const flashNotice = (text: string, tone: 'ok' | 'warn' = 'ok') => {
    setStatusNotice({ text, tone });
    setTimeout(() => {
      setStatusNotice((prev) => (prev?.text === text ? null : prev));
    }, 3600);
  };

  const handleSyncUsersFromDrive = async () => {
    setIsSyncingUsers(true);
    try {
      const latestMap = storageService.getFormPermissions();
      if (googleDriveService.isAppsScriptConfigured()) {
        const res = await googleDriveService.syncFromAppsScript(undefined, { force: true });
        const latestRaw = localStorage.getItem('mg_sst_system_users');
        const latestUsers: AppUser[] = latestRaw ? JSON.parse(latestRaw) : allAppUsers;
        const [usersOk, permsOk] = await Promise.all([
          permissionsFirebaseService.syncSystemUsersToRemote(latestUsers),
          permissionsFirebaseService.saveRemoteFormPermissionsBulk(latestMap),
        ]);
        if (res.success) {
          flashNotice(
            usersOk && permsOk
              ? `Usuarios (${latestUsers.length}) y permisos actualizados y sincronizados en la nube.`
              : `Usuarios actualizados desde Google Drive (${latestUsers.length} en el sistema).`,
            'ok'
          );
        } else if (usersOk || permsOk) {
          flashNotice(
            'Cambios locales publicados en la nube para móvil. Verifica también la conexión con Drive.',
            'warn'
          );
        } else {
          flashNotice(res.message || 'No se pudo actualizar usuarios desde Drive.', 'warn');
        }
      } else {
        const res = await googleDriveService.syncUsersFromDrive(TARGET_DRIVE_FOLDER.id);
        const latestRaw = localStorage.getItem('mg_sst_system_users');
        const latestUsers: AppUser[] = latestRaw ? JSON.parse(latestRaw) : allAppUsers;
        const [usersOk, permsOk] = await Promise.all([
          permissionsFirebaseService.syncSystemUsersToRemote(latestUsers),
          permissionsFirebaseService.saveRemoteFormPermissionsBulk(latestMap),
        ]);
        if (res.success) {
          flashNotice(
            usersOk && permsOk
              ? `Usuarios actualizados desde "${res.fileName || 'App_SST MG'}" (${res.usersFound}) y sincronizados en la nube.`
              : `Usuarios actualizados desde "${res.fileName || 'App_SST MG'}" (${res.usersFound}).`,
            'ok'
          );
        } else if (usersOk && permsOk) {
          flashNotice(
            `Usuarios (${latestUsers.length}) y permisos sincronizados en la nube para móvil.`,
            'ok'
          );
        } else {
          flashNotice(
            res.message || 'Conecta Google Drive o carga el archivo App_SST MG para actualizar usuarios.',
            'warn'
          );
        }
      }
    } catch (err: any) {
      flashNotice(err?.message || 'Error al actualizar usuarios desde Drive.', 'warn');
    } finally {
      setIsSyncingUsers(false);
    }
  };

  const handleUploadUsersExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsSyncingUsers(true);
    try {
      const res = await googleDriveService.syncUsersFromExcelFile(file);
      if (res.success) {
        void permissionsFirebaseService.saveRemoteFormPermissionsBulk(
          storageService.getFormPermissions()
        );
        flashNotice(
          `Se importaron ${res.usersFound} usuarios desde "${file.name}" y se sincronizaron en la nube.`,
          'ok'
        );
      } else {
        flashNotice(res.message, 'warn');
      }
    } catch (err: any) {
      flashNotice(err?.message || 'Error al leer el archivo Excel.', 'warn');
    } finally {
      setIsSyncingUsers(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUsername = newUsername.trim();
    if (!cleanUsername) return;
    const created = addAppUser({
      email: cleanUsername,
      password: newUserPassword.trim() || getUsernamePrefix(cleanUsername),
      name: newUserFullName.trim() || cleanUsername.split('@')[0],
      role: newUserRole,
      siteId: newUserRole === 'admin' ? 'TODAS' : newUserSite,
      cargo: newUserCargo.trim() || (newUserRole === 'admin' ? 'Administrador SST' : 'Usuario SST'),
      activo: true,
    });
    setSelectedUserId(created.id);
    setShowAddUser(false);
    setNewUsername('');
    setNewUserFullName('');
    setNewUserPassword('');
    setNewUserCargo('');
    setNewUserSite('TODAS');
    setNewUserRole('viewer');
    flashNotice(`Usuario "${created.email}" guardado.`, 'ok');
  };

  const handleToggleUserForm = (targetUser: AppUser, moduleKey: AppModulePermissionKey) => {
    if (targetUser.role === 'admin') return;
    const currentAllowed = new Set(getEnabledModuleKeysForUser(targetUser));
    if (currentAllowed.has(moduleKey)) {
      currentAllowed.delete(moduleKey);
    } else {
      currentAllowed.add(moduleKey);
    }
    const entry = appUserToEntry(targetUser);
    const updatedMap = storageService.setUserFormsBulk(
      entry,
      Array.from(currentAllowed),
      auditUser
    );
    setPermissionsMap(updatedMap);
    flashNotice(
      `Permisos actualizados para ${entry.id} (${currentAllowed.size}/${APP_PERMISSION_MODULES.length} formularios).`,
      'ok'
    );
  };

  const handleSetAllUserForms = (targetUser: AppUser, enableAll: boolean) => {
    if (targetUser.role === 'admin') return;
    const entry = appUserToEntry(targetUser);
    const keys = enableAll ? APP_PERMISSION_MODULES.map((m) => m.key) : [];
    const updatedMap = storageService.setUserFormsBulk(entry, keys, auditUser);
    setPermissionsMap(updatedMap);
    flashNotice(
      enableAll
        ? `Todos los formularios habilitados para ${entry.id}.`
        : `Todos los formularios deshabilitados para ${entry.id}.`,
      'ok'
    );
  };

  const selectedUserEnabledKeys = useMemo(
    () => (selectedUser ? getEnabledModuleKeysForUser(selectedUser) : []),
    [selectedUser, getEnabledModuleKeysForUser]
  );

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      {/* Hidden file input for Excel user sync */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        onChange={handleUploadUsersExcel}
        className="hidden"
      />

      {/* Breadcrumb + Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav
          aria-label="Ruta de navegación"
          className="flex items-center gap-1.5 text-xs text-slate-500"
        >
          <span>Administración</span>
          <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
          <span>Control de Acceso</span>
          <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
          <span className="font-bold text-[#0A2958]">Permisos Formularios</span>
        </nav>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSyncUsersFromDrive}
            disabled={isSyncingUsers}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-[#0A2958] hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-60"
            title="Sincronizar usuarios desde la hoja Usuario de App_SST MG en Google Drive"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isSyncingUsers ? 'animate-spin' : ''}`} />
            <span>{isSyncingUsers ? 'Actualizando...' : 'Actualizar usuarios'}</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isSyncingUsers}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-60"
            title="Importar usuarios desde archivo Excel App_SST MG"
          >
            <Upload className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Cargar Excel</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAddUser((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A2958] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#123e80] transition-colors cursor-pointer"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>Agregar usuario</span>
          </button>
        </div>
      </div>

      {statusNotice && (
        <div className="flex justify-end">
          <span
            className={`rounded-lg border px-3 py-1.5 text-[11px] font-bold animate-in fade-in ${
              statusNotice.tone === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-amber-200 bg-amber-50 text-amber-800'
            }`}
          >
            {statusNotice.text}
          </span>
        </div>
      )}

      {/* Inline Add User Form */}
      {showAddUser && (
        <form
          onSubmit={handleCreateUser}
          className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-3 animate-in fade-in"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-black uppercase tracking-wider text-[#0A2958]">
              Agregar / Actualizar Usuario
            </h2>
            <button
              type="button"
              onClick={() => setShowAddUser(false)}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              aria-label="Cerrar formulario"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Usuario o correo *
              </label>
              <input
                type="text"
                required
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="ej: paula.hernandez"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-[#0A2958] focus:outline-none focus:ring-2 focus:ring-[#0A2958]/20"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Nombre completo
              </label>
              <input
                type="text"
                value={newUserFullName}
                onChange={(e) => setNewUserFullName(e.target.value)}
                placeholder="ej: Paula Hernández"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-[#0A2958] focus:outline-none focus:ring-2 focus:ring-[#0A2958]/20"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Contraseña (opcional)
              </label>
              <input
                type="text"
                value={newUserPassword}
                onChange={(e) => setNewUserPassword(e.target.value)}
                placeholder="Por defecto: igual al usuario"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-[#0A2958] focus:outline-none focus:ring-2 focus:ring-[#0A2958]/20"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Cargo
              </label>
              <input
                type="text"
                value={newUserCargo}
                onChange={(e) => setNewUserCargo(e.target.value)}
                placeholder="ej: Analista SST"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-[#0A2958] focus:outline-none focus:ring-2 focus:ring-[#0A2958]/20"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Sede
              </label>
              <select
                value={newUserSite}
                onChange={(e) => setNewUserSite(e.target.value)}
                disabled={newUserRole === 'admin'}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-[#0A2958] focus:outline-none focus:ring-2 focus:ring-[#0A2958]/20 disabled:bg-slate-100"
              >
                <option value="TODAS">TODAS</option>
                {sedeOptions.map((code) => (
                  <option key={code} value={`MG-${code}`}>
                    {code}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Rol
              </label>
              <select
                value={newUserRole}
                onChange={(e) => setNewUserRole(e.target.value as Role)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-[#0A2958] focus:outline-none focus:ring-2 focus:ring-[#0A2958]/20"
              >
                <option value="viewer">Consulta / Lectura</option>
                <option value="site_lead">Líder de Sede</option>
                <option value="sst_lead">Coordinador SST</option>
                <option value="admin">Administrador</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowAddUser(false)}
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A2958] px-4 py-2 text-xs font-bold text-white hover:bg-[#123e80] cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
              <span>Guardar y configurar permisos</span>
            </button>
          </div>
        </form>
      )}

      {/* Main 2-column Master-Detail Layout: POR USUARIO */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: USUARIOS DEL SISTEMA */}
        <div className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="border-b border-slate-200 px-4 py-3 bg-slate-50/70 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-[11px] font-black uppercase tracking-wider text-[#0A2958]">
                Usuarios del Sistema
              </h2>
              <span className="text-[11px] font-bold text-slate-500">
                {filteredUsers.length}
              </span>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Buscar usuario, nombre o sede..."
                className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-2.5 py-1.5 text-xs text-slate-800 focus:border-[#0A2958] focus:outline-none focus:ring-2 focus:ring-[#0A2958]/20"
              />
            </div>
          </div>

          <div className="max-h-[36rem] overflow-y-auto divide-y divide-slate-100">
            {filteredUsers.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-slate-400">
                No se encontraron usuarios.
              </div>
            ) : (
              filteredUsers.map((u) => {
                const isSelected = selectedUser?.id === u.id;
                const enabledCount = getEnabledModuleKeysForUser(u).length;
                const prefix = getUsernamePrefix(u.email);
                const siteShort =
                  u.siteId === 'TODAS' ? 'TODAS' : formatSedeShort(u.siteId) || u.siteId;

                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => {
                      setSelectedUserId(u.id);
                      setConfirmDeleteUserId(null);
                    }}
                    className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#0A2958] text-white'
                        : 'bg-white text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div
                        className={`text-xs font-bold truncate ${
                          isSelected ? 'text-white' : 'text-slate-900'
                        }`}
                      >
                        {u.name}
                      </div>
                      <div
                        className={`mt-0.5 text-[11px] truncate ${
                          isSelected ? 'text-slate-200' : 'text-slate-500'
                        }`}
                      >
                        {prefix} · {siteShort}
                        {u.role === 'admin' ? ' · Admin' : ''}
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold ${
                        isSelected
                          ? 'bg-white/20 text-white'
                          : u.role === 'admin'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : enabledCount === 0
                          ? 'bg-red-50 text-red-700 border border-red-200'
                          : 'bg-slate-100 text-slate-700 border border-slate-200'
                      }`}
                    >
                      {enabledCount}/{APP_PERMISSION_MODULES.length}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Forms Checklist for Selected User */}
        <div className="lg:col-span-8 space-y-4">
          {!selectedUser ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
              Selecciona un usuario de la lista para administrar sus formularios.
            </div>
          ) : (
            <>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="text-lg font-black text-[#0A2958] truncate">
                        {selectedUser.name}
                      </h1>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                          selectedUser.role === 'admin'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-slate-100 text-slate-700 border border-slate-200'
                        }`}
                      >
                        {ROLES[selectedUser.role]?.name || selectedUser.role}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 truncate">
                      {getUsernamePrefix(selectedUser.email)} · {selectedUser.email} · Sede{' '}
                      {selectedUser.siteId === 'TODAS'
                        ? 'TODAS'
                        : formatSedeShort(selectedUser.siteId)}
                      {selectedUser.cargo ? ` · ${selectedUser.cargo}` : ''}
                    </p>
                  </div>

                  {selectedUser.role !== 'admin' && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleSetAllUserForms(selectedUser, true)}
                        className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Habilitar todos
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSetAllUserForms(selectedUser, false)}
                        className="rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100 cursor-pointer"
                      >
                        Quitar todos
                      </button>
                      {confirmDeleteUserId === selectedUser.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            removeAppUser(selectedUser.id);
                            setConfirmDeleteUserId(null);
                            flashNotice(`Usuario "${selectedUser.name}" eliminado.`, 'warn');
                          }}
                          className="rounded-xl bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-700 cursor-pointer"
                        >
                          Confirmar eliminar
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteUserId(selectedUser.id)}
                          className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-400 hover:text-red-600 hover:border-red-200 cursor-pointer"
                          title="Eliminar usuario"
                          aria-label="Eliminar usuario"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {selectedUser.role === 'admin' ? (
                  <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-3 text-xs text-emerald-800">
                    <Lock className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span>
                      <strong>Acceso total garantizado:</strong> los administradores siempre
                      pueden ver y gestionar todos los formularios del sistema.
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs text-slate-600">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-[#0A2958]" />
                      <span>
                        Marca únicamente los formularios que{' '}
                        <strong>{getUsernamePrefix(selectedUser.email)}</strong> puede ver.
                      </span>
                    </div>
                    <span className="shrink-0 font-black text-[#0A2958]">
                      {selectedUserEnabledKeys.length} de {APP_PERMISSION_MODULES.length}
                    </span>
                  </div>
                )}
              </div>

              {/* Grouped Form Checklist */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-5">
                {groupedModules.map(([groupName, modules]) => (
                  <div key={groupName} className="space-y-2">
                    <h3 className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                      {groupName}
                    </h3>
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden">
                      {modules.map((mod) => {
                        const isAdmin = selectedUser.role === 'admin';
                        const checked = isAdmin || selectedUserEnabledKeys.includes(mod.key);
                        return (
                          <button
                            key={mod.key}
                            type="button"
                            disabled={isAdmin}
                            onClick={() => handleToggleUserForm(selectedUser, mod.key)}
                            className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors ${
                              isAdmin
                                ? 'bg-emerald-50/30 cursor-default'
                                : 'hover:bg-slate-50 cursor-pointer'
                            }`}
                          >
                            <div className="flex items-start gap-3 min-w-0">
                              <span
                                className={`mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border transition-colors ${
                                  checked
                                    ? isAdmin
                                      ? 'border-emerald-600 bg-emerald-600 text-white'
                                      : 'border-[#0A2958] bg-[#0A2958] text-white'
                                    : 'border-slate-300 bg-white text-transparent'
                                }`}
                              >
                                <Check className="h-3 w-3" />
                              </span>
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-slate-900">
                                  {mod.label}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  {mod.description}
                                </div>
                              </div>
                            </div>
                            <span
                              className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                checked
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-slate-100 text-slate-500 border border-slate-200'
                              }`}
                            >
                              {isAdmin ? 'Admin' : checked ? 'Permitido' : 'Oculto'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
