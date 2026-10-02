import { ExternalLink } from "lucide-react";
import type { Resource } from "@/lib/research/types";
import { ResultSection } from "../ResultParts";

// "Look further" (the research judge report §1.1): searches in archives with no API, or whose
// terms bar fetching (Sahapedia, Indian Culture, Google Arts & Culture, IGNCA), opened in the
// archive itself. Notch never fetches them.

export interface LookFurtherProps {
  links: readonly Resource[];
}

export function LookFurther({ links }: LookFurtherProps) {
  if (links.length === 0) return null;
  return (
    <ResultSection title="Look further">
      {links.map((link) => (
        <a
          key={link.ref}
          href={link.pageUrl}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="group flex flex-col gap-0.5 border-l-2 border-line py-0.5 pl-3 transition-colors hover:border-indigo pointer-coarse:min-h-11 pointer-coarse:justify-center"
        >
          <span className="inline-flex items-center gap-1 text-14 font-semibold text-indigo group-hover:underline">
            {link.title}
            <ExternalLink size={13} strokeWidth={1.75} aria-hidden />
          </span>
          {link.snippet ? <span className="text-12 text-ink-2">{link.snippet}</span> : null}
        </a>
      ))}
    </ResultSection>
  );
}
