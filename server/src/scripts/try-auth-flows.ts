const API = "http://localhost:4000/api/auth";
const MAILPIT = "http://localhost:8025/api/v1";
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const ok = (pass: boolean, label: string, detail = "") =>
  console.log(`${pass ? "✅" : "❌"} ${label}${detail ? ` (${detail})` : ""}`);

async function post(path: string, body: unknown) {
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: res.status, data };
}

// Newest email sent to `to` whose subject matches, and the 64-hex token inside its link
async function tokenFromMail(to: string, subject: RegExp): Promise<string | null> {
  for (let i = 0; i < 10; i++) {
    const list = (await (await fetch(`${MAILPIT}/messages?limit=50`)).json()) as {
      messages: { ID: string; Subject: string; To: { Address: string }[] }[];
    };
    const msg = list.messages.find((m) => m.To.some((t) => t.Address === to) && subject.test(m.Subject));
    if (msg) {
      const full = (await (await fetch(`${MAILPIT}/message/${msg.ID}`)).json()) as { HTML: string; Text: string };
      const match = `${full.HTML} ${full.Text}`.match(/token=([a-f0-9]{64})/);
      if (match) return match[1];
    }
    await wait(500);
  }
  return null;
}

async function verifyEmail(token: string) {
  const viaPost = await post("/verify-email", { token });
  if (viaPost.status !== 404) return viaPost;
  const res = await fetch(`${API}/verify-email?token=${token}`);
  return { status: res.status, data: (await res.json().catch(() => ({}))) as Record<string, unknown> };
}

async function main() {
  const id = Date.now().toString().slice(-6);
  const username = `check_${id}`;
  const email = `check_${id}@example.test`;
  const pass1 = "first-pass-123";
  const pass2 = "second-pass-456";

  // Sign-up
  const reg = await post("/register", { username, email, password: pass1 });
  ok(reg.status === 201 || reg.status === 200, "Register new account", `HTTP ${reg.status}`);

  const dupe = await post("/register", { username, email: `other_${id}@example.test`, password: pass1 });
  ok(dupe.status === 409, "Duplicate username rejected", `HTTP ${dupe.status}: ${dupe.data.error}`);

  // Unconfirmed login is blocked
  const blocked = await post("/login", { identifier: username, password: pass1 });
  ok(blocked.status === 403 && blocked.data.code === "EMAIL_NOT_VERIFIED", "Unconfirmed account blocked", `HTTP ${blocked.status} ${blocked.data.code}`);

  // Confirm via the real email
  const vToken = await tokenFromMail(email, /confirm|verify/i);
  ok(Boolean(vToken), "Confirmation email arrived in Mailpit");
  if (!vToken) process.exit(1);
  const verified = await verifyEmail(vToken);
  ok(verified.status === 200 && Boolean(verified.data.token), "Email confirmed, logged in", `HTTP ${verified.status}`);
  const reused = await verifyEmail(vToken);
  ok(reused.status >= 400, "Confirmation link can't be reused", `HTTP ${reused.status}`);

  // Login both ways
  const byName = await post("/login", { identifier: username, password: pass1 });
  ok(byName.status === 200, "Login with username", `HTTP ${byName.status}`);
  const byEmail = await post("/login", { identifier: email, password: pass1 });
  ok(byEmail.status === 200, "Login with email", `HTTP ${byEmail.status}`);

  // Password reset
  const forgot = await post("/forgot-password", { email });
  const forgotUnknown = await post("/forgot-password", { email: `nobody_${id}@example.test` });
  ok(forgot.status === 200 && forgot.status === forgotUnknown.status && forgot.data.message === forgotUnknown.data.message,
    "Forgot-password gives the same answer for unknown emails", `HTTP ${forgot.status}`);

  const rToken = await tokenFromMail(email, /reset|password/i);
  ok(Boolean(rToken), "Reset email arrived in Mailpit");
  if (!rToken) process.exit(1);

  const reset = await post("/reset-password", { token: rToken, password: pass2 });
  ok(reset.status === 200, "Password reset", `HTTP ${reset.status}`);
  const resetAgain = await post("/reset-password", { token: rToken, password: "third-pass-789" });
  ok(resetAgain.status >= 400, "Reset link can't be reused", `HTTP ${resetAgain.status}`);

  const oldPass = await post("/login", { identifier: username, password: pass1 });
  ok(oldPass.status === 401, "Old password rejected", `HTTP ${oldPass.status}`);
  const newPass = await post("/login", { identifier: username, password: pass2 });
  ok(newPass.status === 200, "New password works", `HTTP ${newPass.status}`);

  console.log(`\nTest account: ${username} / ${pass2}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
