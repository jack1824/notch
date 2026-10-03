"use client";

import { CircleAlert } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { saveProfile } from "@/app/studio/settings/actions";
import { Button } from "@/components/ui/Button";
import { Field, TextArea, TextInput } from "@/components/ui/Field";
import { Panel } from "@/components/ui/Panel";
import { useToast } from "@/components/ui/Toast";
import type { SettingsView } from "@/lib/data/settings";
import { PROFILE_LIMITS } from "@/lib/store/edits-profile";
import { settle } from "@/lib/saving";

// Settings, "Your profile" (round 3, N1; no mockup, built from DESIGN_SYSTEM): what the
// public portfolio says about the student. The name heads it, the bio sits under the name,
// the year, city and "Open to internships from" make its About facts, and the email,
// Instagram and LinkedIn are "Get in touch" and the footer's contact line. One form and one
// "Save profile"; only the fields changed are sent, so a field the student never touched is
// never checked again. The server cleans what it keeps ("@handle" becomes "handle"); the page
// refreshes after the save and the form takes those values. An error stays under the button until the
// student changes something; a save says so in a toast with a link to the portfolio.

type Profile = SettingsView["profile"];

interface Values {
  fullName: string;
  bio: string;
  year: string;
  city: string;
  availableFrom: string;
  contactEmail: string;
  instagram: string;
  linkedin: string;
}

type Key = keyof Values;

function valuesOf(profile: Profile): Values {
  return {
    fullName: profile.fullName,
    bio: profile.bio,
    year: profile.year,
    city: profile.city,
    availableFrom: profile.availableFrom ?? "",
    contactEmail: profile.contactEmail ?? "",
    instagram: profile.instagram ?? "",
    linkedin: profile.linkedin ?? "",
  };
}

const KEYS: readonly Key[] = ["fullName", "bio", "year", "city", "availableFrom", "contactEmail", "instagram", "linkedin"];

export interface ProfileSettingsProps {
  profile: Profile;
  portfolioHref: string;
}

export function ProfileSettings({ profile, portfolioHref }: ProfileSettingsProps) {
  const { toast } = useToast();
  const [source, setSource] = useState(profile);
  const [saved, setSaved] = useState(() => valuesOf(profile));
  const [values, setValues] = useState(saved);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The values of the save on its way (or last made), to take the refreshed profile over.
  const [sending, setSending] = useState<Values | null>(null);

  const id = useId();
  const errorId = `${id}-error`;
  const bioCountId = `${id}-bio-count`;
  const handleHintId = `${id}-handles`;

  const changed = KEYS.filter((key) => values[key] !== saved[key]);
  const dirty = changed.length > 0;

  // The page refreshed with what the server kept: take it, unless the student has changed
  // something since the last save.
  if (profile !== source) {
    setSource(profile);
    if (!dirty || (sending && KEYS.every((key) => values[key] === sending[key]))) {
      const next = valuesOf(profile);
      setSaved(next);
      setValues(next);
    }
  }

  function set(key: Key, value: string) {
    setValues((current) => ({ ...current, [key]: value }));
    setError(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !dirty) return;
    if (!values.fullName.trim()) {
      setError("Write your name.");
      return;
    }
    setPending(true);
    setError(null);
    const { fullName, ...optional } = Object.fromEntries(
      changed.map((key) => [key, key === "fullName" ? values[key] : values[key].trim() || null]),
    ) as Partial<Record<Key, string | null>>;
    const patch = { ...optional, ...(fullName ? { fullName } : null) };
    const sent = values;
    const before = saved;
    setSending(sent);
    const result = await settle(saveProfile(patch));
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    // Saved. The page's refresh usually lands first and brings what the store kept; if it
    // has not, what was sent stands until it does.
    setSaved((current) => (current === before ? sent : current));
    toast({ title: "Profile saved", action: { label: "View portfolio", href: portfolioHref } });
  }

  const text = (key: Key) => ({
    value: values[key],
    onChange: (event: { target: { value: string } }) => set(key, event.target.value),
  });

  return (
    <Panel title="Your profile" action={{ label: "View portfolio", href: portfolioHref }}>
      <p className="-mt-1 text-14 text-ink-2">
        What your portfolio page says about you. Your page is at{" "}
        <span className="font-mono text-13 text-ink">/{profile.username}</span>.
      </p>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4" aria-describedby={error ? errorId : undefined}>
        <Field label="Name">
          <TextInput border="line" maxLength={PROFILE_LIMITS.name} autoComplete="name" required {...text("fullName")} />
        </Field>
        <Field
          label="Bio"
          hint={
            <span className="font-mono text-12 text-chalk">
              {values.bio.length} / {PROFILE_LIMITS.bio}
            </span>
          }
          hintId={bioCountId}
        >
          <TextArea
            rows={3}
            maxLength={PROFILE_LIMITS.bio}
            placeholder="A line or two on what you make and why."
            aria-describedby={bioCountId}
            {...text("bio")}
          />
        </Field>
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Year">
            <TextInput border="line" maxLength={PROFILE_LIMITS.year} placeholder="Final year" {...text("year")} />
          </Field>
          <Field label="City">
            <TextInput border="line" maxLength={PROFILE_LIMITS.city} autoComplete="address-level2" {...text("city")} />
          </Field>
          <Field label="Open to internships from">
            <TextInput border="line" type="date" {...text("availableFrom")} />
          </Field>
        </div>

        <fieldset className="flex min-w-0 flex-col gap-4 border-t border-line pt-4" aria-describedby={handleHintId}>
          <legend className="float-left mb-1 w-full text-15 font-semibold">How to reach you</legend>
          <p id={handleHintId} className="clear-both -mt-2 text-13 text-ink-2">
            Visitors reach you through &ldquo;Get in touch&rdquo; and the links at the foot of your page. Leave a field
            empty to keep it off.
          </p>
          <div className="grid gap-4 md:grid-cols-3">
            <Field label="Email">
              <TextInput
                border="line"
                type="email"
                inputMode="email"
                autoComplete="email"
                maxLength={PROFILE_LIMITS.email}
                placeholder="name@example.com"
                {...text("contactEmail")}
              />
            </Field>
            <Field label="Instagram">
              <TextInput border="line" maxLength={PROFILE_LIMITS.handle} placeholder="@yourname" {...text("instagram")} />
            </Field>
            <Field label="LinkedIn">
              <TextInput
                border="line"
                maxLength={PROFILE_LIMITS.handle}
                placeholder="linkedin.com/in/yourname"
                {...text("linkedin")}
              />
            </Field>
          </div>
        </fieldset>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant="primary" size="md" aria-disabled={pending || !dirty || undefined}>
            {pending ? "Saving" : "Save profile"}
          </Button>
          {dirty && !pending && !error ? <span className="text-13 text-ink-2">Changes not saved yet</span> : null}
        </div>
        {error ? (
          <p id={errorId} role="alert" className="flex items-center gap-1.5 text-13 text-ink">
            <CircleAlert size={16} strokeWidth={1.75} aria-hidden className="shrink-0" />
            {error}
          </p>
        ) : null}
      </form>
    </Panel>
  );
}
