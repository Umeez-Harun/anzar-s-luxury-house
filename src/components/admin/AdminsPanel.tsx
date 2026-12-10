import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/admin/shared";
import { FormError } from "@/components/ErrorText";
import { isValidEmail, PASSWORD_RULES, passwordProblem } from "@/lib/accounts";
import { authApi } from "@/lib/api/endpoints";
import type { MeResponse } from "@/lib/api/types";
import { buildAdminAddRequest } from "@/lib/contracts";

const EMPTY = { firstName: "", lastName: "", email: "", password: "", confirmPassword: "" };
const FIELDS = ["firstName", "lastName", "email", "password", "confirmPassword", "role"];

/**
 * Create atelier admins with POST /Auth/admin-create. The API has no list of admins, so the table
 * shows the accounts created in this session only.
 */
export function AdminsPanel() {
  const [draft, setDraft] = useState(EMPTY);
  const [error, setError] = useState<unknown>(null);
  const [created, setCreated] = useState<MeResponse[]>([]);

  const create = useMutation({
    mutationFn: () => authApi.adminCreate(buildAdminAddRequest(draft)),
    onSuccess: (admin) => {
      setCreated((previous) => [admin, ...previous]);
      setDraft(EMPTY);
      toast.success(
        `${admin.name ?? admin.email ?? "The new admin"} can now sign in to the atelier.`,
      );
    },
    onError: (createError) => setError(createError),
    meta: { inlineError: true },
  });

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const request = buildAdminAddRequest(draft);
    if (!request.firstName || !request.lastName) {
      setError("Enter a first and last name.");
      return;
    }
    if (!isValidEmail(request.email)) {
      setError("Enter a valid email address.");
      return;
    }
    const problem = passwordProblem(draft.password);
    if (problem) {
      setError(problem);
      return;
    }
    if (draft.password !== draft.confirmPassword) {
      setError("The passwords don't match.");
      return;
    }
    create.mutate();
  }

  const set = (key: keyof typeof EMPTY) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setDraft({ ...draft, [key]: event.target.value });

  return (
    <section className="admin-content">
      <div className="admin-section-head">
        <div>
          <p className="eyebrow">ACCESS</p>
          <h2>Atelier admins</h2>
        </div>
      </div>
      <form className="admin-form" onSubmit={submit}>
        <p className="eyebrow">CREATE AN ADMIN</p>
        <div className="admin-form__grid">
          <Field label="First name" error={error} name="firstName">
            <Input
              required
              autoComplete="off"
              value={draft.firstName}
              onChange={set("firstName")}
            />
          </Field>
          <Field label="Last name" error={error} name="lastName">
            <Input required autoComplete="off" value={draft.lastName} onChange={set("lastName")} />
          </Field>
          <Field label="Email" error={error} name="email">
            <Input
              required
              type="email"
              autoComplete="off"
              value={draft.email}
              onChange={set("email")}
            />
          </Field>
          <div />
          <Field label="Password" error={error} name="password">
            <Input
              required
              type="password"
              autoComplete="new-password"
              value={draft.password}
              onChange={set("password")}
            />
          </Field>
          <Field label="Confirm password" error={error} name="confirmPassword">
            <Input
              required
              type="password"
              autoComplete="new-password"
              value={draft.confirmPassword}
              onChange={set("confirmPassword")}
            />
          </Field>
        </div>
        <p className="admin-help">{PASSWORD_RULES}</p>
        <FormError error={error} fields={FIELDS} />
        <Button type="submit" className="mt-3" disabled={create.isPending}>
          <Plus /> {create.isPending ? "Creating…" : "Create admin"}
        </Button>
        <p className="admin-help">
          The new admin signs in at the atelier with this email and password. You stay signed in.
        </p>
      </form>
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
            </tr>
          </thead>
          <tbody>
            {created.map((admin) => (
              <tr key={admin.id}>
                <td>
                  <strong>{admin.name ?? "—"}</strong>
                </td>
                <td>{admin.email}</td>
                <td>
                  <span className="table-status is-good">{admin.roles?.join(", ") || "Admin"}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {created.length === 0 && (
          <p className="admin-empty">Admins you create here are listed for this session.</p>
        )}
      </div>
      <p className="admin-help">
        The store can't list existing admins yet, so this table shows only the admins created since
        you opened this section.
      </p>
    </section>
  );
}
