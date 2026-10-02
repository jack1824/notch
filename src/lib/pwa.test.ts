import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { IMAGE_TYPES } from "./files";
import { APP_ICONS, MANIFEST_HREF, notchManifest, PWA_COLORS, SHARE_ACTION, SHARE_FILE_FIELD } from "./pwa";

describe("notchManifest", () => {
  const manifest = notchManifest();

  it("is installable: a name, a start page, standalone, and square icons of 192 and 512", () => {
    expect(manifest).toMatchObject({ name: "Notch", short_name: "Notch", start_url: "/studio", scope: "/", display: "standalone" });
    const icons = manifest.icons ?? [];
    const any = icons.filter((icon) => icon.purpose === "any").map((icon) => icon.sizes);
    expect(any).toEqual(expect.arrayContaining(["192x192", "512x512"]));
    expect(icons.some((icon) => icon.purpose === "maskable" && icon.sizes === "512x512")).toBe(true);
    expect(icons.map((icon) => icon.src)).toEqual(APP_ICONS.map((icon) => `/app-icon/${icon.file}`));
    expect(MANIFEST_HREF).toBe("/app.webmanifest");
  });

  it("receives shares as a multipart POST inside its scope", () => {
    const target = manifest.share_target!;
    expect(target).toMatchObject({ action: SHARE_ACTION, method: "POST", enctype: "multipart/form-data" });
    expect(target.action.startsWith(manifest.scope!)).toBe(true);
    expect(target.params).toMatchObject({ title: "title", text: "text", url: "url" });
  });

  it("accepts every picture type the Studio stores, by type and by extension", () => {
    const files = [manifest.share_target!.params.files].flat();
    expect(files).toHaveLength(1);
    const accept = [files[0]!.accept].flat();
    expect(files[0]!.name).toBe(SHARE_FILE_FIELD);
    expect(accept).toContain("image/*");
    for (const [type, extension] of Object.entries(IMAGE_TYPES)) {
      expect(accept).toContain(type);
      expect(accept).toContain(`.${extension}`);
    }
    expect(accept).toContain(".jpeg");
  });

  it("uses the paper and indigo tokens", () => {
    const tokens = readFileSync(path.resolve("src/styles/tokens.css"), "utf8");
    const token = (name: string) => new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, "i").exec(tokens)?.[1]?.toLowerCase();
    expect(token("paper")).toBe(PWA_COLORS.paper);
    expect(token("indigo")).toBe(PWA_COLORS.indigo);
    expect(manifest).toMatchObject({ theme_color: PWA_COLORS.paper, background_color: PWA_COLORS.paper });
  });
});
