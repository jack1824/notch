import { LandingButton } from "./LandingButton";

// The landing page's closing call to action (landing.html:241-244, :550-558): centred, the
// serif line held to 12 characters, the paragraph and the note held to 40 (the note is
// 14px, so its 40ch is narrower and it wraps as in the file), and the magnetic button. The
// file's button points at #top as a placeholder; here it opens onboarding ("What do you
// study?"), which takes the student into the Studio for their branch (sign-up at /login comes
// with accounts in M4).

export function LandingCta() {
  return (
    <section
      id="start"
      aria-labelledby="h-cta"
      className="relative pt-[clamp(100px,16vh,180px)] pb-[clamp(60px,10vh,110px)] text-center"
    >
      <div className="mx-auto w-[min(1280px,100%)] px-[clamp(20px,4vw,56px)]">
        <h2
          id="h-cta"
          className="mx-auto max-w-[12ch] font-serif text-[clamp(52px,8vw,120px)] leading-[.98] font-normal tracking-[-.01em]"
        >
          Start with one reference
        </h2>
        <p className="mx-auto mt-[22px] mb-[34px] max-w-[40ch] text-18 leading-[1.55] text-ink-2">
          Save the first thing that inspires you. Your Studio, your projects and your portfolio grow from
          there.
        </p>
        <LandingButton href="/onboarding" variant="primary" size="xl" magnetic>
          Start your portfolio
        </LandingButton>
        <p className="mx-auto mt-[18px] max-w-[40ch] text-14 leading-[1.55] text-chalk">
          Free for students. Testing first with design students in Chennai.
        </p>
      </div>
    </section>
  );
}
