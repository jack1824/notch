import type { Profile } from "../types";
import { ID } from "./ids";

// Aditi Rao, from docs/mockups/Portfolio.dc.html, MobilePortfolio.dc.html, StudioNav.dc.html
// and Main.dc.html. No mockup gives a username, so "aditirao" is our own choice.
// Bracketed values are placeholders from the mockups and must stay placeholders.

export const aditi: Profile = {
  id: ID.aditi,
  username: "aditirao",
  full_name: "Aditi Rao",
  bio: "Textile designer in her final year, working with hand-block print and handloom. Based in Chennai. Open to internships from January.",
  discipline: "Textile design",
  year: "Final year",
  city: "Chennai",
  available_from: "2027-01-01",
  portfolio_theme: "light",
  contact_email: "aditi@[email]",
  instagram: "[instagram]",
  linkedin: "[linkedin]",
  created_at: "2026-05-20T10:00:00+05:30",
};
