import { describe, expect, it } from "vitest";
import { studentOf } from "../data/session";
import { createProject, EditError, type EditContext } from "./edits";
import { createStudent, setDiscipline, setPortfolioTheme, updateProfile, usernameFor } from "./edits-profile";
import { buildSeed } from "./seed";

let ids = 0;
const ctx: EditContext = { now: "2026-10-03T10:00:00.000Z", newId: () => `pf-${++ids}` };

describe("the student's profile", () => {
  it("saves the fields sent, cleaned, and refuses bad ones without saving any", () => {
    const t = buildSeed();
    const aditi = studentOf(t, "aditirao");
    updateProfile(t, aditi, { full_name: " Aditi  Rao ", bio: "Prints.\nWeaves.", year: "Final year", city: "Chennai", contact_email: "aditi@example.com", instagram: "@aditi.prints", linkedin: "https://www.linkedin.com/in/aditi" });
    expect(aditi).toMatchObject({ full_name: "Aditi Rao", bio: "Prints.\nWeaves.", instagram: "aditi.prints", contact_email: "aditi@example.com", linkedin: "https://www.linkedin.com/in/aditi" });
    const before = structuredClone(aditi);
    expect(() => updateProfile(t, aditi, { city: "Madurai", contact_email: "not an email" })).toThrow("Enter an email address, like name@example.com.");
    expect(() => updateProfile(t, aditi, { instagram: "https://example.com/x" })).toThrow(EditError);
    expect(() => updateProfile(t, aditi, { full_name: " " })).toThrow("Write your name.");
    expect(() => updateProfile(t, aditi, { available_from: "2027-13-01" })).toThrow(EditError);
    expect(aditi).toEqual(before);
    updateProfile(t, aditi, { contact_email: "", instagram: null, available_from: "2027-01-15" });
    expect(aditi).toMatchObject({ contact_email: null, instagram: null, available_from: "2027-01-15" });
  });

  it("switches the branch for new projects only, and the portfolio theme", () => {
    const t = buildSeed();
    const aditi = studentOf(t, "aditirao");
    setDiscipline(t, aditi, "fashion_design");
    expect(aditi.discipline).toBe("fashion_design");
    expect(t.projects.find((project) => project.owner_id === aditi.id)?.discipline).toBe("textile_design");
    const project = createProject(t, aditi, { title: "Now fashion", color: "#2F3B2C" }, ctx);
    expect(t.project_stages.filter((stage) => stage.project_id === project.id).map((stage) => stage.stage)).toContain("range");
    expect(() => setDiscipline(t, aditi, "knitwear_design")).toThrow("That branch is not open yet.");
    setPortfolioTheme(t, aditi, "dark");
    expect(aditi.portfolio_theme).toBe("dark");
    expect(() => setPortfolioTheme(t, aditi, "blue" as never)).toThrow(EditError);
  });
});

describe("createStudent", () => {
  it("makes an empty student with a free, valid username whose first project gets their branch's stages", () => {
    const t = buildSeed();
    const student = createStudent(t, { fullName: "Test Student", discipline: "textile_design" }, ctx);
    expect(student).toMatchObject({ username: "teststudent", full_name: "Test Student", discipline: "textile_design", bio: "", portfolio_theme: "light" });
    expect(createStudent(t, { fullName: "Test Student" }, ctx).username).toBe("teststudent2");
    expect(usernameFor(t, "Studio")).toBe("studio2");
    expect(usernameFor(t, "Jo")).toBe("jostudent");
    expect(t.projects.some((project) => project.owner_id === student.id)).toBe(false);
    const project = createProject(t, student, { title: "First", color: "#2F3B2C" }, ctx);
    expect(t.project_stages.filter((stage) => stage.project_id === project.id)).toHaveLength(8);
    expect(() => createStudent(t, { fullName: " " }, ctx)).toThrow("Write the student's name.");
    expect(() => createStudent(t, { fullName: "X Y", discipline: "leather_design" }, ctx)).toThrow("That branch is not open yet.");
  });
});
