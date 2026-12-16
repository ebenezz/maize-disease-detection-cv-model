"use client";

import { useCallback, useEffect, useState } from "react";
import { KeyRound, Search, Trash2, UserPlus, Users } from "lucide-react";
import { useAppContext } from "@/components/AppProvider";
import { RoleGuard } from "@/components/RoleGuard";
import {
  adminResetUserPassword,
  createAdminUser,
  deleteAdminUser,
  fetchUsers,
  updateAdminUser,
} from "@/lib/api";
import type { Role, User } from "@/lib/types";

export default function AdminUsersPage() {
  const { user: currentUser, showToast } = useAppContext();
  const [users, setUsers] = useState<User[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [resettingUserId, setResettingUserId] = useState<number | null>(null);
  const [tempPassword, setTempPassword] = useState("");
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

  const handleResetPassword = async (target: User) => {
    if (tempPassword.length < 6) {
      showToast("Password must be at least 6 characters.", "error");
      return;
    }
    try {
      await adminResetUserPassword(target.id, tempPassword);
      setResettingUserId(null);
      setTempPassword("");
      showToast(`Reset password for ${target.email}.`, "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to reset password", "error");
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

  const filteredUsers = users.filter((u) => {
    if (roleFilter !== "all" && u.role !== roleFilter) return false;
    const active = u.is_active ?? true;
    if (statusFilter === "active" && !active) return false;
    if (statusFilter === "disabled" && active) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      return u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
    }
    return true;
  });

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
            <h2 className="text-base font-bold text-slate-900">
              Registered Accounts ({filteredUsers.length} of {users.length})
            </h2>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search name or email..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-sm outline-none focus:border-forest-600"
              />
            </div>
            <select
              aria-label="Filter by role"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
            >
              <option value="all">All Roles</option>
              <option value="farmer">Farmer</option>
              <option value="agronomist">Agronomist</option>
              <option value="super_admin">Super Admin</option>
            </select>
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
            >
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="disabled">Disabled</option>
            </select>
          </div>

          <div className="mt-4 space-y-2.5 text-sm text-slate-700">
            {filteredUsers.map((u) => {
              const isSelf = currentUser?.id === u.id;
              const active = u.is_active ?? true;
              return (
                <div key={u.id} className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-slate-900">
                        {u.name}
                        {isSelf && (
                          <span className="ml-2 rounded bg-forest-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-forest-700">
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
                    <div className="flex flex-wrap items-center gap-1.5">
                      <select
                        aria-label={`Role for ${u.email}`}
                        disabled={isSelf}
                        value={u.role}
                        onChange={(e) => void handleRoleChange(u.id, e.target.value as Role)}
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold disabled:opacity-60"
                      >
                        <option value="farmer">Farmer</option>
                        <option value="agronomist">Agronomist</option>
                        <option value="super_admin">Super Admin</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          setResettingUserId(resettingUserId === u.id ? null : u.id);
                          setTempPassword("");
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        <KeyRound className="h-3 w-3" />
                        Reset PW
                      </button>
                      <button
                        type="button"
                        disabled={isSelf}
                        onClick={() => void handleToggleActive(u)}
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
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

                  {resettingUserId === u.id && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-2.5">
                      <input
                        type="password"
                        minLength={6}
                        placeholder="New temporary password (min 6 chars)"
                        value={tempPassword}
                        onChange={(e) => setTempPassword(e.target.value)}
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-forest-600"
                      />
                      <button
                        type="button"
                        onClick={() => void handleResetPassword(u)}
                        className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                      >
                        Set Password
                      </button>
                      <button
                        type="button"
                        onClick={() => setResettingUserId(null)}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-600"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </RoleGuard>
  );
}
