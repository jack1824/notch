"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { createTestStudent } from "@/app/dev/actions";
import { Button } from "@/components/ui/Button";
import { Field, Select, TextInput } from "@/components/ui/Field";
import { settle } from "@/lib/saving";

// "Create a test student" on /dev: a name and a branch make an empty student (no projects,
// pictures or visits; their first project gets the branch's stages), listed with the others,
// with a link that opens the Studio as them on this server. Until M4 brings sign-up, this is
// how any feature is tried as a new student. A plain link through /dev/persona (a route
// handler): a full load starts the Studio fresh.

export interface CreateStudentFormProps {
  /** The branches a student can choose: key and label. */
  branches: readonly { key: string; label: string }[];
}

export function CreateStudentForm({ branches }: CreateStudentFormProps) {
  const [name, setName] = useState("");
  const [discipline, setDiscipline] = useState(branches[0]?.key ?? "");
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState("");
  const [created, setCreated] = useState<string | null>(null);
  const statusId = useId();
  const router = useRouter();

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (!name.trim()) {
      setStatus("Write the student's name.");
      return;
    }
    setPending(true);
    setStatus("");
    setCreated(null);
    const result = await settle(createTestStudent({ fullName: name, discipline }));
    if (!result.ok) {
      setPending(false);
      setStatus(result.error);
      return;
    }
    setPending(false);
    setName("");
    setCreated(result.value.username);
    setStatus(`Created ${result.value.username}.`);
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3" aria-describedby={statusId} noValidate>
      <Field label="Name">
        <TextInput border="line" value={name} maxLength={80} onChange={(event) => setName(event.target.value)} autoComplete="off" />
      </Field>
      <Field label="Branch">
        <Select border="line" value={discipline} onChange={(event) => setDiscipline(event.target.value)}>
          {branches.map((branch) => (
            <option key={branch.key} value={branch.key}>
              {branch.label}
            </option>
          ))}
        </Select>
      </Field>
      <div>
        <Button type="submit" variant="outline" size="md" aria-disabled={pending || undefined}>
          {pending ? "Creating" : "Create a test student"}
        </Button>
      </div>
      <p id={statusId} role="status" className="text-14 text-ink-2">
        {status}
      </p>
      {created ? (
        <a
          href={`/dev/persona?as=${encodeURIComponent(created)}`}
          className="text-15 font-semibold text-indigo underline-offset-4 transition-colors hover:text-indigo-hover hover:underline"
        >
          Open the Studio as {created}
        </a>
      ) : null}
    </form>
  );
}
