import Link from "next/link";
import { Logo } from "@/components/ui/Logo";
import { Mascot } from "@/components/ui/Mascot";
import { LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SoundToggle } from "@/components/ui/SoundToggle";
import { GuestButton, SendHome } from "@/components/LandingActions";

function ArrowIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

function FeatureIcon({ d }: { d: string }) {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#1B2A1F" strokeWidth="2.5"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

const STEPS = [
  { n: 1, title: "Get matched", text: "Hit Find a match and you are paired with a waiting player in seconds.", tone: "green" as const, tilt: "-rotate-1", delay: "cb-d1" },
  { n: 2, title: "Solve the same problem", text: "Same puzzle, same timer. Test your code on your own input as often as you like.", tone: "sun" as const, tilt: "rotate-1", delay: "cb-d2" },
  { n: 3, title: "Pass every test first", text: "Hidden tests decide. The first all-green submission wins. Then you can gloat.", tone: "rival" as const, tilt: "-rotate-1", delay: "cb-d3" },
];

const FEATURES = [
  { title: "Live opponent progress", text: "See every submit and every passed test the moment it happens.", bg: "bg-green", d: "M3 12h4l3-7 4 14 3-7h4" },
  { title: "Run with your own input", text: "Try edge cases in a test panel before you submit for real.", bg: "bg-sun", d: "M7 4l13 8-13 8z" },
  { title: "Safe, sandboxed code", text: "Every run happens in a locked-down container with no internet.", bg: "bg-rival", d: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4" },
  { title: "Ratings and leaderboard", text: "Win rated matches to climb. Beat stronger players for more points.", bg: "bg-sun", d: "M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8" },
  { title: "Boops, beeps and confetti", text: "Match-found chimes, countdown beeps and a confetti storm when you win.", bg: "bg-green", d: "M4 9v6h4l5 4V5L8 9H4zM16.5 8.5a5 5 0 0 1 0 7" },
  { title: "Four languages", text: "Python, JavaScript, Java and C++ in a proper code editor.", bg: "bg-rival", d: "M8 7l-5 5 5 5M16 7l5 5-5 5" },
];

const LANGS = [
  { name: "Python", bg: "bg-green" },
  { name: "JavaScript", bg: "bg-sun" },
  { name: "Java", bg: "bg-rival" },
  { name: "C++", bg: "bg-white" },
];

const PROGRESS = [
  { who: "You", score: "3 / 4", width: "75%", color: "bg-green", delay: "cb-d3" },
  { who: "rival_ray", score: "2 / 4", width: "50%", color: "bg-rival", delay: "cb-d4" },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-ground">
      <SendHome />
      {/* ---------- Navbar ---------- */}
      <header className="border-b-[3px] border-ink bg-white">
        <nav aria-label="Main" className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-8 py-3.5">
          <Logo />
          <div className="flex flex-wrap gap-7 text-base font-extrabold">
            <a href="#how" className="hover:text-green-dark">How it works</a>
            <a href="#features" className="hover:text-green-dark">Features</a>
            <Link href="/leaderboard" className="hover:text-green-dark">Leaderboard</Link>
          </div>
          <div className="flex items-center gap-3">
            <SoundToggle />
            <LinkButton href="/play" variant="white" size="sm">Log in</LinkButton>
            <LinkButton href="/play" size="sm">Play now</LinkButton>
          </div>
        </nav>
      </header>

      {/* ---------- Hero ---------- */}
      <section className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-16 px-8 py-20">
        <div className="cb-rise min-w-0 flex-[1_1_480px]">
          <span className="inline-flex items-center gap-2.5 rounded-full border-[3px] border-ink bg-white px-4 py-2 text-[15px] font-extrabold shadow-chunky-sm">
            <span className="cb-pulse h-3 w-3 rounded-full border-2 border-ink bg-green" />
            Live 1v1 coding duels
          </span>
          <h1 className="mt-6 font-display text-[clamp(44px,6vw,68px)] font-bold leading-[1.05]">
            Code fast.
            <br />
            Battle friends.
            <br />
            <span className="cb-wiggle mt-2.5 inline-block rounded-2xl border-[3px] border-ink bg-sun px-4 pb-1 shadow-chunky">
              Win the round!
            </span>
          </h1>
          <p className="mt-8 max-w-[520px] text-xl leading-relaxed text-muted">
            Get matched with another coder, solve the same problem against the clock and watch their progress
            live. First to pass every test takes the win and the bragging rights.
          </p>
          <div className="mt-9 flex flex-wrap gap-4">
            <LinkButton href="/play" size="lg">Find a match <ArrowIcon /></LinkButton>
            <GuestButton>Play as guest</GuestButton>
          </div>
          <div className="mt-8 flex flex-wrap items-center gap-2.5">
            <span className="mr-1 text-[15px] font-extrabold text-muted">Code in</span>
            {LANGS.map((l) => (
              <span key={l.name} className={`rounded-full border-2 border-ink px-3.5 py-1.5 text-sm font-extrabold ${l.bg}`}>
                {l.name}
              </span>
            ))}
          </div>
        </div>

        {/* Hero battle preview */}
        <div className="relative min-w-0 flex-[1_1_440px] py-14 pl-8 pr-5">
          <div aria-hidden="true" className="cb-pulse absolute right-0 top-5 h-[360px] w-[360px] rounded-full border-[3px] border-ink bg-sun" />
          <div aria-hidden="true" className="cb-spin absolute bottom-8 right-8 h-[70px] w-[70px] rounded-[20px] border-[3px] border-ink bg-rival" />

          <Card shadow="lg" className="cb-rise cb-d2 relative p-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-[46px] w-[46px] items-center justify-center rounded-full border-[3px] border-ink bg-green font-display text-[22px] font-bold">S</span>
                <div>
                  <div className="font-extrabold">sachi</div>
                  <div className="text-[13px] font-bold text-muted">1216</div>
                </div>
              </div>
              <span className="rounded-[14px] border-[3px] border-ink bg-sun px-3.5 py-1.5 font-code text-[22px] font-semibold">04:32</span>
              <div className="flex items-center gap-2.5">
                <div className="text-right">
                  <div className="font-extrabold">rival_ray</div>
                  <div className="text-[13px] font-bold text-muted">1189</div>
                </div>
                <span className="flex h-[46px] w-[46px] items-center justify-center rounded-full border-[3px] border-ink bg-rival font-display text-[22px] font-bold">R</span>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-3">
              {PROGRESS.map((p) => (
                <div key={p.who}>
                  <div className="flex justify-between text-sm font-extrabold">
                    <span>{p.who}</span>
                    <span>{p.score}</span>
                  </div>
                  <div className="mt-1.5 h-4 overflow-hidden rounded-full border-[3px] border-ink bg-ground">
                    <div className={`cb-grow ${p.delay} h-full ${p.color}`} style={{ width: p.width }} />
                  </div>
                </div>
              ))}
            </div>

            <pre className="mt-5 overflow-x-auto rounded-2xl bg-code px-4 py-4 font-code text-[15px] leading-[1.7] text-[#F1F8EC]">
              <span className="text-sun">def</span> <span className="text-[#B8F28A]">reverse</span>(s):{"\n"}
              {"    "}<span className="text-sun">return</span> s[::-1]{"\n\n"}
              <span className="text-[#B8F28A]">print</span>(reverse(<span className="text-[#B8F28A]">input</span>()))
            </pre>
          </Card>

          <div className="cb-wiggle absolute bottom-4 left-0 flex items-center gap-2 rounded-2xl border-[3px] border-ink bg-green px-4 py-2.5 text-[15px] font-extrabold shadow-chunky-sm">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#1B2A1F" strokeWidth="3"
              strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg>
            Your code passed 3/4!
          </div>
          <div className="cb-wiggle absolute -top-1.5 left-10 rounded-[18px] border-[3px] border-ink bg-white px-4 py-2.5 font-display text-[17px] font-semibold shadow-chunky-sm">
            Bet you can&apos;t beat me!
          </div>
          <Mascot mood="wink" className="cb-bob absolute -right-3.5 -top-8" />
        </div>
      </section>

      {/* ---------- How it works ---------- */}
      <section id="how" className="border-y-[3px] border-ink bg-white">
        <div className="mx-auto max-w-[1200px] px-8 py-20">
          <h2 className="text-center font-display text-[46px] font-bold">How a battle works</h2>
          <p className="mt-3 text-center text-[19px] text-muted">Three steps, ten minutes, one very smug winner.</p>
          <div className="mt-12 flex flex-wrap gap-7">
            {STEPS.map((s) => (
              <Card key={s.n} tone={s.tone} className={`cb-rise ${s.delay} cb-lift flex-[1_1_300px] p-8 ${s.tilt}`}>
                <span className="flex h-[58px] w-[58px] items-center justify-center rounded-full bg-ink font-display text-[28px] font-bold text-white">
                  {s.n}
                </span>
                <h3 className="mt-5 font-display text-[27px] font-semibold">{s.title}</h3>
                <p className="mt-2.5 text-[17px] leading-relaxed text-muted">{s.text}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- Features ---------- */}
      <section id="features" className="mx-auto max-w-[1200px] px-8 py-24">
        <h2 className="font-display text-[46px] font-bold">Built for fair, fast, silly duels</h2>
        <div className="mt-10 flex flex-wrap gap-6">
          {FEATURES.map((f) => (
            <Card key={f.title} className="cb-lift flex flex-[1_1_340px] gap-4 p-7">
              <span className={`flex h-14 w-14 flex-none items-center justify-center rounded-2xl border-[3px] border-ink ${f.bg}`}>
                <FeatureIcon d={f.d} />
              </span>
              <div>
                <h3 className="font-display text-[23px] font-semibold">{f.title}</h3>
                <p className="mt-2 text-base leading-normal text-muted">{f.text}</p>
              </div>
            </Card>
          ))}
        </div>
      </section>

      {/* ---------- Call to action ---------- */}
      <section className="mx-auto max-w-[1200px] px-8 pb-24">
        <div className="flex flex-wrap items-center justify-between gap-8 rounded-[32px] border-[3px] border-ink bg-green p-14 shadow-chunky-lg">
          <div className="flex-[1_1_420px]">
            <h2 className="font-display text-[46px] font-bold">Ready for your first battle?</h2>
            <p className="mt-3 text-[19px] font-semibold">No account needed. Play as a guest, sign up later to keep your rating.</p>
          </div>
          <LinkButton href="/play" size="lg">Start battling <ArrowIcon /></LinkButton>
        </div>
      </section>

      {/* ---------- Footer ---------- */}
      <footer className="border-t-[3px] border-ink bg-white">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-8 py-7">
          <span className="font-display text-xl font-bold">Code Battle</span>
          <span className="text-[15px] font-semibold text-muted">Built by Sachintha Viduranga</span>
          <div className="flex gap-5 text-[15px] font-extrabold">
            <a href="https://github.com/PADSViduranga/CodeBattle-Real-Time-Multiplayer-Coding-Arena" className="underline">GitHub</a>
            <Link href="/leaderboard" className="underline">Leaderboard</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
