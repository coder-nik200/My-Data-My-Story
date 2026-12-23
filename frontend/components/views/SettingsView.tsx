"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { apiFetch } from "../../lib/api";
import type { ActivityCategory, UserSettings } from "../../lib/types";
import { SectionHeader } from "../ui/Primitives";

export function SettingsView({
  settings,
  categories,
  dark,
  onToggleDark,
  onSettingsSaved,
  onCategoriesChanged,
  onToast,
}: {
  settings: UserSettings;
  categories: ActivityCategory[];
  dark: boolean;
  onToggleDark: (isDark: boolean) => void;
  onSettingsSaved: () => Promise<void>;
  onCategoriesChanged: () => Promise<void>;
  onToast: (msg: string, kind?: "success" | "error") => void;
}) {
  const [form, setForm] = useState<UserSettings>(settings);
  const [saving, setSaving] = useState(false);

  const [newCat, setNewCat] = useState({ name: "", color: "#4F7CF5", description: "" });
  const [authUser, setAuthUser] = useState<any>(null);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [authForm, setAuthForm] = useState({ name: "", email: "", password: "" });

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  useEffect(() => {
    apiFetch("/api/auth/me")
      .then((d) => setAuthUser(d.authenticated ? d.user : null))
      .catch(() => {});
  }, []);

  async function savePreferences(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      onToggleDark(form.theme === "dark");
      onToast("Preferences saved", "success");
      await onSettingsSaved();
    } catch (err: any) {
      onToast(err?.message || "Could not save settings", "error");
    } finally {
      setSaving(false);
    }
  }

  async function createCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!newCat.name.trim()) return;
    try {
      await apiFetch("/api/activities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newCat.name.trim(),
          color: newCat.color,
          description: newCat.description || null,
          counts_toward_total: true,
        }),
      });
      setNewCat({ name: "", color: "#4F7CF5", description: "" });
      onToast("Activity category added", "success");
      await onCategoriesChanged();
    } catch (err: any) {
      onToast(err?.message || "Could not add category", "error");
    }
  }

  async function deleteCategory(cat: ActivityCategory) {
    try {
      await apiFetch(`/api/activities/${cat.id}`, { method: "DELETE" });
      onToast(`Deleted "${cat.name}"`, "success");
      await onCategoriesChanged();
    } catch (err: any) {
      onToast(err?.message || "Cannot delete category", "error");
    }
  }

  async function submitAuth(e: React.FormEvent) {
    e.preventDefault();
    try {
      const endpoint = authMode === "register" ? "/api/auth/register" : "/api/auth/login";
      const user = await apiFetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(authForm),
      });
      setAuthUser(user);
      setAuthForm({ name: "", email: "", password: "" });
      onToast(`Signed in as ${user.name}`, "success");
    } catch (err: any) {
      onToast(err?.message || "Authentication failed", "error");
    }
  }

  async function logout() {
    await apiFetch("/api/auth/logout", { method: "POST" });
    setAuthUser(null);
    onToast("Signed out", "success");
  }

  return (
    <div>
      {/* Profile & Preferences */}
      <section className="section-band">
        <SectionHeader
          chapter="Workspace"
          title="Profile & preferences"
          description="Persisted to the database and applied across charts, dates, reports, and warnings."
        />
        <form onSubmit={savePreferences} className="panel-surface">
          <div className="form-grid three" style={{ marginBottom: 14 }}>
            <div className="field">
              <label>Display name</label>
              <input
                value={form.display_name}
                onChange={(e) => setForm({ ...form, display_name: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Registration number</label>
              <input
                value={form.registration_no}
                onChange={(e) => setForm({ ...form, registration_no: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Course / Cohort</label>
              <input
                value={form.course}
                onChange={(e) => setForm({ ...form, course: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Theme</label>
              <select
                value={form.theme}
                onChange={(e) => {
                  const t = e.target.value;
                  setForm({ ...form, theme: t });
                  onToggleDark(t === "dark");
                }}
              >
                <option value="dark">Dark (Charcoal #101114)</option>
                <option value="light">Light (Warm Paper #F7F7F3)</option>
              </select>
            </div>
            <div className="field">
              <label>Date format</label>
              <select
                value={form.date_format}
                onChange={(e) => setForm({ ...form, date_format: e.target.value })}
              >
                <option value="DD MMM YYYY">DD MMM YYYY (04 Dec 2026)</option>
                <option value="MM/DD/YYYY">MM/DD/YYYY (12/04/2026)</option>
                <option value="YYYY-MM-DD">YYYY-MM-DD (2026-12-04)</option>
              </select>
            </div>
            <div className="field">
              <label>Timezone</label>
              <select
                value={form.timezone}
                onChange={(e) => setForm({ ...form, timezone: e.target.value })}
              >
                <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                <option value="UTC">UTC</option>
                <option value="America/New_York">America/New_York</option>
                <option value="Europe/London">Europe/London</option>
              </select>
            </div>
            <div className="field">
              <label>Daily warning limit (min)</label>
              <input
                type="number"
                min={60}
                max={1440}
                value={form.daily_limit_minutes}
                onChange={(e) => setForm({ ...form, daily_limit_minutes: Number(e.target.value) })}
              />
            </div>
          </div>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? "Saving…" : "Save preferences"}
          </button>
        </form>
      </section>

      {/* Activity Category Manager */}
      <section className="section-band">
        <SectionHeader
          chapter="Taxonomy"
          title="Activity categories"
          description="Manage tracked categories and colors. Categories with historical entries are protected from deletion."
        />
        <div className="table-scroll" style={{ marginBottom: 16 }}>
          <table className="editorial-table">
            <thead>
              <tr>
                <th>Category</th>
                <th>Description</th>
                <th>Color</th>
                <th className="num">Actions</th>
              </tr>
            </thead>
            <tbody>
              {categories.map((c) => (
                <tr key={c.id}>
                  <td>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                      <i className="dot" style={{ background: c.color }} />
                      <strong>{c.name}</strong>
                    </span>
                  </td>
                  <td style={{ color: "var(--muted)" }}>{c.description || "Custom category"}</td>
                  <td className="mono" style={{ fontSize: 11, color: "var(--muted)" }}>
                    {c.color}
                  </td>
                  <td className="num">
                    <button type="button" className="action-link danger" onClick={() => deleteCategory(c)}>
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <form onSubmit={createCategory} className="panel-surface">
          <div className="form-grid three" style={{ alignItems: "end" }}>
            <div className="field">
              <label>New category name</label>
              <input
                required
                placeholder="e.g. Reading"
                value={newCat.name}
                onChange={(e) => setNewCat({ ...newCat, name: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Description</label>
              <input
                placeholder="Optional note"
                value={newCat.description}
                onChange={(e) => setNewCat({ ...newCat, description: e.target.value })}
              />
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input
                type="color"
                aria-label="Category color"
                value={newCat.color}
                onChange={(e) => setNewCat({ ...newCat, color: e.target.value })}
                style={{ width: 38, height: 36, border: "1px solid var(--border)", background: "var(--bg)", padding: 2 }}
              />
              <button type="submit" className="btn-primary">
                <Plus size={14} /> Add category
              </button>
            </div>
          </div>
        </form>
      </section>

      {/* Account Auth */}
      <section className="section-band">
        <SectionHeader
          chapter="Security"
          title="Account session"
          description="Password hashing via scrypt with signed HttpOnly session cookies for local or hosted deployments."
        />
        <div className="panel-surface">
          {authUser ? (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
              <div>
                <strong>{authUser.name}</strong>
                <div className="mono" style={{ fontSize: 11, color: "var(--muted)" }}>
                  {authUser.email} · Active signed session
                </div>
              </div>
              <button type="button" className="btn-secondary" onClick={logout}>
                Sign out
              </button>
            </div>
          ) : (
            <form onSubmit={submitAuth}>
              <div className="period-tabs" style={{ marginBottom: 14 }}>
                <button
                  type="button"
                  className={`period-tab${authMode === "login" ? " active" : ""}`}
                  onClick={() => setAuthMode("login")}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  className={`period-tab${authMode === "register" ? " active" : ""}`}
                  onClick={() => setAuthMode("register")}
                >
                  Create account
                </button>
              </div>
              <div className="form-grid three" style={{ alignItems: "end" }}>
                {authMode === "register" && (
                  <div className="field">
                    <label>Name</label>
                    <input
                      required
                      value={authForm.name}
                      onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
                    />
                  </div>
                )}
                <div className="field">
                  <label>Email</label>
                  <input
                    type="email"
                    required
                    value={authForm.email}
                    onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Password (min 8 chars)</label>
                  <input
                    type="password"
                    minLength={8}
                    required
                    value={authForm.password}
                    onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                  />
                </div>
                <button type="submit" className="btn-primary">
                  {authMode === "register" ? "Register" : "Sign in"}
                </button>
              </div>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
