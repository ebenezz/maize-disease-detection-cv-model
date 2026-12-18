"use client";

import { useCallback, useEffect, useState } from "react";
import { KeyRound, Plus, Search, Shield, Trash2, UserCheck, Users, X } from "lucide-react";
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
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newUser, setNewUser] = useState({ name: "", email: "", password: "", role: "farmer" as Role });
  const [creating, setCreating] = useState(false);

  const [resetTarget, setResetTarget] = useState<User | null>(null);
  const [tempPassword, setTempPassword] = useState("");
  const [resetting, setResetting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<User | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      setUsers(await fetchUsers());
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load users", "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      await createAdminUser(newUser);
      setNewUser({ name: "", email: "", password: "", role: "farmer" });
      setCreateModalOpen(false);
      showToast("Created new user account.", "success");
      await loadUsers();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to create user", "error");
    } finally {
      setCreating(false);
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

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget || tempPassword.length < 6) return;
    setResetting(true);
    try {
      await adminResetUserPassword(resetTarget.id, tempPassword);
      showToast(`Password reset for ${resetTarget.email}.`, "success");
      setResetTarget(null);
      setTempPassword("");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to reset password", "error");
    } finally {
      setResetting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteAdminUser(deleteTarget.id);
      showToast(`Deleted ${deleteTarget.name}.`, "info");
      setDeleteTarget(null);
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

  const farmerCount = users.filter((u) => u.role === "farmer").length;
  const agroCount = users.filter((u) => u.role === "agronomist").length;
  const activeCount = users.filter((u) => u.is_active ?? true).length;

  return (
    <RoleGuard allowedRoles={["super_admin"]}>
      <div className="space-y-5">
        {/* KPI Strip */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Total Users", value: users.length, icon: Users },
            { label: "Farmers", value: farmerCount, icon: UserCheck },
            { label: "Agronomists", value: agroCount, icon: Shield },
            { label: "Active Accounts", value: activeCount, icon: UserCheck },
          ].map((stat) => {
            const Icon = stat.icon;
            return (
              <div
                key={stat.label}
                className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {stat.label}
                  </div>
                  <div className="mt-1 text-2xl font-bold text-slate-900">{stat.value}</div>
                </div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-forest-100 text-forest-700">
                  <Icon className="h-5 w-5" />
                </div>
              </div>
            );
          })}
        </section>

        {/* Full-Width User Directory Table */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">User Directory</h2>
              <p className="text-xs text-slate-500">
                Manage Farmer, Agronomist, and Super Admin accounts ({filteredUsers.length} shown).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCreateModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-forest-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-forest-700"
            >
              <Plus className="h-4 w-4" />
              Add User
            </button>
          </div>

          {/* Search & Filters */}
          <div className="mt-4 flex flex-wrap gap-2.5">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search by name or email..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-forest-600"
              />
            </div>

            <select
              aria-label="Filter by role"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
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
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="disabled">Disabled</option>
            </select>
          </div>

          {/* Clean Table */}
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                  <th className="py-3 pr-4">User</th>
                  <th className="py-3 pr-4">Role</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 pr-4">Created</th>
                  <th className="py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      Loading users...
                    </td>
                  </tr>
                ) : filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      No users match your filters.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => {
                    const isSelf = currentUser?.id === u.id;
                    const active = u.is_active ?? true;
                    return (
                      <tr key={u.id} className="hover:bg-slate-50/70">
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-forest-100 text-xs font-bold uppercase text-forest-700">
                              {u.name.slice(0, 2)}
                            </div>
                            <div>
                              <div className="font-semibold text-slate-900">
                                {u.name}
                                {isSelf && (
                                  <span className="ml-2 rounded-full bg-forest-100 px-2 py-0.5 text-[10px] font-bold uppercase text-forest-700">
                                    You
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-slate-500">{u.email}</div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 pr-4">
                          <select
                            aria-label={`Role for ${u.email}`}
                            disabled={isSelf}
                            value={u.role}
                            onChange={(e) => void handleRoleChange(u.id, e.target.value as Role)}
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 disabled:opacity-60"
                          >
                            <option value="farmer">Farmer</option>
                            <option value="agronomist">Agronomist</option>
                            <option value="super_admin">Super Admin</option>
                          </select>
                        </td>

                        <td className="py-3 pr-4">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              active ? "bg-forest-100 text-forest-700" : "bg-rose-100 text-rose-700"
                            }`}
                          >
                            {active ? "Active" : "Disabled"}
                          </span>
                        </td>

                        <td className="py-3 pr-4 text-xs text-slate-500">
                          {new Date(u.created_at).toLocaleDateString()}
                        </td>

                        <td className="py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setResetTarget(u);
                                setTempPassword("");
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              <KeyRound className="h-3.5 w-3.5" />
                              Reset PW
                            </button>
                            <button
                              type="button"
                              disabled={isSelf}
                              onClick={() => void handleToggleActive(u)}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                            >
                              {active ? "Disable" : "Enable"}
                            </button>
                            <button
                              type="button"
                              disabled={isSelf}
                              onClick={() => setDeleteTarget(u)}
                              aria-label={`Delete ${u.email}`}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Create User Modal */}
      {createModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          onClick={() => setCreateModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Create New User</h3>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateUser} className="mt-4 space-y-3">
              <label className="block text-xs font-semibold text-slate-600">
                Full Name
                <input
                  type="text"
                  required
                  minLength={2}
                  value={newUser.name}
                  onChange={(e) => setNewUser((p) => ({ ...p, name: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-600">
                Email Address
                <input
                  type="email"
                  required
                  value={newUser.email}
                  onChange={(e) => setNewUser((p) => ({ ...p, email: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-600">
                Temporary Password
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newUser.password}
                  onChange={(e) => setNewUser((p) => ({ ...p, password: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-600">
                Role
                <select
                  value={newUser.role}
                  onChange={(e) => setNewUser((p) => ({ ...p, role: e.target.value as Role }))}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="farmer">Farmer</option>
                  <option value="agronomist">Agronomist</option>
                  <option value="super_admin">Super Admin</option>
                </select>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-xl bg-forest-600 px-4 py-2 text-xs font-semibold text-white hover:bg-forest-700 disabled:opacity-50"
                >
                  {creating ? "Creating..." : "Create Account"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          onClick={() => setResetTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-slate-900">Reset Password</h3>
            <p className="mt-1 text-xs text-slate-500">
              Set a new temporary password for <strong>{resetTarget.email}</strong>.
            </p>
            <form onSubmit={handleResetPassword} className="mt-4 space-y-3">
              <input
                type="password"
                required
                minLength={6}
                placeholder="New password (min 6 characters)"
                value={tempPassword}
                onChange={(e) => setTempPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-forest-600"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resetting}
                  className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                >
                  {resetting ? "Updating..." : "Update Password"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-slate-900">Delete Account?</h3>
            <p className="mt-1 text-xs text-slate-600">
              Are you sure you want to permanently delete <strong>{deleteTarget.name}</strong> ({deleteTarget.email})?
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Delete User
              </button>
            </div>
          </div>
        </div>
      )}
    </RoleGuard>
  );
}
