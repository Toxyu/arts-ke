import { getSupabase, safeReturnPath } from "./supabase";
import type { SupabaseClient } from "@supabase/supabase-js";
type AuthMode = "login" | "signup" | "recovery";
type DomControl = HTMLElement & { value: string; disabled: boolean; checked: boolean; files: FileList | null; max: string; reset(): void; };
const $ = (id: string): DomControl => {
  const element = document.getElementById(id);
  if (!element) throw new Error("Missing page element: " + id);
  return element as unknown as DomControl;
};
let client: SupabaseClient | null = null;
let mode: AuthMode = "login";
let busy = false;
function message(text: string, type = ""): void { const el = $("status"); el.textContent = text; el.className = "status " + type; }
function setMode(next: AuthMode): void {
  mode = next;
  const signup = mode === "signup", recovery = mode === "recovery";
  $("loginTab").classList.toggle("active", !signup && !recovery);
  $("signupTab").classList.toggle("active", signup);
  $("loginTab").classList.toggle("hidden", recovery);
  $("signupTab").classList.toggle("hidden", recovery);
  $("nameField").classList.toggle("hidden", !signup);
  $("interestField").classList.toggle("hidden", !signup);
  $("passwordHint").classList.toggle("hidden", !signup && !recovery);
  $("forgot").classList.toggle("hidden", signup || recovery);
  $("password").setAttribute("autocomplete", signup || recovery ? "new-password" : "current-password");
  $("heading").textContent = signup ? "Create your account." : recovery ? "Choose a new password." : "Welcome back.";
  $("intro").textContent = signup ? "Join ARTS KE to discover, collect or introduce your creative work." : recovery ? "Choose a new password to secure your ARTS KE account." : "Sign in to continue to your collector and creative space.";
  $("submit").textContent = signup ? "Create account" : recovery ? "Update password" : "Sign in";
  message("");
}
function nextPath(): string { return safeReturnPath(new URLSearchParams(location.search).get("next")); }
$("loginTab").addEventListener("click", () => setMode("login"));
$("signupTab").addEventListener("click", () => setMode("signup"));
async function init(): Promise<void> {
  try {
    client = await getSupabase();
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    const params = new URLSearchParams(location.search);
    const recovery = params.get("reset") === "1" || location.hash.includes("type=recovery");
    if (recovery) { setMode("recovery"); if (!data.session) message("Open the most recent password reset link from your email.", "error"); return; }
    if (data.session) { location.replace(nextPath()); return; }
    if (params.get("mode") === "signup") setMode("signup");
    if (params.get("verified") === "1") message("Email confirmed. You can now sign in.", "ok");
    if (params.get("error")) message("The email confirmation link could not be completed. Request a new link or try signing in.", "error");
  } catch (error) { message(error instanceof Error ? error.message : "Account services are temporarily unavailable.", "error"); $("submit").setAttribute("disabled", "true"); }
}
$("authForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!client || busy) return;
  const email = $("email").value.trim().toLowerCase();
  const password = $("password").value;
  const name = $("displayName").value.trim();
  if (!/^\S+@\S+\.\S+$/.test(email)) { message("Enter a valid email address.", "error"); return; }
  if (password.length < 8) { message("Your password must be at least 8 characters.", "error"); return; }
  if (mode === "signup" && name.length < 2) { message("Enter your full name.", "error"); return; }
  busy = true;
  const button = $("submit");
  button.disabled = true;
  button.textContent = mode === "signup" ? "Creating account…" : mode === "recovery" ? "Updating password…" : "Signing in…";
  message("Connecting to ARTS KE account services…");
  try {
    if (mode === "recovery") {
      const { error } = await client.auth.updateUser({ password });
      if (error) throw error;
      await client.auth.signOut();
      setMode("login");
      message("Password updated. Sign in with your new password.", "ok");
      return;
    }
    if (mode === "signup") {
      const { data, error } = await client.auth.signUp({
        email, password,
        options: {
          data: { display_name: name, onboarding_interest: $("interestType").value },
          emailRedirectTo: location.origin + "/auth.html?mode=login&verified=1",
        },
      });
      if (error) throw error;
      if (data.session) { location.assign(nextPath()); return; }
      $("authForm").reset();
      setMode("login");
      message("Account created. Check your email and confirm your address before signing in.", "ok");
      return;
    }
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw error;
    if (data.session) location.assign(nextPath());
  } catch (error) {
    const raw = error instanceof Error ? error.message : "Authentication failed.";
    let friendly = raw;
    if (/invalid login credentials/i.test(raw)) friendly = "Email or password is incorrect. If you have not confirmed your email, check your inbox first.";
    else if (/user already registered/i.test(raw)) friendly = "An account already exists for this email. Please sign in instead.";
    else if (/email not confirmed/i.test(raw)) friendly = "Please confirm your email using the link we sent you.";
    message(friendly, "error");
  } finally {
    busy = false;
    button.disabled = false;
    button.textContent = mode === "signup" ? "Create account" : mode === "recovery" ? "Update password" : "Sign in";
  }
});
$("forgot").addEventListener("click", async (event) => {
  event.preventDefault();
  if (!client) return;
  const email = $("email").value.trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) { message("Enter your email address first, then choose Forgot password.", "error"); return; }
  const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: location.origin + "/auth.html?mode=login&reset=1" });
  if (error) message(error.message, "error");
  else message("If an account exists for this address, a password reset link has been sent.", "ok");
});
void init();
