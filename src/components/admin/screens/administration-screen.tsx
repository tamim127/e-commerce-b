"use client";

import { useState, type FormEvent } from "react";
import { Loader2, Pencil, Plus, Trash2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { USER_STATUS } from "@/lib/admin/format";
import { can } from "@/lib/admin/permissions";
import { apiFetch, useApiQuery, type Page } from "@/lib/admin/use-api";
import { useMutation } from "@/lib/admin/use-mutation";
import { toast } from "@/lib/toast";
import { useAdminI18n } from "../admin-i18n";
import { useAdminUser } from "../admin-context";
import { ConfirmDialog } from "../confirm-dialog";
import { RequirePermission } from "../require-permission";
import { TabPanel, Tabs } from "../tabs";
import {
  Card,
  CheckboxField,
  FilterSelect,
  InlineError,
  PageHeader,
  Pagination,
  QueryBoundary,
  SearchBox,
  StatusBadge,
  Table,
  Td,
  TextField,
  Th,
  Toolbar,
} from "../ui";

interface Role {
  id: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissions: string[];
  userCount: number;
}
interface Permission {
  key: string;
  description: string | null;
}

// ---------------------------------------------------------------- Roles

function RoleDialog({ role, permissions, onClose }: { role: Role | null; permissions: Permission[]; onClose: (saved: boolean) => void }) {
  const [name, setName] = useState(role?.name ?? "");
  const [description, setDescription] = useState(role?.description ?? "");
  const [selected, setSelected] = useState<Set<string>>(new Set(role?.permissions ?? []));
  const m = useMutation();
  const { pick } = useAdminI18n();
  const wildcard = selected.has("*");

  function toggle(key: string, on: boolean) {
    setSelected((s) => {
      const next = new Set(s);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const perms = Array.from(selected);
    const res = await m.run(
      () =>
        role
          ? apiFetch(`/admin/roles/${role.id}`, { method: "PATCH", json: { description, permissions: perms } })
          : apiFetch("/admin/roles", { method: "POST", json: { name, description, permissions: perms } }),
      role ? pick("রোল হালনাগাদ হয়েছে", "Role updated") : pick("রোল তৈরি হয়েছে", "Role created"),
    );
    if (res !== undefined) onClose(true);
  }

  // Group by resource ("orders:read" -> "orders").
  const groups = new Map<string, Permission[]>();
  for (const p of permissions) {
    const g = p.key.split(":")[0];
    groups.set(g, [...(groups.get(g) ?? []), p]);
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !m.pending && onClose(false)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{role ? pick(`রোল: ${role.name}`, `Role: ${role.name}`) : pick("নতুন রোল", "New role")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField
              label={pick("নাম", "Name")}
              required
              disabled={Boolean(role)}
              value={name}
              onChange={(e) => setName(e.target.value)}
              hint={pick("ছোট হাতের ইংরেজি, সংখ্যা ও _ (যেমন: warehouse)", "Lowercase English letters, digits and _ (e.g. warehouse)")}
              error={m.fieldErrors.name}
            />
            <TextField
              label={pick("বিবরণ", "Description")}
              value={description}
              maxLength={200}
              onChange={(e) => setDescription(e.target.value)}
              error={m.fieldErrors.description}
            />
          </div>
          {role?.isSystem ? (
            <p className="text-xs text-amber-800">
              {pick(
                "এটি সিস্টেম রোল। অনুমতি পরিবর্তন সব সংশ্লিষ্ট স্টাফের উপর প্রভাব ফেলবে।",
                "This is a system role. Changing its permissions affects all staff who hold it.",
              )}
            </p>
          ) : null}
          {wildcard ? (
            <p className="rounded-lg bg-brand-50 p-3 text-sm text-brand-900">{pick("এই রোলে সব অনুমতি (*) আছে।", "This role has all permissions (*).")}</p>
          ) : (
            <fieldset className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <legend className="mb-2 text-sm font-medium text-ink-800">{pick("অনুমতি", "Permissions")}</legend>
              {Array.from(groups.entries()).map(([g, perms]) => (
                <div key={g} className="rounded-lg border border-border p-3">
                  <p className="mb-2 text-xs font-semibold text-ink-500 uppercase">{g}</p>
                  <div className="flex flex-col gap-2">
                    {perms.map((p) => (
                      <CheckboxField
                        key={p.key}
                        label={p.key}
                        hint={p.description ?? undefined}
                        checked={selected.has(p.key)}
                        onChange={(e) => toggle(p.key, e.target.checked)}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </fieldset>
          )}
          {m.fieldErrors.permissions ? (
            <p role="alert" className="text-xs text-rose-700">
              {m.fieldErrors.permissions}
            </p>
          ) : null}
          <InlineError message={m.error} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onClose(false)} disabled={m.pending}>
              {pick("বাতিল", "Cancel")}
            </Button>
            <Button type="submit" disabled={m.pending} aria-busy={m.pending}>
              {m.pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
              {pick("সংরক্ষণ করুন", "Save")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RolesTab() {
  const roles = useApiQuery<Role[]>("/admin/roles");
  const perms = useApiQuery<Permission[]>("/admin/permissions");
  const [dialog, setDialog] = useState<{ role: Role | null; key: number } | null>(null);
  const [toDelete, setToDelete] = useState<Role | null>(null);
  const { pick, count } = useAdminI18n();

  return (
    <Card>
      <Toolbar>
        <p className="text-sm text-ink-600">
          {pick(
            "রোল অনুযায়ী স্টাফের অনুমতি নির্ধারিত হয়। সার্ভার প্রতিটি অনুরোধে অনুমতি যাচাই করে।",
            "Staff permissions are set by role. The server checks permissions on every request.",
          )}
        </p>
        <Button className="sm:ml-auto" disabled={!perms.data} onClick={() => setDialog({ role: null, key: Date.now() })}>
          <Plus aria-hidden /> {pick("নতুন রোল", "New role")}
        </Button>
      </Toolbar>
      <QueryBoundary
        loading={roles.loading}
        error={roles.error ?? perms.error}
        onRetry={() => (roles.reload(), perms.reload())}
        empty={roles.data ? roles.data.length === 0 : undefined}
      >
        <Table label={pick("রোলসমূহ", "Roles")}>
          <thead>
            <tr>
              <Th>{pick("রোল", "Role")}</Th>
              <Th>{pick("অনুমতি", "Permissions")}</Th>
              <Th>{pick("ব্যবহারকারী", "Users")}</Th>
              <Th className="text-right">{pick("কাজ", "Action")}</Th>
            </tr>
          </thead>
          <tbody>
            {roles.data?.map((r) => (
              <tr key={r.id}>
                <Td>
                  <p className="font-medium">{r.name}</p>
                  <p className="text-xs text-ink-500">{r.description ?? ""}</p>
                  {r.isSystem ? <StatusBadge label={pick("সিস্টেম", "System")} /> : null}
                </Td>
                <Td className="max-w-md text-xs text-ink-600">{r.permissions.length ? r.permissions.join(", ") : "—"}</Td>
                <Td>{count(r.userCount)}</Td>
                <Td className="text-right whitespace-nowrap">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={!perms.data}
                    onClick={() => setDialog({ role: r, key: Date.now() })}
                    aria-label={pick(`${r.name} সম্পাদনা`, `Edit ${r.name}`)}
                  >
                    <Pencil aria-hidden /> {pick("সম্পাদনা", "Edit")}
                  </Button>
                  {!r.isSystem ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-rose-700"
                      onClick={() => setToDelete(r)}
                      aria-label={pick(`${r.name} মুছুন`, `Delete ${r.name}`)}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  ) : null}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </QueryBoundary>
      {dialog && perms.data ? (
        <RoleDialog
          key={dialog.key}
          role={dialog.role}
          permissions={perms.data}
          onClose={(saved) => {
            setDialog(null);
            if (saved) roles.reload();
          }}
        />
      ) : null}
      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={pick("রোলটি মুছবেন?", "Delete this role?")}
        description={
          toDelete
            ? pick(
                `“${toDelete.name}” রোল মুছে যাবে। কোনো ব্যবহারকারীর এই রোল থাকলে সার্ভার মুছতে দেবে না।`,
                `The “${toDelete.name}” role will be deleted. The server will not delete it while any user still has it.`,
              )
            : undefined
        }
        confirmLabel={pick("মুছে ফেলুন", "Delete")}
        onConfirm={async () => {
          if (!toDelete) return;
          await apiFetch(`/admin/roles/${toDelete.id}`, { method: "DELETE" });
          toast.success(pick("রোল মুছে ফেলা হয়েছে", "Role deleted"));
          roles.reload();
        }}
      />
    </Card>
  );
}

// ---------------------------------------------------------------- Staff

interface Staff {
  id: string;
  fullName: string;
  email: string;
  status: string;
  lastLoginAt: string | null;
  roles: { id: string; name: string }[];
}
interface CustomerHit {
  id: string;
  fullName: string;
  email: string;
}

function AssignRolesDialog({
  user,
  roles,
  onClose,
}: {
  user: { id: string; fullName: string; email: string; roleIds: string[] };
  roles: Role[];
  onClose: (saved: boolean) => void;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set(user.roleIds));
  const m = useMutation();
  const { pick } = useAdminI18n();

  async function save() {
    const res = await m.run(
      () => apiFetch(`/admin/users/${user.id}/roles`, { method: "PUT", json: { roleIds: Array.from(selected) } }),
      pick("রোল হালনাগাদ হয়েছে", "Role updated"),
    );
    if (res !== undefined) onClose(true);
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !m.pending && onClose(false)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{pick(`রোল নির্ধারণ: ${user.fullName}`, `Assign roles: ${user.fullName}`)}</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-ink-600">{user.email}</p>
        <fieldset className="flex flex-col gap-2">
          <legend className="sr-only">{pick("রোল", "Roles")}</legend>
          {roles.map((r) => (
            <CheckboxField
              key={r.id}
              label={r.name}
              hint={r.description ?? undefined}
              checked={selected.has(r.id)}
              onChange={(e) =>
                setSelected((s) => {
                  const next = new Set(s);
                  if (e.target.checked) next.add(r.id);
                  else next.delete(r.id);
                  return next;
                })
              }
            />
          ))}
        </fieldset>
        {m.fieldErrors.roleIds ? <p className="text-xs text-rose-700">{m.fieldErrors.roleIds}</p> : null}
        <InlineError message={m.error} />
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => onClose(false)} disabled={m.pending}>
            {pick("বাতিল", "Cancel")}
          </Button>
          <Button onClick={save} disabled={m.pending} aria-busy={m.pending}>
            {m.pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
            {pick("সংরক্ষণ করুন", "Save")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function AddStaffDialog({ onPick, onClose }: { onPick: (u: CustomerHit) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const hits = useApiQuery<Page<CustomerHit>>(q.trim().length >= 3 ? "/admin/customers" : null, { q: q.trim(), pageSize: 10 });
  const { pick } = useAdminI18n();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{pick("বিদ্যমান অ্যাকাউন্টকে স্টাফ করুন", "Make an existing account staff")}</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-ink-600">
          {pick(
            "ব্যক্তিকে আগে স্টোরে নিজের অ্যাকাউন্ট খুলতে হবে। তারপর ইমেইল দিয়ে খুঁজে রোল দিন।",
            "The person must first open an account on the store. Then find them by email and assign a role.",
          )}
        </p>
        <SearchBox value={q} onChange={setQ} placeholder={pick("ইমেইল বা নাম (অন্তত ৩ অক্ষর)", "Email or name (at least 3 characters)")} />
        {q.trim().length >= 3 ? (
          <QueryBoundary
            loading={hits.loading}
            error={hits.error}
            empty={hits.data ? hits.data.items.length === 0 : undefined}
            emptyTitle={pick("কোনো অ্যাকাউন্ট পাওয়া যায়নি", "No account found")}
          >
            <ul className="divide-y divide-border">
              {hits.data?.items.map((u) => (
                <li key={u.id} className="flex items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{u.fullName}</p>
                    <p className="truncate text-xs text-ink-500">{u.email}</p>
                  </div>
                  <Button size="sm" onClick={() => onPick(u)}>
                    {pick("বেছে নিন", "Select")}
                  </Button>
                </li>
              ))}
            </ul>
          </QueryBoundary>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function StaffTab() {
  const [page, setPage] = useState(1);
  const staff = useApiQuery<Page<Staff>>("/admin/staff", { page, pageSize: 20 });
  const roles = useApiQuery<Role[]>("/admin/roles");
  const [assign, setAssign] = useState<{ id: string; fullName: string; email: string; roleIds: string[] } | null>(null);
  const [adding, setAdding] = useState(false);
  const { pick, status: badge, dateTime } = useAdminI18n();

  return (
    <Card>
      <Toolbar>
        <p className="text-sm text-ink-600">{pick("কাস্টমার ছাড়া অন্য রোল আছে এমন অ্যাকাউন্ট।", "Accounts with a role other than customer.")}</p>
        <Button className="sm:ml-auto" onClick={() => setAdding(true)} disabled={!roles.data}>
          <UserPlus aria-hidden /> {pick("স্টাফ যোগ করুন", "Add staff")}
        </Button>
      </Toolbar>
      <QueryBoundary
        loading={staff.loading}
        error={staff.error}
        onRetry={staff.reload}
        empty={staff.data ? staff.data.items.length === 0 : undefined}
        emptyTitle={pick("কোনো স্টাফ নেই", "No staff")}
      >
        <Table label={pick("স্টাফ", "Staff")}>
          <thead>
            <tr>
              <Th>{pick("নাম", "Name")}</Th>
              <Th>{pick("রোল", "Role")}</Th>
              <Th>{pick("অবস্থা", "Status")}</Th>
              <Th>{pick("সর্বশেষ লগইন", "Last login")}</Th>
              <Th className="text-right">{pick("কাজ", "Action")}</Th>
            </tr>
          </thead>
          <tbody>
            {staff.data?.items.map((s) => (
              <tr key={s.id}>
                <Td>
                  <p className="font-medium">{s.fullName}</p>
                  <p className="text-xs text-ink-500">{s.email}</p>
                </Td>
                <Td>{s.roles.map((r) => r.name).join(", ")}</Td>
                <Td>
                  <StatusBadge {...badge(USER_STATUS, s.status)} />
                </Td>
                <Td className="whitespace-nowrap">{dateTime(s.lastLoginAt)}</Td>
                <Td className="text-right">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={!roles.data}
                    onClick={() => setAssign({ id: s.id, fullName: s.fullName, email: s.email, roleIds: s.roles.map((r) => r.id) })}
                    aria-label={pick(`${s.fullName || s.email}: রোল পরিবর্তন`, `${s.fullName || s.email}: change role`)}
                  >
                    <Pencil aria-hidden /> {pick("রোল", "Role")}
                  </Button>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
        {staff.data ? <Pagination page={staff.data.page} pageSize={staff.data.pageSize} total={staff.data.total} onPage={setPage} /> : null}
      </QueryBoundary>
      {adding ? (
        <AddStaffDialog
          onClose={() => setAdding(false)}
          onPick={(u) => {
            setAdding(false);
            const customerRole = roles.data?.find((r) => r.name === "customer");
            setAssign({ id: u.id, fullName: u.fullName, email: u.email, roleIds: customerRole ? [customerRole.id] : [] });
          }}
        />
      ) : null}
      {assign && roles.data ? (
        <AssignRolesDialog
          key={assign.id}
          user={assign}
          roles={roles.data}
          onClose={(saved) => {
            setAssign(null);
            if (saved) staff.reload();
          }}
        />
      ) : null}
    </Card>
  );
}

// ---------------------------------------------------------------- Audit log

interface AuditItem {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: unknown;
  ip: string | null;
  createdAt: string;
  actor: { id: string; fullName: string; email: string } | null;
}

function AuditTab() {
  const facets = useApiQuery<{ entityTypes: string[]; actions: string[] }>("/admin/audit-logs/facets");
  const [entityType, setEntityType] = useState("");
  const [action, setAction] = useState("");
  const [entityId, setEntityId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const list = useApiQuery<Page<AuditItem>>("/admin/audit-logs", {
    entityType,
    action,
    entityId: entityId.trim(),
    from: from ? new Date(`${from}T00:00:00+06:00`).toISOString() : "",
    to: to ? new Date(`${to}T23:59:59.999+06:00`).toISOString() : "",
    page,
    pageSize: 25,
  });
  const reset = <T,>(fn: (v: T) => void) => (v: T) => (fn(v), setPage(1));
  const { pick, dateTime } = useAdminI18n();

  return (
    <Card>
      <Toolbar>
        <FilterSelect
          label={pick("ধরন", "Type")}
          value={entityType}
          onChange={reset(setEntityType)}
          options={[{ value: "", label: pick("সব", "All") }, ...(facets.data?.entityTypes ?? []).map((t) => ({ value: t, label: t }))]}
        />
        <FilterSelect
          label={pick("কাজ", "Action")}
          value={action}
          onChange={reset(setAction)}
          options={[{ value: "", label: pick("সব", "All") }, ...(facets.data?.actions ?? []).map((t) => ({ value: t, label: t }))]}
        />
        <SearchBox
          value={entityId}
          onChange={reset(setEntityId)}
          placeholder={pick("আইডি (যেমন অর্ডার নম্বর)", "ID (e.g. order number)")}
          label={pick("এন্টিটি আইডি", "Entity ID")}
        />
        <TextField label={pick("থেকে", "From")} type="date" value={from} onChange={(e) => reset(setFrom)(e.target.value)} />
        <TextField label={pick("পর্যন্ত", "To")} type="date" value={to} onChange={(e) => reset(setTo)(e.target.value)} />
      </Toolbar>
      <QueryBoundary
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        empty={list.data ? list.data.items.length === 0 : undefined}
        emptyTitle={pick("কোনো রেকর্ড নেই", "No records")}
      >
        <Table label={pick("অডিট লগ", "Audit log")}>
          <thead>
            <tr>
              <Th>{pick("সময়", "Time")}</Th>
              <Th>{pick("কে", "Who")}</Th>
              <Th>{pick("কাজ", "Action")}</Th>
              <Th>{pick("কী", "What")}</Th>
              <Th>{pick("বিস্তারিত", "Details")}</Th>
            </tr>
          </thead>
          <tbody>
            {list.data?.items.map((a) => (
              <tr key={a.id}>
                <Td className="whitespace-nowrap">{dateTime(a.createdAt)}</Td>
                <Td>{a.actor ? `${a.actor.fullName} (${a.actor.email})` : pick("সিস্টেম", "System")}</Td>
                <Td className="font-mono text-xs">{a.action}</Td>
                <Td className="text-xs">
                  {a.entityType}
                  {a.entityId ? <span className="block break-all text-ink-500">{a.entityId}</span> : null}
                </Td>
                <Td className="max-w-xs">
                  {a.metadata ? (
                    <details>
                      <summary className="cursor-pointer text-xs text-brand-700">{pick("দেখুন", "View")}</summary>
                      <pre className="mt-1 max-h-48 overflow-auto rounded bg-ink-50 p-2 text-[11px] whitespace-pre-wrap">{JSON.stringify(a.metadata, null, 2)}</pre>
                    </details>
                  ) : (
                    "—"
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
        {list.data ? <Pagination page={list.data.page} pageSize={list.data.pageSize} total={list.data.total} onPage={setPage} /> : null}
      </QueryBoundary>
    </Card>
  );
}

export function AdministrationScreen() {
  const user = useAdminUser();
  const { pick } = useAdminI18n();
  const tabs = [
    ...(can(user, "roles:manage") ? [{ id: "staff", label: pick("স্টাফ", "Staff") }, { id: "roles", label: pick("রোল ও অনুমতি", "Roles & permissions") }] : []),
    ...(can(user, "audit:read") ? [{ id: "audit", label: pick("অডিট লগ", "Audit log") }] : []),
  ];
  const [tab, setTab] = useState(tabs[0]?.id ?? "audit");
  return (
    <RequirePermission anyOf={["roles:manage", "audit:read"]}>
      <PageHeader
        title={pick("প্রশাসন", "Administration")}
        description={pick("স্টাফ, রোল ও অনুমতি এবং সব পরিবর্তনের অডিট ইতিহাস।", "Staff, roles and permissions, and the audit history of all changes.")}
      />
      <Tabs label={pick("প্রশাসন", "Administration")} active={tab} onChange={setTab} tabs={tabs} />
      <TabPanel id={tab}>{tab === "staff" ? <StaffTab /> : tab === "roles" ? <RolesTab /> : <AuditTab />}</TabPanel>
    </RequirePermission>
  );
}
