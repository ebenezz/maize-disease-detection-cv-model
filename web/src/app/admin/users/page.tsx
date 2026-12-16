"use client";

import { useCallback, useEffect, useState } from "react";
import { Trash2, UserPlus, Users } from "lucide-react";
import { useAppContext } from "@/components/AppProvider";
import { RoleGuard } from "@/components/RoleGuard";
import { createAdminUser, deleteAdminUser, fetchUsers, updateAdminUser } from "@/lib/api";
import type { Role, User } from "@/lib/types";

export default function AdminUsersPage() {
  const { user: currentUser, showToast } = useAppContext();
  const [users, setUsers] = useState<User[]>([]);
  const [newUser, setNewUser] = useState({ name: "", email: "", password: "", role: "farmer" as Role });

  const loadUsers = useCallback(async () => {
    try {
      setUsers(await fetchUsers());
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load users", "error");
    }
  }, [showToast]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createAdminUser(newUser);
      setNewUser({ name: "", email: "", password: "", role: "farmer" });
      showToast("Created new user account.", "success");
      await loadUsers();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to create user", "error");
    }
  };

  const handleRoleChange = async (userId: number, role: Role) => {
    try {
      await updateAdminUser(userId, { role });
      showToast("Updated user role.", "success");
      await loadUsers();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to update role", "error");
    }
  };

  const handleToggleActive = async (target: User) => {
    try {
      const nextActive = !(target.is_active ?? true);
      await updateAdminUser(target.id, { is_active: nextActive });
      showToast(nextActive ? `Activated ${target.name}.` : `Deactivated ${target.name}.`, "info");
      await loadUsers();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to update user status", "error");
    }
  };

  const handleDeleteUser = async (target: User) => {
    try {
      await deleteAdminUser(target.id);
      showToast(`Deleted ${target.name}.`, "info");
      await loadUsers();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to delete user", "error");
    }
  };

  return (
    <RoleGuard allowedRoles={["super_admin"]}>
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-1">
          <div className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-forest-600" />
            <h2 className="text-base font-bold text-slate-900">Create Account</h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">Add a Farmer, Agronomist, or Super Admin.</p>

          <form onSubmit={handleCreateUser} className="mt-4 space-y-3">
            <input
              type="text"
              required
              placeholder="Full name"
              value={newUser.name}
              onChange={(e) => setNewUser((p) => ({ ...p, name: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="email"
              required
              placeholder="Email address"
              value={newUser.email}
              onChange={(e) => setNewUser((p) => ({ ...p, email: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="password"
              required
              minLength={6}
              placeholder="Password (min 6 chars)"
              value={newUser.password}
              onChange={(e) => setNewUser((p) => ({ ...p, password: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              value={newUser.role}
              onChange={(e) => setNewUser((p) => ({ ...p, role: e.target.value as Role }))}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="farmer">Farmer</option>
              <option value="agronomist">Agronomist</option>
              <option value="super_admin">Super Admin</option>
            </select>
            <button
              type="submit"
              className="w-full rounded-xl bg-forest-600 py-2.5 text-sm font-semibold text-white hover:bg-forest-700"
            >
              Create User
            </button>
          </form>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-forest-600" />
            <h2 className="text-base font-bold text-slate-900">Registered Accounts ({users.length})</h2>
          </div>

          <div className="mt-4 space-y-2.5 text-sm text-slate-700">
            {users.map((u) => {
              const isSelf = currentUser?.id === u.id;
              const active = u.is_active ?? true;
              return (
                <div
                  key={u.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5"
                >
                  <div>
                    <div className="font-semibold text-slate-900">
                      {u.name}
                      {isSelf && (
                        <span className="ml-2 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-700">
                          You
                        </span>
                      )}
                      {!active && (
                        <span className="ml-2 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-rose-700">
                          Disabled
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500">{u.email}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label={`Role for ${u.email}`}
                      disabled={isSelf}
                      value={u.role}
                      onChange={(e) => void handleRoleChange(u.id, e.target.value as Role)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold disabled:opacity-60"
                    >
                      <option value="farmer">Farmer</option>
                      <option value="agronomist">Agronomist</option>
                      <option value="super_admin">Super Admin</option>
                    </select>
                    <button
                      type="button"
                      disabled={isSelf}
                      onClick={() => void handleToggleActive(u)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                    >
                      {active ? "Disable" : "Enable"}
                    </button>
                    <button
                      type="button"
                      disabled={isSelf}
                      onClick={() => void handleDeleteUser(u)}
                      aria-label={`Delete ${u.email}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </RoleGuard>
  );
}
